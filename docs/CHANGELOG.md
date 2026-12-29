# Change log

Everything that changed since the first build, in order, with the reason. Product decisions by the owner are marked **(owner)**.
No names, addresses or secrets in this file (the repository is public).

## Night 1: the whole MVP (Saturday)
- Stages 0-8 built and tested: shared logic (Israel time rules, feed merging, sleep state, daily summary, Siri sentences), the server API
  (`src/server/core.ts`) over a `Store` interface with a Google-Sheet implementation, the Apps Script wrapper, the Preact app (home, history,
  edit, add-after-the-fact, summary, settings, first-run install, night mode, offline queue), Siri shortcut generator and Mac signing script,
  Hebrew install guide, privacy guard, CI pipeline (tests, privacy check, e2e, server deploy via clasp, Pages publish, sanitized reports on
  the `ci-status` branch because the build sandbox cannot read Actions logs).
- Found and fixed while building: clasp needs the credential FILE path (`-A file`), not a folder; restore-after-delete needed in-memory
  tombstones in the engine; settings form fields were overwritten by a late sync and first-run setup did not hand the real settings to the engine
  (both found only because the e2e suite was also run against a slow server; CI now does that on every push).
- Privacy decisions **(owner)**: public repository; no names anywhere in code, docs, commits or logs; the only visible item is the account name
  in the site address; a word list kept as a repository secret is checked against the tree, the build output and the git history.

## Sunday: first contact with real Google and real phones
- Apps Script editor showed "No function": entry points were attached to `globalThis`. Now emitted as top-level function declarations (test guards it).
- Setup codes contained the editor-only `/dev` address, which cannot work from a phone. The deploy now embeds the deployment's `/exec` address
  in the bundle; the app and the signing script refuse `/dev` addresses and accept an `/exec` override. `rotateKey` produces a corrected code.
- First real test against Google passed (`LIVE TEST PASSED`, 14 checks) after the owner ran `setup` once in each script.
- Layout on iPhone: home content could be dragged out of place and stay stuck (iOS elastic overscroll). Home is now a fixed screen; each tab has
  its own scroll container; the recent list (last 10 events) scrolls inside its own box; `#app` is `position: fixed` (no vh/dvh); content starts
  22px lower on every screen (iOS fades content under the status bar). Tests drag with raw touch events and were checked against the old layout.
- Real bug found through a flaky CI check: `KindButton` was defined inside `Home`, so every re-render rebuilt all buttons and a tap straddling a
  re-render could be lost. Now a plain function; a test marks the DOM nodes and fails on the old code.
- Auto-update **(owner request)**: entries made on the other phone did not appear until the owner logged something. Server data revision
  (`REV`, `poll` action, API 0.2.0); the open app polls every 10 s and downloads the list only when the revision changed; full refresh every 60 s;
  immediate refresh on resume/focus/pageshow/online; silent while hidden; a stuck request no longer blocks later ones; a refresh requested while
  another runs is remembered (CI caught that gap).
- Add-after-the-fact form **(owner)**: the "now" quick button was replaced by "10 minutes ago"; the chosen "X minutes ago" button stays lit until
  the time or date is changed by hand; the date is written in Hebrew and a tap opens the phone's own date picker (a custom calendar was built and
  then removed at the owner's request); wording "פיפי" / "קקי" / "פיפי + קקי" instead of "רטוב" / "צואה" (`KIND_LABEL`, one source).
- Siri via the Mac signing script: built and tested in simulation, not used for now **(owner)**.
- Commit identity: new commits are authored as `Claude <noreply@anthropic.com>` (a session hook flags other committer emails as Unverified).
  The first ten commits still carry a generic identity; re-authoring them needs a force-push that has not been approved.

## Monday: backlog
- `docs/BACKLOG.md` added: a fixes track (owner feedback, always first) and a features track, proposed from a scan of similar apps and
  parents' reviews; the owner picks the order. Items already covered by the app and things iPhone web apps cannot do are listed separately.
- Bug **(owner report)**: a sleep added after the fact did not flip the home button to "התעורר". The form opened with "עדיין ישן" off and
  the wake time set to the moment the form was opened, so the sleep was saved as already over. Now a new sleep starts as "still asleep";
  only when a sleep is already open (the added one must be over) does the form ask for the wake time. Two browser tests, both proven to
  fail without the fix. Owner decisions: no nursing duration for now; keep the app uncluttered; next look at F4 (red night theme) and
  F8 (trends and pattern insights, research and a proposal first).
- F4 **(owner pick)**: optional dim red night colour, chosen per phone in Settings ("צבע מצב לילה": ענבר / אדום עמום); amber stays the
  default and night mode itself (auto / always / never) is unchanged. Colour emoji are tinted red with a CSS filter on their own spans
  (`.ico`, `.hi`, `.ti`, `.emo`), otherwise they were the brightest things on a dark screen. The test checks every visible colour is
  red-dominant and dim; it fails without the red palette. Found on the way: on opening at night the app first paints in day colours and
  the buttons fade to dark (a short white flash); logged as a fix in `BACKLOG.md`.
- Fix: no flash of day colours when the app opens at night. A small inline script in `index.html` sets the theme and night colour from the
  stored preferences before the first paint; the rule lives in `src/app/theme.ts` and a unit test runs the inline script for every hour,
  mode and system setting to keep the two identical. Browser test: with the app code blocked, the page is already black at 23:00.
- F8 decisions **(owner)**: inside "סיכום", a switch between the current "סיכום" and a new "תובנות" view (usage will decide what stays);
  timeline right to left from 06:00 to 06:00; no comparison with official diaper numbers; build all three insights (feed gaps day/night,
  poop after a feed, longest night stretch) plus an indication of how many stretches of 3 hours or more there are.
- F8 part 1: the summary tab has a switch "סיכום" / "תובנות" (remembered per phone; "סיכום" stays the default). "תובנות" shows up to four
  cards from the last 7 full days: usual gap between feeds by day and by night; poop after a feed (usual delay); diaper change after a feed;
  the longest night stretch, when it usually starts, how many stretches of 3 hours or more a night has, and last night's long stretches.
  Medians and the middle half, never means; each card appears only with enough data; "after a feed" cards appear only when clearly more
  often than chance. Ranges are written in words ("בין 2:00 ל-2:35"): a dash between numbers reads backwards in right-to-left text.
  Calculations in `src/shared/insights.ts` (16 unit tests, one proven to fail when the chance check is removed); two browser tests.
- F8 part 2: under the cards, a timeline with one row per day from 06:00 to 06:00 (today on top, running until now; time runs right to
  left like the text; sleep blocks, feed ticks, pee and poop dots) and four small daily count cards for the same 7 full days (feeds, pee
  including "both", poop including "both", hours of sleep), oldest day on the right. Pure CSS, no chart library. Unit tests for the rows,
  a browser test that measures a sleep's position from the right edge and the bar order.
- CI fix: two pipeline reports were lost (a `dev` server report each time `dev` and `main` finished together). Both runs write the same
  `reports/<job>.json`, the retry's rebase conflicted, was aborted and gave up. `scripts/status-branch.sh publish` now restarts from the
  newest branch and puts its own files on top; every run keeps its own commit, the latest report wins. Test with two clones racing
  (`tests/status-branch.test.ts`), failing on the old script.
- Timeline **(owner request)**: pee and poop dots were hard to tell apart. Pee is now a yellow ring, poop a brown filled dot (own colours
  per theme, `--pee` / `--poop`; the shapes keep them apart in the red theme); "פיפי + קקי" is drawn as poop (legend says so). Browser test
  checks shape, colour difference and the "both" mapping; it failed on the old dots.
- Research only **(owner request)**: how other apps handle more than one medicine; summary and recommendation in `BACKLOG.md` (F7).
- Timeline **(owner request)**: "פיפי + קקי" now has its own mark, the pee ring with the poop dot inside (instead of a plain poop dot).
- F7 spec **(owner)** recorded in `BACKLOG.md`; feedback given before any development.
- F7 spec agreed **(owner)**: see `BACKLOG.md` "F7 agreed spec" (four stages).
- F7 stage 1: Settings > "תרופות" > "ניהול תרופות" lists vitamin D (built in, always active) and the other medicines; add / edit
  (name, dose, once a day / X times a day / every X hours / as needed, optional minimum gap and daily maximum, optional course of X doses
  or X days), archive, restore, delete only before any dose. Fixed line "המינונים והמרווחים לפי הנחיית הרופא או העלון." Hours accept
  "4.5" and "4,5". Server API 0.3.0: "Medicines" sheet tab, per-medicine saves, dose events of type `medicine`. Home does not change yet.
  Tests: server rules, the Apps Script bundle (sheet rows, guide refresh), old saved settings, three browser tests.
- Test tooling: the mock server dropped nothing that arrived before a reset, so under `MOCK_DELAY` a save still on its way landed in the
  next test (seen as a flaky medicines test). Requests from before a reset are now discarded.
- Live test (real Google test server): also saves a medicine, logs a dose, checks that removal is refused while the dose exists, and
  cleans both up (exercises the real "Medicines" sheet calls).
- Recent list and History **(owner screenshot)**: "💧💩" wrapped onto two lines in the 24px icon column and made its row taller, and a
  single icon looked off-centre. The icon column is now 40px, icons stay on one line and are centred (`.ri`, `.hi`); the label keeps the
  rest. Browser test measures row heights and centring in both lists (failed with a 17px taller row before).
- Settings **(owner)**: four sections, each a card with its own icon and title: 👤 אני והמשפחה (who am I, names), 💊 תרופות,
  🌙 תצוגה והתנהגות (night mode, night colour, merge window with its own save), 🛠️ מתקדם (sync, sheet link, disconnect, version).
  The medicine form has "חזרה להגדרות"; tapping the current tab again starts its screen over (Settings from anywhere inside it).
  Tests for the sections and both ways back (the tab test fails without the re-tap behaviour).
- Medicines, owner changes **(owner)**: vitamin D is now a medicine like the others (reserved id `vitamin_d`, its doses keep type
  `vitamin_d`): present by default, editable (dose, icon, course), always once a day, can be archived, never deleted. Every medicine has
  an icon (cheerful palette with 🧸, plus standard 💊🧴🥄🩹🌡️; a new one gets an icon no active medicine uses). A dose is an amount
  plus a unit from a wheel (`<select>`: מ״ל, מ״ג, מק״ג, טיפות, יחב״ל, כדור, כמוסה, פתילה, שקית, כפית, מנה, לחיצה). A course can
  also run until a date (the last day counts). When a course is over, its row says so and offers "הארכה" (edit) or archive. Sheet:
  new columns icon, dose_unit, course_until appended at the end (rows from the first version still read). Tests: unit tests for course
  progress, icons, vitamin D defaults; server and sheet tests; five browser tests.
- F7 stage 2 **(owner spec)**: Home follows the active medicines. None: no medicine button and no medicine tile (two tiles; the
  other buttons take the space). One: its own icon and name, one tap logs it (undo toast; vitamin D as before). Several: their icons
  side by side above "תרופות" (more than three: 🧸); a tap opens the medicines window: a big row per active medicine (icon, name,
  dose, given today when and by whom, next allowed time, course progress); a tap logs a dose and the window stays open; "סיום" and a
  tap outside close it; "ביטול הסימונים" takes back everything marked in it; opening it refreshes from the server first. The tile
  shows what is missing today ("חסר: ...", warning colour), else the next allowed time, else "הכל ניתן". Medicine doses show the
  medicine's name and icon in the lists; the History filter is "ויטמין D ותרופות"; editing a dose keeps its medicine. Names, doses
  and parts of status lines are isolated (`<bdi>`) so right-to-left text cannot reorder them. Tests: unit tests for today's status;
  nine browser tests incl. refresh on open (fails without it) and layout at 852/700/560.
- Wording **(owner)**: no "קורס" (not used in Hebrew); "משך מתן התרופה" instead.
- Renaming a medicine or changing its icon already shows in everything logged before (a dose stores only the medicine's id; labels
  are looked up when shown); a browser test pins it **(owner question)**.
- Recent list **(owner report)**: a sleep is now two rows, "נרדם" at its start and "התעורר" at its end (an open sleep only
  "נרדם"); History keeps one "שינה" row. Rows in the same minute show the one entered last first. Tapping either opens the sleep.
- Feed or diaper while marked asleep **(owner question, our call)**: nothing changes by itself (night feeds and changes often happen in
  sleep, and an automatic wake would cut the sleep stretches); the confirmation adds "עדיין מסומן שישן" and an "התעורר" button.
  Toasts can carry a second button for this. Tests fail on the old code.
- F7 stage 3 **(owner spec)**: warnings before a dose, from the parents' own settings only (`doseWarnings`): once a day already
  given, X times a day reached, the as-needed daily maximum reached, too early for the gap / every X hours, the medicine's period is
  over. The window shows them as a highlighted line on the row; tapping such a row (or the single medicine button, vitamin D included)
  opens a confirmation ("לרשום בכל זאת" / "ביטול") with the last dose's time and who gave it. Never blocks. Warnings carry no names
  (a name inside a sentence reorders right-to-left text); the last dose is a separate, isolated line. Unit tests for every warning;
  browser tests for the window, the single button and vitamin D (cancel logs nothing, confirm logs).
- History **(owner screenshot)**: a sleep's range ("17:30–18:23") wrapped onto two lines in the 92px time column and stretched the
  row. The time column is 112px, one line, centred (checked at 375px wide). Browser test: the range is one line, centred, and the
  sleep row is as tall as a feed row (failed before).
- Vitamin D **(owner)**: an ordinary medicine in every way, its schedule too; "once a day" is only how it starts (the default made
  with a new account). The server's "already given today" hint shows only while vitamin D is once a day. Test: twice a day, the second
  dose needs no confirmation, the third asks.
- F7 stage 4 **(owner spec)**: the add-after-the-fact / edit form offers every active medicine as its own chip (vitamin D included;
  an archived medicine stays choosable for its own entries; no warnings for something that already happened); a dose can be moved
  between medicines. The daily summary has a row per medicine that is active or was given on one of the two days: once a day shows
  "ניתן" / "לא ניתן", other schedules the number of doses. Browser tests for both.
- Backlog **(owner idea)**: F14, other families with their own sheet in their own Google account (possible later).
- CI incident: on `main` the live test's request to the Google test server got no answer (header timeout), so the production server
  was not deployed although the same commit had passed on `dev` and the site was published (pages only wait for the tests). The live
  test now gives each request 90 s and sends it again up to three times on a timeout or lost connection (safe: writes carry ids and
  are recorded once). The following commit redeployed the production server.
- Recent list **(owner screenshot)**: the time moved with the length of the parent's name (the name column sized to its text). The
  time (48px) and the name (76px, cut with "…") have fixed columns now; checked at 375 and 393 px. Browser test: the time is at the
  same place in rows with a one-letter name and a long one (failed before).
- Night status bar **(owner screenshot: gold bar at night)**: iOS 26 ignores `theme-color` and tints the status bar from the page (the
  background of a full-screen fixed element, or a coloured element at the top); our `#app` had no background and the "מסנכרן" banner
  was a bright warning-coloured strip at the top after every tap. `#app` now has the page background (black at night) and at night
  banners are dark with coloured text and a thin line. Cannot be reproduced in Chromium: the test checks the colours that iOS samples.
- Medicine tile and window **(owner)**: a medicine given several times a day shows how many of how many ("1 מתוך 2"; every X hours
  counts 24/X a day); once a day keeps "ניתן היום" / "עדיין לא"; as needed shows how many today. The window says
  "היום 1 מתוך 2 · אחרון 08:10" for those. Unit tests for the wording; browser checks on the tile (vitamin D twice a day) and the
  window (every 8 hours).
- Lesson: never run two Playwright runs at once; they share one mock server and reset each other (looked like random failures).
- Owner answers: night status bar confirmed black on the phone; no total on the medicines tile for now.
- Plan only **(owner request)**: `docs/REFACTOR_PLAN.md`, a code review of the sync path with a phased refactor plan (one `sync`
  round trip instead of several, cheaper sheet reads, sending while the app is being left, a quiet sync indicator, look and feel
  options). Nothing built.
- Owner decisions on the plan: all three waits hurt, opening the app after the other parent logged something most; the sheet is
  never edited by hand; stay on Apps Script for now (a move is decided later); the full plan, not a minimal one; look: polish plus
  an own icon set.
- CI incident (my doing): a `dev` push while a `main` run was still going made two live tests hit the shared test server together
  (one saw the other's open sleep, one got a lock timeout); both runs failed although nothing was wrong. The server job now runs
  one at a time across branches (`concurrency: test-server`).

## Refactor of the sync path (plan: `REFACTOR_PLAN.md`)
- Phase 0, measuring: the real server reports its own time for every request (`ms`) and, on request, where it went (`t`); the
  live test prints a `TIMING` table (old actions and the new `sync`) into the server report; Settings > מתקדם shows how long the
  last sync took and how much of it was the server.
- Phase 1, one round trip (API 0.4.0): new action `sync` = the phone's waiting operations + "did anything else change since my
  revision?" in one request. Before: a tap was a `log` and then a full `list`; a check was a `poll` and then a `list`; opening the
  app downloaded the full list twice (several "I am back" events, the second one queued). Now: a tap is one request and brings no
  list unless the other parent wrote; opening the app with nothing new is one tiny request that reads no data on the server; news
  arrive in the request that asked. Taps made while a request is on its way, or offline, travel together (up to 25 a request).
  The phone keeps the revision with its data across restarts. The full safety refresh went from every minute to every 5 minutes
  (the sheet is not edited by hand). The engine's separate flush / refresh / poll paths became one exchange with the same
  guarantees (queue, never drop; dead-request rule; ids make re-sending safe). A server from before `sync` is still served the
  old way (the site can publish while a server deploy fails). `MedsWindow` and "סנכרן עכשיו" use the same exchange.
  Tests: 12 server tests, 1 through the built Apps Script bundle, 9 new and 6 adapted engine tests (three of them proven to fail
  when the feature is broken: revision not kept, server always sending the list, a failed operation dropped), 6 new browser tests
  counting requests (one per tap, one per open, one for three offline taps, old server), live test for `sync`.
- First measurements on the real server (table in `REFACTOR_PLAN.md`, section 7): the per-request floor is about 0.6 s; the
  settings / medicines read was the largest cost of a list (0.5 to 2 s), then the duplicate check (0.3 to 0.5 s per operation).
- Phase 2, part 1 (server): the settings are kept as a copy in a script property, tied to a settings version so a racing reader
  cannot leave an old copy; all properties are read with one call per request and again only under the lock. A check with nothing
  new is now exactly one call to Google; a list reads only the events. Tests through the built bundle count the calls to Google
  (two of them proven to fail: revision not re-read under the lock, copy accepted without its version).
- Phase 2, part 2 and phase 3, part 1: (a) a first attempt says `fresh`, and the server then skips the whole-sheet duplicate
  lookup (recent rows are still checked); the phone marks an operation as sent before the request leaves, so anything later is a
  retry with the full lookup; an edit or delete searches the sheet once instead of twice. (b) A tap followed by locking the phone:
  requests with entries are `keepalive`, and entries that no request is carrying when the app is hidden or closed are handed to
  the browser's beacon; coming back sends them again as retries and nothing is written twice. Tests: engine (fresh / retry across
  a restart, beacon, keepalive; proven to fail without the sent mark), server and bundle (lookups counted; proven to fail without
  the row memo), a browser test (the entry reaches the server while the app is hidden), and a live check that a write is recorded
  when its answer is never fetched.
- Measured after the settings copy (real server): a list answer 0.9 to 1.3 s in total, 0.34 s of it ours (before: 1.8 to 3.7 s).
- CI: the new browser test for the beacon failed once in CI and never locally: it went on as soon as the banner said "1 waiting",
  which is also true while the request is still on its way (then the app rightly sends no beacon). It now waits for "אין חיבור".
- Phase 3, rest, and item 2.3: the app checks every 5 s for two minutes after it was opened, returned to or used, then every 15 s
  (was a flat 10 s); retries are spread by up to a fifth; a list reads only the last 1,500 rows of the Events sheet when that
  provably covers the range (falls back to everything for older days, short or hand-sorted sheets). Tests: a 5,000-row sheet
  (same events as a full read, no full read; proven to fail without the tail read), the pace (a browser test that fails at the
  old 10 s), the spread.
- Phase 4 (client housekeeping): the engine keeps the same events / settings objects while nothing changed (before, every status
  change and every check rebuilt them and every screen recomputed); Insights and the recent list are memoized on them; the copy
  stored on the phone drops days from before the usual window at start (it only ever grew); a new app version no longer reloads
  the page in the middle of a form or while a field has the cursor. Tests: object identity across checks and status changes,
  pruning (both proven to fail without the change), the reload rule.
- Phase 5, owner's decisions **(owner)**: the own icon set is NOT wanted (the emoji stay); the visual polish did not convince
  and is not built; wanted and built: (1) a quiet sync mark instead of the strip: in the empty space under the status bar, so
  Home no longer jumps after every tap, a dot while sending, "מתעדכן…" on opening until the first check is back, words only
  when sending is slow or there is no connection (then also when the data was last updated); (2) after a tap the same button
  rests 1.5 s, the others 0.4 s (was 1.5 s for all); (3) an entry that arrives from the other phone glows briefly in the recent
  list. Tests: the tiles do not move and the mark is transparent and untouchable at 852 / 700 / 560, the dot / slow / opening
  / offline wording, the two lock times, the glow for theirs and not for mine (five browser tests proven to fail when the
  change is undone), three engine tests. Lesson on the way: making `resume()` drop near-simultaneous calls broke "the medicines
  window refreshes when opened"; the dropping now lives in its own entry point (`returned()`), used only for app-return events.
- Status bar after a day / night change **(owner screenshots)**: with the app open, switching night mode in Settings or the
  clock reaching 21:00 / 07:00 changed the page but not the iPhone status bar (white over the night screen, black over the day
  screen); closing and reopening fixed it. iOS 26 reads the bar's colour from the page only when it loads; others report that
  theme-color and a briefly shown strip do not help. Now an iPhone home-screen app reloads the page when the theme changes, at
  a moment when nothing can be lost (not while a form is open or a field is in use), and returns to the same tab and scroll
  position; elsewhere nothing reloads. Browser tests: reload once and back to Settings at the same scroll, 21:00 with a form
  open (waits), no loop if a reload came back in the old theme (87 reloads without the guard), no reload in a browser tab; each
  proven to fail without its part. Whether iOS reads the colour again after a reload cannot be tested here: owner confirms.
  CI caught a weak test on the way (it assumed the Settings screen had to scroll to reach the button; in CI it did not): the
  test now scrolls on purpose and taps without moving the scroll.
- Faster tests and pipeline **(owner request; tests must not get weaker)**. Measured first: unit tests 6 s (left alone); the
  browser suite ran one test at a time because all tests shared one mock server: 3.6 min, and 5.3 min again against the slow
  server, plus the server job and the production deploy strictly after the tests. Changes: (1) every Playwright worker gets its
  own mock server (port 8787 + worker index) and the suite runs 4 tests at a time: 1.1 min locally (1.4 min against the slow
  server), same 129 tests, unchanged checks; stable over three runs and the slow run; two deliberate breaks (no polling, the old
  tap lock) still fail 9 tests in parallel. (2) Two fixed waits became waits for the condition (three taps in a row: a click
  waits for the button anyway; "no connection" appears by itself: up to 16 s instead of a fixed 11 s plus 5 s). Waits that check
  that something does NOT happen (hidden app, idle checks) and the drag settle times stay as they were. (3) Pipeline: the test
  server deploy and live test run alongside the tests (not production); a new `prod` job deploys production only after both
  passed; the browser download is cached; every step reports how long it took.
- Summary table **(owner)**: no separate "פיפי + קקי" row; it counts as one pee AND one poop (as "תובנות" already did), so the
  table shows only "פיפי" and "קקי"; the note under the table says so. Browser test (a "both" on each day) failed before.
- Daily counts under "תובנות" **(owner)**: after the 7 full days, a bar for today so far, set a little apart, drawn lighter
  (the day is not over) and labelled "היום" in the accent colour. Its numbers are the same as the "סיכום" table for today; the
  insight cards still use only the full days. Browser test (8 bars, today last and marked, the gap, today = the table) failed
  before.
- Sleep editing **(owner report)**: only falling asleep could be set with the quick buttons, and a sleep opened from its
  "התעורר" row still showed falling asleep first. Now the form shows the sleep's two moments side by side ("נרדם 00:05" /
  "התעורר 00:40"); the one that was tapped opens, and each has its own date, time and quick buttons; switching keeps what was
  changed in the other; History opens a finished sleep on waking up (owner agreed). A wake-up before falling asleep opens the
  wake-up side with the error (wording unchanged until the owner picks one).
- Quick-time buttons **(owner report)**: the chosen "X minutes ago" sometimes did not light up. The lit state is now derived
  from the values it set, so a late report of the same time from the phone's time wheel cannot clear it. "לפני 5 דק׳" added;
  "היום" / "אתמול" removed (owner). Tests: the button order, the late-report case, the moments (opening side, separate changes,
  switching, History); each new test proven to fail without its part.
- Toast after a one-tap log **(owner)**: a quiet row "היה לפני 5 · 10 · 15 · 30 דק׳" moves the entry just logged that
  many minutes before the logged time: two taps to log something that happened a little while ago (feeds, diapers, falling
  asleep, waking up, the single medicine button). Another choice counts from the logged time again; "בטל" takes the moves back
  first, so nothing is left for the server to refuse (also offline). The wake-up toast says how long the sleep was ("ישן 0:35").
  Browser tests: the two taps, a second choice, undo after a move offline and online, sleep and wake-up with the length (proven
  to fail without the undo of the moves, and when a choice counts from the previous move).
- Taking back an edit **(owner)**: "בטל" in the toast after saving an edit puts back exactly what was there before it. One
  step back is also kept with the event in the sheet (new column `prev`, appended; its title is added to an older sheet the
  first time an edit needs it), so later, from either phone, the edit form shows "לפני העריכה האחרונה: …" with "החזר". Putting
  it back is an ordinary edit, so its own "before" is the mistaken version. Tests: server and sheet bundle (the column on an
  older sheet), browser (the toast, the line and "החזר", no line when never edited; proven to fail without the toast undo and
  without storing `prev`), live test.
