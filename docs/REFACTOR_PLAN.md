# Refactor plan: sync speed, performance, quality of life

Status: **done.** Phase 5 as decided by the owner: Q1 to Q4 built, Q5 (polish, own icons) and Q6 declined. Before that: **phases 0 to 4 are built** (left out on purpose after measuring: 2.1 lazy spreadsheet, 2.6 hand edits, 2.7 list cache); phase 5 is next.
Earlier status line: phases 0 and 1 and item 3.2 are built (see `CHANGELOG.md`, "Refactor of the sync path"); the rest is planned.
Measured numbers: section 7. Written from a full read of the code (November 2026) so that any model or person can
implement it phase by phase. Every phase is shippable on its own and follows the normal routine (small step, regression test proven
to fail without the change, unit + browser tests incl. `MOCK_DELAY=250`, dev, green CI, main, live check). Privacy rule as everywhere.

## 1. Diagnosis: where the time goes

The app itself is fast: a tap is applied locally at once (`Engine.dispatch`), the bundle is about 100 KB and precached, the cached
data paints before any network. What feels slow is **the number and the weight of the round trips to Apps Script**. Every request to
an Apps Script web app pays a fixed price (POST, a redirect to another Google host, script start-up): roughly one second or more
before our code does anything. That floor cannot be removed while the server is Apps Script, so the plan is: **fewer requests, and
less sheet work inside each one.** Exact numbers are not known yet (phase 0 measures them on the real server).

Findings, most important first:

| # | Where | What happens today | Cost |
|---|-------|--------------------|------|
| D1 | `engine.ts` `flush()` | Queued operations are sent one request each, in sequence, and **every flush ends with a full `list`** | A single tap = 2 slow requests; 3 offline taps = 4. The "מסנכרן" banner stays for all of it |
| D2 | `engine.ts` `pollOnce()` | `poll` first, then a separate `list` when the revision changed | The other parent's entry costs 2 round trips after a wait of up to 10 s |
| D3 | `engine.ts` `lastRev` | Kept in memory only | Every app start downloads the full 14-day list even when nothing changed |
| D4 | `engine.ts` `start()` / `refresh()` | On open, `start()`, `pageshow` and `focus` all ask for a refresh; on return, `visibilitychange` and `focus`. The second request is remembered (`refreshQueued`) and runs a **second full `list`** right after the first | Every open / return = 2 full lists (the second one useless) |
| D5 | `api.ts` / app lifecycle | A tap followed by locking the phone or leaving the app can kill the request; the operation waits in the queue until the app is opened again | The other parent does not see the entry for minutes or hours. Probably the worst real-life delay |
| D6 | `core.ts` `list` + `gas.ts` `all()` | `list` reads the **whole** Events sheet (every row ever written), then filters by date | Grows every day (about 25 rows a day); already hundreds of milliseconds, seconds within a year |
| D7 | `gas.ts` `deps()` / `SheetStore` | `SpreadsheetApp.getActive()` runs for every request, `poll` included; script properties are read one by one (`API_KEY`, `REV` read twice in `bump`) | `poll` is heavier than it needs to be; a few extra service calls per write |
| D8 | `core.ts` `logEvent` + `gas.ts` | One `log` = TextFinder over the id column (duplicate check) + read of the last 500 rows + (medicine) Settings and Medicines sheets + `appendRow` + `flush` + revision bump | 5 to 8 Google service calls per tap |
| D9 | `core.ts` `list` | Settings (two sheets) and the sheet URL are read on every `list` | Extra service calls on the hottest read |
| D10 | `engine.ts` `compute()` / `setStatus()` | Every status change (idle / syncing) copies all events into a new `MemoryStore` and replays the queue; `persist()` serializes the whole state | Small today (a few hundred events); cheap to avoid |
| D11 | `App.tsx` `Banner` | A coloured strip appears at the top after every tap for as long as D1 lasts, and shifts the whole Home layout down | Makes the app *feel* slow even when the tap was instant |

Not problems (leave alone): bundle size, Preact rendering, the service worker, the local-first design (server rules run on the phone
through the same `handle()`), idempotent ids, the offline queue. The architecture is sound; this is a **targeted refactor of the sync
path**, not a rewrite.

## 2. Target design in one paragraph

One request type, `sync`, does everything a phone needs: it carries the phone's pending operations (zero or more) and the data
revision the phone holds; the server applies the operations under one lock and answers either "nothing else changed" (a few bytes, no
sheet read at all when there were no operations) or the fresh list. The phone persists its revision, sends when leaving the app
(`keepalive`), coalesces duplicate triggers, and polls a little faster because a poll is now cheap. The server opens the spreadsheet
only when it must and reads only the tail of the Events sheet. Expected effect: a tap goes from 2 round trips to 1; opening the app
with nothing new goes from 2 full lists to 1 tiny request; the other parent's entry arrives in 1 round trip after a shorter wait;
`list` stops growing with the sheet. The old actions stay (Siri shortcuts and phones still running an older cached app use them).

## 3. Phases

### Phase 0: measure first (S)
Purpose: real numbers before and after, from the real Google server, without guessing.
- Server (`core.ts` `handle`): add `ms` (server time spent in the request) to every answer. In `gas.ts`, optional finer timings
  (`t: {open, read, write, props}`) collected by a tiny timer in `SheetStore`, returned only when the request has `debug: true`.
- `scripts/live-test.ts`: time each call (total and server `ms`), print a sanitized table: `poll`, `list` (14 days), `log`, `update`,
  cold first call vs warm. No addresses or ids in the output (the report is public).
- App: keep the last 20 sync timings in memory; Settings > מתקדם shows "סנכרון אחרון: 1.4 ש׳ (מתוכן שרת 0.5)". Helps the owner report.
- Acceptance: the `dev` server report contains the timing table. Record the numbers in `CHANGELOG.md` as the baseline.
- Decide from the numbers: if server `ms` is small next to the total, the floor dominates and phase 1 matters most (fewer requests);
  if `list` or `log` server time is large, phase 2 matters as much.

