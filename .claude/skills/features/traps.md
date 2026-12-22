# Features: traps by area

Read the section of the area you are about to touch (the general traps stay in `SKILL.md`). One line per trap: what happened
-> the rule. A new trap goes to its area here, or to `SKILL.md` "Learned" when it applies to every screen.

## Visit, "לביקור" (F17)
- A send whose answer was lost may be stored: retrying with the same id after the text was edited made the server take it as
  the stored one and drop the edit -> keep a request id only for the same text; a new text gets a new id.
- An optimistic delete that failed restored the whole list it started from, bringing back a question another delete had just
  removed -> put back only the removed items; an answer that lists an item still being deleted does not restore it.
- A phone copy of server data kept under one key showed the first server's questions on a phone set up again -> store the
  server's url with the copy and ignore a copy of another server.
- (step 2) A median per day over days with any entry made bottles given on 2 of 7 days "בקבוקים ביום: בדרך כלל 0" (seen only
  in the real screenshots) -> a measure that is not daily is said as days with it ("ב-2 מתוך 7 ימים"); look at real data.
- (step 2, reviewer) A date picker that fetches older days had no lower bound (years fetched, then counted day by day), asked
  again for days already held, and a failed fetch showed fewer days as days with nothing logged -> a `min`, fetch only below
  what is held (remember it), and say "טוען" / "לא נטענו" with "לנסות שוב" (`engine.ensureRange` returns whether it came).
- (step 2, CI only) A test that counts a screen's requests ran while the install's syncs were still in flight on a slow
  runner -> it starts from a quiet phone (`page.waitForLoadState('networkidle')` after opening).
- (editing, reviewer) A message said the typed text "moved to the field" while the field held other text and the edit was
  dropped -> such a message holds in every case (here: the text is added after what is there); an open edit whose question
  an answer no longer lists is handled the same way, never vanishing in silence (`editGone` in `Visit.tsx`).
- (editing, reviewer) ✎ added beside ✕ kept ✕'s old negative margin, which covered a few px of ✎ -> two buttons side by
  side give up negative margins toward each other; test with `elementFromPoint` near the edges (2 px; 6 px passed on nothing).
- (step 3) Copying on an iPhone installed as an app needs `navigator.clipboard.writeText` inside the tap: build the text from
  what is already held and await nothing before the call. A pasted line that starts with Latin letters turns left-to-right
  in a note or a chat -> an RLM (U+200F) at the start of each user-typed line. Data still loading (`list === null`) left
  the questions out in silence -> a copy says what it left out.
- (step 3, reviewer) A lower bound from the date of birth must still leave a valid day: born today, the report's only day
  (yesterday) is before birth for that one day (accepted, said in the changelog).