- Sleep, owner-approved: the sleep tile says "נרדם ב-HH:MM" while asleep; a sleep open much longer than usual (longer than the
  week's longest plus an hour, at least 6 hours) shows "שכחתם התעוררות?" and a tap opens it on waking up, ready to record it;
  a sleep that overlaps another one asks once before saving. Unit tests for both rules; browser tests (each proven to fail
  without its part). Lesson: a deliberate break must still compile, or the test runs against the previous build and "passes".
- CI incident: the toast commit passed on `dev` but one browser test failed on `main` (slow run), so production and the site
  stayed on the previous version. The test expected "ישן כבר 0:30" right after logging "30 minutes ago"; the tile's clock
  refreshes every 15 s, so just after a minute boundary it still said 0:29. Not an app bug. That check and an older one with the
  same weakness now accept 0:29.
- CI incident (process, my doing): for the "undo edit" commit the `dev` live test failed (the real test server answered an edit
  without the kept version) and my polling loop pushed to `main` anyway, because it stopped only on a failed TEST report, not a
  failed SERVER report. On `main` the same bundle passed the live test and production was deployed, so nothing broken reached
  the phones, but the rule "green `dev` first" was broken. Cause of the failure: right after a deploy Google can still answer
  from the previous version for a while (the first deploy of the commit failed, the second, identical one passed; answers without
  the new timing field were seen after a deploy before). Fixes: every server answer carries its build (the commit), and the live
  test first waits until three answers in a row come from this commit's build (up to 3 minutes); the polling loop now requires
  BOTH `dev` reports to be "success" before pushing to `main`.
- Edit form, "ביטול" **(owner)**: it must always be there and work, also when nothing was changed, and leave without
  changing anything. On short screens the buttons were below the bottom of the form (scrolling needed), and the toast of the tap
  just made could lie over them. Now the form's buttons are pinned to the bottom of the sheet (also in the medicines window), and
  opening a form or the window clears the toast. Browser test at 852 / 700 / 560: with a toast up, "ביטול" is on screen, not
  covered, closes the form and nothing changes (failed before at 560 and on the toast). The overlap message is as the owner
  wants it.
- Toast times **(owner)**: after adding something in the form the toast stayed 3 s (too short), after saving an edit 6 s (too
  long); both, and "הוחזר", now 4.5 s. The toasts after a one-tap log stay 6 s (8 s while the baby is marked asleep), deletes 5 s.
  Wording **(owner)**: a wake-up before falling asleep says "שעת ההתעוררות לפני שעת ההירדמות". Browser tests with a frozen clock
  (the toast is there at 4.4 s and gone at 4.8 s; both failed before; a clock that keeps running made one of them pass wrongly).
- CI caught a race on `dev` (slow run, frozen clock): the toast was cleared by an effect that runs after paint when a form
  opens; when that effect ran late it also removed the toast that saving the form shows. The toast is now cleared at the moment a
  form or the medicines window opens (no effect). Did not reproduce locally (10 of 10 passed); the CI machine is slower. The
  deploy script stopped before `main` as it should.
- Next feed **(owner)**: besides the frame, the side to feed next carries a "הנקה הבאה" tag; the feed tile says "הבאה: ימין"
  (was "הבא"). In a short feed button (small screen, full recent list) the icon and label go side by side and the tag sits above
  them (container query), so it never covers them. Found by the test on the way: two presses in the same minute (sides switched
  quickly) suggested the wrong side; the press entered later now decides.
- The baby's sex **(owner)**: Settings > family: "בן" / "בת" (saved at once in the Settings sheet, row `babySex`; both phones
  follow). The words about the baby follow it (`src/app/words.ts`): ישן/ישנה כבר, ער/ערה כבר, נרדם/נרדמה, התעורר/התעוררה,
  עדיין ישן/ישנה, ישן/ישנה עכשיו, "עדיין מסומן שישן" / "עדיין מסומנת שישנה", in the tiles, buttons, recent list, toasts, the form
  and History. Default (older sheets): boy, the wording used before. Tests: server, sheet, browser (all the words, back to
  "בן", the other phone follows; proven to fail when the wording ignores the choice); tag at four sizes with a full list.
- Toast after a one-tap log **(owner: still a little long)**: 5 s (was 6), 7 s while the baby is marked asleep (was 8), and 5 s
  more after choosing "היה לפני". Browser test with a frozen clock (failed before).
- Toast after a one-tap log **(owner: still a little long)**: 4 s (6 s while the baby is marked asleep), also after "היה לפני".
- Sync log **(owner: catching up after opening is sometimes slow, and only when the other parent entered something)**:
  Settings > מתקדם > "יומן סנכרון" opens a list of the last 60 exchanges with the server from this phone (kept on the phone,
  times and sizes only): why (opening, return, check, tap, retry, ...), how long, the server's own part and "network and Google"
  (the rest), where the server spent its time (opening the sheet, reading, settings, properties, lock), whether new data came
  and how much, and for an opening: from the moment the app was opened until the data was on screen. Slow entries (over 3 s)
  are marked; "העתקה" copies the list as text. Cleared on disconnect. Found in CI on the way: one live-test request took 41 s,
  all of it in Google opening the spreadsheet. Next: read the owner's log and decide (lazy spreadsheet, a stuck request on
  return, keeping the server warm, or a server move).
- Toast while the baby is marked asleep **(owner: the wake-up offer must stand out)**: the confirmation line stays plain
  ("נשמר: פיפי 23:22"); under it, a row of its own, lighter than the toast, says "🌙 עדיין מסומן כישן" with a filled button
  "☀️ לסמן שהתעורר" (girl: "עדיין מסומנת כישנה" / "לסמן שהתעוררה"). Browser test checks the separate row, the words and the
  filled button (failed on the old toast). A flaky older test (the 8 s "slow" wording, seen once in 13 parallel runs) got a wider
  window: the server answers after 12 s instead of 9.5 s.
- Handoff: `scripts/ship.sh` (the safe way from `dev` to production, used in this session from a scratch copy) is now in the
  repository; `PROGRESS.md` has the open topic (slow catching up after opening, the sync log, the proposed fixes) and a new resume
  prompt for the next session.

## Fourth working session
- The owner's sync log, read (three openings with news, one phone, two days): an opening that brings the other parent's entry
  takes 2.5 to 4.0 s until the data is on screen; one with nothing new 1.7 to 2.2 s; a check while open 1.0 to 1.5 s. No request
  waited for an earlier one, none timed out, no 41 s stall. Server part of an opening with news: 0.7 to 1.2 s, of which the row
  read is only 0.1 s; the rest is sheet calls that are not timed (finding the tab, the row count, the sheet's address: the sheet
  really opens on the first of them). The answer is the whole 14 days (about 175 events, 40 KB) every time, and its trip is
  0.5 to 1.5 s longer than a "nothing changed" answer. Moving an entry ("היה לפני") searches the whole sheet (0.4 to 2.6 s on the
  server). Recommendation to the owner (pending): "changes since your version" (no sheet and a tiny answer when the phone is a
  little behind); details in `PROGRESS.md`.
- Toast **(owner)**: a used button closes it. After "היה לפני" a minute (or "בטל") the toast stays one second with that button lit
  (after "בטל" the text says "בוטל" and the other buttons are dimmed), then goes; another minute can still be picked in that
  second. "☀️ לסמן שהתעורר" turns the toast into the wake-up toast, with the same buttons and the same closing. Without a tap the
  toast stays 3 s (5 s while the baby is marked asleep; was 4 and 6). Browser tests with a frozen clock for the second of
  feedback, the "בוטל" state, the wake-up toast and the new times; all five failed on the old code.