### Phase 1: one round trip (`sync` action) (M) — the biggest win
Protocol (`src/shared/protocol.ts`, API 0.4.0):
```
request : { action: 'sync', rev?: string, from: string, to: string, ops?: ApiRequest[] }   // ops: write actions only, max 25
response: { ok: true, rev, serverNow, ms,
            results?: ApiResponse[],          // one per op, same order; stops after the first server_error
            unchanged?: true }                // OR: events, settings, sheetUrl (exactly what `list` returns)
```
Server (`core.ts`):
- Split today's write actions into a lock-free inner function `applyWrite(o, deps, now): ApiResponse` (log, asleep, awake, update,
  delete, restore, settings-set); `write()` and the `settings` case keep wrapping it for the old single actions.
- `sync`: when `ops` is non-empty, take the lock once; read `revBefore`; run each op through `applyWrite` inside its own try/catch
  (a refused op gives its error result and the loop continues, exactly like today's client loop; an unexpected exception gives
  `server_error` for that op and stops); bump the revision once per op that changed something (one property write: `REV += n`).
  Reject anything in `ops` that is not a write action (`bad_request`).
- Without ops: `revBefore = revAfter = store.revision()` and **nothing else is touched**.
- If `rev === revBefore` (nobody else wrote since the phone's copy): answer `unchanged: true` with `rev: revAfter` and the results.
  Otherwise answer the list for `from..to` (reuse the `list` code; read the revision before the data, as today).
- Per-request memo (wrapper around any `Store`, used by `sync`): the tail rows are read once and kept current as the ops append or
  replace, settings are read once. Three ops then cost one read and three writes instead of three of everything.
Client (`engine.ts`):
- `Persisted` gains `rev: string | null` (optional field, no storage-key change); drop the memory-only `lastRev`.
- Replace `flush()` + `refresh()` + `pollOnce()` by one `sync()` with one in-flight request and a "run again" flag (the existing rule:
  a trigger that arrives during work is queued, never dropped). It sends up to 25 queued ops (mark them `sent` in the persisted queue
  before the request leaves; see phase 3) plus `rev` and the default range.
- Applying the answer: for each result in order: ok → put `result.event` (or `result.settings`) into the server copy and drop the op;
  permanent refusal → drop the op and set `lastError` (as today); `server_error` / missing result → keep it and schedule a retry.
  Then `unchanged` → done, no list; otherwise `merge(range, events)`, settings, sheet URL. Save `rev`. Keep the stale-answer
  guards (sequence token, 30 s dead-request rule) and discard list data if new ops were queued meanwhile (but still drop the acked ops).
- `undo()`: an op is "in flight" if its id is in the current request; unchanged otherwise.
- `ensureRange()` (History / Summary for older days) keeps using `list`.
- Fallback: an answer `unknown_action` to `sync` (new app, old server: the site can publish while a server deploy failed) switches
  this session to the old path. Keep the old path in a small `legacy.ts` until both servers have run 0.4.0 for a while, then delete.
- `MedsWindow` open and "סנכרון עכשיו" call `sync()`.
Mock server and tests:
- `scripts/mock-server.ts` needs nothing new (same `handle`); `/__calls` already lists actions.
- Unit (`tests/server.test.ts`, `tests/engine.test.ts`): batch order and per-op results; a refused op in the middle; duplicate ids in
  a re-sent batch write nothing twice; `unchanged` only when the revision matches; one bump per changed op; answer lost after the
  server applied the batch → re-send is all duplicates and converges; old-server fallback.
- Browser: one tap → exactly one `sync` and no `list` (`/__calls`); three offline taps → one `sync` when back online; two phones:
  the second sees the entry after one request; everything again with `MOCK_DELAY=250`.
- Live test: `sync` with ops, `sync` unchanged, `sync` after a foreign write.
- Acceptance: a tap = 1 request; a poll with nothing new = 1 request with no spreadsheet access; timing table improved vs phase 0.

### Phase 2: a cheaper server (S to M)
All in `gas.ts` unless noted; each item is independent, order by what phase 0 showed.
1. **Lazy spreadsheet:** `SheetStore.ss` becomes a getter that calls `SpreadsheetApp.getActive()` on first use. `poll`, `ping` and an
   unchanged `sync` never open the sheet. Test in `tests/gas-bundle.test.ts` with a counter in `gas-fake.ts` (fails today).
2. **Properties once:** read `API_KEY` and `REV` with one `getProperties()` per request; `bump(n)` writes once using the value read
   under the lock.
3. **Tail read for `list` / `sync`:** rows are appended in creation order, and an event inside the last 14 days was created inside
   the last 14 days, so it sits in the tail. Read the last 1,500 rows (`recent`); if the oldest row read was *created* on or after
   `from`, or the request is for an older range, fall back to `all()`. Open sleep: keep "the open sleep is always returned" by also
   checking the tail only (an open sleep older than the tail is not realistic; fall back to `all()` when the tail has none and the
   sheet is longer). Guard against a hand-sorted sheet: if `created` is not ascending across the tail's first and last rows, use
   `all()`. Unit test with a 5,000-row fake sheet counting cells read.
4. **Duplicate check without TextFinder on a first attempt:** the client marks an op `retry: true` when it may have been sent before
   (phase 3 `sent` flag). Server: look for the id in the tail rows already read; call TextFinder only when `retry` is true and the
   tail has no match, and for `update` / `delete` of an id outside the tail. A first attempt of a fresh UUID cannot be a duplicate.
   Old single actions (Siri) keep today's behaviour.
5. **Settings only when needed:** in the list path, read Settings / Medicines once per request (memo from phase 1). Optional, only if
   phase 0 shows they matter: cache the serialized settings in `CacheService` under the revision.
6. **Manual edits in the sheet:** add a simple `onEdit` trigger (top-level function, emitted like the other entry points) that bumps
   `REV`, so hand edits reach the phones through the normal poll. Until the owner confirms on the real sheet that a hand edit shows
   up by itself, keep a forced full sync (no `rev`) every 60 s; afterwards relax it to every 5 minutes as a safety net.
7. Optional, only if `list` is still slow after 3: cache the serialized answer in `CacheService` keyed by revision and range (value
   limit 100 KB: store at most the 14-day window, skip caching when larger).
- Acceptance: live timing table: `poll` / unchanged `sync` server time near zero; `list` server time independent of sheet length.

### Phase 3: never leave a tap behind, fewer wasted requests (S)
Client only (`engine.ts`, `api.ts`).
1. **Send while leaving:** `callApi` uses `keepalive: true` for requests that carry ops (bodies are far below the 64 KB limit). On
   `visibilitychange → hidden` and `pagehide`, if the queue is non-empty and nothing is in flight, send the batch with
   `navigator.sendBeacon` (a `text/plain` Blob; the write happens on the first hop, the answer is not needed) and mark the ops
   `sent`. They stay queued; the next `sync` re-sends them with `retry: true` and the server answers "duplicate". Unit test with a
   fake beacon; browser test: tap, hide the page at once (CDP `Page.setWebLifecycleState` / visibility emulation), the server has
   the row without the app being reopened.
2. **Coalesce triggers:** `start()` funnels online / focus / pageshow / visibilitychange / the first call into one `requestSync()`
   that ignores a trigger arriving within 1.5 s of the start of a running or just-finished sync of the same kind (still queue it
   when the running one is older than that). Browser test: opening the app makes exactly one request (today two `list`).
3. **Adaptive polling:** 5 s during the first 2 minutes after the app becomes visible or after any tap, then 15 s. A poll is the
   cheap unchanged `sync` from phase 1. Constants next to `POLL_MS`; unit test with the fake timer.
4. **Retry hygiene:** after `offline`, retry on the `online` event at once (already) and keep the back-off list; add jitter of up
   to 20% so two phones do not hit the lock together.
- Acceptance: tap + immediate lock still reaches the other phone; one request per open; `autosync.spec.ts` green with `MOCK_DELAY`.

### Phase 4: client housekeeping (S)
1. `compute()`: cache the data part (`events`, `allEvents`, `settings`) and rebuild it only when `serverEvents`, `settings` or the
   queue changed; a status change only swaps the small fields. Keep object identity stable so screens can memoize.
2. `useMemo` in `Insights.tsx` (cards, timeline, daily counts keyed by `events` and the day) and `Home.tsx` (`recentRows`).
3. App update: `main.tsx` reloads as soon as a new service worker takes over; reload only when the page is hidden or no form /
   window is open (a reload in the middle of typing a note loses it).
4. No code splitting, no state library, no change of framework: nothing to gain at this size.

### Phase 5: quality of life and look (M; **owner decisions first**, mock screenshots before building)
Proposals, each independent. UI rules in `ARCHITECTURE.md` stay (fixed Home, 56 px buttons, no vh, nothing bright at the top at night).
- Q1 **Quiet sync indicator instead of the banner (fixes D11):** a small mark in a fixed place (a dot beside the Home title or on the
  tab bar): none = in sync, a thin ring = sending, a warning mark = offline / waiting. The strip appears only for offline, errors, or
  operations waiting more than about 8 s. Home no longer jumps after every tap. Tapping the mark syncs now and shows "עודכן ב-HH:MM".
- Q2 **Freshness on open:** until the first sync after opening finishes, a discreet "מתעדכן…" beside the tiles; if the last
  successful sync is older than 2 minutes and the phone is offline, tiles say "נכון ל-HH:MM". Removes the doubt "is this current?".
- Q3 **The other parent's new entries stand out:** a row that arrived from the other phone glows briefly in the recent list;
  optionally a short toast ("<name>: הנקה שמאל 03:10"). Pairs well with backlog F1 (double-entry guard).
- Q4 **Tap lock:** today any tap disables every button for 1.5 s. Proposal: 1.5 s for the same button, about 0.4 s for the others,
  so "פיפי" then "נרדם" does not feel blocked. Double-tap protection stays where it matters.
- Q5 **Visual refresh** (two directions to be shown as screenshots, owner picks or declines):
  (a) *polish only*: one spacing / radius / type scale as CSS variables, tabular digits for times, clearer hierarchy in the tiles
  (value larger, label quieter), pressed state with a short scale animation, softer cards (tone difference instead of outlines),
  sheet and toast transitions, `prefers-reduced-motion` respected;
  (b) *a* plus *own icon set*: inline SVG icons instead of emoji for the fixed actions (feed sides, diapers, sleep, tabs); they
  take the theme colour by themselves, which removes the red-theme CSS filter hack and looks the same on every iOS version.
  Medicines keep their emoji palette (the owner chose it).
  System font stays (no font download); no UI library.
- Q6 Small: tab switch and bottom-sheet transitions (View Transitions where supported), remember the History filter per session.

### Out of scope / alternatives considered
- **Leaving Apps Script** (for example a small edge worker with a database and live push, the sheet as an export): would bring
  sub-second sync and true live updates, but adds a second service with its own account and secrets, moves the data's home out of
  the owner's sheet, and rewrites the deployment. Not proposed now; revisit only if, after phases 1 to 3, the one-second floor per
  request is still a daily annoyance. Owner decision.
- Web push between phones (backlog F13) needs that kind of server as well.
- Rewriting the engine or changing the data model: not needed; the fixes above are local.

## 4. Order, size, risk

| Phase | Size | Risk | Why this order |
|-------|------|------|----------------|
| 0 measure | S | none | Baseline; tells which of 1 / 2 pays most |
| 1 `sync` | M | medium (core of the sync path; mitigated by the unit suite, the slow-server browser run, the live test and the legacy fallback) | Halves the requests for the common cases |
| 3 keepalive, coalesce, polling | S | low | Biggest real-life delay (D5); needs the `sent` flag from 1 |
| 2 server costs | S-M | low to medium (tail read assumptions; guarded by fallbacks to the full read) | Makes each remaining request cheaper |
| 4 housekeeping | S | low | Small, safe |
| 5 QoL / look | M | low (visual; needs owner review on the phones) | After the owner's decisions |

Deployment note for phases 1 and 2: server and site ship from the same commit, but phones keep the old cached app for a while and
the site can publish even when the server job failed. So: the new server must keep serving every old action, and the new app must
work against the old server (fallback). Check both directions in the browser suite (a mock flag that hides `sync`).

## 5. Owner's answers (November 2026) and what is still open
1. All three hurt; the worst is **opening the app after the other parent logged something** and waiting for it to catch up.
   Consequence: the open path is the first target. Within phase 1 build the no-ops `sync` (open / poll) first, then batching of
   ops; do item 3.2 (one request per open) together with phase 1, and items 2.1 and 2.3 (lazy sheet, tail read) right after.
2. The sheet is never edited by hand. Consequence: skip item 2.6 (`onEdit`); relax the forced full sync to every 5 minutes as soon
   as phase 1 is live.
3. Server: **stay on Apps Script for now**; a move to another server is decided later, after measuring (section 6 is
   background only). **Scope (owner): the maximal plan on the current server.** Everything in phases 0 to 5 is in scope,
   including the items marked optional (server-side caching 2.5 and 2.7, detailed timings, adaptive polling, retry jitter, client
   housekeeping, transitions). Only item 2.6 is dropped (answer 2). Order: phase 0 → phase 1 (open path first) with 3.2 → rest of
   phase 3 → all of phase 2 → phase 4 → phase 5; measure after each phase and record the numbers in `CHANGELOG.md`.
4. Look: direction (b), polish plus an own icon set. Still to confirm: Q1 to Q4 and Q6 (assumed wanted unless the owner says no;
   show screenshots before shipping each).

## 6. What a move to a second server would mean (answer to the owner's question; not planned)
- **What it is:** a small always-on API close to the phones (for example an edge worker with a small SQL database, or a hosted
  realtime database), with a live channel so an entry appears on the other phone within about a second while the app is open.
- **Speed:** a request in roughly 0.1 to 0.3 s instead of one to several seconds; opening the app catches up almost at once.
- **Running cost:** the free tiers of the common providers cover two phones many times over; expected cost zero. The risk is not
  money but dependence on one more provider's terms and free-tier limits.
- **Development:** large (several sessions). The server rules (`core.ts` over the `Store` interface) and the app's engine carry
  over; new work: a database `Store`, a deploy job and secrets for the new provider, a one-time copy of the existing rows, a live
  channel in the app, a one-way export so the Google Sheet stays readable (it would lag by minutes), new setup codes on both
  phones, the live test and docs. Siri shortcut files would need the new address.
- **What changes for the owner:** an account at the provider and one token stored as a repository secret (owner-only steps); the
  data's home is no longer only the private sheet: the baby's log sits with a third party (encrypted in transit, protected by the
  same shared key); the sheet becomes a copy. Two places can now fail instead of one.
- **Recommendation:** not now. Phases 0 to 3 are needed for any server (they fix the app's side) and are expected to bring opening
  the app to one light request. Measure after them; move only if the remaining wait is still a daily annoyance. Thanks to the
  `Store` interface the move does not get harder by waiting.

## 7. Measurements (from the live test's `TIMING` table in the server report; real Google test server)
Fill in after each phase. "total" = the whole trip seen by a client in the CI runner (a phone on mobile data adds its own
latency); "server" = time inside our code.
| When | Call | total ms | server ms | Notes |
|------|------|----------|-----------|-------|
| Before (old actions, measured in the same runs) | `poll` | 800-1200 | 60-190 | properties only |
| Before | `list` (small test sheet) | 1700 | 870-930 | settings read 450-490, events read 100 |
| Before | `log` | 1300-1700 | 600-1000 | TextFinder 290-360, write 200, lock 90 |
| Before | one tap = `log` + `list` | about 3400 | | two round trips |
| After phases 0-1 | `sync`, nothing new | 600-660 | 55-120 | properties only: the per-request floor is about 0.6 s |
| After phases 0-1 | `sync`, one tap | 1700-2500 | 1000-1700 | find 320-360, write 150-230, properties 160-440 (4 calls) |
| After phases 0-1 | `sync`, three taps | 3400-4000 | 2500-3200 | find 1000-1100 for 4 calls: the duplicate check dominates |
| After phases 0-1 | `sync` with the list | 1800-3700 | 900-2700 | settings read 480-2150 (very variable): the top cost |

What the numbers say for phase 2 (re-ordered by measured cost):
1. **Settings / medicines read** (0.45 to 2.1 s in every list answer): cache the serialized settings (script cache or a script
   property), rewritten on every settings save; the sheet stays the store. Biggest win for "open after the other parent wrote".
2. **Duplicate check** (TextFinder, 0.3 to 0.5 s per operation): skip on a first attempt (item 2.4), look in the tail already read.
3. **Properties** (20 to 440 ms, 2 to 4 calls): read once per request, write once (item 2.2).
4. Opening the spreadsheet costs 2 to 4 ms: item 2.1 (lazy spreadsheet) is not worth much; do it only because it is trivial.
5. Events read is about 100 ms on the small test sheet; the tail read (item 2.3) matters for the real, growing sheet.
Seen once: right after a deploy a few answers came back without `ms` (probably still served by the previous version for a moment).
| After the settings copy | `sync` with the list | 900-1300 | 340-460 | events read 80-100; no settings read |
| After the settings copy | `sync`, nothing new | 570-860 | 26-32 | one properties call |
| After the settings copy | `sync`, one tap | 2300-4200 | 1500-3500 | find 700-780, write 170-1500 (very variable) |
| After "changes since your version" (API 0.5.0) | `sync` after a foreign write, list | 1258 | 558 | events read 130 |
| After "changes since your version" (API 0.5.0) | `sync` after a foreign write, changes | 590 | 49 | one properties call, no sheet: the same as "nothing new" (606 / 24) |

## 8. The owner's sync logs (performance session, from 26 November 2026)
One dated section per log: what it shows, where the time went, the comparison with earlier logs and section 7, the proposals
and the owner's decisions. Earlier logs (fourth session) are summarised in `CHANGELOG.md` ("The owner's sync log, read" and
"The owner's second sync log").

### Log 3, 26 November 2026 (one phone, 10:15 to 12:31, 60 exchanges)
Contents: 3 openings, 4 returns, 6 taps, 47 checks; no full list, no retry, no timeout; one answer with changes only (1 event,
0.5 KB); every other answer "nothing changed".
- **Checks while open:** 1.0 to 1.8 s (one 3.6 s), server 0.0 to 0.1 s (one properties call). As in log 1 (1.0 to 1.5): the
  floor per request on the phone's network is about 1.1 s (CI runner: 0.6 to 0.7).
- **Openings:** each of the three "פתיחה" came 2 s after a "חזרה לאפליקציה" that ended "אין חיבור" after 1.4 to 2.0 s. Not
  the network: every one of those returns followed a new app version on the site (published 10:42, 11:00, 11:58 and 12:13
  Israel time, three sessions pushing). The return's update check found it, the new service worker took over, and the page
  reloaded at once (`main.tsx`, `reloadWhenSafe`: visible and no form open is "safe"), which aborted the return's request
  (logged as offline) and started a new page load ("פתיחה": 1.4 to 1.5 s to data). From the return to data: about 3.5 s
  instead of 1.4, plus a visible reload. It happens only after a deploy, but every push to `main` makes a new app version,
  docs-only pushes included (the build id is in the bundle).
- **Returns without a reload:** 1.3, 2.2 and 2.8 s to data, server 0.0: the first request after the phone was idle is slower,
  as in log 1. Log 2 had openings with news at 2.3 to 2.5 s.
- **Taps:** 2.4 to 5.9 s in total, server 1.1 to 4.2 s. The timed parts add up to only 0.6 to 1.4 s (properties 0.1 to 0.4 s in
  3 to 4 calls, lock 0.1 to 0.3, read 0.1 to 0.3, write 0.2 to 0.9); 0.5 to 2.8 s is not timed: finding the Events tab and its
  row count (`getSheetByName`, `getLastRow`, called several times per request; the spreadsheet really loads on the first of
  them), the lock release, building the journal. On the CI test server (small sheet) a tap is 1.5 s total, 0.8 s server. The
  tap shows on the phone at once; the server time delays the other phone and keeps later taps waiting.
- **Extra checks:** at 11:38:59 and 11:39:15 a check ran immediately after an exchange ended: a timer check that fell during the
  exchange was kept and run right after, although the answer that just arrived had said "nothing else changed". One extra
  request per slow exchange (every tap here).
- **Quota and capacity (owner's question).** Google's quotas page (read 26 November 2026), consumer account: properties read /
  write 50,000 a day per user (resets 24 h after the first request), 30 simultaneous executions per user, no limit listed for
  web app calls or for CacheService; "subject to change without notice". All servers (the owner's and every family's) run as the
  owner, so they share these. Every request is at least one properties call, a tap 3 to 4. This phone: about 60 exchanges in a
  morning's 2¼ hours, about 12 a minute while the app is open (a check every 5 s in the first two minutes). Estimate per family:
  900 to 1,700 calls a day for two phones, 3,000 or more if a phone stays open for long. At 75% of the quota: the owner plus
  about 20 to 35 families, about 10 if they are heavy users. Nothing reports the remaining quota: when it runs out, every server
  fails its properties calls (every family at once) until 24 h after that day's first request. Simultaneous executions are far
  from the limit (a check keeps an execution busy for well under a second).
- Proposals to the owner (waiting for decisions):
  1. Taps (server, this session): time the tab lookup and row count, and do each once per request. Expected 0.1 to 0.5 s per
     tap; shows what is left (the spreadsheet itself loading, which grows with the file). Same bundle on every family server;
     no API change.
  2. Extra checks (engine, this session): drop a timer check that waited behind an exchange that has just succeeded (returns,
     the network coming back and "סנכרן עכשיו" are still never dropped). About one request less per tap; no change in speed.
  3. New versions (`main.tsx` / `update.ts`, the features session's files; or the pipeline): do not reload in the middle of an
     opening; apply a new version found on return at the next return, at once, before any request. Or publish a new app version
     only when the app itself changed (as `deploy-skip.ts` does for servers). Expected 1.5 to 2 s less for an opening after a
     deploy, and no reload while looking.
  4. Capacity (phones count their own requests in memory and send the counts with the daily usage beacon: zero cost; needs
     `USAGE_LABELS` (features session) and a line per family in "משפחות נוספות" (families session, F15 option B)): real numbers
     per family and day, and a warning in the owner's admin screen at 75% of the quota or for a family far above the others.
  5. Later, only if families grow past about 15: keep the revision, journal and key also in the script cache, so a check spends
     no properties quota (capacity about 4 to 6 times higher). Risk: a stale cache delays news by one check.
- **Decisions (owner, 26 November 2026):** build 1 and 2; coordinate 3 and 4 with the other two sessions.
  - 1 built: the Events tab and its row count are looked up once per request (a tap did 5 tab lookups and 4 row counts; now 1
    and 1, also for three taps, a list and an edit), timed as `sheet`; the lock release is timed as `unlock`; the row count is
    read again after the lock is taken. The sync log names the new parts ("לשונית ושורות", "שחרור נעילה"), adds "לא מדוד" for
    server time that is still not timed, and leaves out parts under 0.05 s. The next log tells how much of a tap is the sheet
    loading.
  - 2 built: a timer check that waited behind an exchange that has just succeeded is dropped (`Engine.timerCheck`); taps made
    meanwhile, returns, the network coming back, the medicines window and "סנכרן עכשיו" still run right after.
  - 3 and 4: messages sent to the features session (the reload in `main.tsx` / `update.ts`, the counter names in
    `USAGE_LABELS`) and to the families session (the totals and the warning in "משפחות נוספות", an admin read of the counts).
    The features session agreed to both (keep the usage counts before a reload; a start after an update reload counts as a
    return; the theme reload unchanged). Built:
    - 3: a new version that takes over while the app is on screen waits until the app is hidden (usage counts kept first) or,
      if that moment did not run, the next return (`applyWhenAway`); the start after it counts as a return.
    - 4a: the phone counts every request to the server and the entries it carries (`sync.requests`, `sync.ops`, through
      `Engine` option `onRequest`; beacons included), sent with the daily usage beacon into each sheet's "שימוש" tab.
    - 4b (families session): totals per family and a warning in "משפחות נוספות"; the families session asks the owner about the
      admin read first. It also asked whether the per-request properties read could move to the script cache (proposal 5):
      passed to the owner.
  - Owner's question: fewer checks while the app is merely open. Owner chose the full option: built (30 s after 10 minutes
    untouched, 60 s after 30, a touch checks at once when the last check is older than 15 s). Owner also asked that the sync
    mark then say when the last update was ("מתעדכן… · עודכן לאחרונה HH:MM" when older than a minute): built with the
    features session's consent (`App.tsx` is theirs; one line at 360 x 560, Israel time, the muted colour at night).

### Log 4, 27 November 2026 (one phone, 08:07 to 11:16, 60 exchanges), with the first day of request counts
Contents: 1 opening, 9 returns, 2 taps, 1 touch check, 47 checks; no full list, no retry, no timeout, no "אין חיבור"; two
answers with changes only (1 and 4 events, 0.5 and 1.5 KB); every other answer "nothing changed".
- **Taps:** server 1.1 and 1.5 s, "לא מדוד" gone: every part is timed now. "לשונית ושורות" (finding the Events tab and its
  rows, where the spreadsheet loads) is 0.8 and 0.7 s, about half to two thirds of a tap's server time; reading 0.1 to 0.5,
  writing 0.2, the lock 0.1 to 0.2. Total 2.2 and 2.6 s on the phone (log 3: 2.4 to 5.9).
- **Checks:** 0.9 to 1.7 s, server 0.0 to 0.1: the phone's floor of about 1.1 s, as in logs 1 and 3.
- **Returns:** 1.3 to 2.8 s to data (median about 2.2), the opening 3.7 s, all with the server at 0.0 to 0.1: the first request
  after the phone was idle, as before. No return was cut by a new version (the reload now waits until the app is hidden).
- **Pace:** 5 s for two minutes after a return (09:40:38 to 09:42:40), 15 s after it (08:07:34 to 08:08:34); no check right
  after a tap; the touch after a quiet while checked once ("נגיעה במסך", 09:40:26). The slowed full list cannot be judged
  here: no stretch of 10 minutes open and untouched.
- **Request counts (yesterday, "עומס על השרתים"):** the owner's server about 524 property calls (424 requests, two phones),
  the first family's about 338 (264 requests, one phone counting): about 862 of 50,000 a day, 2%.
- **Script cache stage 1: recommended no.** The threshold set on 26 November (more than about 10 families, or a family above
  about 2,000 calls a day) is far: the busiest server is at about 520. A cache would not make anything faster (stage 0: a
  cache read costs about a properties read). Look again when a family is added or a day goes above about 20%.

### Log 5, 28 November 2026 (both phones, one afternoon; one phone left open untouched for about 15 minutes)
- **The slowed full list works:** one phone checked every 30 s from 17:12 to 17:27 (untouched for over 10 minutes) and fetched
  the full list once in those 15 minutes (17:24, 499 events, 125 KB), where it used to come every 5 minutes. The tap at 17:27
  carried its own check and brought back the 5 s pace; no full list on that touch (the last one was 3 minutes old: as built).
  In ordinary use the other phone fetched it on the 5-minute beat (14:38) with checks every 15 s.
- **Checks:** 0.8 to 1.7 s, server 0.0 to 0.1. In the 30 s pace about one check in four took 2.3 to 3.5 s, server 0.0: the phone's
  radio falling asleep between checks 30 s apart (nothing to do on the server).
- **Returns and openings:** 1.4 to 2.5 s to data, server 0.0 to 0.1; no return cut by a new version.
- **Taps:** server 0.9 to 2.4 s, total 2.2 to 4.2 s. "לשונית ושורות" read 0.5 to 2.1 s and sometimes MORE than the whole server
  time (1.8 of 1.7, 1.3 of 0.9): a measuring bug. Counting the Events rows was timed as `sheet` and, inside it, finding the
  Events tab was timed as `sheet` again, so the first lookup counted twice. Fixed: a timed call inside another counts only for
  itself (`src/server/timing.ts`); the parts now add up to at most the server time. The tab lookup is still the largest part.
- **The two phones:** each one's tap reached the other within 3 to 5 s (the next 5 s check, "שינויים בלבד").
- **A full list is 125 KB** (about 500 events of 14 days). An option for later, only if the owner asks: the safety net could ask
  first whether the phone's copy matches (a short fingerprint) and download only when it does not.
  **Decision (owner, 28 Nov 2026): not built** (a few MB a day of data saved, no speed and no server time; the safety net stays a
  real full list).

### Log 6, 3 December 2026 (one phone, 20:25 to 23:43, 60 exchanges), with 9 days of request counts
Contents: 1 opening, 8 returns, 1 tap, 50 checks; no full list, no retry, no "אין חיבור"; 3 answers with changes only (1 to 3
events, 0.3 to 0.8 KB); 3 timeouts ("פג הזמן", 10 s), where logs 3 to 5 had none.
- **A row's time is the END of the exchange** (`note()` runs after the answer or the abort; `SyncLogEntry.at`): subtract its total
  to place it. So the timed-out return (23:43:25, 10.1 s) and the next return (23:43:28, 2.0 s) did not overlap.
- **Timeouts:** each sits between successes of 1.5 to 2.0 s with the server at 0.0 to 0.1 (one of them a return after
  the app was hidden a while): the phone's network or iOS waking, nothing in the code (a check has no retry; the 10 s abort is
  `callApi`'s). After a failed return "מהפתיחה עד שהנתונים הוצגו" counts from the FIRST attempt (`returnAt` is cleared only on
  success): 13.6 s = 10.1 timed out + about 1 s + 2.0 of the second return, which a new visibility/focus event started.
- **Checks:** 1.0 to 2.0 s (median about 1.2), server 0.0 to 0.1. **Returns and the opening:** 2.0 to 2.7 s, server 0.0 to 0.1.
- **The tap (22:09:48, 5 s after an opening, 1.5 h after the last exchange):** 4.8 s, server 3.0; parts 0.3 + 0.3 + 1.6 + 0.2 +
  0.4 + 0.1 = 2.9, "לשונית ושורות" 1.6 below "שרת": the nested-timing fix holds. 1.6 s is inside log 5's 0.5 to 2.1 (a cold
  instance is a guess; one tap, no trend).
