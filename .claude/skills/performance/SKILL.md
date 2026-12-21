---
name: performance
description: BabyLog sync speed, server cost and measurement - the sync engine (queue, polling pace, beacon, delta/journal), the Apps Script request path (properties, lock, sheet reads), the daily Google quota, the sync log and the live test TIMING table, the script cache proposal. Load when the owner pastes a sync log, reports slowness, asks about load or capacity, or before touching engine.ts, api.ts, journal.ts or the request path of gas.ts / core.ts.
---

# Performance

The history and every measurement live in `docs/REFACTOR_PLAN.md` (section 7: the live test's numbers per phase; section 8: one
dated section per sync log the owner pasted). Read the newest parts of both before proposing anything. The design as built:
"Sync engine" in `docs/ARCHITECTURE.md`.

## Owns
- `src/app/engine.ts`
- `src/app/api.ts`
- `src/app/synclog.ts`
- `src/app/update.ts`
- `src/app/screens/SyncLog.tsx`
- `src/server/journal.ts`
- `src/server/gas.ts`
- `src/server/core.ts`
- `scripts/live-test.ts`
- `scripts/mock-server.ts`
- `tests/synclog.test.ts`
- `tests/engine.test.ts`
- `e2e/pace.spec.ts`
- `e2e/update.spec.ts`
- `docs/REFACTOR_PLAN.md`

Shared: `src/server/core.ts` and `src/server/gas.ts` with families (admin key, `--family`, `usageTotals`); in `src/server/core.ts`
this skill means the `sync` / `list` paths. `src/app/screens/SyncLog.tsx` with features (wording). `SyncMark` in `src/app/App.tsx`,
`src/app/main.tsx` (the update reload) and `countRequest` in `src/app/state.ts` are features files changed with their consent.
`src/shared/quota.ts` belongs to families; its estimate formula comes from here (tell families when the request path changes it).

## Rules that must not break
- One exchange at a time (`Engine.sync`); a request made meanwhile is remembered and runs right after, never dropped. The one
  exception: the regular timer check when the exchange it waited for has just succeeded.
- Every operation has a client id, so a retry or a beacon is always safe; a first attempt travels with `fresh: true`.
- An `awake` that closes a sleep writes no row of its own id (the sleep keeps its id): it carries `sleepId`, and a copy
  whose named sleep is closed is a duplicate (owner bug, 14 Dec). A new action that changes an existing row needs the same:
  something in the request the server can find again after the row was edited.
- An exchange older than 30 s is dead (iOS freezes requests while asleep); its late answer is ignored by a sequence token.
- (owner, 9 Dec) A `sync` with no answer after 4 s (6 s with entries or the full list) goes out ONCE more inside the same
  exchange (`callWithSecond`, `SECOND_AFTER_MS`); first answer wins, both end at the first one's limit; a refusal at once
  gets no second; none while the app is hidden (`canSend`); both count as requests; still one exchange, with at most
  two requests in flight. Only `exchange` uses it (legacy, `list`, `ask` unchanged).