- Changes since your version **(owner's choice after the sync log)**, API 0.5.0: the server keeps a journal of the recent
  changes next to the revision (one script property, written in the same call as the revision, under 8 KB: a few dozen events);
  a phone that is a little behind gets only the events changed since its revision (`changes`), with no sheet opened and an answer
  of a few hundred bytes instead of the whole fortnight (40 KB). Too far behind, or anything the journal cannot vouch for: the
  full list as before; the full list every 5 minutes stays as the safety net. Older apps and an older server keep working. The
  sync log says "שינויים בלבד" for such an answer. Tests: the journal (8), the server (6), the built bundle in the fake Google
  runtime (a phone behind costs ONE properties call and no sheet read; the journal stays under the limit with long Hebrew notes;
  far behind gets the list), the engine (4: news, edits / deletes / settings, a tap with news, the fallback), the browser
  (opening after the other parent logged is one `sync` answered with changes, shown as news), and the live test against real
  Google. Proven to fail with the server answer switched off (8 tests) and with the app not asking (3). Live (real Google test
  server, one run): catching up after a foreign write took 1258 ms with the list (server 558) and 590 ms with changes (server
  49), the same as a check with nothing new.
- Bug **(owner)**: after logging vitamin D, a tap on "5" in the toast was not taken; instead the screen behind it opened (in
  the reproduction: the edit window of the entry under the toast, which covers the tab bar) and the owner had to close the
  app. The toast had gone at the moment of the tap, so the tap went through to what lay under it. Now a toast whose time is up
  first turns invisible and its place swallows taps for 0.6 s before it is removed, and a finger resting on the toast keeps it
  (then 1.5 s after the finger leaves). Browser tests with a frozen clock: the late tap opens nothing (it opened the vitamin D
  entry on the old code) and the resting finger; both failed before. The "stuck" part could not be reproduced: the edit window
  always offered "ביטול"; the owner sends a screenshot if it happens again.
- Small extras from the sync log **(owner approved)**: (1) moving or deleting a recent entry ("היה לפני", undo) finds it in the
  recent rows (one fast read) instead of searching the whole sheet (0.3 to 0.8 s each; the rows read are remembered, so the
  write needs no search either); an older entry is still searched once. (2) The 5-minute full list no longer comes right after
  a return: iOS fires the timers frozen while the app was hidden, which fetched the whole list a second time 3 s after the
  return's own check; the safety net now counts from the last opening, return or full list, and a timer that fires far too
  late counts as a return. (3) Taps that waited behind a running exchange are labelled "רישום" in the sync log (were
  "בדיקה"). Tests: Google bundle (a recent edit and delete search 0 times, an old one once and writes the right row), browser
  (after a frozen-timer return: no list; the safety net still comes after 5 minutes open), engine (the label); all failed on
  the old code.
- The owner's second sync log (morning after "changes since your version"): openings with news 2.3 to 2.5 s with the server's
  part at 0.0 (were 2.5 to 4.0 with 0.7 to 1.2 on the server); what remains is the phone's network waking and Google's routing.
  One opening took 4.4 s: its first try found no network, and the next carried an entry sent earlier (as the app was left),
  which the server looked up in the whole sheet (1.1 s) to be sure it was not written twice.
- Re-sent entries **(owner approved)**: a retry now says when it was queued (`queuedAt`); the server looks in the recent rows
  first and needs no whole-sheet search when the entry is there, when the recent rows are the whole sheet, or when they reach
  back before the entry was queued (a day of margin for the phone's clock). Siri and older apps keep the full lookup on a long
  sheet. Tests: server (a retry on a long sheet: found or ruled out without a search; queued long ago or no time given: one
  search), the built bundle in the fake Google runtime, the engine (the retry carries the time); all failed on the old code.
- Medicines button **(owner's choice: option 3 of three mockups)**: when every medicine with a daily amount (once a day, X times
  a day, every X hours) is given today, the button turns quiet: transparent with a dashed border, muted words, "✓" beside the
  name instead of the icon, and a line "ניתן היום HH:MM" (one medicine given once a day), "2 מתוך 2 היום" (several a day) or
  "הכל ניתן היום" (several medicines). Medicines given as needed do not count. It works exactly as before (a second dose
  still asks first; several medicines still open the window). `doneToday` / `allDoneToday` in `src/shared/medicines.ts`.
  Tests: unit (once a day, X times, every X hours, as needed, several), browser (single and several, still asks / opens;
  dashed and transparent), layout at 852 / 700 / 560 (the words stay inside, at least 56 px, Home does not scroll: the first
  layout with the ✓ above the name did not fit at 560 and the test caught it).
- Medicines **(owner)**: a medicine done for today shows a ✓ instead of its icon, on the several-medicines button (the title
  stays "תרופות" and a tap still opens the window; the owner first considered the name of the one left, then kept "תרופות")
  and in the medicines window. Browser test (failed on the old code); screenshots day / night / 560.
- Medicines button **(owner, after seeing it)**: on the several-medicines button a medicine done for today keeps its icon at
  half opacity instead of a ✓ (clearer among the icons); the window keeps the ✓. Browser test updated (failed on the ✓).
  Then **(owner: more clearly different)**: 30% and grey.
- Siri in Hebrew and English **(owner: the other parent often has no free hands while nursing; option A, a shortcut per action,
  plus option B, one that asks first)**: the server answers Siri in Hebrew when the request says `lang: 'he'` ("נרשמה הנקה ימין,
  14:10. הבאה: שמאל", sleep words by the baby's sex, durations like "שעה ו-20 דקות"); requests without it stay English. The
  shortcut list now has an English set (with "Log right feed" / "Poop diaper" as extra names) and a Hebrew set ("הנקה ימין",
  "תסמני הנקה ימין", "חיתול פיפי", "התינוק נרדם" or "התינוקת נרדמה", "ויטמין די", "מתי הנקה אחרונה", ...) and in each language an
  asking shortcut ("יומן תינוק" / "Baby log": Siri asks "מה לרשום?" and logs the answer). The answer is now given with Show Result
  (Siri says it in its own voice and language; tapped, it shows quietly) instead of Speak Text (a reading voice that would not
  read Hebrew). `sign.sh` makes an English and a Hebrew folder per parent and picks the sleep wording by the baby's sex. No voice
  undo (owner). Tests: Hebrew sentences (durations, wording by sex, the last feed), the server with `lang`, the generated
  shortcuts run by the interpreter (Hebrew answers and failures, the asking shortcut with and without an answer), the signing
  script (folders, a girl's wording), and a Hebrew check in the live test. `INSTALL.he.md` section 4 rewritten (phrases, how to
  add a phrasing on the phone).
- Fix **(owner's Mac: "curl: (56) ... 405")**: `sign.sh` asked the real server with `curl -X POST -L`, which forces POST also on the
  redirect Google answers with, to an address that takes only GET. Now plain `--data` (curl switches to GET on the redirect).
  The signing test now also runs against a stand-in that redirects like Google (failed on the old script). Workaround given to
  the owner for the copy already downloaded.
- Fix **(owner's Mac: "The file couldn't be opened because it isn't in the correct format")**: Apple's `shortcuts sign` decides by
  the file's extension; the script handed it `work.plist`. Now `work.shortcut` (confirmed on the owner's Mac with a template),
  and each step (lint, convert, sign) says which shortcut failed. The test's stand-in for the tool now refuses other extensions
  (4 tests failed on the old script).
- CI: two unit tests that send 500+ requests through the built bundle took over 5 s on a busy runner (a `main` run stopped
  there; production was not deployed); they now have 60 s.
- Feedback **(owner: a quick place for either parent to note a bug, an idea or anything else)**: Settings > מתקדם > "🐞 משוב",
  next to "יומן סנכרון", opens a screen like the sync log: kind (🐞 באג / 💡 רעיון / 💬 אחר), a text box, "לצרף את יומן הסנכרון
  (זמנים בלבד)" (on for a bug, off for the others), "שליחה"; below, everything sent,
  newest first ("#7 · 🐞 באג · היום 07:55 · <who> · גרסה <commit>" and the text), "העתקה" (the whole list as text, attached
  sync-log lines included, for pasting into a chat) and "ניקוי הרשימה" (a second tap confirms). No statuses (owner). Stored in a
  new "משוב" tab of the sheet (readable columns, the kind in Hebrew); the server gives each item a number from the script
  property `FEEDBACK_SEQ`, never reused, also not after clearing, so repeats are recognisable; a uuid makes a retried send
  harmless. Server actions `feedback`, `feedbackList`, `feedbackClear` (not allowed inside `sync`, the data revision does not
  move). The app sends them directly (`Engine.ask`), not through the queue: without a connection it says so and keeps the
  text; an older server says it is not updated yet. Found by the slow-server run: the answer to one send wiped what was typed
  meanwhile; now only the text that was sent is cleared (regression test with a 1.5 s server). Tests: server (numbering,
  retry, clearing keeps the numbering, limits, not in sync), the built bundle in the fake Google runtime (tab, columns, the
  property, clearing keeps the titles), browser (each kind, the other phone, copy format, clear, no connection, older server,
  back to Settings, layout at 852 / 700 / 560); proven to fail with the duplicate check, the numbering or the attach default
  broken.
  A text that starts with = + - or @ is stored with an apostrophe in front so the sheet keeps it as text (test in the fake
  Google runtime, failed without it).
- Siri **(owner)**: "which side next?": a new server action `next` answers only the side ("ההנקה הבאה: צד ימין" / "Next: right
  side"), and new shortcuts "מה הצד להנקה הבאה", "צד הבא", "Next side", "Which side next" (58 signed per run now: 15 English and
  14 Hebrew per parent). Tests: sentences, server (asking writes nothing), the shortcuts run by the interpreter, the signing
  counts, and a Hebrew check in the live test.
- History **(owner feedback #1)**: besides day by day, "24 שעות אחרונות": everything from this time yesterday until now, with a
  line "היום" / "אתמול" where the day changes; the kind filter works in both; the choice is remembered per phone
  (`historyView`; day by day stays the default). Browser test (failed on the old screen); screenshots day / night / 560.
- Medicines window **(owner: like the toast after a tap; choice "inside the row")**: under a medicine just marked in the window,
  "היה לפני 5 · 10 · 15 · 30 דק׳" (counted from the moment it was marked; another choice replaces the first) and "בטל" (takes back
  that dose, moves included); the window stays open for the other medicines, and "ביטול הסימונים" also takes back the moves.
  Browser tests (both failed on the old window).
- Question **(owner)**: another app added two tabs to the sheet. Harmless for BabyLog (tabs are found by name; noted in
  `ARCHITECTURE.md`); the owner was advised to check which app has access to the account, since it can read the log.
- Tests: two overlap tests used "today 00:30" to "01:05", which is still in the future just after midnight (they failed when run
  then); they use yesterday now. About two dozen other browser tests still use "today 00:xx" and fail in the first hour after
  midnight (Israel time): run and push outside that hour (noted in `PROGRESS.md`).
- Tests: the browser tests now pass at any hour. The tests that seed or type "today 00:xx" (addlate, history, home, medicines)
  now start with `pinPageDay` (`e2e/helpers.ts`): the page's clock starts at 12:00 yesterday and runs on, and the events are
  seeded on that day, so 00:xx is always in the past and every check stays as it was (no "אתמול" wording). The mock server keeps
  the real time and accepts them. Six of them failed just after midnight; the others only showed events that were still to
  come, or saved times within the 10 minutes ahead the server allows. History is pinned for the whole file, so its "24 שעות
  אחרונות" test counts back from the pinned noon. Checked by running the suite with the time shifted to 00:01, 00:20 and
  00:58 (tests process, mock server and page), and for real just after midnight. The midnight-window notes in `PROGRESS.md`
  are gone.

- Plan only **(owner: friends want to use the app)**: `docs/MULTI_FAMILY_PLAN.md`, how to open BabyLog to other families (each
  couple with an invitation code and their own sheet, in their own Drive or with the owner): what in the app assumes one family,
  three directions (own copy / one shared Apps Script / a real backend with Google sign-in), the recommended one in detail, Google's
  limits, stages, decisions for the owner. Nothing built yet.

- Plan **(owner, after reading the risks)**: one server per family (section 0 of `MULTI_FAMILY_PLAN.md`): the owner's server stays
  exactly as it is, isolation by construction; families start with their sheet in the owner's Drive; feedback to one separate
  feedback sheet, no e-mail.
- Tests: the medicines test "the button turns quiet only when every medicine ... is given" failed in CI when it ran across midnight
  (started 23:59, its doses became yesterday's). Its page's day is pinned now (`pinPageDay`); the old version fails when its page is
  made to cross midnight, the new one passes.

- Other families, stage 1 **(owner approved)**: the pipeline can create and update a server per family (a production build in its
  own sheet and script) from `families.json` (random ids only), in a new job `families` that runs on `main` only after the owner's
  production server and in its own concurrency group; it pings each family server and reports whether it answers from this
  build or waits for the owner's one-time `setup`. `ship.sh` waits for it after production and prints one line per family. The
  list is empty: nothing changes for the owner. Tests: the list rules, the server check, and the pipeline order (a test that
  failed when the families job was made to run beside production).
- Other families, stages 2 and 3 **(owner approved)**: a family's server is the same bundle built with `--family` (the deploy does
  it for every family): it never hands out the sheet link (the sheet is in the owner's Drive; also not inside a sync's answers),
  its own key may send feedback but not read or clear it (`send_only`), and `setup()` makes a second key, `ADMIN_KEY`, printed as an
  admin code (`BLA.`) for the owner only, which reads and clears that family's feedback and nothing else. In the app: a family's
  feedback screen only sends ("נשלח, תודה"; no list); the owner's has "משפחות נוספות": add a family with its admin code and a private
  label (kept on the owner's phone only, `bl.families.v1`, removed with "ניתוק"), read each family's items, "ניקוי" clears only the
  items shown (`feedbackClear` with `ids`; one sent meanwhile stays), "העתקה של כולם" copies them under their labels. A
  "פרטיות ותנאים" page (Settings > מתקדם, and on the install screen); install texts no longer speak of the server's Setup.
  `INSTALL.he.md` has the owner's steps for a new family and a ready message for the family. The owner's own server is unchanged
  (built as before; the admin key means nothing there). Tests: core rules and the built family bundle in the fake Google runtime,
  the admin code, the family and owner feedback screens, the privacy page; each new rule failed when its fix was taken out. The
  privacy-guard test now looks for a rarer word (the list it checks shows the first 50 places, and "privacy" passed that).
## Fifth working session (small fixes, in parallel with the families session)
- Owner: the status bar after a day / night change (reload) works on the phone.
- Bug **(owner)**: deleting a wake-up from its "התעורר" row (the baby woke for a moment and went straight back to sleep) deleted the
  whole sleep, falling asleep included: a sleep is one row and the form's "מחיקה" deleted the row. Now **(owner: option 1 of three)**
  the delete button follows the side of the sleep shown in the form: on the wake-up side of a sleep that has both moments it reads
  "מחיקת ההתעוררות" and takes away only the wake-up (the sleep is open again, the Home button is back on "התעורר"; toast "רישום
  ההתעוררות נמחק · עדיין ישן" with "בטל", which puts the wake-up back); on the falling-asleep side "מחיקת השינה" (the whole sleep,
  as before); a wake-up marked on its own keeps "מחיקה". Toasts after deleting a sleep **(owner wording)**: "רישום השינה נמחק" /
  "רישום ההתעוררות נמחק". Reopening a sleep that overlaps a later one shows the overlap warning first ("למחוק בכל זאת"); with a
  later sleep still open the server rule refuses it and the form says why (owner accepted this behaviour). Browser tests: the
  wake-up only, undo, the side switch, a wake-up on its own, the overlap and the refusal (all three failed on the old form, and
  the first also with the new label but the old delete).- Date of birth **(owner, from feedback #2)**: Settings > family: "תאריך לידה" (the phone's date picker, saved at once in the
  Settings sheet as the text row `babyBirth`; both phones follow) and under it the age in words ("12 ימים", "חודש ו-5 ימים",
  "חודשיים ויומיים", "שנה ו-3 חודשים"; calendar months, end of month clamped; `ageText` in `labels.ts`). The server accepts a
  real day from 2000 on, or empty to clear; a date typed into the sheet by hand is read as that day. Nothing else uses it yet
  (questions by age and the visit journal may). Tests: age wording (unit), server, the sheet in the fake Google runtime (both
  failed with their part taken out), browser (set, in the sheet, the other phone follows).
- Ideas **(owner, feedback #2)**, discussed and recorded in `BACKLOG.md` (F15 usage measurement, F16 questions per parent,
  F17 visit journal, age-based advice postponed).
- Usage measurement **(owner, F15, option A; conditions: no cost to speed, per parent, the founder sees everyone's)**: the
  phone counts what each parent opens and does, per day (`src/app/usage.ts`, names and sheet titles in `src/shared/usage.ts`:
  openings, returns, tabs, "סיכום" / "תובנות", reaching the timeline and the daily counts, History views and filter, each
  one-tap log, the medicines window, the toast's "היה לפני" / "בטל" / wake-up, add, edit, delete, delete of a wake-up, put
  back, "שכחתם התעוררות", sync log, feedback). Numbers only, no content. A count is one addition in memory; the counts are
  written to the phone's storage only when the app is left, and whole past days (never today) are then sent once in ONE
  background request (beacon: not in the sync queue, nobody waits for it). The server's new action `usage` takes no lock and
  does not move the revision; it writes the sheet's new "שימוש" tab: a row per day, parent and phone (date, parent, a random
  phone id, version, time), a column per counter with a Hebrew title (new counters get a column at the end); a day sent again
  replaces its row. The founder reads it in each family's sheet (all in his Drive); reading it inside the app is option B,
  left for the families session (`BACKLOG.md`). The privacy page says so ("סטטיסטיקת שימוש", owner: no switch) and no longer
  says "אין מעקב". Tests: the server (rows, replaced day, no lock, no revision, refusals, not inside a sync), the sheet in the
  fake Google runtime (titles, rows, no lock), the phone (no write or request while counting, today never sent, once, a
  refused send kept, 14 days at most), the browser (nothing sent in use or for today; the next day yesterday goes once, by
  parent); the request-count tests (one request per tap and per opening) are unchanged and pass. Proven to fail with the
  replaced-day lookup taken out, with the lock taken, and with today sent.
- Insights as questions, stage A **(owner, F16, after two rounds of mockups)**: "תובנות" shows questions with short answers,
  grouped by topic (🍼 האכלה, 🌙 שינה, 💧 חיתולים): "כל כמה זמן מאכילים?" (day and night side by side), "מה הרצף הארוך
  בלילה?", "כמה זמן אחרי האכלה מגיע קקי?", "כמה זמן אחרי האכלה מחליפים חיתול?" (the four existing insights; with enough
  data but no clear pattern the answer is now "אין קשר ברור" instead of nothing). Each question is automatic **(owner)**: it
  shows by itself once it has enough data (`progress` in `insights()`: what each has and needs, counted the way the insight
  counts). "⋯" on a card: "לא להציג יותר" (toast with "בטל") and "איך זה מחושב?" (a sheet with the method and the note).
  "בחירת שאלות": a switch per question, per phone (`prefs.questions`: on / off by hand, absent = automatic); one turned on
  without enough data shows "עוד אין מספיק נתונים" with a ring (have / need) and what is still missing. "💡 חסרה לכם שאלה?
  הציעו אותה" opens the feedback screen as an idea with "שאלה מוצעת: ". Under the questions and in every "איך זה מחושב?"
  **(owner)**: "כל ההשוואות הן רק מול מה שנרשם אצלכם עד עכשיו, לא מול נורמות או ערכים רפואיים. זו לא המלצה ולא ייעוץ
  רפואי: בכל שאלה או דאגה פנו לרופא או לטיפת חלב." The timeline and the daily counts moved, unchanged, to "סיכום" under the
  day table **(owner: a dashboard, not an insight)** (`Week.tsx`). Usage counters for the picker, hide, on / off, how and
  suggest; the timeline / counts counters renamed (`summary.*`), and the phone now leaves out counter names the server no
  longer knows, so a day counted by the previous version is not refused. Tests: progress (unit), browser: the four
  answers, grouping, automatic on and off, hide with undo, the picker remembered after a reload, the waiting state, "אין קשר
  ברור", the sheet and the note, the suggestion, the timeline under the table, no sideways overflow and 44 px "⋯" at
  852 / 700 / 560 (proven to fail with the automatic rule removed and with the undo removed).
- Privacy and terms page **(owner, after a short legal check: medical-device rules for software, the privacy law's notice
  duty since Amendment 13, how similar apps word it)**: "בלי ייעוץ רפואי" now also serves as a legal disclaimer (a log for
  recording and organising only; not a medical device; no diagnosis, treatment advice or comparison with norms; the numbers
  depend on what was logged; medicine doses are the parents' own and are not checked; no medical decision based on the app;
  a doctor or טיפת חלב for any question, 101 in an emergency); the usage statistics are said to be collected automatically as
  part of using the app; "עודכן: נובמבר 2026" at the end. "בלי התחייבות" was taken out **(owner: back if the app goes
  commercial)**. Not a lawyer's text: a lawyer should read it before a wider opening. Browser test extended.
- CI caught a weak test on `dev` (the privacy commit stopped before `main`, as it should): "לסמן שהתעורר" expected the sleep
  to read 0:29 or 0:30, but a minute turned between falling asleep and waking up on the slower runner (0:31). Not an app bug;
  the test accepts 0:31. Lesson (mine): a local check chained with `&&` after a `grep | tail` pushed although one flaky test
  had failed; push only after reading the result.
- Insights as questions, stage B **(owner)**: ten new questions, 14 in all, each automatic like the first four
  (`src/shared/questions-data.ts`, same rules: medians, only this family's own days, a minimum of data, `progress`). 🍼 "כמה
  האכלות היום, לעומת יום רגיל?" (today so far against the median of the 7 full days by the same hour, a bar with the usual
  mark), "מתי ההנקה הבאה צפויה?" (the last feed plus the usual day / night gap; "הערכה לפי הקצב שלכם בלבד, לא המלצה"), "יש
  איזון בין ימין לשמאל?", "יש התקבצות הנקות בערב?" (17:00 to 23:00 against 07:00 to 17:00); 🌙 "הרצף הארוך בלילה מתארך?"
  (the nights as bars; the last three against the ones before), "כמה שעות שינה ביממה?" (and yesterday), "מתי מתחילה שינת
  הלילה?"; 💧 "מתי היה הקקי האחרון?" (and the usual time between poops), "כמה פיפי וקקי היום?"; 📅 "היום חריג לעומת
  הרגיל?" (feeds, pee, poop so far and last night's long stretch). Labels under an answer compare only with what this
  family logged: "כמו ביום רגיל אצלכם" (quiet), and more / less only when the difference is clear (warning colour); never
  good or bad. Every question has its own "איך זה מחושב?". Tests: unit (each answer on a made-up week with known values,
  "not enough days"), browser (each card shows the calculation's numbers, a clearly smaller day in the warning colour and
  under "היום חריג"); proven to fail with the "clear difference" rule broken.
- Usage measurement of the questions **(owner: which questions stay open and which are closed, and whether an open one is
  simply not looked at)**: every day row in "שימוש" now has a column per question, "שאלה: <name>", with its state for that
  parent at the end of the day: "מוצגת" (by itself), "הודלקה ביד", "כובתה ביד" or "ממתינה לנתונים"; and a count per
  question, "נצפתה: <name>", of the visits to "תובנות" in which its card actually came into view. With "סיכום: תובנות"
  (visits to the view) this tells an open question nobody looks at from one that is used. The state is taken when the app is
  left (no cost while it is used) and sent with the day, once. Tests: server (states kept, unknown ones refused), the sheet
  (the columns in words), the phone (the last state of the day is sent with it), the browser (a question on, one off, one
  card seen; proven to fail without the state), and the live test.
- Cluster feeding card **(owner: unclear; needs the English term, what it means and why it is worth knowing, and friendly
  words instead of "כן / לא בולט")**: the question is now "יש התקבצות הנקות?" with "Cluster feeding" under it. It finds real
  runs (at least 3 feeds, each starting within 75 minutes of the one before, on each of the 7 full days) instead of comparing
  evening and daytime gaps, and answers in words: "יש נטייה להתקבצות הנקות" with the usual hours ("בדרך כלל בין 18:15
  ל-20:45") and on how many days ("ב-3 מתוך 7 הימים האחרונים") plus what it means in practice; "מדי פעם" for one or two
  days; "ההאכלות סדירות" (and the usual gap) when there were none. A row of seven dots shows the days (oldest on the right).
  A "מה זה אומר?" button on the card opens the sheet with "מה זה", "למה כדאי לדעת" (planning those hours, things ready by
  the nursing place, sharing tasks with the other parent), "אם משהו מדאיג" (lactation consultant, doctor, טיפת חלב), then the
  method and the non-medical note. The baby's noun follows the boy / girl choice (`words.ts`: התינוק / התינוקת). Tests: unit
  (which days, the hours, two close feeds are not a run), browser (the words, the dots, the sheet's parts).
- Questions, more detail **(owner)**: (1) usage states read "הודלקה ידנית" / "כובתה ידנית" (was "ביד"). (2) Every card has
  "מה זה אומר?" (like cluster feeding): "מה זה", "למה כדאי לדעת" and "אם משהו מדאיג" (its own where it matters, else a
  common line: a doctor or טיפת חלב), then the method and the non-medical note. Written from reputable public sources on
  infant feeding, poop after feeds (the gastrocolic reflex) and infant sleep, as description only: no norms, no numbers from
  elsewhere, no instructions; anything that sounds like advice stays out (owner's question about the grey area: see the
  session report). (3) "מתי ההנקה הבאה צפויה?" by part of the day **(owner: more precise than day / night)**: six parts of 4
  hours from midnight (אחרי חצות, לפנות בוקר, בבוקר, בצהריים, אחר הצהריים, בערב), each with its own usual gap (by the hour the
  earlier feed started; a part needs 5 gaps of its own, else day / night, else all); the estimate uses the part of the last
  feed and says which; the card shows all six parts with the current one framed, and the longest and shortest parts when they
  differ by 30 minutes or more. Tests: unit (the parts, the estimate, the fallback), browser (every card's three parts and
  the note; the six parts and the estimate as calculated); proven to fail with the part-of-day choice removed.

- Other families, a check before the first real family **(owner)**: a browser test with two families and the owner side by side,
  each phone on its own server (two parents of family A on two phones, one of family B, the owner's phone): each sees only its
  own log and names, a family's code and admin code open nothing of the other family, both families' feedback reaches only the
  owner, each under its own name. Against the slow server it found a real bug: a family parent who sent feedback before the
  screen had learnt from its list that the phone only sends got the owner's "נשלח (#1)" and a moment of the list. The server's
  answer to a send on a family server now says `sendOnly` too, and the screen takes it from there. The test failed three times
  out of three without the fix and passes with it.
- Removed **(owner)**: "כמה זמן אחרי האכלה מחליפים חיתול?" (pee is found only when changing, so it showed the parents'
  habit rather than the baby; "כמה זמן אחרי האכלה מגיע קקי?" stays). 13 questions now. So that a phone still on the
  previous version does not lose a day, the server now skips usage counters and question states it does not know instead of
  refusing the whole day, and the phone leaves them out too. Bug found by the new test on the way: the phone did not read
  the questions' saved states back after the app was reopened, so a day's states were sent only if the app had not been
  reloaded since; fixed (the test failed before the fix).

- Other families: the first family **(owner)**. The pipeline created its sheet and script ("BabyLog" and a random id) and
  deployed it; before the owner's one-time `setup` Google answered with a plain HTTP 403 page, which the check did not know and
  reported as a failure (the owner's server was deployed as usual). Now a 401 / 403 page counts as "waiting for the owner's setup"
  and the report names the page. After the owner's `setup` the deploy reported "answers from this build", and the owner sent the
  family its code.
- Pipeline: the test server reached Apps Script's limit of 200 versions per script (every deploy makes one; test is deployed
  for every `dev` AND `main` push), so the `main` run stopped at the test server (production untouched). The owner deleted old
  versions by hand (Apps Script has no API for that). From now on a server whose bundle is the same as the one already running
  (most commits change only the app or the docs) is not deployed again: the deployment's description carries the build and a
  hash of the bundle without its build id (`scripts/deploy-skip.ts`); the live test and the family check then expect the build
  that is running. `FORCE_DEPLOY=1` deploys anyway.
- Feed gaps and the next feed **(owner screenshot: the two cards mixed things)**: the usual gap by part of the day (the six
  parts, the part we are in framed, the longest and shortest parts) is now part of "כל כמה זמן מאכילים?", under day / night;
  "מתי ההנקה הבאה צפויה?" shows only the estimate and the part of the day it comes from, and comes before it. Browser test
  (parts in the feed-gap card, none in the next-feed card, the order).
- Bug **(owner, iPhone screenshot)**: the "מה זה אומר?" sheet went behind the tab bar when scrolled, so "הבנתי" could not
  be tapped. On iOS, a tab's scrolling area (`-webkit-overflow-scrolling: touch`) is its own stacking layer, so no z-index
  inside it rises above the tab bar; Chromium ignores the property, so tests did not see it. Sheets opened from inside a
  screen are now drawn in a layer of their own under <body> (`src/app/overlay.ts`): the explanation sheet, and the dose
  confirmation on Home, which had the same weakness. Browser tests: neither is inside the scrolling area, and "הבנתי" is the
  element under its own centre after scrolling, at 852 / 700 / 560 (both failed with the old drawing).
- Wording **(owner)**: the next-feed card speaks of the baby ("בבוקר (08:00 עד 12:00) התינוק אוכל בדרך כלל כל שעתיים ו-55
  דקות", the gap in words, `durationHe`) and its "מה זה" says when the baby is expected to be hungry again (boy / girl words:
  אוכל / אוכלת, יהיה שוב רעב / תהיה שוב רעבה); the sides card ("באיזה צד הייתה ההנקה האחרונה", "האיזון בין צדדי ההנקה
  השבוע", and that balanced nursing can help establish and keep the milk supply, reduce engorgement and inflammation, and
  keep comfort and balance); cluster feeding ("נקראת גם הנקת צבר", often linked to growth spurts, especially over several
  hours; "the card helps see whether this is a recurring pattern" first under "why"); the sleep-per-day label ("אתמול התינוק
  ישן בערך כמו ביום רגיל אצלכם", more / less); "מתי מתחילה שנת הלילה?" (was "שינת"), "בסביבות השעה 21:45", "בדרך כלל שנת
  הלילה מתחילה בין ... ל-..."; the usage column titles follow ("תחילת שנת הלילה"). Browser tests for each, including a girl.

- Other families **(owner, a family's screen recording)**: the home-screen app showed the setup screen on every opening while
  the same site in Chrome was connected. A home-screen app on iPhone keeps its own storage, apart from any browser, so a code
  entered only in the browser never reached it; and with Safari's "Block All Cookies" a home-screen app cannot save at all and
  forgets silently. Now: the install screen, outside an installed app, says to open the app from its icon and enter the code
  there; a phone that does not keep what the app saves gets a clear banner (and the same line on the install screen) naming the
  setting to change (`storageWorks` in `storage.ts`). The family message and guide in `INSTALL.he.md` say it too. Browser tests
  (the storage one failed when the check was taken out).- Feed gaps with their unit **(owner)**: the question is "כל כמה שעות מאכילים?" and every gap says its unit, so "2:50"
  cannot be read as minutes: the day / night numbers and the parts of the day with a small "שעות" (or "דק׳" under an hour),
  the longest / shortest parts "(3:50 שעות)", and the usual gap in the cluster card. Browser test.
- Wording **(owner)**: a time of day is "בסביבות השעה 21:45" everywhere (the next-feed estimate, when the long night stretch
  starts, cluster feeding), as already in "מתי מתחילה שנת הלילה?". Browser tests.

- Summary **(owner)**: the gap between feeds is the median of the day's gaps, not the mean (one feed that was not logged
  stretched the mean), and the row is called "רווח רגיל בין האכלות". Unit test (failed on the mean: 2:40 instead of 2:00).

- Bottles, stage 1 **(owner, F18; asked by the second family)**: Settings has a "🍼 האכלה" card (for both phones): nursing,
  expressed milk and formula as switches (at least one stays on), and the default amount of each bottle kind with − / +.
  Home: with nursing, a third button "בקבוק" beside the nursing buttons (one bottle kind: one tap logs it; both: a window with
  the two kinds, the one picked last chosen, the amount from that kind's default with − / + and 60 / 90 / 120 / 150); without
  nursing, a button per bottle kind in their place. With three in the row the icon stays above the label at every height,
  smaller on short screens (side by side broke "הנקה שמאל" on a small iPhone installed as an app, not only at 560). The toast
  after a bottle has −20 / −10 / +10 / +20 and "היה לפני", and stays while it is used; "בטל" takes the amount changes back too;
  every bottle starts from the default of its kind. The edit form: "הוכן" and "כמה נשאר בבקבוק?" with − / + (left from 0, never
  more than given) and "נאכל" worked out. Lists show what was eaten ("בקבוק תמ״ל · 90 מ״ל"); the feed tile shows the last feeding
  of either kind ("· 🍼", short so the tile never grows) and the next side from nursing only; History's "הנקה" filter is
  "האכלה" with bottles. Data: `type bottle`, detail `formula:120:30` (no new column, no API change). Families that never set
  the card see no change. Tests: unit (the detail, the server checks, the Settings rows through the built bundle) and 13 browser
  tests incl. layout at 393 / 375 / 360 wide and 852 / 700 / 667 / 560 high (failed without the stacked layout, with the word
  in the tile, and with the toast going after a tap). Next (stage 2): one feeding and the next side, Summary, questions, the
  default-update suggestion.

- Bottles **(owner)**: the "בקבוק" button is on the left of the nursing buttons (was on the right). Browser test (failed on the
  old order).

- Bottles, stage 2 **(owner, F18)**: a bottle within the merge window of a nursing (or of another bottle) is the same feeding,
  everywhere feedings are counted (Summary, the week, every question, the gaps and the next-feed estimate); the next side and
  left / right still come from nursing only. Summary with bottles: "האכלות" (all), "הנקות" (feedings with nursing; only when
  the family nurses), "בקבוקים", "מ״ל בבקבוקים" (eaten); nursing only keeps "הנקות (האכלות)". Questions: "כמה האכלות היום"
  says "מתוכן X עם בקבוק" only when the family both nurses and gives bottles; "ימין ושמאל" and "התקבצות הנקות" only with
  nursing; "מתי ההנקה הבאה" reads "מתי ההאכלה הבאה" with bottles; new "כמה בקבוקים היום, לעומת יום רגיל?" (count and ml),
  "כמה אוכלים מבקבוק?" (per bottle kind: a top-up and a formula bottle are different sizes; the trend of the last 3 days) and
  "כמה מההאכלות עם בקבוק?" (only with nursing and bottles, and never by itself: only when turned on by hand); "היום חריג"
  looks at the ml from bottles only when the family does not nurse. After a bottle, when the amount in the toast equals the 4
  bottles of that kind before it and is not the default: "חמשת הבקבוקים האחרונים היו 120 מ״ל. לעדכן את ברירת המחדל?" with
  "עדכון" (for both phones) and "לא עכשיו" (not asked again on this phone for that amount). Usage counts the new questions and
  the offer's answers. Tests: unit (episodes, the summary numbers, the new answers per kind, "היום חריג" with and without
  nursing; failed with bottles outside the episodes) and 8 more browser tests (Summary rows, the offer and its refusal, the
  questions with and without nursing; failed with bottles outside the episodes and with the share shown by itself).

- Bottles, the last two pieces **(owner, F18)**: Siri's "last feed" is the last feeding of either kind: a bottle says its
  kind and what was eaten ("ההאכלה האחרונה לפני שעה ו-10 דקות, בקבוק תמ״ל, 90 מיליליטר. הנקה הבאה: צד ימין"; English alike),
  nursing as before, the next side from nursing only, nothing about a side for a family on bottles only. The week in Summary
  has daily bars for bottles and for the ml eaten from them (the ml card across the whole width, so three-digit numbers fit
  their bars on a narrow phone). Tests: server (failed on the old answer) and browser (bars, numbers fit at 360 wide, failed
  with the ml card at half width; no bottle bars without bottles).

- Bottle window **(owner, from the phone)**: the quick amounts 60 / 90 / 120 / 150 are gone; the amount starts from the kind's
  default with − / + 10 only. Browser test (failed with the chips).

- Age **(owner)**: once the date of birth is set, "גיל: חודשיים ויום אחד" under the "סיכום" / "תובנות" switch; on the day
  the baby turns a whole number of months a quiet line at the top of Home's recent list, "🎉 היום <name> בן חודשיים" ("בת" for
  a girl; "שנה", "שנה וחודשיים" later; the end of a month counts as the day), not an entry and nothing bright at night.
  The week in Summary: no count of bottles (owner: the ml per day is enough). Tests: unit (the month day) and browser (the
  lines, girl wording, none on other days or without a date of birth; failed without them).

- The week's ml card **(owner)**: when formula and expressed milk were both given that week, each bar is in two parts (formula
  on top, expressed milk below, the number above is the day's total) with a key under the card; one kind: whole bars as before.
  The ml card moved to the end, so the small cards pair up. Tests: unit (ml per kind) and browser (the parts and the key; none
  with one kind; failed without the split).

## Performance session (in parallel with the features and families sessions)
- The owner's third sync log, read (26 November, one phone, a morning; `REFACTOR_PLAN.md` section 8): checks 1.0 to 1.8 s with
  the server at 0.0 (the phone network's floor); each "אין חיבור" on a return was the page reloading for a new app version (five
  were published that morning), which aborted the request and cost about 2 s; a tap took 1.1 to 4.2 s on the server, 0.5 to
  2.8 s of it not timed; a check ran right after every slow tap for nothing. Quota and capacity estimated from Google's quotas
  page: about 20 to 35 families at 75% of the daily properties quota (about 10 if they are heavy users).
- Server **(owner approved)**: a request finds the Events tab and counts its rows once (a tap did it 5 and 4 times), timed as
  `sheet`; the lock release is timed; the row count is read again after the lock is taken. The sync log names the new parts,
  shows "לא מדוד" for server time still not timed, and leaves out parts that would read 0.0. Same bundle on every family
  server; no API change. Tests: the built bundle in the fake Google runtime (a tap, a list, an edit and three taps: 1 and 1;
  failed on the old code with 5 and 4), a guard that rows written while waiting for the lock are seen, the log lines.
- App **(owner approved)**: a timer check that fell during an exchange that has just succeeded is dropped (one request less
  after every slow exchange); taps made meanwhile and every other kind of request still run right after. Engine test (failed
  on the old code: two requests).
- New app versions **(owner approved; agreed with the features session, whose files these are)**: a version that takes over
  while the app is on screen no longer reloads the page there (that aborted the return's check and cost about 2 s on every
  opening after a deploy); it is applied when the app is hidden, after the usage counts are kept, or at once on the next
  return if that moment did not run. The start after it counts as a return, not an opening. Browser tests (no reload on screen,
  reload when hidden, counted as a return; both parts failed on the old code) and unit tests.
- Pace of an untouched app **(owner: the full option)**: an app left open with nobody touching the screen checks every 30 s
  after 10 minutes and every minute after 30 (was 15 s for as long as it stayed open); the first 2 minutes after opening,
  returning or logging stay at 5 s. The next touch checks at once when the last check is older than 15 s (shown as "מתעדכן…",
  logged "נגיעה במסך") and brings back the 15 s pace; a touch that logs something carries the check in its own request. An
  hour open untouched: about 126 requests instead of 256. Tests: engine (the pace, the touch check, a tap carrying it even when
  the touch's timer fires late; each proven to fail when broken) and browser (a touch after a quiet minute checks, one right
  after a check does not; failed without the touch listener). The full list every 5 minutes is unchanged.
- Sync mark **(owner; in the features session's file, with its consent)**: after a quiet while (an opening, a touch on an app
  left open) "מתעדכן…" also says when the data was last updated, once that is older than a minute: "מתעדכן… · עודכן לאחרונה
  HH:MM" (Israel time, same muted colour day and night, one line, nothing moves). The time of a check that found nothing new is
  now stored when the app is left, so the next opening shows the real last update. Tests: browser (the words on opening after
  twenty minutes, failed on the old mark; one line and nothing moves at 360 x 560, day and night; the existing "never moves"
  test now also at 360 x 560) and engine (the time stored on leaving; failed without it). Screenshots day, night and 360 x 560.
- CI: a family test timed out on `dev` (the owner adds a family; seen before in the other family tests too) and stopped the
  ship before `main`. Reproduced locally (about once in 130 runs) and measured: the test's own family server took 29 s to close,
  because `close()` waits for open connections and the browser can hold one it opened in advance with no request yet. The mock
  server now also ends every open connection when it closes (`scripts/mock-server.ts`); 780 runs of the family tests without a
  failure afterwards. Not an app bug.
- CI, my test: "opening after a quiet while" failed on `main` (the features session's ship, which contained it): a check that
  finished just after the test moved the clock forward rightly made the last update fresh, so the plain "מתעדכן…" was correct.
  The test (and the 360 x 560 one, and the touch test) now let the server refuse requests while the clock is moved, so no check
  can succeed in between. Stable over repeated runs, also against the slow server.
- Sync mark **(owner)**: while an app left untouched checks only every 30 s or more (untouched for 10 minutes), the top
  says quietly how current the screen is: "עדכני לשעה HH:MM" (the last successful check; no turning dot); a touch brings back
  the usual pace and the words go at once. Same conditions as the other words in the mark (one line, nothing moves at 360 x 560,
  the muted colour at night). Browser tests day and night (failed without the words, and without the immediate update on a
  touch); screenshots day, night and 360 x 560.
- CI: "while an entry is being sent there is only a small dot" failed on `main` for the features session's commit. Cause (an old
  race in the test, made visible by CI timing): the test made every request take 12 s, and a regular check that slipped in just
  before the tap gave up after its own 10 s limit, so the app rightly said "no connection" and the tap went out about 25 s later.
  The mock server can now slow only requests that carry entries (`opsDelay`), and the test uses it. Proven with a check forced
  just before the tap: fails with the old delay, passes with the new one. Not an app bug.
- Script cache, stage 0 **(owner: as recommended)**: measurement only. The server answers `cacheProbe` (with its key; not used
  by the app) by timing a properties read next to script-cache reads and writes on keys of its own, which it removes again; the
  live test prints the numbers in its `TIMING` table (informational: a failure there does not fail the live test). Test: the
  built bundle in the fake Google runtime (times every step, leaves nothing behind, refuses a wrong key, moves no data; failed
  when the removal was broken). Same bundle on every family server; no change for the phones.
- Request counts **(owner: how many families the setup holds)**: the phone counts every request to the server and the entries
  it carries (`sync.requests`, `sync.ops`; in memory, sent with the daily usage beacon into the "שימוש" tab). The totals per
  family and a warning near the shared daily quota come from the families session. Engine test (failed without the count).

- Other families, the shared daily quota **(owner approved, with the performance session)**: every server runs as the owner's
  free Google account and they share one quota of 50,000 property calls a day; when it runs out every server stops until the
  next day, and nothing reports what is left. The phones already count their requests (`sync.requests`, `sync.ops`, from the
  performance session) and send them once a day to their own sheet's "שימוש" tab. New action `usageTotals` (numbers only: per
  day, requests, operations and phones; no names): the owner's admin key on a family's server, or the owner's own key on the
  owner's server; a family's own key gets `send_only`. The owner's feedback screen shows "עומס על השרתים (אתמול)": the owner's
  server and each family's, an estimate of the calls (requests + 2 x operations, `src/shared/quota.ts`; first written as requests + 3 x operations + 2 per
  phone and corrected the same day with the performance session's check against the server) and the
  total against 50,000, in warning colour above 75% or when one family is above 3 x the median (three servers or more). The
  numbers appear from the day after the phones have the counting version. Tests: core, the built family bundle, the estimate,
  and a browser test with the owner's server and a family's (the admin-only rule failed when taken out).
## Working model: one conversation with skills and agents (owner, 26 November 2026)
- **(owner)** The three parallel sessions (features, performance, families) become one conversation that runs the work and
  calls on their knowledge as skills. Reason: most of the friction was between the sessions (asking each other for files,
  ships that failed CI for another session, merges between session branches); one conversation sees every change before it ships.
- `CLAUDE.md`: how the work is run, the routine, the rules for every task and the lessons that apply to every area.
- Domain skills in `.claude/skills/` (`features`, `performance`, `families`): what each area owns, its rules that must not
  break, the owner's decisions in force, the traps met there, how to verify, what is open. First written from the docs; each
  session adds what only it knows before it closes.
- `close-task` skill: every task ends by writing its changelog entry, correcting and teaching the skills it touched, checking
  what agents reported before keeping it, and bringing `PROGRESS.md` up to date, so nothing lives only in a conversation.
- Agents in `.claude/agents/`: `perf-analyst` (a sync log or TIMING table against the baseline), `change-reviewer` (a diff
  against every skill it touches) and `ci-investigator` (a failed run or flaky test); each answers in a fixed format with a
  "Learned" part for the skills.
- Guides cannot go stale silently: `scripts/skills-check.ts` (and `tests/skills.test.ts` in `npm test`, so CI too) fails when a
  guide names a file that does not exist, and lists which skills own the files a task changed. Tests: the real guides, and the
  parser (paths, ownership, shared files, the fallback skill); the dead-path test failed with a renamed file.
- `PROGRESS.md`: "Working model" replaces the ownership list of the parallel sessions (now the "Owns" sections of the skills).
- Handoff: each of the three sessions added what only it knew to its skill (traps, decisions in force, the files it really
  owns, how adding a family goes end to end and where it fails, what the next sync log must show) and corrected it: the skill
  written from the docs said questions are on by default, while a question shows by itself only once it has enough data.
  `perf-analyst` now also checks a log for version reloads, the untimed part of a tap and the pace. Guides only: on `dev`.
- `PROGRESS.md` "Where we are" is now one list of open items for every area (waiting for the owner, waiting for daily use,
  on hold), not per session. The old session branches were checked against `dev` on a full clone: nothing is missing.
- CI: "Summary with nursing and bottles" failed on `dev` at 01:15 (Israel time): it seeded a feed "200 minutes ago", which
  was yesterday, so today's Summary had one feeding. Both Summary bottle tests now pin the page's day and seed fixed times
  (`pinPageDay`). The old test failed when run at 01:17; the new ones pass 10 of 10 then, and against the slow server. Not an app bug.

## 27 November 2026 (one conversation)
- Safety-net full list **(owner)**: in an app left open untouched the full list slows down with the checks: every 15 minutes
  after 10 minutes untouched and every 30 after 30 (was every 5 minutes for as long as it stayed open). A touch after such a
  slowdown, when one is due by the usual 5 minutes, makes the touch's check that full list (owner's idea: someone is looking, so
  the data is made whole now). In normal use nothing changes: the interval brings it unseen, a touch never shows "מתעדכן…" for
  it; a touch that logs something stays one request and the full list follows within 30 s. An hour open untouched: 3 or 4 full
  lists instead of 12 (about 118 requests instead of 126). App only; the server is unchanged. The interval's look is now an
  engine method (`fullLook`) so the unit tests reach it. Tests: engine (the delays, the interval's looks and a late look, the
  touch's full list, one request for a tap after a long while, none from a touch in normal use; each failed with its part
  broken), unit and browser suites normal and with `MOCK_DELAY=250`. The `change-reviewer` agent found the missing tap and
  interval tests and the "מתעדכן…" in normal use before the push.

- Usage of every server in one tap **(owner, F15 option B)**: under "משפחות נוספות" the owner's phone has "העתקת נתוני
  שימוש": every phone's counts and question states per day for the last 14 whole days (ending yesterday: the phones send only
  whole past days), from the owner's server and each family's (through its admin code), as one Hebrew text for a chat. The
  parents are "הורה 1" / "הורה 2" by their order in Settings ("הורה" for a name no longer there) and the phones are numbers:
  the server never hands out names or phone ids (new action `usageDays`, admin key only on a family's server, `send_only` for
  a family's own key; the privacy page already says the maker reads these counts). The copy hands the clipboard a promise
  (`ClipboardItem`), since iOS allows a copy only inside the tap; a server that does not answer shows "לא ענה" in the text.
  API: one new action, additive (older apps unaffected); a server change, so every server gets it, the owner's included.
  Tests: core (names hidden, phones numbered, the 14 whole days and their boundary, the family's key refused), the built
  bundle in the fake Google runtime (read back from the tab), the text, and a browser test with the owner's server and a
  family's (each failed with its part broken). The `change-reviewer` agent found no leak; its fixes before the push: the
  range ended today (13 days of data), the default had no real test, two Google calls untimed, a stale skill line.
- Decided **(owner)**: consent at install ("קראתי ומסכים/ה") on hold until more legal research (`BACKLOG.md`); moving a
  family's sheet to its own Drive not now, only when a family asks.

- "עומס על השרתים" can be copied **(owner)**: a "העתקה" button under the block copies it as shown (each server's line and the
  total). Browser test (the copied text; failed when the total was left out).
- The owner's fourth sync log, read (`REFACTOR_PLAN.md` section 8, log 4): every part of a tap is timed now ("לא מדוד" gone;
  finding the Events tab and its rows is about half to two thirds of a tap's server time), no return was cut by a new version,
  the pace and the touch check work as built. First request counts: 2% of the shared daily quota (the owner's server and the
  first family's). Script cache stage 1: not now **(owner)**, in `BACKLOG.md` to look at again.

- The owner's feedback list (four items) **(owner)**:
  - #4, bug: a wake-up marked by the other parent showed the name of who marked falling asleep (a sleep is one row with one
    parent). Now the wake-up's parent is kept in the sleep's detail (`woke:<name>`, only when it is the other parent; no new
    column) and the "התעורר" row in the recent list shows it (History unchanged, owner). An open sleep has no waker (cleared
    when the wake-up is deleted or undone); an edit keeps it. Only wake-ups from now on carry it. Tests: server (stored only for
    the other parent, kept by an edit, cleared when open again, any other sleep detail refused) and browser (the two names
    on the two rows); each failed with its part broken.
  - #5: "בחירת שאלות" lists every question for every family; one its kinds of feeding do not offer is off ("כבויה: לא בסוגי
    ההאכלה שבהגדרות. אפשר להדליק"), and turned on says there is not enough data yet. Nursing questions are listed for a family
    that gives bottles only too (owner; replaces the F18 rule that left them out). Tests: unit (the list, never shown by
    itself even with data) and browser (both kinds of family, every unfit question turned on); each failed when broken.
  - #3: the timeline keeps 06:00 to 06:00 rows so each night is whole (owner, as recommended), with a dashed midnight line in
    every row and a note under each title ("כל שורה: מ-06:00 עד 06:00 למחרת…" / "לפי יממה, מחצות עד חצות…"). Browser test
    (the line at 18/24 of the row, the notes; failed with the line moved); screenshots day, night and 360 x 560.
  - #2 (ideas of 23 Nov): already handled earlier (F15, F16, F17 parked, the age line); nothing new.
  - The `change-reviewer` agent's findings, fixed before the push: closing a sleep from the form (or "שכחתם התעוררות?")
    did not name the other parent (now it does); an edit or an undo of a deleted wake-up had no test (now both, each failed
    when broken); a sleep edit no longer resends the detail (the server keeps it, also a server or phone a version behind);
    an unsuitable question turned on never answers from data of another kind (cluster feeding from bottles, a share of
    bottles without nursing): it says why there is no answer; the midnight line follows each row's own length (the two
    daylight-saving days). Known for a few minutes after the deploy: a phone still on the previous version cannot change the
    wake-up of a sleep that names its waker (it shows "הנתונים לא תקינים") until it reopens; nothing is lost.
- Next feed **(owner)**: for a family that nurses, "למה כדאי לדעת" of "מתי ההנקה הבאה צפויה?" adds, softly, that a gap
  longer than usual can lead to engorgement, so one may consider offering a feed or pumping, and ask a lactation consultant
  or טיפת חלב. Not for a family that gives bottles only. Browser test (both families; failed with the condition removed).

## 28 November 2026
- Medicines whose course is over **(owner, feedback #6 and #7)**: after the dose that ends a course (X doses reached; on the
  last day of X days or "until a date", the day's amount complete) the toast after the Home button says "זו הייתה המנה
  האחרונה" with "העברה לארכיון" (6 s), and in the medicines window the same row appears under the medicine. When someone tries
  to give a medicine whose course is over, the confirm ("משך מתן התרופה הסתיים · לרשום בכל זאת?") also offers "העברה
  לארכיון", from Home and from the window. Archived, the medicine leaves Home and the window; its doses stay; the toast's "בטל"
  or Settings > תרופות brings it back (in the window: a line of its own with "בטל", since a toast would cover the window's
  buttons). The last dose: the Xth of X doses (an "as needed" medicine too); on the last day of X days or "until", the day's
  doses complete (every X hours: no further dose fits before midnight). An "as needed" medicine with a course of days or a date
  has no known last dose: only the confirm offers it. Known limit (as for the course's progress): the phone holds about 15
  days, so a course of more doses or days than that is never seen to end. Tests: unit (`endsCourse` for every kind of course
  and schedule) and browser (the toast and "בטל", nothing before the last dose, the confirm, the window's row and its own
  "בטל", vitamin D on Home); each part failed when broken. The `change-reviewer` agent found before the push: vitamin D on Home
  (its own logging path) missed the offer; every X hours could offer one dose early; the docs said no offer for "as needed"
  while X doses rightly gives one; the window's marks and toast after an archive.
- Tests: "archive and restore" in Settings seeded a dose on a fixed date (14 Nov) that fell out of the 14 days the app loads
  on 28 Nov and failed with no change; it now seeds yesterday.

- Checked **(owner)**: the merge window already runs from each press to the next (a third and fourth side 15 minutes apart are
  one feeding), and Home's feed tile and next side count from the latest press. Locked in by a unit test (failed when the
  window was measured from the first press) and a browser test of the tile.

- Vitamin D is an ordinary medicine in the app **(owner)**: Home logs it like any medicine (one path, the same rules, warnings,
  confirm and archive offer); its doses keep the stored type `vitamin_d` (old rows, the signed Siri shortcuts, older phones).
- Vitamin D for the first year **(owner)**: when the date of birth is set or changed in Settings, vitamin D gets the course
  "until" the day before the first birthday, unless the parents chose a course of their own (a family whose date of birth was
  set before gets it the next time the date is saved, or sets it in Settings > תרופות). Tests: unit and server (failed without).
- Courses longer than the ~14 days the phone holds **(owner)**: each medicine keeps the day its course started (new column
  `course_start` at the end of the Medicines tab), set at the course's first dose, shown and editable in the medicine form,
  cleared when the kind of course changes. X days count from it exactly; for X doses the phone asks the server once for the
  doses older than what it holds (new read-only action `doseCount`) and adds its own. Tests: unit (days and doses past the held
  days), the sheet in the fake Google runtime (the column read back), server (`doseCount`), browser (the start saved at the
  first dose and shown, cleared by another kind of course; 25 doses over 20 days counted as 21, 14 without the server's count);
  each failed when broken. API: one new action, additive; a server change, so every server gets it.
  The `change-reviewer` agent's findings, fixed before the push: a server that refuses the count (one a version behind) made
  the phone ask again on every re-render (450 requests in 1.5 s when the fix was taken out): a failure is now remembered for
  ten minutes and only a count re-renders; the day before the phone's window could be counted twice (the server counts up
  to it, the phone now only after it); the start is set by the server at the course's first dose, from the whole sheet (no
  longer a whole medicine record sent from the phone, which could overwrite the other parent's edit), and the answer carries
  the settings; a new kind of course on a medicine with doses starts today in the form (editable); a phone a version behind
  that saves the same kind of course keeps the start. The first dose of a course writes the settings once (about 0.1 to 0.5 s
  more on that one tap). Vitamin D's test now checks the toast of an ordinary medicine.

- Next feed **(owner)**: "מתי ההנקה הבאה צפויה?" counts from the LAST side of the last feeding (left 10:00, right 10:15, left
  10:30 with a usual gap of 2:30: about 13:00, was 12:30), and its usual gap is measured the same way, from the last side of each
  feeding to the start of the next, by part of the day; the card says "... בדרך כלל X אחרי סוף ההאכלה הקודמת". "כל כמה זמן
  מאכילים?" is unchanged (start to start). Test: unit with the owner's example (failed on the old code); browser wording.

- The owners' fifth sync log, read (`REFACTOR_PLAN.md` section 8, log 5): the slowed full list works (once in 15 minutes on an
  app left untouched, no full list on a touch that was not due); the phones see each other's taps within 3 to 5 s. Found: a
  tap's "לשונית ושורות" sometimes read more than the whole server time, because a timed call counted the time of another one
  inside it again. Fixed: nested timings count once (`src/server/timing.ts`; unit test failed with the old double count).
  Measurement only; the same bundle reaches every server.

## 29 November 2026
- The owner's feedback list: #6 and #7 were already live (28 Nov); #8, #9 and #10 recorded as F19 (a happier age line), F20
  (nursing length without a timer) and F21 (tummy time / activity) in `BACKLOG.md` "Next up", in that order, research first for
  F20 and F21. New agent `feature-researcher` (evidence, other apps, fit with the app, a data check, a draft proposal with the
  owner's decisions; read-only), listed in `CLAUDE.md`.
- **F19 a happier age line (feedback #8) (owner: variant C of three mockups)**: Summary's "גיל: X" became "🌱 <name> בן / בת
  <age>" (17 px, the text colour) with a quiet line under it, "היום ה-X שלו / שלה בעולם" (on the day of birth: "היום הראשון ...").
  New words `aged` / `his` in `words.ts`, `babyCalled` (the default name follows the sex: "התינוקת"), `lifeDay` in `labels.ts`;
  Settings keeps "גיל:". Tested: unit tests for `lifeDay` (day 1, months, leap day, the clock change) and `babyCalled`, and the
  Summary e2e tests (girl and boy wording, day 62 / 63) failed with the day count off by one and pass with it.
- **Saving tokens (owner)**: agents run on Sonnet (`model: sonnet` in the four agent files); one conversation per feature and
  one task at a time unless the owner asks; a new conversation reads only "Where we are" and the skill of the area (the resume
  prompt no longer repeats the rules of `CLAUDE.md`); `close-task` is sized to the task (a small task: changelog, progress, report).
- **F20 nursing length: research and a temporary check on the owner's phone (owner, 29 Nov)**: research (`feature-researcher`):
  clinics ask for feeds a day, diapers and weight, not minutes; no app found that estimates length from switching sides. The owner
  cannot export the sheet, so the feasibility check runs on the phone: Settings > מתקדם > "בדיקת אורך הנקה" (only with a sheet
  link, so only on the owner's server), numbers only and "העתקה" (`src/shared/nursing-check.ts`, `NursingCheck.tsx`). It counts
  switches to the other side with no entry between by gap (including how many are 21 to 59 minutes, the owner's question: they
  expect none, which would confirm the 20-minute merge window), every gap between feeding presses, and medians at caps 20 / 30 / 40
  by day / night and first / second half of the days. Tests: unit tests (they caught an off-by-one in the 21-59 count) and an e2e
  pair (no button without a sheet link; the copy holds no times or dates), the gate proven by removing it. The mock server gives
  a sheet link on `__control?sheet=1`. Temporary: removed once F20 is decided.
- **F20 nursing length without a timer, built (owner, 30 Nov)**: a new question in "תובנות", "כמה זמן נמשכת כל הנקה?"
  (card A, owner): "כ-X דק׳ בדרך כלל", "רוב ההנקות: בין Y ל-Z דק׳", a quiet chip (last 3 days against the 4 before: "≈ דומה
  לימים שלפני", or longer / shorter by 2 minutes or more, each part with at least 8 sides) and the basis. A side lasts until
  the press on the other side, 2 to 20 minutes later with no entry of any kind between (`sideLengths` in `questions-data.ts`):
  every side but the last of a feeding (owner: right, left, right measures the right and the left); over 20 minutes is a pause
  too long for this statistic only, the merge window and the feedings are untouched (owner). Off until 20 sides in the 7 full
  days; listed but off for bottle-only families. No separate trend card (owner: the chip is enough, a card about shortening
  could worry). "מה זה אומר?" explains the method in five lines. Usage name `nursingLength` added at the end. The temporary
  check screen and its mock switch are removed. Tested: unit tests (the 20-minute edge, an entry between, the trend at 2
  minutes, too few sides for a trend) failed with the limits moved and pass; e2e for the card and its explanation; the
  question counts in the insights and bottles tests updated (14 shown, 17 listed).
- **Privacy check: two pushed merge commits exempted (owner, 30 Nov)**: a parallel session merged with `git pull`, whose default
  message names the remote address with the account name (no baby's data, nothing that the repository and site addresses do
  not already show); the history scan then failed every `dev` run and stopped F20 before `main`. Pushed history is not
  rewritten, so the owner exempted exactly those two commits by full sha (`EXEMPT_COMMITS` in `scripts/privacy-lib.ts`, each
  with its reason); the tree, the build and every other commit are still checked. Tested: with the account word read at run
  time from the commit (never written in the repository) the check passes, and with `PRIVACY_NO_EXEMPT=1` it fails on both
  commits without showing the word; a short sha is not exempt. Rule in `CLAUDE.md`: never `git pull`. The other session was told.

## 30 November 2026: F21 tummy time
- **(owner)** F21 went before F20 (owner's order); researched twice with `feature-researcher` (guidance, other apps, the long
  run after tummy time), every quote checked on its page. Decisions in `docs/BACKLOG.md` F21.
- An unknown event type now shows as a neutral "רישום" (📝), not as vitamin D: a phone a version behind showed any new type as
  vitamin D (label and icon only; doses are counted by type). Test: `tests/labels.test.ts` (failed with the old fallback).
- New event type `activity`, detail `tummy:<minutes>` (0 = under a minute, up to 60), no end, no new column; the server
  refuses anything else. Family settings `tummy: {on, goal}` as Settings-tab rows `tummyOn` / `tummyGoal`, missing = off, so
  family servers show nothing new until a family turns it on.
- **(owner)** Settings, new section "פעילות": a switch "זמן בטן" shared by both phones, a goal in times a day (בלי, 3 to 8),
  and an icon chosen on each phone (🦭 by default; 🐢 🐸 🐛 🐻).
- **(owner)** Home: while on, a quiet link "<icon> זמן בטן" with the goal as dots (or "· N" without a goal) on the line of "+
  הוספה בדיעבד", no button or row of its own (tested at 393 x 852, 375 x 667, 360 x 560: one line, buttons 56 px, nothing
  scrolls; the test failed with the link on its own row). It opens a window: today's times and minutes, chips פחות מדקה /
  דקה / 2 / 3 / 5 / 10 / 15; one tap logs it now (no timer, owner) with the usual toast ("היה לפני", "בטל"); fixed in the list.
- **(owner)** "מה זה זמן בטן? מה אומרים המקורות": the Ministry of Health's line on each baby's own pace on top; the Ministry's
  ways to encourage movement and play for the baby's age band (opens at the age, any band can be browsed, never the
  milestone lists); "כמה זמן?" with the Ministry (one to two minutes at first), the AAP and WHO (translations marked); every
  source with its link and date, the not-advice line and "המקורות נבדקו". Data in `src/app/tummy-sources.ts`; keeping it
  current is F21b.
- Summary: a "זמן בטן" row (times, minutes under them) while on or when the two days hold some; History: a "זמן בטן" filter on
  the same terms; the add / edit form offers "זמן בטן" with its minutes (a new one asks for them before saving).
- Usage names `log.tummy`, `tummy.window`, `tummy.sources` added at the end.

## 3 December 2026: backlog decisions
- **(owner)** F1 (a double entry by both parents) approved: the next feature, in its own conversation, proposal and mockups
  first. F2 ("since the last diaper") removed: room on Home is precious and the owner sees no value in it. F9 (a report for
  the pediatrician) is part of F17: the goal is to come prepared to the pediatrician or טיפת חלב.
- F3 (today's counts on Home): the owner is not sure it is worth it; four mockups on the real Home, day only (owner: no other
  themes for now), sent for a decision: a line under the tiles, counts in the feed tile and on the diaper buttons, on the line
  of "+ הוספה בדיעבד", a quiet line at the top of the recent list. Made with a temporary `e2e/zz-*` spec, deleted after.
- F12 (wake windows) explained to the owner; no decision yet.
- **(owner)** F3 dropped: none of the mockups adds more than it takes from Home. F12: deep research first; if anything,
  an insight, not a toast.
- F12 researched (two `feature-researcher` agents; the main quotes re-checked by curl): no authority gives awake-time
  numbers, tired signs and "predictable after about 3 months" instead; apps adjust an age table with the baby's sleep.
  Proposal (a card from the family's own data, a temporary data check first) and the owner's decisions in `BACKLOG.md` F12.

## 4 December 2026: F1 a double entry by both parents
- **(owner)** When the other parent logged exactly the same kind up to 5 minutes before (פיפי is not קקי, the same nursing side,
  a bottle of the same kind, tummy time; sleep and medicines have their own guards), the toast after the tap says "👥 כבר נרשם
  ע״י X לפני 2 דק׳" in a row of its own with "מחיקת הרישום שלי" (it takes this entry back like "בטל"; then "נמחק · נשאר הרישום
  של X"), in place of "היה לפני" and the bottle amount; 6 s, outlined. No blocking dialog.
- The other entry may arrive only with the tap's own sync answer (both tapped at once): the toast is checked again at every
  change while it is up (`watchDouble` in `actions.ts`, at most 30 s). Only the later of the two entries (start, then id) is
  warned, so two phones never both delete and one entry always stays (`src/app/double.ts`).
- Usage names `double.shown`, `double.delete` added at the end. Tests: `tests/double.test.ts`, `e2e/double.spec.ts` (the late
  check and the other-parent rule each broken once to prove their tests).

## 4 December 2026: F12 awake time between sleeps
- **(owner)** A new question in "תובנות", "כמה זמן ערות בין שינה לשינה?" (`Wake windows`): the usual awake time by day
  ("כ-2:10 שעות בדרך כלל, ביום", "רוב הפעמים: בין ... ל-..."), the first of the morning after the night, and three parts
  (07:00 to 11:00, 11:00 to 15:00, 15:00 to 19:00, by the wake-up), from the family's own sleeps only, never an age table.
- **(owner)** From 3 months only: it needs the date of birth, counts only gaps whose sleeps began on or after the day of 3
  months, and shows by itself only once stable: at least 20 gaps from 5 days or more, the middle half no wider than 60% of
  the median (`awakeTimes`, a new `gate` on questions). Turned on by hand earlier it says why (no date of birth, the day of
  3 months, too few days, not stable yet), with no count ring. "מה זה אומר?" has a part "למה רק מגיל 3 חודשים" (MoH: no
  body clock before 3 months; CPS: more predictable after) and a "מקורות" list with both links and dates
  (`src/app/sleep-sources.ts`, checked 4 Dec). Not counted: night wakings, gaps under 15 minutes or over 6 hours, gaps
  touching a sleep under 20 minutes, overlapping or nested sleeps.
- Usage: question `awake`; `seen.awake`, and `seen.nursingLength`, which F20 missed (its card views were not counted).
- Tests: unit (`tests/awake.test.ts`: the 3-month day, no birth date, too few days, too wide, every exclusion, the first
  window's two conditions, the gate over the count; each rule broken once and caught) and browser (`e2e/awake.spec.ts`: the
  card, the explanation and its links, before 3 months, no birth date, 360 wide; the age gate and the links broken once and
  caught); the full suite and the slow server. The `change-reviewer` agent found before the push: a night that began before
  the day of 3 months was counted, a sleep nested in a longer one made a gap, and the first window's rules were half
  proven; all three fixed with tests.

## 4 December 2026: sync log 6 and nine days of usage read (no code change)
- Log 6 (one phone, 3 Dec evening): checks 1.0 to 2.0 s and returns 2.0 to 2.7 s with the server at 0.0 to 0.1, as before; the
  tap's timed parts add up (the nested-timing fix holds); three 10 s timeouts between fast successes: the phone's network.
  Found while reading: a log row's time is the end of the exchange (`REFACTOR_PLAN.md` section 8, log 6; `perf-analyst`, checked
  against `engine.ts`).
- Usage: 4% of the daily quota yesterday (2,143 of 50,000), about 20 to 25 families of room at 75%; script cache still not needed.
  The nursing-length question showed no views because its counter was missing (already fixed with F12, live 4 Dec). Insights
  cards are seen less the lower they sit (the first two about 18 times in 30 Nov to 3 Dec, the last about 3). Tummy time was
  used on the day it was turned on (30 Nov) and not on 1 to 3 Dec. Deletions on the busier phone were 3 to 5 a day before F1
  (a baseline for "רישום כפול").

## 4 December 2026: F22 a bottle without a measured amount (feedback #12)
- **(owner)** With nursing beside the bottles there is no real daily amount to measure: per bottle kind, Settings has
  "ללא מדידה" (the amount control is hidden) or a default amount. A kind already on keeps measuring (no silent change); a kind
  turned on from now, whose choice was never made, starts as "ללא מדידה" (`formulaMeasure` / `expressedMeasure`, missing =
  measured; Settings rows `measureFormula` / `measureExpressed` at the end of the tab).
- The detail is the kind alone (`formula`), no new column. One tap logs it; the toast offers "+ כמות" (the kind's default, then
  − / +); the bottle window and the edit form choose "ללא מדידה" / "עם כמות" (the window stays for choosing the kind, owner).
- Counts of bottles and feedings take every bottle; ml totals, the ml-today question (only days with every bottle measured;
  today not compared while it has one), bottle size, the week's ml bars (titled "רק מה שנמדד", or the count of bottles when
  nothing was measured) and the default-update offer take measured bottles only. Summary: "180 (ועוד 2 ללא מדידה)". Siri says
  the bottle without ml.
- Compatibility: a phone a version behind leaves such a bottle out of its counts until it reloads; its settings patch (no
  choice) keeps the stored choice (`saveSettings`). In the minutes between the new pages and the server (and the family server
  after it) a bottle explicitly chosen "ללא מדידה" would be refused by the old server; turning the choice on is dropped there
  too, so nothing is logged without an amount until the server is new.
- Owner, after the screenshots: asked to drop the window and the toast's amount for an unmeasured kind, then took it back: the
  behaviour shown is accepted. #11 (pumping) dropped by the owner.
- Tests: unit (format, settings round trip through the server and the sheet, the day's totals, the questions, labels, Siri),
  browser (`e2e/no-measure.spec.ts`), each new test broken once; three F18 tests updated where F22 replaced their rule. The
  `change-reviewer` agent found that one unmeasured bottle broke the run behind the default-update offer: fixed with a test.

## 5 December 2026: F24 a soft, pastel look by day (Home and the shared pieces)
- Why **(owner)**: another parent's baby app looked friendlier; the owner asked for a softer look that feels like a
  professional app for parents. Research: App Store screenshots of eight leading trackers (none uses emoji; one colour per
  activity everywhere; colour in the icon and a light tint, the text neutral; white cards on a warm off-white background).
  Four rounds of mockups on the real app (round 1 "clunky, web app"; the owner's choices after each in `docs/BACKLOG.md` F24).
- Built, by day only (night keeps its look; every rule is under `html:not([data-theme='night'])`): new colours (ink text,
  soft violet accent), the Rubik font (SIL OFL, bundled in `src/app/fonts/` and precached for offline use: `globPatterns` now
  takes `woff2`), the status tiles as one white card with hairlines, each big button in its colour family (`toneOf` in
  `labels.ts`, classes `t-*`) with the emoji in a coloured circle (a pill for two) above the label at every height, the next
  side's tag as a white pill and a violet ring, "התעורר" in morning colours (owner: the night colours read as "still
  asleep"), tummy time as a button of the grid beside the medicines, its dots under the label (owner: in plain sight as a
  gentle reminder, the other parent forgets it; this replaces F21's "a quiet link, never a button"; first built as one
  white card shared with "הוספה בדיעבד", then the owner chose this, two white buttons side by side as the fallback),
  "+ הוספה בדיעבד" as a white button the width of the screen; the status card (owner): "האכלה אחרונה" where the tile has
  room, the sleep tile without a title (its sun or moon on top), no dot on the medicine tile and "עדיין לא קיבל / קיבלה"
  instead of a bare "עדיין לא" (both themes: words, not colours); the recent list as a white card with a light colour circle per icon,
  a softer toast and a frosted tab bar, and borderless cards, chips and switches on the other screens. Short screens: up to
  620 px the four button rows are equal and the list shows about two rows, so every button keeps 56 px.
- Shipping: `main` failed once on `e2e/double.spec.ts` (F1), not on F24: the test seeded the other parent's entry after
  install and a check the phone runs just after install could bring it before the tap. Reproduced by holding that request
  until the seed; the test now taps first, holds the tap's sync at the server and seeds meanwhile (passes 20 of 20 under
  load and under the forced timing; fails when the app stops watching after the tap).
- The way back **(owner)**: the old look and the steps to restore it are in `docs/design/README.md` (with screenshots).
- Kept as they were **(owner)**: the order (buttons, then the list; the toast at the bottom: round 3 tried them the other way),
  the emoji (an icon set of our own is F25), no "time since" in the buttons (F2 / F3 already said no).
- Tests: `tests/labels.test.ts` (tones), `e2e/soft.spec.ts` (by day: tint, circle and icon above the label for every button
  at 852 / 667 / 560 with two and three feed buttons, pill for two icons, the next tag clear of the icon, morning colours,
  tummy time beside the medicines or alone in their row, the status card's words, the list's circles, the font loaded; at night none of it), each broken once. Found on the way: a rule that
  removed the last row's line made a one-icon row 1 px shorter than a two-icon row (now a transparent line); a narrower icon
  column put two icons off centre (the 40 px column kept); a "fails without the change" check passed because the three-button
  feed row already stacked its icons: the test now covers two buttons too; the real build's screenshots showed the night's
  violet border still around the morning "התעורר" (a rule of its own outranks the day's `.big`): now transparent, tested.

## 6 December 2026: F26 light motion
- Research (an agent, checked against the code): no tracker's motion is described anywhere public; iOS applies `:active`
  only when the page has a touch listener, so the old `.big:active` shrink most likely never showed on the phones;
  `prefers-reduced-motion` follows iOS Reduce Motion; transform and opacity only. A prototype was recorded on the real app
  (day before / after side by side, three times slower, night) **(owner request: a short screen recording)**.
- Decided **(owner, 6 Dec)**: the press, the toast, a new row in the recent list and the tummy dot; the windows rise like
  the toast; no tab fade; night the same as day; a switch per phone in Settings.
- Built: `src/app/motion.css` (all under `prefers-reduced-motion: no-preference` and `html:not([data-motion='off'])`):
  press 0.95 / circle 0.9 and a pop with the existing `flash`; the toast rises 12 px in 220 ms and fades out in place (its
  box never moves during the tap shield); a row new since the last render slides 10 px and fades in (300 ms; the other
  phone's keeps its glow); the tummy dot that just filled pops (each dot its own `<i>`); a window's backdrop fades in and
  its sheet rises 40 px (260 ms), a centred confirm grows from 0.96. A passive `touchstart` listener on the document so
  iOS shows `:active`. Settings > "תצוגה והתנהגות" > "תנועות עדינות" ("פועלות" / "כבויות", `prefs.motion`, this phone
  only). Home first shown (opening, a tab) moves nothing; a row or dot that comes with the first sync after opening does.
- Tests: `e2e/motion.spec.ts` (each motion, the toast box not moving, no tab fade, night, the switch kept after a reload,
  Reduce Motion); proven to fail without `motion.css` (all six) and with the switch disconnected. The suite now runs with
  Reduce Motion (`playwright.config.ts`): five layout tests measured a window while it was still rising; `motion.spec.ts`
  and `home.spec.ts` (taps, the toast and its shield, the double-tap guard) turn the motion back on.
- Review (change-reviewer agent, checked by reproducing): a dot popped on a log beyond the goal, and a row that only came
  into view (a delete brought up the 11th) slid in; fixed (the filled dots, not the times; a row older than the oldest
  shown in a full list, or more than three at once, does not move); each proven by a test that failed without it. The
  switch "כבויות" now also stops the older press shrink; the other phone's glow stays (a colour, not a motion).
- Not shipped yet: F24 stage 2 (another session) is on `dev` waiting for the owner, and a ship takes all of `dev`.

## Habits that paid off
- After adding a regression test, break the fix temporarily and confirm the test fails.
- Run the browser suite against a slow server; timing bugs only show there.
- Read real screenshots / the owner's screen recordings before changing layout code.

## 6 December 2026: F24 stage 2, History and Summary (with insights) in the soft look
- Why **(owner)**: the same look as Home on the screens parents read; three rounds of mockups on the real app, the owner's
  choices in `docs/BACKLOG.md` F24.
- History: the filters are toggles, several kinds together; "הכל" clears them (labels `toggleFilter` / `inFilter`);
  "תרופות ותוספים" in place of "ויטמין D ותרופות" **(owner)**. When the chips do not fit one row (measured with a
  ResizeObserver), "הכל" stands on a row of its own and the kinds below, no sideways scroll **(owner)**. The day arrows
  pointed inward in both themes since the start (an RTL line mirrors "‹" / "›"): the buttons are set LTR. By day each
  day's entries are one white card (`gfirst` / `glast` on the rows), the icon in its colour family in a pill as wide as two
  emoji need, the column as wide as the pill, the time bold on the left.
- Summary by day: the age in a white card; the table as cards by subject (האכלה, חיתולים, שינה, תרופות ופעילות) with a
  heading in the subject's colour, "היום / אתמול" once above, the numbers in the same two columns (night: one table, the
  headings hidden). The timeline in a white card with a layer switch **(owner)**: sleep, feeds and diapers, several together,
  sleep and feeds by default, each on or off; ours: remembered on the phone (`timelineLayers` in prefs), the last one on stays
  on, the key shows only what is on. The count cards in their colours. Insights option A **(owner)**: each section's heading
  a soft band in its tint, its chips, bars and "מה זה אומר?" in its colour (`CAT_TONE` in `questions.ts`, class `isec`).
- Tests (each failed without its change): `e2e/history.spec.ts` (toggles, the chips at 393 / 360 / 700, the arrows by the
  ink of the glyph in a screenshot, the day cards, pills and alignment), `e2e/soft.spec.ts` (Summary cards, age, timeline card,
  count colours; night as before), `e2e/insights.spec.ts` (layers; section colours; the older diaper-dot tests now turn the
  diaper layer on, since it is off by default), `tests/labels.test.ts`, `tests/config.test.ts`.
- Shipped with F26 (built by another conversation; the owner approved both together) in `8dceac9`: LIVE TEST PASSED,
  servers unchanged since 5a0dd37. Left for later: Settings in the same look; F25 icons.

## 6 December 2026: two fixes after F24 stage 2 (owner)
- The glow of an entry from the other phone was a square across the row and showed past the round corners of the recent
  list's card by day: by day it is now a rounded shape inside the card, drawn behind the row (`.rrow.new::before`); night
  keeps the row's glow. Test (`e2e/home.spec.ts`) checks every point of the glow's corners against the card's corners; it
  failed without the fix and also fails for a square glow (38 points outside).
  It then failed in CI only: it measured while the row still eased in from 10 px above (F26, 0.3 s); it now waits for the
  row to be in place (proved by slowing the ease-in to 3 s: fails without the wait, passes with it; 12 of 12 under load).
- History's filter "זמן בטן" is now "פעילות" **(owner)**; test in `e2e/history.spec.ts`, failed without it.
- "העתקת נתוני שימוש" moved from the feedback screen ("משפחות נוספות") to Settings > מתקדם > סנכרון **(owner)**, shown only
  on the owner's server (a family's server never sends the sheet link; the same check as "פתיחת הגיליון"). A family's phone
  sees neither it nor any feedback list (send-only, as before; its server answers `send_only` to `usageDays` and to the
  list). The mock server sends a sheet link with `__control?sheet=1`. Tests in `e2e/families.spec.ts` failed without it.


## 6 December 2026: F24 colours apart and Settings as a list of categories (owner)
- Colours by day, option A **(owner)**: feeding apricot, sleep a clearer indigo, "כללי" / other slate; and **(owner)** every
  kind on Home clearly apart from every other (two greens were close: "פיפי + קקי" and tummy time, now teal). The palette is
  the `t-<tone>` block at the end of `styles.css`; insights, History and Summary take the same tones. Test in
  `e2e/soft.spec.ts`: every pair of Home kinds by CIE76 deltaE (circle 12 or more, tint 6 or more); it failed on the old
  palette with 7 close pairs (smallest 4.3 / 2.0), now 13.5 / 6.2.
- Settings option 2 **(owner)**: the screen opens on a list of six categories (icon in its colour, title, a line of what is
  set); each opens its own page, "› הגדרות" returns to the list; tapping the Settings tab starts over at the list (as
  before: the screen remounts); a theme reload reopens the category that was open (`cat` in the saved nav,
  `openSettingsCat` / `restoreSettingsCat` in `Settings.tsx`). The pages in the soft look by day: icon circles, segmented
  choices, soft fields, a full-width save, the actions as rows; night as it was. The owner expects parents to open Settings
  rarely. Tests: `e2e/summary-settings.spec.ts` (the list and its lines; failed without the change), `e2e/pwa.spec.ts`
  (the category comes back after the theme reload; failed with the restore line removed); 16 spec files now open a
  category through `openSettings(page, cat)` in `e2e/helpers.ts`. Two scroll tests run at height 560 (one page is short).
- Backlog: F27 onboarding for a new family (what is needed to start, instead of Settings) **(owner)**, research first, later.

## 6 December 2026: Settings, merge window under feeding and medicines without a page in between (owner)
- "חלון איחוד הנקות" is now "חלון איחוד האכלות", in the feeding category **(owner)**; its line says nursing and bottles
  (a bottle joins a feeding too, F18). Display and behaviour has no save button any more (all its choices apply at once).
- "תרופות" in the list of categories opens the medicines screen itself **(owner: the page with one button that led to it was
  a needless step)**; its way back is the same "› הגדרות" as every category page, back to the list; as a category it also
  comes back after a theme reload. Tests: `e2e/summary-settings.spec.ts` (the window in feeding and not in behaviour; the
  medicines screen right after the tap), both failed without the change; `e2e/pwa.spec.ts` now scrolls display and behaviour
  in a 480 px window (the page is shorter now, and shorter still at night).
- Fix (found by CI on `dev`, `3ad05a2`): the theme-reload test lost Settings' scroll once. Opening a category resets the
  scroll to the top in an effect that ran after paint, so a scroll made right after the page appeared (the test's, or a
  quick finger on a slow phone) could be undone, and the reload saved 0. The reset now runs as the page is drawn
  (`useLayoutEffect`) and not on mount (a fresh tab starts at the top; a theme reload restores its place). Proven by forcing the
  timing (`e2e/scroll.spec.ts`, a scroll in the same moment the category opens: 0 without the fix, 40 with it); my first
  "reproduction" under a CPU slowdown had run a stale build and was not one. Also new: a scrolled list opens a category at
  its top (failed without the reset).

## 7 December 2026: night in the new look; Home tiles centred, one size, the next side clear (owner)
- Night had kept the old look almost whole **(owner: "a bug"; the look must be the new one, only the colours change)**. The
  soft-look rules now apply in both themes (`html:not([data-look='old'])`, the same weight as the old day-only prefix);
  every light colour that was hard-coded is a variable with a night value: cards in the night's surface, a hairline where
  day has shadows, one dark circle for every kind (nothing bright in a dark room), the red tint through the same variables.
  "התעורר" keeps the night's filled button. Test (`e2e/soft.spec.ts`): every screen's pieces have the same shape and size by
  day and at night and nothing is white at night; failed without the change. The tests that said "night as it was" now
  check the night's colours.
- The three status tiles hold their lines in the middle, across and down **(owner)**; test failed without it (it first
  passed on the old look by counting an empty line: it now counts lines with words).
- The nursing, diaper and sleep buttons one size **(owner)**: the feed row was 1.15 of the others; medicines and tummy time
  stay smaller. The smaller button style starts below 112 px rows (was 130), so a tall phone keeps the full size.
- "הנקה הבאה" at a glance **(owner)**: the button in the stronger shade of its colour, a 3 px ring, a filled tag in the dark
  shade, the icon on a light circle. Tests for both failed without the change.
- Shipping was first refused by the session's permission check (a push to `main`); the owner then approved it in words.
- The feed tile **(owner, 7 Dec, option 3 of a mockup)**: "לפני 1:24" and below it "בצד שמאל" / "בצד ימין" (it was
  "לפני 1:24 · שמאל", which broke unevenly for "שמאל"); a bottle keeps "לפני X · 🍼" on one line. Test in
  `e2e/home.spec.ts`: the time on one line, the side whole on the line below, at 393 / 375 / 360; failed without it. In the
  full run, "an edit of the wake-up keeps who marked it" failed once under load (unrelated; 8 of 8 alone): watch it.
- Settings "מתקדם": "🐞 משוב" sat in the middle of its row (the row's `space-between` with only one child before the
  chevron) **(owner, 7 Dec, a screenshot)**: the rows now start at the reading edge with the chevron pushed to the far
  end. Test in `e2e/feedback.spec.ts`: every advanced row starts at the first row's edge, by day and at night; failed
  without it. Also: two tummy time tests in `e2e/motion.spec.ts` seeded logs "30 / 60 minutes ago", which just after
  midnight fell on yesterday (failed 8 of 8 at 00:40) -> they pin the page's day and seed at 11:00 / 11:30 of it.
- Home's recent list: the "💧💩" pill touched "פיפי + קקי" (the pill is wider than its 40 px column) **(owner, 7 Dec, a
  screenshot)**: the icon column is 48 px with a 10 px gap, so every label moves a little and they stay aligned. Test in
  `e2e/home.spec.ts`: every pill at least 8 px from its label, labels at one edge, at 393 / 360 and at night; failed without it
  (3 px).
- **F17 step 1: questions for the visit (owner, 7 Dec)**: Summary has a third part "לביקור" (the switch "סיכום | תובנות |
  לביקור"); both parents add questions for the next visit to Tipat Halav or the pediatrician; under each one who added it and
  when ("היום", "אתמול", "לפני 3 ימים"); ✕ deletes one at once; "מחיקת כל השאלות" (small, quiet, on the left, **owner**) asks
  once ("למחוק את כל 3 השאלות?") and deletes only the questions shown (one the other parent added meanwhile stays). Kept in
  the sheet's own tab "שאלות לביקור" with three new API actions (`visitList`, `visitAdd`, `visitDelete`; additive: no
  `API_VERSION` change), read when the part opens and kept on the phone (per server) to show at once: **owner** chose this over
  the settings (whose copy in the script properties is capped at 4000 letters: questions there would make every request read
  the sheet) and over the sync (larger change, a cost on every check). Adding and deleting need a connection; the other
  parent's question shows the next time the part opens. Not log data: the revision does not move; family servers: their own
  key only (the admin key is refused); every family server gets the actions with this bundle. The report (step 2) comes next.
  Tests: `tests/visit.test.ts` (lock, retry stored once, delete only the ids sent, limits, family gating), `tests/gas.test.ts`
  (the tab, made by the first question, a formula-like text kept as text), `e2e/visit.spec.ts` (two phones, delete all with
  ask and the question added meanwhile, a refused add keeps its text, the phone's copy first, layout at 360 x 560). A server
  that deleted every question failed one unit and two browser tests. The `change-reviewer` found three races, fixed with a
  test each that failed on the first version: an edited question sent after a lost answer reused the id and was dropped as
  a duplicate (a new id when the text changes); a failed delete restored the whole earlier list, bringing back another
  question deleted meanwhile (only its own question comes back); the phone's copy was not tied to a server.
- Test tools: `main` failed on `2e79d53` once with "socket hang up" in `e2e/home.spec.ts` "an edit of the wake-up keeps who
  marked it" (the test's own call to the mock server; the `dev` run of the same commit passed; noted before as "failed once
  under load"). A `ci-investigator` could not reproduce it (30 of 30 under CPU load, and with a slow mock) and measured the
  test's connection idle about 6 s behind a toast, past Node's 5 s keep-alive: the likely but unproven cause. Hardening: the
  mock keeps idle connections 65 s, and `api()` in `e2e/helpers.ts` retries a dropped connection (`maxRetries: 2`; shown
  with a server that drops the first request: fails without, passes with). No app change; nothing reached the phones from
  the failed run (pages, prod and families stayed on `253f994`).
- **F17 step 2: the visit report (owner, 7 Dec)**: under the questions in "לביקור", "הדו״ח מתאריך" (the phone's date picker
  and a "7 ימים אחרונים" chip) with the basis "מ-29 בנובמבר עד 5 בדצמבר · יש רישום ב-7 מתוך 7 ימים", then "השבוע במספרים":
  a card per subject in its tone (feeding, diapers, sleep, medicines and activity), "בדרך כלל X" and "בין a ל-b" (median
  and middle half over days with any entry), never a norm. Rows: feeds per day, the gap between feeds, minutes per nursing
  side (from 8 measured sides), bottles, night feeds (feedings after the merge window starting 19:00 to 07:00, per night with
  any entry), pee and poop per day ("פיפי + קקי" one of each), the last poop, sleep per day, the longest night stretch and
  night wake-ups **(owner's definition)** with "מתוכן X קצרות מ-10 דק׳", each medicine (days given, or doses), tummy time.
  Missing data is said in the row ("אין רישום", "צריך לפחות 4 לילות (יש n)"). Counting in `src/shared/visit-report.ts`,
  words in `src/app/visitRows.ts` (for step 3's copy). Found on the way: the real screenshots showed "בקבוקים ביום: בדרך כלל
  0" for bottles on 2 of 7 days -> said as "ב-2 מתוך 7 ימים"; the `change-reviewer` found an old date fetching years of
  entries, every date asking again for the 14 days held, and a failed fetch shown as days with nothing logged -> at most 92
  days back, only the missing days fetched, "טוען את הימים…" / "חלק מהימים לא נטענו" with "לנסות שוב" (`ensureRange` now
  returns whether the days came). Tests: 8 unit tests (`tests/visit-report.test.ts`) and 3 browser tests; the bottles row
  and the fetch each failed without their fix (the build compiling). Guides: the features skill condensed from 248 to
  about 150 lines, its area traps moved to `.claude/skills/features/traps.md`. Left: editing a question (waits for the
  owner), step 3 (copy), the date picker stopping at the date of birth.
- **The first ship of step 2 stopped before `main` (7 Dec)**: in CI's normal-speed run both report tests showed "חלק מהימים
  לא נטענו" (the slow run passed; never locally, even under full CPU load). A `ci-investigator` found it: the sync that
  follows install (its answer carries the list) landed late, while the older days' `list` was in flight, and the engine's
  `epoch` check dropped that answer as possibly stale. Not only a test problem: Summary, Insights and the week view lost the
  older days the same way, silently. Fix: `ensureRange` asks again (up to 3 times) when only overtaken by a sync; offline
  or refused still fails. Proven by holding that sync's answer until the list is asked for: a unit test
  (`tests/engine.test.ts`) and a browser test fail without it (the browser one with CI's exact symptom) and pass with it;
  the test that counts requests now starts from a quiet phone. Nothing reached the phones from the stopped ship.
- "🐞 משוב" is a Settings category of its own, above "מתקדם", with "באג, רעיון או שאלה" under it and a colour of its own; it
  opens the feedback screen itself, whose way back is "› הגדרות" **(owner, 7 Dec: to make feedback easier and used more;
  the button inside "מתקדם" is gone)**. The screen and the owner's parts in it are unchanged; opening it still counts as
  "מסך משוב". Test in `e2e/feedback.spec.ts`: the category right above "מתקדם", opening the screen with no page between,
  back to the list, and "מתקדם" without "משוב"; failed without it. The tests that opened feedback through "מתקדם" go through
  the category (`openSettings(page, 'feedback')`).
- **Editing a visit question, and the report's title (owner, 7 Dec)**: a ✎ beside each question's ✕ opens its text in place
  with "ביטול" / "שמירה" **(owner: option A, not a tap on the text)**; who asked and when stay, and "· נערכה" follows them
  **(owner: the mark, without who edited)**. New server action `visitEdit {id, text}` under the lock; the "שאלות לביקור" tab
  gets a 5th column "נערך" (a tab made before gets its title with the first edit); the same text again writes nothing (a
  retry after a lost answer); a question deleted meanwhile answers `not_found`, and the phone drops it and puts what was
  typed in the new-question field (after anything already there). Until the servers have it, a server a version behind
  answers `unknown_action`: the edit stays open with "השרת עוד מתעדכן". The numbers' title is "הדו״ח במספרים" for any
  range **(owner)**. Also from the screenshots: a kind with nothing logged in the range (feeds, diapers, sleep) is
  "אין רישום", not "בדרך כלל 0". The `change-reviewer` found a message claiming the text moved while it was dropped (the
  field was not empty), an open edit vanishing silently when an answer no longer listed it, ✕ covering a few px of ✎, and a
  double tap counting twice: all fixed. Tests: 4 server unit tests, a sheet test, 1 report test, 6 browser tests; each
  fix failed without it (a compiling build; the overlap only when sampled 2 px from the edge).
- **F17 step 3: one copy button, and the date of birth as the earliest day (owner, 7 Dec)**: at the end of "לביקור" a
  full-width "📋 העתקת הדו״ח והשאלות" ("העתקת הדו״ח" with no questions) copies the report and the questions as text for a
  note or a message, as in the approved mockup: "לקראת הביקור · <name> בת <age>" (no age on the first day), "מ-1 עד 7
  בדצמבר 2026 (יש רישום ב-7 מתוך 7 ימים)", "❓ שאלות", then a section per card with "• label: value (sub)", and a short
  note (`visitCopyText` in `src/app/visitRows.ts`, from the same rows as the screen). Rows still waiting for data
  ("צריך לפחות 4 לילות", "אין רישום") and sections left empty are not copied. "הועתק. אפשר להדביק בפתק או בהודעה." for 5
  seconds; usage `visit.copy`. The report never starts before the date of birth (the range and the picker's `min`; a baby
  of 5 days: 5 days). From the `change-reviewer`: an RLM at the start of each question line (a question in Latin letters
  stays right-to-left when pasted), and a copy taken before the questions loaded says they were left out. Accepted: a
  baby born today has a report of yesterday for that one day. Tests: 2 unit tests (the whole text; the range at birth) and
  2 browser tests (the real clipboard, the age line, the picker's `min`; the copy while loading), each failing without
  its change (a compiling build).
  Ship (7 Dec): `dev` green; on `main` the pages went live, but the live test failed on 4 checks that got no answer from
  Google (a cacheProbe timeout too; the server code passed on `dev` minutes before), so prod and the family server were not
  deployed. The owner approved a rerun of the failed job: LIVE TEST PASSED, prod and the family server deployed.

## 7 December 2026: feedback list #13 to #18 (owner: yes to all)
- #13 **(owner)**: the age arrows in tummy time's sources pointed inward (an RTL line mirrors ‹ and ›, fixed for the day
  arrows in F24 but not here): `.tsrc .bnav .chip` is `direction: ltr` too. The ink check of the day arrows is now the shared
  `pointsRight` in `e2e/helpers.ts`; the tummy test failed without the CSS.
- #17 **(owner)**: in the visit report a medicine's icon is after its name (before it, it broke the order of the words).
  Browser test: the icon is left of the name on the same line (failed without it).
- #16 **(owner)**: by day the iPhone showed a white strip behind the clock and battery. Since the soft look (F24) `#app`'s
  background is a gradient, whose computed background colour is transparent, and iOS 26 tints the status bar from the solid
  colour. `--app-top` (day: the gradient's top `#fbf7f3`; night: `--bg`) is now the solid colour of `#app`, `html` and
  `body`. Browser test: by day all three equal the gradient's first colour (failed: `rgba(0, 0, 0, 0)`). Not testable on a
  real iPhone here: the owner confirms on the phone.
- #18 **(owner)**: beside every nursing length "לפי הזמן בין הלחיצות, הערכה בלבד" (`NURSING_ESTIMATE` in `visitRows.ts`): the
  insight card's basis line, the visit report's row and so its copied text. Unit and browser tests failed without it.
- #14 **(owner)**: the insights call the baby by name when one is saved (`insightWords` in `words.ts`: "אתמול פלונית ישנה...",
  "סביר שפלונית תהיה שוב רעבה"); without a name "התינוק" / "התינוקת"; a name in Latin letters is isolated (U+2068 / U+2069).
  `install()` in the tests saves the name "Baby", so the older tests of the boy / girl wording call `forgetBabyName` first.
  Browser test with a Hebrew and a Latin name, unit tests of `insightWords` (both failed without it). The `change-reviewer`
  found no blocking defect; from it: the unit tests, the note alone when every side is the same length, an invented test name.
- #15 **(owner)**: Summary's third part is "ביקור רופא" (was "לביקור"); the usage counter names and the sheet's "שאלות לביקור"
  tab are unchanged (counters are never renamed). Browser test: the label, on one line at 360 px.
- Seen in the screenshots, not changed (for the owner): tummy time in the visit report on 2 of 7 days reads "בדרך כלל 0
  פעמים", the trap bottles had (a measure not done daily is said as days).
- Ship: `dev` green; on `main` the live test (real Google test server) failed on one check, "second asleep is a no-op", with
  the server code unchanged since `9aa9ec3`, which passed it today; the check printed nothing to go on. It now prints the
  server's answer when it fails (`scripts/live-test.ts`; passed against the mock), shipped with this change instead of a rerun.
  Live in `80294ee`: LIVE TEST PASSED, pages deployed, prod and the family server unchanged since `9aa9ec3`.
- Owner (8 Dec): checked on the phones, all looks right (the status bar by day too); editing a visit question works.

## 8 December 2026: tummy time in the visit report said as days (owner)
- **(owner)** Tummy time on 2 of 7 days read "בדרך כלל 0 פעמים" (seen in the #13-#18 screenshots): now "ב-2 מתוך 7 ימים" with
  "בדרך כלל N דק׳ ביום עם זמן בטן" (the median over the days with tummy time), like bottles; every day as before; turned on
  with nothing logged "אין רישום" (a waiting row, not copied). Unit test failed without it.
- Owner (8 Dec): light motion checked on the phones (the press shows, Reduce Motion turns it off); the double-entry warning has
  not come up yet, kept; the deletes on one phone checked when it fits.
- Live in `d8eee06`: LIVE TEST PASSED, pages deployed, prod and the family server unchanged since `9aa9ec3`.

## 8 December 2026: feedback #19, the sync note as a floating pill (owner)
Live in `2d02074` (LIVE TEST PASSED; servers unchanged: the change is the app alone).
- **(owner: option A, 14 px)** After a sync the strip under the status bar looked empty (the content started under the space kept
  for the sync note). Mockups of A (a floating pill) and B ("✓ מסונכרן" in the strip) on the real app; the owner chose A. The
  note is a small pill (20 px) right under the status bar, over the top edge of the first card, with a gentle motion in (drops
  6 px and fades in) and out (`motion.css`, off by the switch and Reduce Motion); every screen starts 8 px under the status bar
  (`--top-gap`, was 22: the first build's room for iOS fading content under the status bar; the owner confirmed
  8 px on the phone). The element stays in the page (`off`, hidden) with its last words so it can fade out.
- **(owner)** An app left open untouched: the pill shows "עדכני לשעה HH:MM" and turns to "מתעדכן…" while one of the slow checks
  runs (engine state `slowCheck`, set in `sync()` only when the pace is slower than 15 s: no extra re-render at the usual pace).
- **(owner)** The pill covers no text on any screen: measured on every tab and the Settings pages at 852 / 700 / 560 with its
  longest words ("אין חיבור · 1 ממתינים לסנכרון"); where it touched text that text was lowered by the minimum (Home's status card
  padding-top 8 to 11, the Settings title 6 to 13); Summary's tab switcher only lies under it (the owner allowed that).
- **(owner)** The height freed goes to Home's buttons: the four rows are the same height (the medicines / activity row was 0.8).
- Tests: the old test of "a transparent mark in its own strip" replaced by the pill's rules (nothing moves, never a tap, one
  line, covers no text on 9 screens at 4 sizes); equal rows at 3 heights; the slow check's "מתעדכן…" (browser and engine);
  "every screen starts 8 px down". Each failed without its change (rows and covered text with the old CSS, the slow check
  without `slowCheck`).
- **(reviewer)** The widest words (a server error over 2 minutes with entries waiting) are 320 px at 360: they fit, and past the
  width they now end in "…" instead of spilling; a hidden pill's dot stops turning; the motion switch and Reduce Motion leave
  the pill without a transition (`e2e/motion.spec.ts`, failed with a transition outside the motion rules).

## 8 December 2026: F27 onboarding for a new family (owner)
- Research (two `feature-researcher` agents, checked against the code): Install's step 2 already asked the names and "מי אני";
  sex, date of birth, bottles and tummy time were asked nowhere at first run, so a new family got boy wording, no age line and
  no vitamin D course until it found Settings. Other apps: account-first and long; NN/g: tutorials add nothing.
- **(owner)** a warm, quick entry for tired new parents: "ברוכים הבאים" with "שלב 1 מתוך 2" before the code, then ONE long
  screen "נעים להכיר": the parents (empty fields, no "הורה 1" to delete), who am I, the baby's name, "בן או בת?" (required,
  nothing preselected; skipping scrolls to it and says "רק עוד דבר אחד: בן או בת? כך נדע איך לכתוב (ער או ערה).") and the
  date of birth (optional); feeding: nursing on, expressed / formula bottles can be turned on, saved "ללא מדידה" with a line
  that a default amount is set in Settings (no amount here, owner); a note that vitamin D is followed because "משרד הבריאות
  ממליץ" and can be changed or stopped in Settings; a note that tummy time is turned on in Settings; "מתחילים" -> Home. One
  `settings` save for all of it (vitamin D's course follows the date of birth by itself).
- A phone joining a family that is set up only chooses who it is, nothing preselected (before, parent 1 was preselected and a
  second parent who tapped "סיום" logged as the other), and saves nothing. `isNewFamily` (`src/shared/types.ts`) reads the
  server's settings at code entry; a connected phone never reaches Install, so the existing phones see nothing new.
- `change-reviewer`: an older family that kept "התינוק" would have looked new and a joining phone would have overwritten its
  bottles and names -> new only if the parents, feeding and tummy time are untouched too (unit and browser tests); the
  install screen's chips and button now 56 px. Tests: `e2e/onboarding.spec.ts`, `tests/onboarding.test.ts` (the sex, the
  bottles' "ללא מדידה" and the gate each proven by breaking them); `install()` picks a sex; `families.spec.ts` follows the
  new joining screen. The family message in `INSTALL.he.md` says "מסך קצר אחד". Not changed: the script log line "Settings
  screen on first launch" in `gas.ts` (a server change; with the next one).
- **(owner)** "פרטיות ותנאים" on the first screen opens as a window rising from below (drawn through `overlay()`), with a
  purple "סגירה" always in view; a tap above it closes it too, the code typed stays. Settings keeps its page. Browser test
  (the window outside the screen, the button's class and hit point, both ways to close) failed without it, both ways.
- The first push of F27 (`2fdad78`) got no pipeline run of its own (two later pushes from another session overtook it, and
  `ship.sh` waited for its reports until stopped); the newest `dev` failed in the slow run on 4 tests: on the joining screen
  nothing is sent, so the sync banner was not up yet when `install()` waited for it to be hidden, and the test went on
  before the data had loaded. `install()` / `installExisting()` now wait for the first sync to be saved (`firstSyncDone`);
  reproduced locally with `MOCK_DELAY=250` (2 of 4 failed), then 86 of 86 twice.
- Live in `c7e24e0` (with the privacy window): LIVE TEST PASSED, pages deployed, prod and the family server unchanged since
  `9aa9ec3`.

## 9 December 2026: backlog decisions (owner)
- F10 growth tracking removed from the backlog.
- F13 widened from push notifications to turning BabyLog into a real installed app with what only such an app can do
  (notifications and more); very low priority, deep research before any proposal.
- The first family: the owner is in touch with them and passes on their notes; the sessions no longer follow it.

## 9 December 2026: F25 own icons in the app (owner)
- **(owner)** The set: 53 icons drawn by the owner with an image model in one locked style (sticker outline, gloss, a kawaii face,
  the colours of the round-0 storybook option), each inspired by the iOS emoji it replaces; nursing on the right is the left one
  mirrored; formula is the bottle with a scoop; the app icon is the sleepy moon cradling a swaddled baby, without a nightcap
  (four rounds). Inventory, the image chat's skill and every source: `docs/design/icons/`.
- The code keeps the emoji as keys (stored medicine and tummy choices, copied texts, tests, an older phone: nothing changes in
  the data or the server); `Emo` (`src/app/Emo.tsx`) draws each emoji that has an icon (`EMOJI_ICON` in `src/app/icons.ts`)
  and keeps the emoji as hidden text. Variants where one emoji has two drawings: the wake-up's sun (a bare ☀️ is vitamin D),
  the formula bottle, the right side (`kindVariant`). The files are 120 px WebP (`scripts/icons-build.ts`, about 230 KB for 52),
  precached by the service worker and never inlined into the script. The night's red tint covers them through their wrappers.
- **(owner)** A scan of the whole app found three emoji not in the first inventory: 👶 and 👋 (F27's welcome, built
  meanwhile) and ℹ️ (the Insights notes). The owner had them drawn the same day (batch 6: `welcome`, `hello`, `info`).
  `tests/icons.test.ts` fails on a new emoji in the code that is neither drawn nor listed under "Added by later features" in
  `INVENTORY.md`, and on a drawn emoji written as plain text between tags (the review found the visit screen's ❓ missed by
  the conversion that way; the owner saw it in the screenshots too).
- **(owner)** Gender-neutral families drawn for later (two dads, two moms, two parents of no stated gender; with the baby and
  without): `docs/design/icons/later/`, in the master sheet, not in the app.
- Tested: `tests/icons.test.ts` and `e2e/icons.spec.ts` (Home's icons and variants, every screen's files load, the night's
  red tint) failed without the change; 543 unit and 352 browser tests, also with `MOCK_DELAY=250`. Live in `69a72d6`: LIVE
  TEST PASSED, prod and the family server unchanged since `9aa9ec3`. The phones get the icons at their next return; the
  home-screen icon only when the app is added again (iOS keeps its copy): the owner's choice.
- Found on the way: the image chat's prompt named the repository with its account; the privacy test caught it before `dev`,
  and the prompt now names it without the account (the earlier text stays in the session branch's pushed history).
- **(owner, 9 Dec)** The sleep tile's sun or moon (its only title) looked too small once drawn: about 25 px (was 16;
  `.tl .emo` 20 px in the soft look); the status row keeps its height (the feed tile sets it, measured at 852 and 560).
  `e2e/icons.spec.ts` checks the size and that the tile is no taller than the feed tile (failed without it).
- **(owner, 9 Dec, bug)** Home's bottle button showed the expressed-milk bottle when the family uses formula alone: the button
  shows the bottle of the kind it logs (expressed alone: the bottle; formula alone: the formula bottle; both: the bottle, and the
  window that opens offers each with its own icon; without nursing each kind's button its own). `e2e/icons.spec.ts` checks the
  five combinations (failed without it).
- **(owner, 9 Dec, bug)** Summary's day table: beside a cell of two lines (tummy time "פעם אחת" over "15 דק׳") the row's
  lines were not straight. Each row is a grid with its cells centred, and the line was drawn above each cell: a taller cell
  put its neighbours' lines lower. The line is now the row's own (`.sum tbody tr` border). `e2e/summary-settings.spec.ts`
  checks that every row's line is at one height (failed without it).
- **(owner, 9 Dec)** The medicines tile on Home, once every dose due today is given: "קיבל הכל" / "קיבלה הכל" with the drawn star after it (owner: at the end of the words, not before)
  (`gotAll` in `words.ts`) and "כל הכבוד!" (option C of four mockups, with B's words), for one medicine too (was "ניתן היום" /
  "2 מתוך 2" / "הכל ניתן"; the button keeps the time). A course that ended today keeps its "מתן תרופה הסתיים". Tests of
  the old texts in `meds-home`, `home` and `medicines` specs now check the new ones and the star (failed without it).
- **(owner asked, 9 Dec)** Competitor scan again (Israel, US, Europe and trends): three researchers, key facts re-checked
  (Tip Up, the MoH iron guide, two parents and one baby in the code); findings and candidates in `docs/BACKLOG.md`
  "Competitor scan, 9 Dec 2026". Nothing built; waiting for the owner's choices.

## 9 December 2026: a faster pipeline, the same tests (owner: "faster, without weakening the tests or their scope")
- Measured first (the `ci-status` reports, 7 to 9 Dec): a `dev` run took about 10 minutes, a ship about 21. In the `test` job
  the two browser runs took 8 of the 10 minutes, one after the other (normal about 200 s, slow mock about 265 s, both growing
  with every feature: 140 / 200 s on 7 Dec); setup about 40 s (the apt step of Playwright from 10 s to once 226 s); the
  server job (live test about 80 s) runs beside it and was never the critical path. Locally: 354 browser tests, 663 s of test
  time (1030 s against the slow mock) over 4 workers.
- Every browser test was read, one by one (three read-only agents, each finding checked here): almost every fixed wait proves
  that something does NOT happen, or waits for real poll or server time, and stays; no two tests check the same thing with
  the same steps; the few small savings found (under a second each, or a fake clock that changes what is measured) were not
  worth the risk. So the gain comes from running in parallel, not from touching tests.
- The pipeline: `checks` (typecheck, unit, both builds, privacy) and `e2e` (four machines at once: normal and slow, each split
  in two with Playwright's `--shard`, each machine still 4 tests at a time, so each test sees the same load as before) run
  side by side with `server`. `test` waits for them, puts all their logs into the one `test` report (`ship.sh` and
  `read-ci.sh` unchanged; the parts' setup lines are quiet on success) and passes only if `scripts/e2e-parts.mjs` finds that
  the parts together ran every test of the full list (`playwright test --list`) exactly once and all passed, at both speeds:
  a part that found no tests (`--pass-with-no-tests`), a lost part or a changed split cannot pass with tests not run. A
  failure in one part no longer stops the others: the report shows every failure at once. Locally, run exactly as in CI:
  e2e-1 107 s, e2e-2 76 s, e2e-slow-1 146 s, e2e-slow-2 113 s; 354 of 354 at both speeds. Unit tests for the check (a missing,
  failed, flaky or twice-run test, a part without results, parts that disagree on the list; failed when the "did not run"
  check was removed) and for the pipeline's shape (`tests/e2e-parts.test.ts`). The `change-reviewer` agent found that the
  check ran only when its own path matched one spelling of the script's address, so it could have skipped and passed: it
  now compares resolved paths, and a test runs it as the pipeline does (failed with the check switched off). The parts' raw
  logs travel between jobs as artifacts kept one day (the same text as the public Actions log; the sanitized report is
  still the only thing on `ci-status`).
- Two tests computed "today" when their file loaded, with the page on the real clock (`e2e/scroll.spec.ts`,
  `e2e/summary-settings.spec.ts`): a run that crossed midnight failed. Shown by shifting the time in the test process, the mock
  server and the page: started at 23:59:57 the old scroll file failed 5 tests, at 23:59:59 the old summary file failed 1
  (the merge window); the new ones pass at 23:59:45 to 23:59:59 and at 00:01, 00:20, 00:58, 01:20 and 13:00. They now pin the
  page's day (`pinPageDay`) or read the server's last two days; every check is as before. (A harness that shifts node's `Date`
  must leave Playwright's own library on the real clock: its clock API converts page times with it, and the page moved by the
  shift.)
- The first `dev` run of it (`a899f40`): `test` report 3 min 27 s after the push (was about 10 min); 354 of 354 at both speeds;
  the parts 115, 83, 153 and 121 s, their setup about 25 s each. Then `ship.sh` waited for ever for those `dev` reports, which
  were there: it read them with `git show | grep -q` under `pipefail`, and the `test` report (now about 100 KB, the logs of
  every part) outgrew a pipe's buffer, so `grep -q` stopping early killed `git show` (SIGPIPE) and the report read as
  missing. Stopped before `main`; the reading moved to `scripts/ship-lib.sh` (each report read whole), with
  `tests/ship-lib.test.ts` (a 400 KB report, the right branch's report of a commit, none for another commit; both failed
  with the old pipe).
- Live in `5ca3381`: `dev` green 3 min 53 s after the push, the whole ship (`dev`, `main`, site, production, families) 8 min 5 s
  (was about 21); LIVE TEST PASSED, prod and the family server unchanged since 9aa9ec3.
- `main` keeps running the tests again for a commit that already passed them on `dev` **(owner, 9 Dec, as recommended)**:
  skipping it would save only about 2 minutes now (the live test on `main`, about 2 minutes, still runs and production waits
  for it), and that second run failed on a racy test 4 times in 55 `main` runs since 26 Nov (26 Nov twice, 5 and 7 Dec; each
  time the same commit had passed on `dev`; all test races, each then fixed). Not built: a third shard (about 40 s a run).
- **(owner, 9 Dec)** Answers to the scan: no iron preset (each family adds it when its clinic recommends); no handoff text;
  F28 goes way A (ownership transfer) now, way B only with a real app (F13); new F29, another caregiver (a grandparent first,
  revocable access for a babysitter later), researched and specified in a new conversation.
- A second request when the first is stuck, and "השרת לא עונה" **(owner, 9 Dec)**: the owner's sync log 7 showed four
  requests stuck 10 to 20 s within 80 s (a tap, a check, two openings) while every request around them answered in 1.4 to
  1.8 s with our code at 0.0 to 0.1 s, and the app said "אין חיבור" with a working network (no deploy at the time; the log
  cannot tell the phone's network from Google's side before our code: `REFACTOR_PLAN.md` section 8, log 7). Now a `sync`
  with no answer after 4 s (6 s with entries or the full list) goes out once more in the same exchange and the first answer
  wins (`callWithSecond`, `src/app/api.ts`); the sync log says "נשלחה בקשה שנייה" and which one answered; a request with no
  answer in time shows "השרת לא עונה, מנסה שוב", "אין חיבור" only a refusal (`noAnswer`). None goes out while the app is hidden
  (reviewer). The mock server holds the next N syncs unanswered (`__control?stall=N`; `stallOps=N` only those with entries). Tests: `tests/api.test.ts` (6: rescued, in time, refused at once, both stuck end at
  the first limit, the first wins late, the second refused), `tests/engine.test.ts` (a stuck tap delivered once though the
  first arrives late, counted twice; the words' state), `tests/synclog.test.ts`, two browser tests in `e2e/autosync.spec.ts`
  (a stuck tap delivered in about 6 s; both stuck say "השרת לא עונה"), the pill's widest words updated; each failed with the
  second request or the words switched off. The browser test of the return and the 5-minute list jumped the page clock 15 s at
  a time: a jump passes no real time, so the list started inside one went out twice and counted as two; it now steps 3.5 s
  (under the 4 s) with the server's real answer in between. App only: the servers are unchanged; family apps get it with
  this version.
- The first `dev` run of it (`5f353cc`) failed on `e2e/icons.spec.ts` (F25), not on this change: CI ran at 00:01 and the test's
  diaper "5 minutes ago" fell on yesterday, so History (which opens on today) drew 4 icons, at both speeds. Reproduced
  locally with the page set just after midnight ("history", 4); the test now pins the page's day (`pinPageDay`, the entry
  at 11:55 of that day), the rule in `CLAUDE.md` it had missed. Passed 4 of 4 and 12 of 12 (`MOCK_DELAY=250`, 3 times each).
- The second `dev` run (`f04914b`) failed in the test server's live test, not in the change: the server was unchanged
  (since 9aa9ec3) and answered from that build, but Google left three pings with no answer for 90 s each (22:03 to 22:08
  UTC, from GitHub's machines), so three answers in a row did not come within 3 minutes. Its message said "still answers
  from another build (9aa9ec3)" though 9aa9ec3 was the expected build: it now says whose the last answer was and how many
  requests got no answer (`scripts/live-test.ts`). The same kind of hang as the owner's log 7, here with no phone involved.
- Live in `9e6d99d` after a rerun of the failed `dev` server job **(owner approved the rerun, 9 Dec)**: that run's live test
  passed with two more requests unanswered for 90 s on the way; `main` test, server and prod green, LIVE TEST PASSED, the site
  serves 9e6d99d, prod and the family server unchanged since 9aa9ec3 (the change is the app alone).

## 12 December 2026: the work moves to another Claude account (owner)
- The development moves to another Claude account and a new cloud environment (`PROGRESS.md` "Environment and secrets").
  The one commit left unpushed in the old account (F29: caregivers get their own codes) was applied from a patch and pushed;
  the owner's answer of 10 Dec (the caregivers list is by person) added to `BACKLOG.md` F29; the F29 branch merged into `dev`
  **(owner)**. The `dev` server job had failed three times on 9 Dec (22:50 to 23:16) on test-server timeouts; the next push
  passed (LIVE TEST PASSED): a passing hang on Google's side, the same evening as the owner's sync log 7.
- `BACKLOG.md` opens with a summary by readiness and a proposed order **(owner)**; F14 marked live (one server per family).

## 13 December 2026: F29 stage 1, permanent caregivers (owner)
- **(owner, 12 Dec)** Approved the spec `docs/F29_SPEC.md` after three rounds of mockups and wording. Built stage 1: a parent adds
  up to two permanent caregivers in Settings > אני והמשפחה > "בני המשפחה"; each gets ONE personal code (`BL2.`) that works on
  every device of that person for 24 hours (then "קוד למכשיר נוסף"); `join` gives each device its own key. The server keeps
  only SHA-256 hashes (script property `PEOPLE`, read with the request's one properties call) and stamps the caregiver's name on
  everything it writes; caregivers may not change family settings (also inside `sync`), manage people, clear feedback or read
  usage; no sheet link. Removal cuts every device of the person at once ("המכשיר נותק" on its phone). Renames (caregivers and
  parents) are kept in `settings.renamed`; entries keep their name and every screen shows the current one (no sheet rewrite).
  The parents' path is unchanged and first: no extra properties call (`tests/gas.test.ts` counts it). API 0.6.0; a server a
  version behind hides the card. No new icon (👥 exists).
- Reviews before shipping (change-reviewer, security review), all fixed: a caregiver could log or edit a sleep as woken by a
  parent (`woke:`) -> the server names the caregiver unless the edit keeps the same waker; `join` took the script lock for any
  caller -> a wrong code is refused from the request's own read; `feedbackClear` forbidden for caregivers; malformed `PEOPLE`
  entries skipped; `renamed` capped at 20 (it rides in the cached settings); the phone's own name follows only the server's
  renames; visit questions show current names. Each fix has a test that failed without it.
- **(owner, 13 Dec)** Names are the parents' choice: the same name is the same person in old entries; only a parent's name
  (now or before) is refused for a caregiver, and a parent cannot take another's name. Privacy page wording **(owner)**: the
  caregivers are named in "מי יכול לראות", "הקוד" and the usage counts ("עודכן: דצמבר 2026").
- Tests: `tests/people.test.ts` (25), the built bundle in `tests/gas.test.ts`, `e2e/people.spec.ts` (join, entries under the
  caregiver's name, read-only family, rename in the history, removal, refused codes, an old server); broken builds proved the
  browser tests (the caregiver Settings and the current names). Full suite at normal speed and with `MOCK_DELAY=250`.
- Left for stage 2: the babysitter (link, 24 hours, welcome screen, 6-hour edits).

## 13 December 2026: sync log 8, a cut request named for what it is, and a warm connection (owner)
- Sync log 8 read (`REFACTOR_PLAN.md` section 8): an hour open untouched made checks a minute apart and a full list every 30
  minutes, as built; one timeout where the second request hung with the first; 3% of the daily quota.
- **(owner)** A request cut by the page reloading into a new version was logged "אין חיבור". The app now tells the engine just
  before that reload (`engine.reloading()` in `main.tsx`); the request on its way is logged at once as "נקטעה: גרסה חדשה של
  האפליקציה נטענה · הסנכרון חזר מיד" (result `reload`), and only that request's failure is not logged again (the reviewer
  caught a first version whose flag silenced every later failure if the reload never came).
- **(owner, an experiment)** Every request to Google is answered by a redirect to a second host; at each opening and return
  the app now adds a `preconnect` hint for it (`warmConnections` in `api.ts`, only for a script.google.com address), so the
  phone can open that connection while the first request runs. Measured only by comparing openings and returns in the next
  sync logs; to undo, remove the call in `start()`. The live test prints the redirect's hosts (near its end: reports keep
  the last 80 lines): "redirect POST: 302 -> script.googleusercontent.com/macros/echo | 200" (`dfa7f0a`), the host warmed.
  Live in `66ad4b1` (LIVE TEST PASSED, pages report success; servers unchanged since ad662a2).
- No server or API change. Tests: `tests/engine.test.ts`, `tests/synclog.test.ts`, `tests/api.test.ts`,
  `e2e/update.spec.ts` (each proven to fail with its fix broken; the browser test reproduces "offline" without the fix).

## 13 December 2026: F29 stage 2, the babysitter (owner)
- Built per `docs/F29_SPEC.md`: a parent or a permanent caregiver invites a babysitter in "בני המשפחה" ("בייביסיטר 1" by
  default, up to two at once); a link (`#j=`) opens in the browser on ONE phone, the welcome screen, then Home, History and
  Settings (no Summary). It logs under its own name for 24 hours from the link's making; sees the last 48 hours (an open sleep
  however old); edits and deletes only its own entries, up to 6 hours after logging (a tap on another's says why); Settings
  "הגישה שלי", display, feedback (send only, signed "<name> (בייביסיטר)") and the privacy page. "ביטול הגישה" ends it at once;
  its phone shows "הגישה הסתיימה" naming what it never sent. "העתקת הקישור" before it is opened makes a new link with the same
  end. Every rule is enforced by the server (`asSitter`, `sitterView`, `sitterMayChange` in `core.ts`). API 0.7.0, every
  family server too. No new icon.
- Reviews (change-reviewer, security review), all fixed with a test that failed without it: a repeated write (an old id, or
  `awake`'s retry) answered a babysitter with any entry -> duplicates outside 48 hours come back without the entry or its
  words, inside `sync` too; the deletion of an old open sleep never reached its phone; a lost answer to opening the link locked
  the phone out -> the phone sends a random value of its own (kept until it joins) and the same phone may ask again; a new
  link on an old babysitter's phone sent its unsent entries under the new name -> it starts clean; the same link opened again
  showed "already opened" -> it opens the app; a link opened in the tab the app is in was not read (hash only) -> `hashchange`;
  invite and revoke over and over could fill the 9 KB `PEOPLE` property -> an unopened link is dropped on revoke, at most four
  ended babysitters kept; no rename or "cancel code" for a babysitter; names are cleaned (an invisible mark passed for a
  parent's name); access ends on the whole minute its phone is told.
- **(owner, 13 Dec)** Approved the wordings not in the spec: the revoke window, "ההורים ביטלו את הגישה ליומן של X.",
  "הקישור כבר לא בתוקף / כדי לקבל גישה, צריך לבקש מההורים קישור חדש." and the join errors ("אין חיבור", "משהו השתבש").
  The Settings family line ends "· בייביסיטר" while one has access (spec 6.1; first left out, then built when the owner asked):
  every parent's and caregiver's `sync` answer, "nothing new" too, carries `sitters` (the people property is in the request's
  one properties read: no extra call). **(owner)** when the line is too long, "בייביסיטר" is the part cut (it is last).
- Left as the spec lists it: `doseCount` answers a babysitter over any range (medicine counts only).
- Tests: `tests/people.test.ts` (babysitter: 16), `tests/engine.test.ts`, the built bundle in `tests/gas.test.ts`,
  `e2e/sitter.spec.ts` (8); broken builds proved each rule. Full suite at normal speed and with `MOCK_DELAY=250` on the
  babysitter, people, history and settings screens.

## 13 December 2026: "תוספים ותרופות" (owner)
- **(owner)** The medicines title is "תוספים ותרופות" wherever it is a title: Home's tile and button, the marking window,
  the Settings row and the medicines screen (the parents mostly give supplements that strengthen, vitamin D and iron, not
  medicine for an illness). The same order everywhere: Summary's group, History's filter and the visit report say
  "תוספים ותרופות", with tummy time "תוספים, תרופות ופעילויות" (owner's words); the screen's button is "+ הוספה". Screenshots
  sent before building (day, night, 360 x 560).
- **(owner)** A new icon for the category: a dropper with a golden drop (brief in `docs/design/icons/STYLE-PROMPT.md` batch 7,
  inventory row `supplements`). The category draws 💊 with the variant `supplements` (`iconOf`): the capsule until
  `supplements.webp` exists, then the dropper by itself; the capsule stays a parent's choice for one medicine.
- Tests: the browser tests of the titles updated (`summary-settings`, `meds-home`, `soft`, `history`), `tests/visit-report.test.ts`,
  `tests/icons.test.ts` (the variant and its fallback).
- **(owner, 13 Dec)** The dropper drawn (batch 7): the first sheet's bottle with a heart read poorly at 24 px (tall, the
  dropper out at an angle); redrawn compact (the dropper upright as the cap) and the owner chose the one with a small drop
  (`supplements.webp`), after seeing Settings at phone resolution, day and night. Every other drawing kept in
  `docs/design/icons/batch7/alt/`.

## 13 December 2026: one start line in the Summary cards (owner)
- **(owner)** The owner saw the icons, titles and texts of the Summary and the visit report not start on one line. Measured
  on the page: in Summary every row's words started 4 px inside the line of its card's heading circle (the cells' padding);
  the visit report was already on one line. Now the rows start on the circle's line (`styles.css`, `.sum tbody tr:not(.shead)
  th`). The circles and titles were already aligned (gap 8 px everywhere); the gap the eye sees between a drawing and its title
  varies by 1 to 2 px because the drawings differ in width inside the same circle (the moon wide, the bottle narrow): left as
  drawn.
- Tests: `e2e/soft.spec.ts` (Summary: every row's words on its heading circle's line; failed with 4 px before the fix),
  `e2e/visit.spec.ts` (the same guard for the visit report).
- The first ship stopped on `e2e/motion.spec.ts` "a tap ..." in CI ("m-row-in" expected, "none"): a new row keeps its
  easing-in class 1 s, and on a slow runner the expects before the read took longer. The test now records each row's motion
  the moment it gets the class (a MutationObserver); it failed with the old late read under a forced 6 s delay, and with the
  row's motion removed from `motion.css`.
- A sweep of every screen after the fix (measured start lines in and around every card): inside the cards no other gap; the
  cards all start on one line. Titles and notes outside the cards start 2 to 6 px inside it, differently per screen; a
  flush version was shown to the owner, who chose **(owner)** to keep the small inset: it suits the rounded cards. No change.

## 13 December 2026: a visual QA skill (owner)
- **(owner)** The owner asked for a skill that goes over new screens and changes before the owner sees them: misalignment
  (text against text, icon against icon), anything unclear or unpleasant, with proposals. New skill `.claude/skills/visual-qa/`
  and a measuring run in `qa/` (`npx playwright test --config qa/playwright.config.ts`, about a minute): it seeds a full day,
  opens 19 views (Home, every window, History, Summary's tabs, every Settings section, People, Sitter) by day, by night and
  560 high, measures start lines inside and around every card, icon columns, rows, sizes and middles, cut-off, hidden and
  overlapping content, and design-wide contrast, tiny text and small targets; writes `report.md` and screenshots with
  numbered frames on each finding, and one sheet of every view for the eye pass. Outside `e2e/`: the pipeline never runs it.
- Proven against the owner's own case: with the Summary fix (above) undone it flags the four Summary cards ("two start lines
  4 px apart"); with it, nothing. The owner's decision on insets outside the cards is in `qa/accepted.json`.
- `scripts/skills-lib.ts` knows the `qa/` folder (the guides' path check and `skills-check` ownership;
  `tests/skills.test.ts`, failed without it). `CLAUDE.md`: the skill in the list and in the routine; the features skill
  runs it before any screenshot reaches the owner.
- First sweep, proposed to the owner, nothing built: small headings and field labels start 2 px inside the paragraphs of the
  same card in the windows and Settings sections; on Home at 560 high the feed buttons' icons and the medicine and tummy icons
  are not on one row (6 to 6.5 px); the event form at 560 high hides 68 px below the fold; the muted grey is 3.5:1 (4.5
  wanted), some labels are 9 to 10 px, chips 29 px high.

## 13 December 2026: visual QA round 1, Home's icons on one line (owner left small heights to the recommendation)
- **(owner)** The owner said the small heights (700 / 560) go by the visual QA's recommendation. Built: every row of Home
  buttons has its icons on one line. The "הנקה הבאה" tag stood in the button's centred column on short screens and pushed
  that icon 6.5 to 10.5 px below its neighbours; it now sits inside `.inner` and, on short screens, hangs just above the icon
  (`Home.tsx`, `styles.css`). Tummy time's dots lifted its icon 6 to 8.5 px above the medicines' (at every height, 852
  included): the medicines button keeps an empty line of the dots' height under its label.
- The event form at 560 high hides only the optional note below its fold (the buttons stay in view): accepted, no change.
- Test: `e2e/soft.spec.ts` "the icons of one button row stand on one line" (852, 700, 667, 560 at two widths, day and
  night; failed by 6 to 10.5 px before). Full suite 370 passed, the Home specs with `MOCK_DELAY=250`.
- The QA run missed the 852 and 700 cases (its row window was 8 px, and it had no 700 pass): it now compares tiles of one
  height up to 24 px and runs at 700 too; its report moved to qa/report (another Playwright run wiped `test-results/`),
  and the design-wide list says which passes each item came from.
- Items 1 and 4 shown to the owner as before / after sheets (waiting): labels on one line with the paragraphs in a card; a
  darker day grey and 11 px labels.

## 13 December 2026: the experts' design standards (alignment, readable text, tap targets)
- **(owner)** "Find what the industry standard is for aligning text beside rounded boxes, and we go by it", then: the skill
  should follow the standards accepted by the experts. The owner opened the session's network to Apple, Material, NN/g,
  W3C, Carbon, Polaris, Atlassian, Fluent, GOV.UK and web.dev. This replaces the same day's "keep the small inset outside
  cards" (round 1, item 1) and decides item 4.
- Research (sources in `.claude/skills/visual-qa/standards.md`): Apple's inset grouped lists put a section's header on the
  rows' text line (developer forums, accepted answer) and use indentation only for hierarchy (HIG Layout); Material 3 puts
  the text under a rounded field on the field's inner line (16 dp, tokens in `@material/web`); GOV.UK, Carbon and Polaris
  put a label flush with its field; Apple's minimums: 11 pt text, 28 pt controls (44 default), 3:1 for bold text; WCAG 2.2
  4.5:1 and 24 px targets.
- Built (`src/app/styles.css`, the end): Summary's notes, the week's headings and notes on the cards' text line (30 px from
  the edge, every card's inside the same); Visit's section icons and note on its cards' line; Settings' title and back link
  on the cards' edge; labels in windows and Settings flush with their fields, the sections' rows without their extra 2 px;
  the grey `--muted` darker by day (`#6e687d`, 4.5:1 or more, was 3.5:1) and at night (`#907959`, was 4.2:1 on the cards);
  the timeline's hours, the count bars' numbers and days and "הנקה הבאה" on short screens at 11 px (were 9 to 10). Kept:
  the red night tint, the kinds' tones (bold, Apple's 3:1), chips of 29 to 41 px (over Apple's 28; 560 high has no room).
- The QA (`qa/measure.ts`): a new "outside line" check (a heading or note beside a card on neither the edge nor the card's
  text line), bold text judged by Apple's 3:1 as well, targets under 28 (fault) and under 44 (reported); the 13 Dec
  "small inset" entry left `qa/accepted.json`. The full run: no findings.
- Test: `e2e/standards.spec.ts` (one start line on Summary, Visit and Settings; grey at 4.5:1 day and night; no text under
  11 px on Summary and on Home at four heights): each part failed without its CSS. Full suite 372 passed, unit 621,
  `MOCK_DELAY=250` on the Home, Summary and Visit specs.

## 13 December 2026: lighter sessions (owner: "save tokens")
- `PROGRESS.md` "Where we are" rewritten short (open items only, about 40 lines instead of 150); the old text kept in
  `docs/archive/where-we-are-to-2026-12-13.md` for search **(owner)**.
- A session no longer runs the test suites at the start when both `dev` reports are green for its starting commit; it runs
  them before its own first push ("How to resume" step 3 and the resume prompt) **(owner)**.
- Reviews sized to the change: a security review only for keys, codes, roles, permissions or what the server accepts from a
  phone; `change-reviewer` for cross-area, server or sync changes; none for a small change in one screen (`CLAUDE.md`) **(owner)**.
- `BACKLOG.md` summary: F29 live, F21b next. Old session branches: this environment refuses ref deletes (HTTP 403); the
  owner deletes them in GitHub.

## 13 December 2026: F21b, keeping the quoted sources current (owner: every recommendation)
- Research: the app quotes 22 sentences from 12 pages (Ministry of Health, AAP, WHO, CPS): the tummy time window, the awake
  card's "מה זה אומר?" (its quotes were inside `questions.ts`, outside both source files), and the install screen's vitamin D
  line (no link until now). On 13 Dec every link answered and every quote was on its page word for word (Hebrew) or in its
  English original; the pages are plain HTML. A probe from GitHub's runners read all of them (me.health.gov.il does not block
  them; the earlier 403 note was about gov.il). This session's network first refused the four hosts; the owner allowed them.
- One sources file `src/app/sources.ts` (tummy-sources.ts and sleep-sources.ts folded in): every source with its link, page
  date and translation mark; every quote with the ages it is for and, for a translation, the English sentences on the page
  (`find`); the awake card builds its sentences from `AWAKE` (word for word as before, unit-tested) **(owner)**.
- The check: `scripts/sources-check.ts` (pure part `scripts/sources-lib.ts`) reads each page as text (inline tags removed
  without a space: WHO bolds words inside its sentence), normalises niqqud, quote, dash and maqaf forms, spaces and
  direction marks, and finds each quote: ok, "changed" (a near run of words, a warning that prints the page's words) or
  missing (a failure); a broken link fails; a blocked page is a warning, and fails when blocked two runs in a row; a page
  whose date moved is information **(owner)**.
- `.github/workflows/sources.yml`: monthly (the 3rd, 05:41 UTC) and by hand; never in the push pipeline or a gate; a failed
  run is the alert; the report is `reports/sources.json` on `ci-status` (`scripts/read-ci.sh sources`), the blocked pages in
  `reports/sources-state.json` **(owner)**. It runs from `main` only, so it starts once this reaches `main`.
- What a parent sees: nothing changes by itself when a page changes; a conversation updates the quote with the owner's yes.
  "המקורות נבדקו:" (the day a person read the pages, now 13.12.2026) also under the awake card's sources; the install screen's
  vitamin D note links its Ministry page (on the note's start line, 28 px to tap: visual QA) **(owner)**.
- Tested: the unit tests fail on deliberate breaks (inline tags, niqqud, the near match, blocked twice, the awake wording);
  the two new browser checks fail without the link and the date line; full suite 372 passed, slow run of the touched specs.
  The review (`change-reviewer`) found two real gaps, fixed: the run now stops itself after 10 minutes and still writes its
  state (the job allows 20), and a page date is matched whole ("5 ינואר" not inside "15 ינואר"). A run by hand counts as a
  run for "blocked twice". Shipped `52461f7`; the first run by hand from `main`: 12 pages, 22 quotes, all ok.

## 13 December 2026: the repository becomes "all rights reserved" (owner)
- **(owner)** The repository is public but not open source: a proprietary `LICENSE` (no right to copy, re-implement, deploy
  or train on any part, the working method included; a section addressed to AI assistants and coding agents), `AGENTS.md`
  (the notice AI coding tools read first), a short notice at the top of `CLAUDE.md` and `README.md`, and `"license"` in
  `package.json`. A licence is a signal, not a lock: only a private repository stops copying.
- **(owner)** The copyright line names the owner. The privacy guard would fail on it, so it skips exactly one line: the first
  exact copyright line of the root `LICENSE` (`exemptLines` in `scripts/privacy-lib.ts`); every other line and file, the build
  and the history are still checked; `PRIVACY_NO_EXEMPT=1` turns it off. Tests read the words from that line at run time (so
  they are never written elsewhere) and prove they fail there with the exemption off; breaking the exemption failed 2 tests.
- Measured for the owner's question about going private: the last 29 days used about 5,300 billed Actions minutes (658 runs;
  last week's pace about 7,500 a month; a `dev` run about 12.6 minutes, `main` about 15). Private would need GitHub Pro for
  Pages plus paid minutes above the 3,000 included: roughly 18-31 USD a month at that pace (prices from secondary sources).
  Left to the owner; trimming the pipeline (no run on docs-only commits, the slow browser pass only before `main`) would cut it.

## 14 December 2026: the caregivers' heading is "מטפלים ובייביסיטר" (owner)
- **(owner)** Settings > "אני והמשפחה": the section that manages caregivers and babysitters was titled "בני המשפחה" with the
  parents' picture, which read as the family. Renamed "מטפלים ובייביסיטר" (gender-neutral options were offered; the owner
  kept the plain masculine plural, and an all-feminine wording was dropped: "בייביסיטר" is already used for both, and a
  grandfather or a male nanny would show under "מטפלות"). The privacy page's pointer to it follows. `e2e/summary-settings.spec.ts`
  checks the heading: failed without the change.
- **(owner)** Its icon: a changing bag with a bottle and a pacifier (batch 8, `docs/design/icons/batch8/`). Three ideas were
  drawn (stroller, bag, a hand holding a baby's) and put into the real heading at its size (about 22 px), day and night: the
  hand blurred, the bag's contents became dots; the owner chose the bag redrawn simpler (b2: no pocket, larger bottle and
  pacifier). Cut from the sheet here; shown as the `carers` variant of 👶 (`Emo s="👶" v="carers"`; 👶 alone stays the
  swaddled baby). `tests/icons.test.ts` checks the variant: failed with the file moved aside. Live: `6d1b634` (the title),
  `256e7f6` (the icon).

## 14 December 2026: a permanent caregiver reads as permanent (owner)
- **(owner)** The list at the top of "מטפלים ובייביסיטר", the add window and the code window each said the code is valid for
  24 hours, before saying that the caregiver stays: it read as a temporary caregiver. Now the list and the add window say a
  caregiver joins with a personal code like the parents and stays until removed (no 24 hours); the code window and the
  shared message say "צריך להתחבר עד <time>" (bold in the window) and that the joining is permanent. The owner first asked
  to drop the time altogether and show it only on a late join; kept in the window and the message so a caregiver who
  installs a day later knows in advance (a late join already says "הקוד כבר לא בתוקף... בקשו מההורים קוד חדש"). The rows'
  "הקוד בתוקף עד" for the parents stays. `e2e/people.spec.ts` checks both windows, the list and the copied message (read
  from the clipboard): 3 tests failed on the old wording, and with the message alone broken. Live: `e0a987f`.
- **(owner)** A second round the same day: "צריך להתחבר עד" sounded pushy. The code window now says "אחרי שמתחברים, החיבור
  קבוע. **הקוד יפוג <time>.** אם לא הספיקו להתחבר עד אז, אפשר ליצור קוד חדש בהגדרות, במסך 'אני והמשפחה'."; the
  caregiver's message: "(הקוד יפוג <time>. אם לא הספקתם להתחבר עד אז, בקשו מההורים קוד חדש. אחרי שמתחברים, החיבור קבוע.)".
  The same tests failed on the previous wording.

## 14 December 2026: a wake-up logged twice (owner's screenshots), found and fixed
- Seen: one phone, one sleep 07:45-09:40 ("נערך") and a second wake-up of its own at 09:45 with no start (History
  "…–09:45"); Home listed "התעורר" at 09:40 and at 09:45.
- Cause (reproduced with `src/server/core.ts` in a scratch script, not committed): "התעורר" at 09:45, then "היה לפני" moved
  it to 09:40; a copy of the same `awake` request reached the server AFTER that move. `awake` that closes an open sleep
  leaves no trace of its own id (the row keeps the sleep's id), so a copy is recognised only by "the latest closed sleep
  ends at the same minute": after the move it ends at 09:40, the copy finds no open sleep and writes an end-only row at
  09:45. The likely copy: the second request of `callWithSecond` (9 Dec; sent after 6 s without an answer, "cancelled" only
  on the phone, so the server still runs it, possibly after the next request), or the retry after an answer lost on leaving.
  The other one-tap actions are safe: their rows carry the request's id.
- Not verified on the data: the sheet's `created` of the 09:45 row should be at or after the sleep row's `edited`. The
  owner can delete the 09:45 wake-up from History (the sleep stays 07:45-09:40).
- **Fixed (owner: "כן תבנה")**: `awake` carries `sleepId`, the sleep the phone closes (`toggleSleep`); the server answers a
  request whose named sleep is already closed with that sleep (a duplicate, nothing written), checked before the open sleep,
  so a late copy never closes a sleep begun since either. Siri and older apps send no `sleepId`: as before. The engine runs
  the same `handle` locally, so its replay of the queue gets the same rule. Tests: three in `tests/server.test.ts`, and
  `e2e/home.spec.ts` "a late copy of the wake-up request..." (the real phone's request resent after "היה לפני"); each
  failed with the server check broken, and the browser test also with the phone not sending `sleepId`. Every family server
  gets the same change. Reviewed (`change-reviewer`): no defect. Left as before (rare): a copy that arrives after "בטל"
  reopened the sleep closes it again; a named sleep beyond the last 500 rows falls back to the old check.

## 15 December 2026: F30 pumping with a side (owner; live at `34e2483`)
- **(owner)** A "שאיבה" switch in Settings > האכלה (both phones, off by default, sheet row `feedPump`); when on, a button on
  Home's bottom row (RTL: pumping right, medicines middle, tummy left) opens a window: שמאל / ימין / שני הצדדים, the side
  whose turn it is marked "הבא", a tap logs with the usual toast. Type `pump`, detail `left|right|both`, `:ml` (5-500) added
  later. No timers, no targets, never a suggested amount.
- **(owner)** The next side is the opposite of the side emptied last, by nursing or by a one-side pump, by time (the entry
  made later wins within a minute); "both" changes nothing. `nextSide` is shared, so Siri's "status" / "next" follow pumps too.
  Said in the pump window and in the side-balance card's "מה זה אומר?" when pumping is on.
- **(owner, 4B / 6A)** The amount later: a soft "+ מ״ל" pill on the newest pump without an amount opens a window with an
  empty field and the number pad; the amount shows grey, regular weight, after a "·" (Home, History). The edit form has an
  optional "כמה נשאב?" field. Summary: a "שאיבה" row (times, ml when entered).
- **(owner)** Three drawn icons (batch 9); each phone picks one in Settings (`prefs.pumpIcon`); right is the mirror, "both"
  the two side by side (`Emo` variant `pair`).
- Server: `validateEvent` refuses a pump detail outside the format; `parseFeeding` keeps `pump`; a settings save without
  `pump` (a phone a version behind) keeps the stored value. An older phone shows a pump as a neutral "רישום". A family
  server is updated by the `families` job after prod; until then a family's switch would not stick (off by default).
- Found while building: the "+ מ״ל" pill's enlarged tap area (`::after`, inset -40px) covered the row's time and opened
  the amount window instead of the edit form -> a small inset (-8px -4px) and the test taps the time.
- Tests: `tests/pump.test.ts` (11), server and gas tests (F30), `e2e/pump.spec.ts` (5); visual QA views `pump-window`,
  `pump-ml-window`, `pump-form` (the form scrolls at 700 and 560 with only the note below: accepted like `event-form`).
  Reviewed (`change-reviewer`): no defect; added a Siri test after a pump and fixed two stale comments. Open for the owner:
  should a babysitter see pump rows (the button is hidden; the last 48 hours' rows show, the server does not refuse a pump).
- Shipped with the owner's yes: `main` at `34e2483`, LIVE TEST PASSED, prod server deployed, families success, pages success
  (the site check of `ship.sh` could not reach the site from this session's network; the `pages` report confirmed it).

## 15 December 2026: a babysitter sees no pumping (owner)
- **(owner)** "אין צורך להציג את זה בפני הבייביסיטר": the server's `sitterView` drops every pump from a babysitter's lists,
  full and delta syncs, and from any answer's `event` (duplicate, delete, restore); `sitterNoPump` refuses a babysitter's
  pump log or an edit into a pump (also inside sync ops). The button was already hidden on the phone.
- Tests: `tests/people.test.ts` "(owner, F30) sees no pumps..." (list, full sync, delta sync, op, log, update, repeated id);
  failed with the filter and the refusal broken. Security review (`change-reviewer`): the delete / restore answer could
  still carry a sitter's own pump -> every answer's pump is stripped now. Left as with the 48-hour rule: an entry a parent
  edits INTO a pump stays on the babysitter's phone as it was until a full refresh.

## 15 December 2026: the pumping window's note shows the "הבא" tag itself (owner)
- **(owner)** The quote marks around „הבא" read oddly in the right-to-left line and the first sentence left one word alone on
  a line: the note now shows the same tag as on the side button, and each sentence is its own paragraph with balanced lines
  (`text-wrap: balance`). Checked by the visual QA (`pump-window`, day, night, 700, 560: no findings) and the pump tests.
- Shipped `38d5e3e`. The first `dev` run failed before any test: one part's browser install hit a 403 from the runner's
  Microsoft apt repository ("Failed to install browser dependencies"); a re-run of the failed jobs passed (no code change).

## 17 December 2026: privacy page check for every feature; consent ships only with the owner's yes (owner)
- **(owner)** Every feature and change now asks whether "פרטיות ותנאים" is still true, and the report says so in one line
  (rule in `CLAUDE.md`, step 5b of `close-task`).
- **(owner)** The consent and privacy feature is an exception to the standing approval to ship: push to `dev` is fine, but
  every ship of it (the first and each later one) waits for the owner's explicit yes (`docs/PROGRESS.md`, resume prompt).
- The consent research was redone from the primary sources (15 Dec, kept as a document in the project); the owner agrees
  with its recommendations in general and asked for a short summary screen with icons before the full text. Docs only.

## 17 December 2026: "+ מ״ל" on every pump without an amount; the pump label no longer cut (owner)
- **(owner)** A screenshot from the phone: a right then a left pump five minutes apart, only the newest offered "+ מ״ל" (F30's
  4B put it on the newest pump only) and that row's label was cut ("שאיבה שמ…"). Now every pump in the recent list without an
  amount offers it (`askMl(e)` in `Home.tsx`; the list holds the last 10 entries, so old pumps drop out by themselves).
- The cut: the name column was a fixed 76px while the parents' names take about a third of it. The recent rows now share one
  grid (`.recent` is the grid, `li.ritem` and `.rrow` use `subgrid`), the name column `fit-content(76px)`: as wide as the
  longest name in the list, so the time still lines up in every row and the label gets the rest. With names as long as
  "Parent One" a 360-wide phone can still cut the label; the parents' own names fit at 360.
- Tests: `e2e/pump.spec.ts` "a right then a left pump..." (393 and 360 wide: both pills, no label cut, one time line) failed
  with the code change reverted and, separately, with the CSS reverted; the ml test now expects a pill on both pumps. Visual QA
  (`home`, `pump-window`, `pump-ml-window`, `pump-form`; day, night, 700, 560): no new findings. Privacy page: unchanged.

## 18 December 2026: F32 pumping minutes, "+ פרטים", one-line rows; the edit form by category (owner, feedback #22)
- **(owner)** A pump can carry how many minutes it lasted, typed like the ml in an EMPTY field (no timer, no suggested
  number), in the same window ("כמה נשאב, ובכמה זמן?", either field alone is enough) and in the edit form. Detail
  `side[:ml[:min]]`: `left:90:15`, `left::15` (minutes 1-180); a pump without minutes is written as before, so a phone or
  server a version behind meets the new format only once a parent types minutes (a family's server refuses it until the
  families job has deployed this commit). Summary unchanged.
- **(owner)** The pill is "+ פרטים" (chosen from six wordings shown at 393 and 360: "מ״ל ודקות", "כמות וזמן" and "פרטי
  שאיבה" ran into the time at 360); it goes once either is added. A first try put the details on a second line under the
  label; the owner: every row must keep one height ("critical"). Now the details follow the label on its line and give way
  first: cut with "…", and wrapped out of sight (`.rl.pumprl.hasml`) when not even a number fits, never a lone "· …".
- **(owner)** The ml and minutes fields look like the app's own: the soft field of the windows (as the name field), and the
  form's date and time look in the edit form (they were 56 px boxes with a coloured outline and 24 px digits).
- **(owner)** The edit form picks the kind in two steps: six category tiles in Home's tones (האכלה, פיפי וקקי, שינה, שאיבה,
  תוספים ותרופות, זמן בטן; only those the family uses or the entry is), then the options of the one chosen in a segmented
  row, the category's word not repeated; one-option categories have no second row; switching to a category with several
  options chooses none (`cat:<id>`), and save says "נשאר לבחור: ...". The diaper category says "פיפי וקקי" (the add form
  never says "חיתול", an older owner rule kept by its test). Tests choose a kind through `pickKind` (`e2e/helpers.ts`).
- Tests: `tests/pump.test.ts` (the format, round trip, labels), `tests/gas.test.ts` (the server takes minutes, refuses 181);
  `e2e/pump.spec.ts` "+ פרטים" (minutes alone, then ml in the form, History) and "every recent row is one line of the same
  height" at 393 and 360 (failed with the wrap rule removed: details spilled onto the time); `e2e/addlate.spec.ts` the
  categories (failed when a category chose its first option). Full e2e 385 passed, the changed areas also at `MOCK_DELAY=250`;
  visual QA (home, pump windows, pump form, event form, history; day, night, 700, 560): no new findings; `change-reviewer`:
  no break found. Privacy page: unchanged (one more number inside an entry already stored).

## 18 December 2026: the edit form no longer scrolls sideways on an iPhone (owner)
- The owner: the edit window scrolled sideways on a regular iPhone. The F32 option row kept each option on one line
  (`white-space: nowrap`, at least half a row): a medicine with a long name (Settings allow 30 letters), or "שני הצדדים"
  three to a row with iOS's wider glyphs, pushed past the window. Options now shrink and wrap inside their own button;
  pumping's options sit as in its window (left and right, then both sides on their own row); every window (`.sheet`) also
  has `overflow-x: hidden`, so no window can be panned sideways.
- Test: `e2e/addlate.spec.ts` "the edit form never reaches past the window" (360 and 393, every category with options, a
  29-letter medicine): failed without the CSS (the medicine's name and its button outside the window). Visual QA (event
  form, pump form, medicines and pumping windows): no new findings. Privacy page: unchanged.

## 18 December 2026: the app no longer stays zoomed in after adding a pump (owner)
- The owner: after adding a pump after the fact, the whole app stayed "stuck", Home cut on the right. The amount and
  minutes fields of the add/edit form (F32, `.mlfield.form input`, `font-size: inherit`) came out 15px; iOS zooms the page
  into any field under 16px when it is tapped and keeps that zoom after the window closes (16/15, the 7% seen on the
  owner's screenshot). The fields are now 16px.
- Test: `e2e/addlate.spec.ts` "every field of the add form is at least 16px" (every category and option): failed without
  the CSS (form-pump-ml and form-pump-min at 15px). Full e2e 388 passed, addlate and pump also at `MOCK_DELAY=250`; visual
  QA (pump form): no new findings. Privacy page: unchanged. On the phone: if the app is still zoomed, pinch out once or
  close and reopen it.

## 20 December 2026: "פרטיות ותנאים" and the agreement on every phone (owner; on `dev`, waits for the owner's yes)
- The owner (17 and 20 Dec): a short, friendly summary with drawn icons and headings, the full text behind it as a document;
  agreement part of the first-run screen; the usage counts box checked by default; full no-liability ("the use and its
  results are each family's own"); no icon reused from elsewhere in the app. Every ship of this feature waits for an
  explicit yes from the owner.
- Server (API 0.8.0): action `consent` (id, version, usage box, the phone's install id) appends a row to a new "הסכמות"
  tab: time, who, parent or caregiver (set by the server; a caregiver's name is stamped), phone, version, usage. A retry with
  the same id stores nothing; a babysitter and the admin key are refused. Review fixes: id and install only letters, digits
  and `-`; the name kept as text (a formula cannot start a cell); at most 2000 rows.
- Phones: a required box before "סיום" (a new family and a joining parent) and before a caregiver joins (`carer-consent`,
  the code is used only after it); every phone already connected gets a one-time window with no way around it; a
  babysitter gets a notice and the summary. The agreement is kept on the phone (`bl.consent.v1`, matched by server so a
  renamed person is not asked again; held in memory where storage is blocked) and sent through `engine.ask` until taken
  (sync ops carry writes only). Usage counts go only with the box: off, the day's counts are dropped. Settings has a
  "פרטיות ותנאים" row (last) with the switch; the old button inside "מתקדם" is gone.
- Privacy guard: one exception for the controller's name, the single marked line in `src/app/privacyDoc.ts` and that exact
  value in the build; the value must be letters in up to four words, and is replaced by a mark (never deleted) in `dist`.
- Tests: `tests/consent.test.ts`, `tests/consent-phone.test.ts`, `tests/gas.test.ts`, `tests/icons.test.ts`,
  `tests/privacy.test.ts`; `e2e/consent.spec.ts` (each proven to fail without its part) and the onboarding, caregiver,
  babysitter, settings and feedback specs moved to the new steps. Unit 676 and e2e 392 passed, changed specs also at
  `MOCK_DELAY=250`. Visual QA (privacy, its full text, the window, Settings): one finding, the window scrolls at 560 high
  with only the optional usage box below the fold and "אישור" in view (told to the owner). Icons: the cloud first showed
  as the iOS emoji (☁️ had no drawing of its own), now mapped and tested. Privacy page: this is the page itself (version 1).


## 20 December 2026: F31, the medicines window closes by itself (owner; on `dev`, waits for the owner's yes)
- **(owner, 15 Dec)** After two once-a-day supplements were marked, "סיום" was one tap too many. The window now stays open
  only while another medicine, not marked in it, is still owed now (`medicineToday().missing`); as-needed, too-early and
  done-for-today medicines never hold it open, so a window opened with nothing owed closes on the first tap (the confirm's
  "לרשום בכל זאת" included). On closing, the toast takes over the window's per-row lines (`marksToast` in `actions.ts`):
  "נשמר: A, B ו-C <time>", "היה לפני" moves every dose marked in the window (each from its own marked time), "בטל" takes
  them all back (moves first), and a course ended by one of them offers "העברה לארכיון" ("...של <name>" when the toast
  covers several marks). "סיום" and "ביטול הסימונים" stay for a window opened just to look.
- Tests: four new in `e2e/meds-home.spec.ts` (closing and the toast's moves; "בטל" with a move made in the window; as
  needed / too early / nothing owed / the confirm; the course's last dose), all four failed with the window kept open.
  Three older tests encoded the old rule (the window stays until "סיום") and were moved to it. Unit 677, e2e 396 passed,
  the medicines spec at `MOCK_DELAY=250`; visual QA (Home, the window): no new findings; the toast at 360 x 560 unclipped.
- Privacy page: no change (nothing new stored, sent or counted).

## 21 December 2026: F33, up to 2 insights in the owner's iPhone widget (owner; on `dev`, waits for the owner's yes)
- **Owner, 21 Dec** (decision card "כן, לבנות כמו בהדמיה"): a "בווידג׳ט" mark on each question in "בחירת שאלות", at most 2;
  a third asks to unmark one first; the large widget then shows compact tiles, the insights (drawing, gray question, bold
  answer) and the 3 latest entries, as in the mockup.
- Built: the marks are a SHARED setting `widgetQs` (Settings row, ids joined by ","; one widget reads one sheet, so both
  parents mark together: a choice of this task, told to the owner). The mark shows only on a phone with the sheet link and
  no role (the owner's server, a parent): never for other families or caregivers. A parent's phone with the app open writes
  the marked insights' short lines (`src/app/widgetLines.ts`, `src/app/widgetSync.ts`) with the new action `widget` (API
  0.9.0) to a new tab "Widget" (id, cat, q, v, until, at; always 2 rows in one write): only when the words change, hourly
  for lines that run out (`until`: the next feed an hour after its time; a "today" count after 3 hours or at midnight).
  The server takes at most 2 lines of known question ids (own keys only), a fixed topic, 1-60 characters of plain text each
  (through `asText`, so no formula), a time within a day; refused for a family's server, caregivers and babysitters; no
  lock and no revision (like usage). Usage counter `questions.widget` added at the end.
- Review (change-reviewer, checked): a phone that never wrote and has nothing marked sends nothing; a refusal (a server a
  version behind answers `unknown_action`) waits an hour instead of asking at every check. Both with tests that failed
  without them.
- Widget (the owner's private artifact, outside the repository): reads `Widget!A2:F3` too (the tab does not exist until a
  phone writes it: load survives that), hides a line after its `until` (a timeline picture at that moment); code trimmed of
  long comments to stay under 64 KB (65,385 bytes).
- Tests: `tests/widget.test.ts` (13: the marks, what the server takes, the lines, when a phone writes), a gas test (the row,
  the tab, a formula kept as text, fewer lines clear the rest), `e2e/widget.spec.ts` (marking, the third refused, the lines
  reach the tab, unmarking; no sheet link: no mark, nothing written). Unit 691, e2e 398 passed; the widget spec also at
  `MOCK_DELAY=250`; visual QA (new view `summary-pick`): no new finding beyond the 32 px pill, as the row's 32 px switch.
- CI caught an old race once: the "tap aimed at the toast" test measured the toast while its CSS rise (real time, not the
  paused clock) was under way -> it now waits for the toast's animations to finish before measuring (box moved 746 -> 738).
- Privacy page: no change (a line worked out from entries already in the owner's sheet, read by the same people).
- (owner, 21 Dec, later) The toast for a third mark in the owner's wording: "בווידג׳ט יש מקום לעד 2 תובנות. כדי להוסיף את
  התובנה לווידג׳ט יש להסיר את הסימון מאחת התובנות המסומנות" (6 s; whole at 360 x 560); the e2e test checks the whole text.
- **(owner, 21 Dec, later) Each parent marks for their own widget** (the owner chose a personal widget for each parent):
  the shared `widgetQs` became `widgetQs1` / `widgetQs2` (by the parent's place in `Settings.parents`; never shipped, so no
  migration); each phone sends only its own key, so the two parents never overwrite each other. The `widget` action carries
  `user` (the parent's name now); the server finds the place, refuses a name that is not a parent's (`bad_request`), and
  writes only that parent's 2 rows of "Widget", now 7 columns (`parent`, id, cat, q, v, until, at; rows 2-3 the first
  parent, 4-5 the second). A 6-column tab from the first build gets the new header at the first write. The phone's record
  of what it sent is per parent (`bl.widget.v2`). The note reads "״בווידג׳ט״: עד 2 תובנות שיופיעו בווידג׳ט הגדול שלך.
  להורה השני יש סימון משלו." Accepted (review): a parent could name the other (parents are not told apart, as in logging);
  the place follows names, so parents swapping names swap rows; the write reads Settings once (no lock, off the sync path).
  Tests: per-parent keys, rows that stay, the name check and a rename, the old tab, two phones in e2e (each failed with the
  fix broken). Unit 694, e2e 399 passed.
- Widget (owner, 21 Dec): the tiles are Home's as they are, one card, equal thirds, the same fixed size (76) in medium,
  large and extraLarge ("האכלה אחרונה" / "לפני H:MM" / "בצד X" / "הבאה: Y"; the sun or moon / "ער כבר H:MM"; the medicines
  tile); large and extraLarge: the tiles, a one-line "היום" (feeds, diapers, sleep), this parent's insights, and the latest
  entries in all the rest (more without insights). It reads `Widget!A2:G5` and keeps the rows of its `PARENT` constant (1 or
  2). Medium has 10 text lines (the checker advises 9): kept, the owner asked for Home's tiles as they are.

## 21 December 2026: the copy skill, Hebrew proofreading and microcopy for every text (owner)
- **(owner)** Every user-facing text passes Hebrew proofreading and an industry-standard microcopy review, and none goes live
  without it. Trigger: the widget's third-mark toast was wrong in grammar and in Hebrew. The owner asked for research first
  (Kinneret Yifrah's guides on Hebrew microcopy, Google Israel's localization project, Apple HIG "Writing", NN/g errors, the
  Academy's spelling rules 2017) and accepted its principles: gender-free address (verbal noun, infinitive, "אפשר ל...",
  multigender words, first person for a choice); "יש ל..." is correct but formal; one term per thing; errors say what to do.
- New skill `.claude/skills/copy/` (SKILL.md and GLOSSARY.md). **(owner)** A change to an existing screen's text only with
  the owner's yes (a before / after / why table); new features are shown only after the skill ran; the sweep in stages
  (texts on `dev` first, then errors and toasts, then screen by screen); the privacy summary cards are reviewed, the full
  legal text is not; Siri phrases only with the owner's yes.
- `scripts/copy-lib.ts` reads every Hebrew text in `src/` and `scripts/shortcuts/` with `@babel/parser` (new pinned dev
  dependency: TypeScript 7 has no JavaScript API) and checks 9 fail rules and 5 warnings; `docs/copy/ledger.json` holds each
  text's state: 1,420 texts `legacy` (waiting for the sweep), the owner's toast `owner`. `tests/copy.test.ts` (12) fails on
  a text missing from the ledger, a fail finding in a text that is not legacy or owner, and a stale entry, so an unreviewed
  text cannot pass `dev` or reach `main` (failed without it: a text removed from the ledger, a rule weakened).
  `scripts/copy-check.ts` reports and marks; `scripts/skills-check.ts` prints "COPY". The script already finds, among
  legacy texts: 6 generic errors ("שגיאה לא צפויה", "משהו השתבש"), 8 slash forms (among them the consent box "מסכים/ה"),
  "סנכרן עכשיו" (masculine) twice.
- Privacy page: no change (a developer tool; nothing stored, sent or shown changes).

## 21 December 2026: F34 consent behind a flag, off (owner)
- The owner: the consent feature waited on `dev` for the owner's yes and held back every other ship. It now ships OFF behind
  `CONSENT_ON` (`src/app/flags.ts`); the owner turns it on in its own thread after the last changes. Off, the app is as it
  was: the old page (`src/app/screens/PrivacyOld.tsx`, the live text, marked owner wording in the copy ledger), its button in
  "מתקדם", no boxes, no window, no babysitter notice, usage counts as before, nothing sent to `consent`. The server's
  `consent` action (API 0.8.0) and the drawn icons ship too, unused.
- Tests: the specs that were moved to the consent steps are back as they are live; `e2e/consent.spec.ts` turns the flag on
  per browser (`consentFlag`, `localStorage['bl.flag.consent']`) and holds the moved tests (caregiver, babysitter, the page);
  its "flag off" test failed with the flag on; `tests/flags.test.ts` keeps the shipped value off. Unit 707, e2e 403 passed.
  The visual QA measures with the flag on. Privacy page: unchanged as shipped (the old page stays).

- Sweep stage 1 (owner, 21 Dec, one card a finding): the 104 texts on `dev` and not yet live (F33, F31, consent) reviewed.
  **(owner)** changed: the consent box "קראתי ואישרתי את הפרטיות והתנאים" (no slash form); the update window's title
  "הפרטיות והתנאים עודכנו" ("עדכנו" also reads as an order); the join line "...ליומן המשותף של המשפחה" (no "התינוק/ת");
  the usage switch's line in "פרטיות ותנאים" (subject and verb agree); the usage label "תובנות: סימון לווידג׳ט"; the third-mark
  toast "...אפשר להסיר..." (owner wording, "אפשר ל" by the principles); widget lengths carry their unit ("4:10 שעות", "45
  דק׳"; `tests/widget.test.ts` failed without it); consent's usage box says "ונעשתה כל פעולה" and "who sees" names the
  babysitter for 48 hours, as the summary card already did (privacy: accuracy, not a material change). Kept by the owner:
  "כתבנו מחדש..." and the picker's ״בווידג׳ט״ (ledger `owner`). `copy-check.ts --mark ... --texts <file>` marks a sweep's texts.
  Visual QA: `consent-again` at 560 high already scrolled 99 px, now 118 px (the two added phrases); the box and the button
  stay in view. Unit 706, e2e 399, the touched specs at `MOCK_DELAY=250`.
- **(owner)** Punctuation, one character per mark everywhere (four cards, 21 Dec): quotation marks ״ (31 texts changed from
  "..." and '...', the full legal text of "פרטיות ותנאים" too: punctuation only, no wording), hyphen - ("בו־זמנית" ->
  "בו-זמנית"), a pause " — " (no change), ellipsis … ("שאלה חדשה..." -> "שאלה חדשה…"). New rule `punctuation`, the one
  rule that fails on legacy and owner texts as well (`tests/copy.test.ts` failed with the rule weakened). Changed texts kept
  their ledger state.
- **(owner)** Sweep stage 2, errors and toasts (36 cards, 21 Dec, all "new"): 182 texts read; 36 changed. Every error says
  what failed and what can be done ("שגיאה לא צפויה", "השרת סירב", "משהו השתבש" gone from install, the sitter link and the
  family screen); no plural imperative left in errors and toasts ("אפשר לנסות שוב", "כדאי לבדוק", "צריך לבחור"); "ואם השגיאה
  חוזרת" (owner's wording); "מפתח" -> "קוד" / "הטלפון הזה כבר לא מחובר ליומן"; "האירוע" -> "הרישום"; the undo button "בטל"
  -> "ביטול" (toast, medicines window, usage label). Fixed: an unknown refusal read "לא נשמר: לא נשמר" (now "...: השרת לא
  קיבל את הבקשה"; `tests/labels.test.ts` failed without it), and the sitter's non-network failure stood under "אין חיבור".
  Settings' name error says what the server checks (the other parent or a permanent carer; sitters may share a name).
  Privacy page: no change. Unit 710, e2e 403, six touched specs at `MOCK_DELAY=250`; visual QA (home, meds-window) no new
  finding.
- **(owner)** Sweep stage 3, screen by screen (23 cards, 21 Dec; 21 changed, 2 kept): the refused-change banner says the
  reason in Hebrew (`rejectedText`, it showed the server's code in English; `tests/labels.test.ts`); "עריכת רישום", "אין
  רישומים...", "החזרה", "סנכרון עכשיו"; the sleep tile "לסמן התעוררות?"; no plural address left in install, people,
  feedback and the sheet's guide; no slash forms ("רופא/ת", "התינוק/ת"); the second-press confirmations "ללחוץ שוב כדי...".
  Kept by the owner: "הכל" (not "הכול"). **(owner)** One word for the device everywhere: "מכשיר" (the app can run on
  any device); 29 texts with "טלפון" changed, the consent tab's column too; rule `term` now fails on "טלפון". Ledger:
  723 legacy texts of the swept screens marked reviewed; 511 left legacy (labels, questions' help texts, sources, the
  privacy page, the server, Siri phrases). Privacy page: "עותק נשמר במכשיר" (a word, not a material change). Unit 711,
  e2e 403, nine touched specs at `MOCK_DELAY=250`; visual QA (14 views) no new finding.
- **(owner)** Sweep, last round (3 cards, 21 Dec, all "new"): the questions' "...פנו לרופא" -> "אפשר לפנות"/"כדאי לפנות"
  (five texts), "(בהגדרות, תחת ״פרטים״)", a new carer's default name "מטפל 1" (was "מטפל/ת 1"; the usage totals' label
  too). Four "טלפונים" the device sweep missed -> "מכשירים". Every text in the app is now reviewed or the owner's (1,429);
  5 left legacy on purpose (rule exceptions: "ער או ערה" examples). Quotes from health sources and Siri phrases kept as they
  are. Unit 711, e2e 403, three specs at `MOCK_DELAY=250`, visual QA no new finding.

## 21 December 2026: F12 card B, when the baby will likely be tired (owner; approved to ship the same day)
- **(owner)** Built now, without waiting for card A to prove itself (this replaces "card B only after card A"). A new question
  in "תובנות", first under sleep: "מתי צפויה עייפות?" -> "בין 12:15 ל-12:35": the last wake-up plus the middle half of the
  family's own awake times after a wake-up in that part of the day (`tiredNext` in `questions-data.ts`), the first of the
  morning after the night; a part with too few or too scattered times takes the whole day's. Same gate as the awake time
  question (3 months, 20 awake times on 5 days, a stable pattern), so the two appear together. No age table.
- No estimate, and the card says why: asleep now, a wake-up outside 07:00 to 19:00, a last sleep under 20 minutes, no wake-up in 6
  hours. The explanation says the app knows when a sleep was logged, not when tiredness began, and that about half the times
  fall outside the range. The widget can carry it ("עייפות צפויה"), until the range ends.
- Tests: `tests/tired.test.ts` (five rules broken once and caught), `e2e/tired.spec.ts`. Two older tests failed just after midnight
  (a pump and a dose seeded by the real clock); they pin the page's day now. Copy: 25 texts reviewed. Privacy page: no change.
- CI stopped the first push: the consent test (a phone connected before the page existed) failed in the slow run, 8 of 24 locally.
  Two sends of the same agreement were in flight, and the later answer wrote back what the test had removed; the test now
  removes it as the next page starts (40 of 40). Test only; consent stays off.

## 22 December 2026: "עומס על השרתים" shows the last counted day (owner)
- The owner, just after midnight, saw "no data yet" for a family that uses the app daily. Most likely no fault: a phone sends a day's counts
  only when the app is left on a later day, so right after midnight "yesterday" is empty or partial. (Read from the code and the
  hour; confirmed the next morning: the family's yesterday had arrived, from 2 devices.)
- **(owner)** The block now asks for the last 7 whole days and shows, per server, the last one with counts, which day it is and how many
  devices sent it (`lastCounted` in `src/shared/quota.ts`); a line explains when an older day is shown. The copied text says the
  same. Today is never shown (still counting). No server change: `usageTotals` already took up to 14 days.
- Tests: `tests/quota.test.ts` and `e2e/families.spec.ts` (both failed with the fallback removed). Copy: 7 texts reviewed. Privacy page: no
  change (the same numbers, the same reader).

## 22 December 2026: the widget in Home's colours, and one place for the app's colours (owner)
- **(owner)** The Home Screen widget (F33, outside this repository) now has Home's look: the cream to lavender ground, white cards
  with the soft shadow, the ink, the kinds' circles, hairlines between entries; night as the app's. It had been painted with the
  older colours, because they stood at the top of `styles.css` while the app's real ones were set again 700 lines below.
- **(owner)** `styles.css` holds each theme's colours once, at the top (`:root` by day, `:root[data-theme='night']`, the red tint
  after it); the second and third definitions are gone. No visible change: every variable's computed value is the same in the
  three themes. The page's `theme-color` by day follows the gradient's top (`#fbf7f3`; iOS ignores it).
- Test: `tests/styles.test.ts` (fails on the file as it was). Privacy page: no change. Copy: no text changed.

## 22 December 2026: stuck on one screen after a sync (owner bug; approved to ship the same day)
- The owner: sometimes, probably after a sync, the tabs do nothing and the app stays on the screen it opened on. **The original
  cause is not known**: about 1,000 random taps on both sides of a sync (Chromium, 8 runs) raised no error. What was shown: one error
  while a screen is drawn (forced in Home's redraw after a sync) gives the same picture until the app is closed, because
  Preact's tree is left half changed. An iPhone fault (touches not reaching the page) is not excluded.
- `src/app/Guard.tsx` around the tab's screen, the sync mark, the toast, the windows and the whole app: the failed part is built again
  at once (three tries, then every 10 s), the rest keeps working. The sync log gets "תקלה בתצוגה, המסך נבנה מחדש" with the
  part, the kind of error and its place in the code (`crashText`: no address, nothing after a colon), to find the cause.
- Tests: `e2e/guard.spec.ts` (both failed with the guard's recovery broken), `tests/synclog.test.ts`. Copy: 1 text reviewed.

## 24 December 2026: the backlog checked against what is live (owner asked for order in it)
- Docs only. `docs/BACKLOG.md` Summary and `docs/PROGRESS.md`: F31 and the widget's insights were still written as waiting for
  a ship, though live since 21 Dec (`870244a`); the free-text questions (I21) had a spec and no line; the old branches' count is current.

## 25 December 2026: a long press no longer selects the screen's text (owner)
- **(owner)** A long press marked text as on a web page. `styles.css` now turns selection off for the whole page and keeps it where a
  parent types and on text worth copying: errors, notes, the doctor's questions, feedback, the privacy texts, an
  invitation's link or code (selected whole, as before).
- Test: `e2e/select.spec.ts` (all four failed without the rules, and with either rule removed; the built file is checked for the `-webkit-`
  name iOS needs). The owner confirmed it on the iPhone (26 Dec); old iOS versions showed the magnifier even so (WebKit 231161, 296492, marked fixed).
- Left for the owner, not built: the browser preview on a long press of the two links, and double-tap zoom outside buttons.
- Privacy page: no change. Copy: no text changed.

## 27 December 2026: F36, the medicines button when an as-needed medicine is in use (owner)
- **(owner)** With every regular medicine given, Home's button went quiet (dashed, grey) even when an as-needed medicine could still
  be given. Now it stays active beside one: all the icons, the given ones faded, and "✓ המנות הקבועות ניתנו" under the name.
  Only regular medicines: quiet as before. Only as-needed ones: always active, no line.
- **(owner)** One rule for every medicine: its icon is faded while there is nothing to give (done for today, too early for the gap the
  parents set, at the daily maximum, course over) and comes back by itself. More than three medicines share one icon, which
  fades only when all of them do. A regular medicine whose course ended without a dose today does not bring the line.
- `nothingNow` and `medsButtonState` in `src/shared/medicines.ts`. Tests: unit (gap, over midnight, maximum, course, each state of
  the button) and `e2e/meds-home.spec.ts` (the line, the fade ending with the clock, the fit at three heights); each failed without
  its part. The old browser test of the quiet button beside an as-needed medicine now encodes this decision.
- Copy: 1 text reviewed (the owner chose it). Privacy page: no change (nothing new is stored or sent).

## 29 December 2026: seven features added to the backlog (owner)
- Docs only. **(owner)** After the competitor map: F37 tastings and solids, F38 fever log, F39 reminders, F40 more than one child, F41 the
  visit report as a PDF beside the text copy, F42 connecting with or complementing the Tip Up app (growth and percentiles, appointments),
  F43 Android checks. Nothing designed or built; the order is the owner's to set.
- F42 opens growth (F10) and an appointments log again, for this purpose only; F41 changes F17's "text only".
- The 9 Dec competitor scan got a correction: Hebrew and Israeli-looking trackers exist, and Huckleberry is no longer English only.
- **(owner, the same day)** Four more, from what the prominent apps do well: F44 the tiredness range on Home, F45 a mark on what the other
  parent logged since you last looked, F46 one day enlarged from Summary's timeline, F47 an information page for the babysitter.
  Nothing built; F44 looks again at the 4 Dec "nothing on Home" of F12, which holds until a sketch is approved.

## 29 December 2026: "ביטול הסימונים" closes the medicines window also with nothing marked (owner)
- **(owner)** Opened just to look, the window's second button did nothing. It was disabled until something was marked, and looked
  active all the same. Now it always closes the window; what was marked in it is taken back as before, and doses given earlier
  are never touched. The same as "סיום" when nothing is marked.
- Test in `e2e/meds-home.spec.ts` (a dose from before stays); failed without the fix. Copy: no text changed. Privacy page: no change.