- **Pace as built:** 5 s for two minutes after the return at 23:20:19, then 15 s; 15 s at 20:25 to 20:27. After some returns the
  regular timer still checks 0.3 to 2 s after the return ended (one extra request) or only 14 to 15 s later (a return does not
  restart the timer, only a touch does): about one request a return, not worth a change.
- **Request counts ("עומס על השרתים", 26 Nov to 3 Dec):** the owner's server 940 to 1,380 requests a day (both phones; one phone
  that stays on screen makes 840 to 1,230 of them), the first family's 610 to 1,160 (one phone). Yesterday (3 Dec): about 1,374 +
  769 = 2,143 property calls, 4% of 50,000 (26 Nov: 2%, a day when counting began at midday). Per family about 1,400 to 2,000 calls
  a day, so about 20 to 25 families at 75%: the low end of the earlier 20 to 35.
- **Nothing to change.** Script cache stage 1 stays "not now" (threshold about 20% a day).

### Log 7, 9 December 2026 (one phone, 12:28 to 22:43, 60 exchanges): requests stuck with a working network
Contents: 6 openings, 2 returns, 1 tap, 50 checks, 1 full list; one "אין חיבור" (13:54, refused in 0.2 s right after an
opening); 4 timeouts within 80 s (22:42 to 22:43), where the owner saw "אין חיבור" and said the network was fine.
- **The 80 s (row times are ends; start = end - total):** a tap at 22:42:06 had no answer in 20 s; the check right after
  (22:42:26, 4.5 s, server 2.8, "כתיבה 1.5") delivered its 3 operations; the next check (22:42:31) had none in 10 s; two
  checks of 1.7 and 1.5 s; the owner left and opened the app twice (22:42:49 and 22:43:14): each opening's request had no
  answer in 10 s; in between checks of 1.4 to 1.8 s; the return at 22:43:34 answered in 1.5 s ("22.0 ש׳" since the opening:
  counted from the first, failed attempt).