- (step 2) "the last X ever" over the engine's events means only the days the phone holds (14 and any fetched) -> say so.
- (#14) `install()` in the tests saves the baby's name "Baby": a test of the "התינוק" / "התינוקת" wording in insights
  calls `forgetBabyName` first (an `api` call before `install()` is overwritten by it).
- (#14, reviewer) A fixed word that becomes data (the baby's name) shipped with one card covering it -> unit-test the helper
  (`tests/words.test.ts`: none, blank, trimmed, Latin, mixed) and keep one browser check per isolate point.

## Home, soft look and motion (F24, F26)
- The soft look is the section at the end of `styles.css`, rules prefixed `html:not([data-look='old'])` (both themes); colours
  are variables at the top of the file (`:root` by day, `:root[data-theme='night']`), each written once: a second definition
  lower down misled the widget into the old colours (22 Dec; `tests/styles.test.ts`). Swapping the prefix for plain `html` lost one
  attribute of weight and base rules won again -> keep a prefix of the same weight; a new colour is a variable with a night value.
- A base rule with its own selector outranks the day `.big` (the night's violet border stayed around "התעורר") -> set the
  property again in the day rule, and look at real-build screenshots, not only the tests.
- Removing a border changed a row's height by 1 px and broke an alignment test -> `border-color: transparent`, never `border: none`.
- A "fails without the change" check passed: the three-button feed row already stacked its icons -> test layouts at two and
  three feed buttons, with and without medicines and tummy time.
- Screenshots right after a tap show the global toast and the buttons dimmed by the tap lock -> wait for `toast` count 0 and
  the button enabled before a screenshot.
- An RTL line mirrors "‹" / "›" (and brackets): the day arrows pointed inward for months -> such buttons are `direction: ltr`;
  test the glyph by its ink in an element screenshot, not by its text.
- A timeline layer off by default (diapers) broke older tests that counted its marks -> a test of a mark that can be hidden
  turns its layer on first, and says which decision made it optional.
- iOS shows `:active` only when the page has a touch listener (WebKit 138816) -> a passive `touchstart` on the document
  (`main.tsx`); a press that must be seen goes with `flash` too.
- A "just changed" motion fired on the raw counter and on rows only entering a capped list -> trigger on what is drawn
  (filled dots = min(times, goal); a row older than the oldest shown in a full list is not new; many rows at once, none).
- Layout tests measured a window still rising, and a Home row still easing in (CI only) -> the suite runs with Reduce Motion
  (`playwright.config.ts`); `motion.spec.ts` and `home.spec.ts` turn it on; a test measuring positions on Home waits for
  `transform` to be `none` (prove it by slowing the motion).
- Motion mockups: a temporary spec with `recordVideo`, CDP `Animation.setPlaybackRate` for slow motion, ffmpeg to H.264 mp4 with
  `drawtext` (DejaVu does the Hebrew order itself: never reverse the string).
- (#19) A Playwright check that a measure is not covered ran on the old build: a temporary spec's type error failed the build
  (it compiles `e2e/` too) -> read the build's error count after adding a temporary spec, not only the run's result.
- (#19) `home.spec.ts` runs with motion on: the sync pill's position is read after it settles (`expect.poll` on its top).
- Side-by-side icon and label broke "הנקה שמאל" on a 375 x 667 iPhone -> check widths 393 / 375 / 360 too. A longer word in
  a Home tile squeezed the buttons at 560 -> tile values stay one line. Three-digit numbers overflowed half-width bar cards
  at 360 -> such a card spans the full width.

## Settings (F24)
- `install()` in `e2e/helpers.ts` runs in nearly every spec: a new required field on the install screen failed 20 specs that
  set settings first (F27). It now reads the server: a set-up family gets the joining screen, a fresh one the whole form.
  An exact `toEqual` on the settings after `install()` includes what the first-run screen saves (`babySex`, `feeding`).
- Waiting for `banner-sync` to be hidden proves nothing when nothing was sent (F27's joining screen): it passed before the
  first sync began and 4 tests failed only in CI's slow run -> wait for the saved `lastSync` (`firstSyncDone` in helpers).
- Opening a Settings page by tapping the tab remounts the screen and drops unsaved edits -> tests use `openSettings(page, cat)`;
  a message check stays on the category that shows it (`settings-msg` follows `msgWhere`).
- One category's page fits at 852, so scroll tests passed on nothing -> they run at height 560.
- A reset to the top in `useEffect` ran after paint and undid a scroll (CI only) -> a scroll reset tied to what is drawn is a
  `useLayoutEffect`; force such a race inside one `page.evaluate` (click, `setTimeout(0)`, scroll).
- Owner-server-only UI is gated on `st.sheetUrl` (family servers never send it); the mock sends none unless `__control?sheet=1`.

## Feeding, bottles, sleep, insights (F1, F12, F20, F22)
- Press-to-press gaps are bounded by the merge window, and one feeding's last side + the next one's first also looks like a
  switch -> a length measure needs its own cap and never counts gaps of an hour or more.
- A sleep has no nap / night marker (detail is only `woke:<name>`): naps are inferred from hour and length; a night waking
  logged as an end and a new start makes a 10 to 40 minute "awake" gap -> awake-time numbers use daytime gaps.
- A rule "only from day X" must say whether a sleep that began before X counts -> decide and test the boundary on the start too.
- Overlaps over sorted intervals compared only neighbours; a nested sleep made a gap -> keep the running maximum end.
- A new question needs both `USAGE_QUESTIONS.<id>` and `seen.<id>` at the end of `LABELS` (F20 missed the second).
- "measured only" reached the totals but not the default-update offer -> a nullable amount (`given: number | null`) lets the
  compiler list most consumers; still grep every filter that compares amounts.
- "תמ״ל" contains "מ״ל": a "no ml shown" test passed on nothing -> match `/\d+ מ״ל/`.
- A new detail format is refused by the server a version behind and the pages ship before the servers (families last) -> say
  the window in the changelog; a new setting the old server drops keeps the old behaviour meanwhile.
- A sleep is one row with one parent; the other parent's wake-up lost its name -> a second author lives in the detail
  (`woke:<name>`), cleared with its moment. A field the server fills from the sender (`awake.user`) is never filled by an
  `update` -> every path that sets the moment fills it; test each path.
- A detail that starts to carry something for a type that refused any detail makes a phone a version behind refuse patches ->
  patches leave `detail` out unless they mean to change it.
- (F1) A seeded entry in the same minute as the tap got no warning (a seeded id sorts after a random one) -> seed it a minute
  earlier. A test of "the other phone logs meanwhile" seeded after install raced the phone's own checks -> hold the tap's sync
  with `opsDelay`, seed meanwhile; force a race by holding one request with `page.route`.

## Medicines, tummy time, sources (F21)
- Vitamin D once had its own logging path and missed a medicine feature -> one path for every medicine (`logMedicine`); every X
  hours fits more doses a day than floor(24 / X): end a day by "no further dose fits".
- A new sheet's paragraphs got the boxed look of insight cards: `.q` is the question card's class -> grep a class name in
  `styles.css` before using it (F21 uses `.tq`).
- me.health.gov.il answers curl only with a browser User-Agent; its sleep page is under
  `/parenting/raising-children/early-childhood-care/sleep/`. AAP and CPS contradict each other on keeping a baby awake by day
  -> the app quotes neither as advice.
- (#19, reviewer) The pill's coverage test measured only the offline words; the widest words (server error, entries waiting,
  the old time) were never measured -> a floating element is tested in the widest state it can show, and its text clips
  ("…") rather than spill outside its box.

## Tests and mockups (moved from the skill, 9 Dec)
- (21 Dec) Tests that seeded "half an hour ago" by the real clock failed between 00:00 and 00:30 (yesterday is not in History's
  today), and one mixed the real hour with a pinned noon -> with `pinPageDay`, seed by the pinned day's own hours.
- (21 Dec) A test that removed a stored key had it written back by an answer still in flight -> remove it in a one-time
  `addInitScript` as the next page starts, not in the page that still has requests open.
- The fake Google runtime had no 26-column limit, the real sheet has -> model real limits in `tests/gas-fake.ts` before trusting it.
- Mock server `delay` of 10 s or more makes regular checks time out -> slow only the taps with `opsDelay`.
- Mockups: a temporary `e2e/zz-*.spec.ts` that screenshots the real app to the scratchpad, moved out before any commit; the
  combined sheet embeds images as `data:` URIs (`file://` stays blank); Hebrew in a `.grid` button badge needs `dir="rtl"`.
  Real screenshots with realistic data find what tests do not (F17's "בדרך כלל 0").
- A sheet behind the tab bar on iPhone could not be reproduced in Chromium -> test that the sheet is not inside `.main` and
  that `elementFromPoint` at its button hits the button.
- (F25) Icon mockups before a build: replace the emoji text nodes with the drawn PNGs as `data:` URLs in a temporary spec
  (never on the live DOM of a committed test: Preact keeps its text nodes); cut a sheet by shapes (each opaque shape to the cell
  its centre falls in), never by a fixed grid (it cut off the bottles' teats), and look at every icon whole on white and on the night colour before sending.
- (9 Dec) A test that set `feeding` without `expressedMl` / `formulaMl` was refused by the server, and the phone showed no
  bottle at all (the test waited forever) -> set the whole feeding object, as `e2e/bottles.spec.ts` does.
- (9 Dec) Summary's rows are grids with centred cells: a line drawn per cell went crooked beside a two-line cell -> a row's
  line belongs to the row (`tr` border), checked by the lines' heights in `e2e/summary-settings.spec.ts`.
- (9 Dec, pipeline) `e2e/scroll.spec.ts` and `e2e/summary-settings.spec.ts` computed `today` when the file loaded, with the
  page on the real clock: a run that crossed midnight failed (the CLAUDE.md rule existed; the file-level form slipped past) ->
  no `todayLocal()` at file level in a spec: pin the page's day in the test, or read the server's last days (`serverEvents`).
  To prove such a fix: shift node's `Date` (a `--require` preload in `NODE_OPTIONS`: test process and mock server) and set the
  page's clock to the same time in a temporary `zz-` copy, then start just before midnight (23:59:45 to 23:59:59) and after
  it; the preload must leave `playwright-core` on the real clock (its clock API converts page times with it: the page moved
  by the whole shift and every pinned test failed).
- (9 Dec, pipeline) CI runs the browser suite in four parts (normal and slow, `--shard` 1/2 and 2/2), and job `test` fails
  unless `scripts/e2e-parts.mjs` finds every test of `playwright test --list` ran once and passed at both speeds: a new spec
  needs nothing. The parts' raw `.ci-logs` travel as artifacts (unsanitized, like the public Actions log itself; kept 1 day):
  never a longer retention, never the denylist or a secret in them.