- Nothing is sent while the app is hidden, except the operations handed to `navigator.sendBeacon` on leaving.
- A new app version never reloads the page while it is on screen (it aborted the return's check: about 2 s an opening).
- Server: all script properties read with ONE call per request (`P()`); taking the lock drops that snapshot, so `REV` and the
  settings version are read fresh under the lock; writes stay exactly as safe as that.
- (F29) A caregiver's key is looked up (hash, `PEOPLE` from the same snapshot) only after the family and admin keys fail:
  the parents' requests cost nothing more (`tests/gas.test.ts` counts it). `join` needs no key: a wrong code is refused
  from the snapshot, the lock is taken only for a right one (`tests/people.test.ts` counts it).
- (F29 stage 2) A parent's or caregiver's `sync` answer carries `sitters` (babysitters with access now), the "nothing new"
  answer too: it parses `PEOPLE` from the same snapshot, no extra properties call; the engine keeps it on every answer (a
  link made or revoked moves no `REV`). A babysitter's answers go through `sitterView` (48 h, duplicates included).
- `REV` moves only on a real write; the journal (`JOURNAL`) stays under 8 KB; anything the journal cannot vouch for gets the full list.
- One Events tab lookup and row count per request (`sheet` in the timing).
- API changes (`src/shared/protocol.ts`) and anything that could slow the owner's own app are told to the owner before shipping.
- Every family server runs the same bundle: a server change reaches all of them; say so in the report.

## The numbers to compare with (update when a new log or table changes them)
- CI live test (no mobile network): a check with nothing new about 0.6 to 0.8 s total, server 25 to 120 ms (one properties
  call); after a foreign write with changes only, the same; with the full list 1.0 to 1.4 s (server 0.3 to 0.7).
- The owner's phone (log 3, 26 Nov): checks 1.0 to 1.8 s (server 0.0 to 0.1): the phone's network floor is about 1.1 s; the first
  request after the phone was idle 0.5 to 1.5 s slower; openings with news 2.3 to 2.5 s (log 2), without news 1.3 to 2.8 s.
- Log 7 (9 Dec): checks 1.1 to 2.0 s (server 0.0 to 0.1), openings 1.9 to 2.1 s, the full list 3.1 s (510 events, 129.6 KB,
  server 0.7); 4 requests stuck within 80 s between answers of 1.5 s (the reason for the second request).
- Log 8 (13 Dec): an hour open untouched made 57 checks + 2 full lists (as designed); full list 2.6 to 3.7 s (468 events,
  117 KB, server 1.1 to 1.5, mostly the spreadsheet's load); taps 2.2 to 3.6 s; 3% of the quota on 12 Dec.
- A tap: phone log 4: 2.2 to 2.6 s total, server 1.1 to 1.5 s, "לשונית ושורות" 0.7 to 0.8 of it (log 3: 2.4 to 5.9 s, untimed parts);
  CI after the fix: server 0.8 to 1.3 s, `sheet` (Events tab lookup + row count, where the spreadsheet loads) 0.24 to 0.83 s.
- Daily quota shared by every server (one Google account): 50,000 properties calls; 3 Dec (log 6): owner about 1,374, first
  family about 769 (4% together; a phone left on screen makes about 1,000 requests a day). Estimate per server = requests + 2 x
  operations (`src/shared/quota.ts`). Capacity: about 20 to 25 families at 75% at today's use (about 10 if heavy users).
- An hour open untouched: about 118 requests, 3 or 4 of them full lists (pace: 5 s for 2 minutes after a use, then 15 s, 30 s after
  10 minutes, 60 s after 30; full list 5 / 15 / 30 minutes).
- Script cache stage 0 (`cacheProbe` rows in TIMING): a properties read 8 to 103 ms (about 40), a cache read that hits 5 to 65 ms
  (about 35), a miss 7 to 71, writing three values 42 to 148: no speed change for a check; a write would add about 0.1 s.
- A request that carries entries costs 3 properties calls in all (read, read under the lock, one write of `REV` + journal),
  however many entries; the usage beacon is one request (counted in `sync.requests`).

## Owner decisions in force
- (F17, 7 Dec) A list the parents grow (the visit questions) never goes into the settings: their copy in the properties is
  capped at `SETTINGS_CACHE_MAX` (4000 letters) and past it every request reads the Settings tab (0.5 to 2 s). Such data
  gets its own tab and actions read only by the screen that shows it (`visitList`), with no cost on `sync` / `list`.
- Script cache: stage 0 (measure only, `cacheProbe`) built. Stage 1 recommended NO after log 4 (27 Nov: 2% of the quota, the
  busiest server about 520 calls a day); owner: not now, in `docs/BACKLOG.md` to look at again. Look again when a family is added or a day goes above about
  20% ("עומס על השרתים (אתמול)"). Stage 1 = `src/server/gas.ts` only (design and risks in `docs/REFACTOR_PLAN.md` section 8,
  "Proposal: the script cache"), with a fake cache that can evict and fail.
- Pace (owner chose the full option): 5 s for 2 min after open / return / tap, 15 s, 30 s after 10 min untouched, 60 s after 30;
  a touch checks at once when the last check is older than 15 s and brings back 15 s.
- Sync mark (owner): "מתעדכן… · עודכן לאחרונה HH:MM" when the last update is over a minute old; "עדכני לשעה HH:MM" (no dot) while
  the pace is slower than 15 s, and (feedback #19, 8 Dec) "מתעדכן…" with the dot while one of those slow checks runs (engine
  `slowCheck`: emitted only at the slow pace, so the usual 5 s checks add no re-render); one line at 360 x 560, muted colour at
  night; a floating pill since #19 (features owns its look).
- Full list (owner, 27 Nov): every 5 minutes, 15 after 10 minutes untouched, 30 after 30 (`fullRefreshDelay`); a touch after
  such a slowdown, when one is due by the usual 5 minutes, makes the touch's check a full list; never in normal use (no
  "מתעדכן…" for it). Keep it with the checks' pace if either changes.
- (owner, 13 Dec, log 8) A request cut by the reload into a new version is logged as such (`engine.reloading()`, result
  `reload`). Experiment: a `preconnect` to Google's redirect host at each opening and return (`warmConnections`); judge it by
  the openings and returns in the next logs against log 8, and remove it if nothing changed.
- Options kept for later, only if the owner asks: a read copy outside Google. (The second request was built, 9 Dec.)
- Pill words (owner, 9 Dec): "השרת לא עונה, מנסה שוב" when the last failure was a timeout (`noAnswer`), "אין חיבור" only when the
  network refused at once; both keep status 'offline' (the toasts' "ממתין לסנכרון" goes by it).
- No fingerprint check before the full list (owner, 28 Nov): it would save only a few MB a day of mobile data, no speed and no
  server time, and a fingerprint kept by the write path would stop being a real safety net. Look again only if data use is a problem.
- Docs-only changes go to `dev` without `ship.sh`: every push to `main` is a new app version that the phones reload into.
- The owner wants the final report of each piece of work in Hebrew under the heading "סיכום", apart from progress notes.

## Reading a sync log the owner pasted
Hand it to the `perf-analyst` agent with the newest section 8 of `docs/REFACTOR_PLAN.md` as the baseline; check its numbers
against the log yourself before writing a new dated section 8 entry (what it shows, where the time went, comparison, proposals,
then the owner's decisions).
Log 4 (27 Nov) showed the timing complete; log 5 (28 Nov) showed the slowed full list working (one in 15 minutes untouched,
none on a touch when not due) and found the nested-timing bug. Log 6 (3 Dec) confirmed the tap's parts add up. The next log should show,
if an app is left open for over 30 minutes, checks a minute apart and a full list every 30; and on a stuck request
"נשלחה בקשה שנייה" with which one answered (log 7's question: one stuck connection, or Google as a whole).

## Learned (add one line per new trap: what happened -> the rule)
- A log row's time is when the exchange ENDED (two returns 3 s apart looked overlapping) -> subtract its total to place it; after a
  failed return "מהפתיחה עד שהנתונים הוצגו" counts from the first attempt.
- (log 7, corrected) A timeout between successes with the server at 0.0 is NOT provably the phone's network: "רשת וגוגל" also
  holds Google's side before our code runs (log 6 said "the phone" too surely) -> say "not our code", and point to the
  script's Executions page (kept about a week; the deploy credential cannot read it) to tell which. The same night the CI live test
  got no answer to three pings for 90 s each (no phone): Google's side does hang requests at times.
- (reviewer, log 7) A mock stall of "the next sync" can be taken by the 5 s regular check instead of the tap under test -> stall
  the request the test is about (`__control?stallOps=N`: only syncs with entries; `stall=N`: any sync).
- (log 8) One timeout had both requests hang together and the next touch answered in 2.2 s -> a second request rescues a
  stuck connection, not a wider hang; count such cases across logs before proposing more.
- (log 8, reviewer) A flag set just before the reload ("unloading") silenced every later failure note had the reload not
  come -> tie such a mark to the one exchange it describes (`reloadCut` = its seq); test the case where the action never happens.
- (log 8) A line the live test printed early was missing from the report (the reports keep a log's last 80 lines,
  `scripts/sanitize.mjs`) -> print what must be read in the report near the end of the live test.
- (log 8) A browser test that reloads the page itself can cut a request too (slow mock): it saw an "offline" row of its own
  -> compare only the log rows added after the step under test.
- A new `SyncLogEntry` result: also `SyncLog.tsx` (any result but 'ok' is highlighted; 'reload' is too, not changed: the
  look needs the owner).
- (log 8) "רישומים שנשלחו לשרת" counts entries on every request that carries them (retries, second requests) -> a day where
  it is twice the entries is re-sends, not more use.
- (log 7) A timeout showed "אין חיבור" to an owner with a working network -> the pill tells a timeout from a refusal.
- Unit tests of the second request run on real timers with short limits (`callWithSecond(..., timeoutMs, secondAfterMs)`,
  `EngineOptions.secondAfterMs`); the engine's injected `setTimer` is not used for it, so tests that count `timers` are unchanged.
- "לשונית ושורות" read more than the whole server time: a timed call (counting the rows) contained another of the same kind
  (finding the tab) -> nested timings count once (`makeTimer` in `src/server/timing.ts`); a part above "שרת" is a measuring bug.
- A request made from a render (`doseCount` in `withOlderDoses`) deleted its key and re-rendered on a refusal: 450 requests in
  1.5 s against a server a version behind -> remember a failure (with a retry time) and re-render only on success; test the
  refusal (`__control?refuse=<action>` on the mock) and count `/__calls`.
- A return logged "אין חיבור" followed within 2 s by "פתיחה" was the page reloading for a new version, not the network -> check
  the `report: pages` times on `ci-status` before blaming the network.
- A server time far above its timed parts was untimed sheet calls (the spreadsheet loads on the first one) -> time every Google
  call; the log shows the rest as "לא מדוד".
- A check gives up after 10 s, a request with entries after 20 s -> a mock delay of 10 s or more makes checks end "no connection".
- `page.clock.runFor` in one big jump fired a real request's own time limit -> advance in 1 s steps with a short real wait.
- (9 Dec) A 15 s `runFor` passes no real time: a request started inside it got no answer, went out a second time at 4 s and
  one full list counted as two -> step the page clock under 4 s (`SECOND_AFTER_MS.check`) with the real answer in between.
- Pausing the page clock before a reload left the sync mark unrendered in the test -> stop the server answering instead.
- The touch check's 0.4 s delay equals the coalescing window -> it also checks that no exchange started since the touch.
- A no-change check is not stored (they come every few seconds) -> its time is stored on leaving, or "עודכן לאחרונה" lies.
- Run the browser suite also with `MOCK_DELAY=250`: timing bugs only show against a slow server.
- A test that slows every request can let a regular check time out first; slow only the requests with entries (`opsDelay` on the mock).
- A test that moves the clock must stop the server answering meanwhile, or a check in between makes the data fresh.
- The mock server must end open connections when it closes (a browser's spare connection held a test 29 s).
- A new branch in `touched()` passed every test with the tap guard (`syncStartedAt >= at`) removed -> every branch of the touch's
  check needs a tap-after-touch test that reaches it (one request a tap).
- What the intervals in `start()` decide was untested (reverting the slowdown kept every test green) -> put it in an engine
  method the tests call (`fullLook`), and simulate the interval's 30 s looks: one big step counts as a late look (a return).
- A clock jump in a browser test counts as a frozen-timer return (`late` in `start()`) and resets the full-list clock -> test the
  full list's timing in the engine tests (`fullDue`), not by jumping the page clock.
- Right after a deploy Google can answer from the previous version: the live test waits for three answers from this build.
- (F17 step 2, reviewer) A screen's date picker called `ensureRange` for any past date, the held 14 days included, and
  dropped a failed fetch silently -> a screen that fetches older days sets a `min`, asks only for days below what it already
  fetched, and acts on `ensureRange`'s answer (false when offline or refused).
- (F17 step 2, CI only) The install's second sync (its answer carries the list) landed while the older days' `list` was in
  flight on a slow runner: the `epoch` check dropped the answer and the screen said "not loaded" (in every screen that fetches
  older days the days were simply missing) -> `ensureRange` asks again, up to 3 times, when only overtaken (`fetchRange`
  returns 'ok' / 'failed' / 'overtaken'); `refresh(range)` alone still gives up (`tests/engine.test.ts`).

- (14 Dec, owner's screenshots) Two wake-ups from one phone: a copy of `awake` (second request or retry) reached the server
  after "היה לפני" had moved the wake-up, and "same end minute" was its only duplicate check -> "safe by its id" holds only
  where the id is stored; test a copy that arrives AFTER a later edit (`tests/server.test.ts`, `e2e/home.spec.ts`).
- (F33, review) A request the phone starts by itself (the widget's lines) asked again at every 10-minute check against
  a server a version behind (`unknown_action`), and once on every phone with nothing to say -> such a request sends
  nothing when there is nothing to say, and after a refusal waits an hour (`widgetTick`).

## Verify
Engine tests in `tests/engine.test.ts`; the built bundle in the fake Google runtime (`tests/gas.test.ts`, `tests/gas-fake.ts`):
count calls, not only results; browser tests count requests per tap / per open (`/__calls` on the mock). After shipping, the
`TIMING` table in the `main` server report.

Last reviewed: 21 December 2026 (F33: the `widget` action, no lock, no revision; the phone's back-off). Before: 14 December 2026 (a late copy of `awake` after a move: `sleepId`). Before: 13 December 2026 (F29 stage 2: `sitters` on sync answers; log 8: the slow pace seen working; a second request that hung with the first; and F29: caregiver keys after the family key, `join` without the lock). Before: 9 December 2026 (log 7: the second request, `noAnswer`). Before: 8 December 2026 (#19: `slowCheck`).