- **Not deploys:** the last Pages version 15:04 local; the evening's only deploy (22:36) went to the test server.
- **Where:** "רשת וגוגל" holds the phone's network AND Google's side before our code runs, so the log cannot tell which; our code
  ran 0.0 to 0.1 s in every answer around them. Log 6's "the phone's network" was stated too surely. The owner can look at the
  production script's Executions page (kept about a week) for runs at 22:42:06, 22:42:31, 22:42:49 and 22:43:14: none means
  the request never reached the script. The deploy credential (clasp) cannot read executions from here.
- **The app's words were wrong:** a timeout set the same status as a refusal, so the pill said "אין חיבור" for a request that
  went out and got no answer.
- **Decisions (owner, 9 Dec):** a second request when the first is slow (4 s for a check, 6 s with entries or the list), a log
  line for it, and "השרת לא עונה, מנסה שוב" for a request with no answer (details in `ARCHITECTURE.md`, "Sync engine"). The
  next log will show "נשלחה בקשה שנייה" on rescued requests: if the second answers in about 1.5 s while the first is stuck,
  the hang belongs to one request (a connection), not to Google as a whole; if both hang, it is wider.
- **The same night from GitHub's machines (no phone):** the test server's live test (`f04914b`, 22:03 to 22:08 UTC) had
  three pings with no answer for 90 s each, between answers that came. So Google's side does leave a request unanswered at
  times (also `9aa9ec3`'s live test, 7 Dec: 4 checks with no answer); the phone's network is not needed to explain log 7.

### Log 8, 13 December 2026 (both phones; one left open untouched about an hour, 01:31 to 02:28), with 14 days of counts
Contents, phone A (left open): 57 checks a minute apart, 2 full lists (01:43:03 and 02:13:32, 30 minutes apart, 468 events,
117.3 KB), then a touch at 02:28:18 that brought a full list. Phone B: 2 openings, 6 returns, 6 taps, about 45 checks, 1
timeout with a second request.
- **The slow pace works as built** (first time seen): after 30 minutes untouched a check every 60 s and a full list every
  30 minutes; the touch after the slowdown, with a full list due, made its check a full list. About 60 requests an hour open.
- **Log 7's question answered once:** 02:26:29 a check had no answer in 10 s, "נשלחה בקשה שנייה · אף אחת לא ענתה"; checks
  before (2.1 s) and the touch 6 s later (2.2 s) answered. Both requests hung together: not one stuck connection but something
  wider (the phone's network or Google's side); a second request cannot rescue such a moment. One case: watch the next logs.
- **"אין חיבור" at 02:30:46 (0.7 s) between a return and an opening 8 s later:** the Pages deploy of `ad662a2` was 02:29
  local; the return found the new version, the page reloaded when the app was next hidden and the check in flight was cut
  (the trap already in the skill). Not the network.
- **Times:** checks 1.1 to 2.0 s (server 0.0 to 0.1), as log 7; openings and returns 1.1 to 3.9 s (the slow ones the first
  after a long idle, server 0.0 to 0.1); taps 2.2 to 3.6 s, server 0.8 to 1.9 with "לשונית ושורות" 0.3 to 1.1 (Google loading
  the spreadsheet); the full list 2.6 to 3.7 s, server 1.1 to 1.5 ("לשונית ושורות" 0.7 to 1.3; log 7 had 0.7 in all). No
  part is our code's; the spreadsheet's load time varies on Google's side.
- **Load:** yesterday 1,316 of 50,000 (3%): ours 546 requests + 70 entries, the family 494 + 68. Requests a day for the
  busiest phone fell from 800 to 1,400 (until 9 Dec) to 400 to 900 (10 to 12 Dec), with the same use: less time on screen,
  not a code change (9e6d99d adds requests, never removes them). On 10 Dec "רישומים שנשלחו לשרת" was 2 to 2.5 times the
  entries on both servers (other days 1.4): entries are counted on every request that carries them, so retries and second
  requests count again (safe by client id); a day of hangs, the day after log 7.
- **Proposals (none urgent):** (a) a check cut by the update reload is written "אין חיבור" in the log: write it as
  "הופסק לטעינת גרסה חדשה" (log clarity only). (b) An experiment: `<link rel="preconnect">` to the host Google redirects to
  (each request is a POST to one host and a GET to another), so a cold opening or return could open the second connection
  in parallel; measured only by comparing openings in the next logs. (c) Nothing for the quota or the pace.
- **Owner's decisions (13 Dec):** (a) yes, worded "נקטעה: גרסה חדשה של האפליקציה נטענה · הסנכרון חזר מיד"; (b) yes, as an
  experiment: compare openings and returns (especially the first after a long pause: 2.5 to 3.9 s in this log) in the next logs.

### Proposal: the script cache for the per-request read (examined 26 November 2026, at the owner's request; not built)
Raised by the families session; the owner asked for an orderly proposal (gain, speed, risks) before anything is built.
- **Facts (Google's pages, read 26 November 2026):** `CacheService.getScriptCache()` is common to all users of one script (so
  each family's server keeps its own; isolation unchanged); values up to 100 KB a key, keys up to 250 characters, at most
  1,000 items; expiry up to 6 hours (default 10 minutes), "only a suggestion: cached data may be removed before this time";
  "you must be prepared to get back null from all reads"; no quota and no rate limit listed (all quotas "subject to change");
  not stated: whether the cache survives a new version, whether a put is seen at once by other executions, whether `putAll`
  is atomic.
- **What would move:** only what a check needs before the lock: `API_KEY` (and `ADMIN_KEY` on family servers), `REV` and
  `JOURNAL` (under 8 KB). Everything decided under the lock keeps reading the properties fresh (as today), so writes are exactly
  as safe as today. The settings copy stays a property (read only for a full list).
- **Gain:** checks are about 90% of the requests (log 3: 54 of 60) and would cost no properties call while the cache is warm;
  a tap would cost 2 calls instead of 3. A family would go from about 900 to 1,700 properties calls a day to about 150 to 300:
  roughly 5 to 7 times more families before the 75% line on that quota (the next limit, unknown, would then decide).
  Speed: not a speed change; a cache read may be some tens of milliseconds faster or slower than a properties read (CI:
  properties 6 to 60 ms; the phone's trip is about 1.1 s). To be measured first.
- **Design and risks:**
  - A miss (expired, evicted, after `setup` or `rotateKey`) falls back to the properties, which is today's cost. Any error from
    the cache is caught: a request never fails because of it.
  - Stale revision (the cache behind the properties) would mean "nothing new" while there is news, never lost or wrong data.
    A write removes the cached revision before writing the properties and puts the new one after, so a failed put leaves no
    entry (readers then use the properties). The only other way is a reader that read the properties just before a write and
    stores them just after it (a window of milliseconds): such reader refills are kept only 60 s, so the delay is at most 60 s,
    and the phone's full list every 5 minutes bounds it anyway.
  - Keys are cached under a format prefix (`c1:`), so a new version never reads values written in an older format (whether the
    cache survives a deploy is not stated).
  - `rotateKey` and `setup` clear the cached keys (a rotated key must stop working at once).
  - 100 KB and 1,000 items: far away (4 small values).
- **Stages:** (0) measure only: the live test times a cache read and write next to a properties read on the real test server
  (one deploy, no behaviour change); (1) build: `gas.ts` only, with a fake cache that can evict and fail in the Google runtime
  tests (a check costs 0 properties calls when warm and 1 after eviction; a stale entry cannot outlive 60 s; a failed put leaves
  no entry; a rotated key is refused at once; writes still read under the lock), the live test, then the sync log and the
  phones' request counts to confirm; the families session's estimate formula changes with it. No API change; the same bundle
  reaches every family server.
- **Recommendation:** stage 0 now (cheap); stage 1 when the first days of real request counts show the need (more than about 10
  families planned, or a family above about 2,000 calls a day).
- **Decision (owner, 26 November 2026):** as recommended: stage 0 built; stage 1 to be recommended again after the next sync log
  and the first request counts. Stage 0: the server answers `cacheProbe` (server key only; `gas.ts`, not part of the API in
  `protocol.ts`, unused by the app) by timing one properties read, a cache read that misses, a write of three values shaped like
  a check's (key, revision, an 8 KB journal), two reads that hit, and their removal; the live test calls it four times and the
  `TIMING` table shows `propsRead`, `cacheMiss`, `cachePut`, `cacheHit`, `cacheRemove`. The cache needs no permission beyond
  today's (Google's reference lists none, as for properties and the lock); a failure is answered, never thrown, and the live test
  only prints it.
- **First stage-0 numbers (26 November 2026, commit b06082a, the real test server, 8 probes from the `dev` and `main` runs):**
  a properties read 8 to 103 ms (about 40 typical); a cache read that hits 5 to 65 ms (about 35); one that misses 7 to 71 ms;
  writing the three values 42 to 148 ms; removing them 19 to 76 ms. So a cache read costs about what a properties read costs:
  no change in speed for a check either way; a write would add about 0.1 s (the cache put) to a tap's server time. The cache
  worked on the first call, with today's permissions. More runs (every deploy) will widen the sample.
