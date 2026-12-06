---
name: features
description: BabyLog app features, fixes and wording - screens, Home, History, Summary/insights/questions, medicines, bottles, sleep, toasts, forms, night mode, Settings, Hebrew wording, Siri phrases. Load before changing anything a parent sees, before proposing a new feature, and when the owner pastes the in-app feedback list or sends a screenshot or screen recording.
---

# Features and fixes

The app is complete and used daily on two iPhones; every change starts from the owner's feedback. Read first: `docs/BACKLOG.md`
(what is planned and the owner's choices), the UI rules in `docs/ARCHITECTURE.md` ("App structure and UI rules"), and the
newest sections of `docs/CHANGELOG.md`.

## Owns
- fallback: every file no other domain skill owns (screens, shared logic, styles, wording, shortcuts, tests, and the shared
  pipeline and test tools such as `.github/workflows/pipeline.yml` and `scripts/mock-server.ts`: for those also read
  "Learned across domains" in `CLAUDE.md`)
- `src/app/screens/`
- `src/shared/`
- `src/app/words.ts`
- `src/app/labels.ts`
- `src/app/questions.ts`
- `src/app/actions.ts`
- `src/app/styles.css`
- `src/app/theme.ts`
- `src/app/statusbar.ts`
- `scripts/shortcuts/`
- `docs/BACKLOG.md`
- `src/app/App.tsx` (tabs, toast view, sheets; `SyncMark` in it is performance's)
- `src/app/state.ts` (toast, prefs, usage counts; the engine wiring is performance's)
- `src/app/usage.ts`
- `src/app/config.ts`
- `src/app/overlay.ts`
- `src/server/core.ts` (event validation, settings parsing, `usage`, Siri `status` / `next`)
- `src/server/gas.ts` (the Settings rows, the "שימוש" tab)
- `src/server/readme.ts`
- `src/app/screens/Privacy.tsx` (the privacy and terms wording the owner approved)

Shared: `src/app/screens/SyncLog.tsx` with performance, `src/app/screens/Feedback.tsx` ("משפחות נוספות") with families,
`src/server/core.ts` / `src/server/gas.ts` with both (request path: performance; admin and family parts: families). A change there
is reviewed against every skill that owns the file.

## How a feature is made (owner's rule)
1. Research, then a proposal; for anything visual, mockups as screenshots of the real app (day, night, 360 x 560).
2. Wait for the owner's decisions; write them in `docs/BACKLOG.md` marked **(owner)** before building.
3. Build in small steps, each with a regression test proven to fail without it (see the routine in `CLAUDE.md`).
4. A fix from daily use goes before any feature (Track 1 in `docs/BACKLOG.md`).

## Rules that must not break (each came from a real bug; details in `docs/ARCHITECTURE.md`)
- Home is a fixed, non-scrolling screen; only the recent list scrolls in its own box; the button grid shrinks, never scrolls.
- Never define a component inside a component (lost taps on re-render).
- No `vh` / `dvh`; `#app` is `position: fixed; inset: 0`; content starts `--top-gap` below the safe area.
- Buttons at least 56 px at every supported height; check heights 852, 700 and 560.
- Words about the baby come from `src/app/words.ts` (boy / girl); never write "נרדם" / "ישן" directly in a screen.
- Diaper wording "פיפי" / "קקי" / "פיפי + קקי" from `KIND_LABEL` in `src/app/labels.ts` only.
- Mixed Hebrew / Latin text inside `<bdi>`; ranges in words, never "a–b".
- At night nothing bright at the top (iOS samples the page for the status bar colour); every emoji in an element with class
  `ico`, `hi`, `ti` or `emo` (red night tint).
- The night theme rule lives twice (`src/app/theme.ts` and the inline script in `index.html`): change both together.
- No in-app calendar; the system date and time pickers only.
- No medical advice: medicine numbers are only what the parents entered; insights compare only with this family's own data
  (medians and the middle half, never means; minimum data per card).
- The look stays as it is: no new icon set or visual polish unless the owner asks.
- Keep Home calm: new things go to other screens or into existing tiles unless the owner asks otherwise.
- A new event type or detail format: no new sheet column if the detail can carry it (bottles: `formula:120:30`); an older app
  must show it without crashing (`kindOf` shows an unknown type as the neutral "רישום" 📝, kind `other`, never offered as a
  chip; until F21 it showed as vitamin D). A new type or setting is off by default: `pages` goes live before `prod`.
- A sheet that opens over the tab bar is drawn through `overlay()` (`src/app/overlay.ts`, a portal under body): on iOS the
  scroll container's `-webkit-overflow-scrolling: touch` makes a stacking context that hides it behind the tabs.
- Opening a form or window hides the toast first (`hideToast` in the opener, not in an effect), so its buttons are reachable.
- Time of day in words is "בסביבות השעה HH:MM"; a gap carries its unit ("2:50 שעות", "45 דק׳"); a Latin term inside Hebrew
  is isolated (`\u2068...\u2069` in strings, `<bdi>` in markup) or a parenthesis after it flips.
- Usage counters (`src/shared/usage.ts`): add new names at the end of `LABELS`; never rename one (the phone drops unknown
  names, the server skips them, the sheet appends a column by itself). Every question id must also be in `USAGE_QUESTIONS`
  (a type check fails otherwise).
- Numbers that summarise mixed things are split, not averaged together (bottle size per kind: 60 ml top-ups and 120 ml formula
  made "90 ml", a bottle nobody gave).

## Owner decisions in force (newest first; history in `docs/CHANGELOG.md`, F15-F18 rounds in `docs/BACKLOG.md`)
- Light motion (F26, owner, 6 Dec): the press (button 0.95, circle pops with `flash`), the toast rises and fades out in place,
  a new row of the recent list eases in, the tummy dot that just filled pops, windows rise (`.sheet-backdrop` / `.sheet`);
  no tab fade; night the same as day; off by this phone's switch (Settings "תנועות עדינות", `prefs.motion`,
  `data-motion="off"`) or the phone's Reduce Motion. All in `src/app/motion.css`: transform and opacity only, never in the
  way of a log or the double-tap guard; the toast's box never moves during the tap shield.
- Soft look by day (F24, owner, 5 Dec): one colour family per kind (`toneOf` in `labels.ts`, `t-<tone>` classes: both nursing
  sides one, every medicine one); every big button its emoji in a coloured circle above the label (a pill for two emoji);
  white cards without outlines, Rubik bundled; "התעורר" in morning colours; tummy time a grid button beside the medicines;
  "+ הוספה בדיעבד" a full-width white button; status card: "האכלה אחרונה" where it fits, sleep tile without a title (sun /
  moon on top), "עדיין לא קיבל / קיבלה". Kept: the order (buttons, list, toast at the bottom), emoji (own icons are F25),
  no time-since in buttons, night as it was. The old look and the way back: `docs/design/README.md`. (Stage 2, owner, 6 Dec)
  History: filters are toggles (several kinds; "הכל" clears), "תרופות ותוספים", "הכל" on its own row when the chips do not
  fit, each day one white card, icon pills in their colour; Summary: the table as cards by subject, the timeline's layers
  (sleep / feeds / diapers, several on, sleep and feeds by default, remembered per phone, the last one stays on), count
  cards and insight sections in their colours (option A: the heading a band in its tint). Next: Settings.
- Bottle without an amount (F22, owner, 4 Dec): per kind in Settings "ללא מדידה" (amount control hidden) or a default amount;
  missing choice = measured (a kind already on never changes by itself); turning a kind on writes "ללא מדידה". Detail = the kind
  alone (`formula`). Toast "+ כמות"; window and edit form "ללא מדידה" / "עם כמות" (the window stays for the kind). Counts take
  every bottle, every ml figure measured ones only; a mixed day reads "180 (ועוד 2 ללא מדידה)". Pumping (#11): not wanted.
- Double entry (F1, owner, 4 Dec): the other parent's entry of exactly the same kind up to 5 minutes before (`src/app/double.ts`;
  not sleep or medicines, which have their own guards) -> the toast's row "👥 כבר נרשם ע״י X לפני N דק׳" with "מחיקת הרישום שלי"
  (in place of "היה לפני" and the amount), checked again while the toast is up (the tap's sync answer); only the later entry
  of the two is warned (start, then id); never a blocking dialog.
- Awake time (F12, owner, 4 Dec): question `awake` from 3 months only (date of birth needed; gaps whose sleeps began on or
  after that day), shown by itself only once stable (20 gaps, 5 days, middle half <= 60% of the median); its explanation
  says why 3 months with the MoH and CPS links (`sleep-sources.ts`); never an age table; no forecast card, nothing on Home,
  no toast. A question's `gate` (age, stability) blocks "ready" beyond the count and is said instead of the count.
- Tummy time (F21, owner, 30 Nov): type `activity`, detail `tummy:<minutes>` (0 = under a minute); off until the parents turn it
  on (Settings "פעילות", shared `tummy: {on, goal}`); (F24, owner 5 Dec) a button of the grid beside the medicines, its dots under the label (it was a quiet link before); one tap on about how
  long it was logs it now, no timer; the goal = times a day as dots, never red; icon per phone (🦭 default); sources only from
  authorities with link and date, the baby's age band first but every band browsable, only ways to encourage, never
  milestone lists or norms (`src/app/tummy-sources.ts`; F21b keeps them current).
- Nursing length (F20, owner, 30 Nov): question "כמה זמן נמשכת כל הנקה?" (card A): a side lasts until the press on the other
  side, 2 to 20 minutes later with nothing between (`sideLengths`); every side but a feeding's last; the merge window untouched;
  a quiet change chip (last 3 days vs the 4 before, 2 minutes or more); no separate trend card (owner); no timer.
- Merge window (owner, 28 Nov, confirmed as built): it runs from each press to the next (`feedGroups`), so a third or fourth
  side stays the same feeding while each comes within the window; Home's feed tile and the next side count from the latest press.
- Next feed estimate (owner, 28 Nov): from the last side of the last feeding plus the usual gap from a feeding's last side to the
  next start (by part of the day); "כל כמה זמן מאכילים?" stays start to start.
- Medicines with a course (feedback #6 / #7, 28 Nov): after the dose that ends the course (`endsCourse`) the toast or the
  window's row offers "העברה לארכיון"; the "course over" confirm offers it too; archived leaves Home and the window, doses stay,
  "בטל" or Settings brings it back. Last dose: the Xth of X doses (as needed too), or the last day's doses complete; as needed
  with days / a date has none (only the confirm offers it). Long courses: `courseStart` (the server sets it at the first dose;
  a new kind of course with doses starts today) and `doseCount` up to the day before the window (`courseOlderThrough`).
- Vitamin D is an ordinary medicine in the app (owner, 28 Nov): one logging path; stored type `vitamin_d` kept; default course
  "until" the day before the first birthday when the date of birth is saved (unless the parents chose one).
- Feedback of 27 Nov: "התעורר" names who marked it (`wokeBy`, recent list only); every question is listed for every family,
  the unfit ones off and, turned on, saying why there is no answer; the timeline stays 06:00 to 06:00 with a midnight line.
- Age (F19 variant C): "🌱 <name> בן / בת <age>" and "היום ה-X שלו / שלה בעולם" above Summary / "תובנות"; a quiet line on Home
  on each whole month; Settings keeps "גיל: X"; nothing disappears by itself with the age (the parents hide it).
- Bottles (F18), all live; the full list of decisions is in `docs/CHANGELOG.md` and `docs/BACKLOG.md` (F18). Kept here:
  "בקבוק" is the third button in the feed row, LEFT of the nursing buttons (icon above label at 393 / 375 / 360 wide); one
  feeding = a bottle within the merge window of a nursing or a bottle; the next side from nursing only; "מתוכן X עם בקבוק"
  only with nursing AND bottles (sensitive: not every mother can nurse); out of scope: pumping (owner: no), stash, timers, targets, solids.
- Summary gap between feeds is the median ("רווח רגיל בין האכלות"), never a mean.
- Questions (F16) replaced insight cards: a question shows by itself once it has enough data (off until then), each parent
  turns any on or off on their own phone; one turned on early shows how much is missing. Every card has "מה זה אומר?" with
  the "אם משהו מדאיג" line and the not-medical note.
- Usage measurement (F15, option A): counts per parent per day, question states, cards seen, sent once a day, no extra request.
- Deleting on the wake-up side of a sleep deletes only the wake-up; toasts "רישום השינה נמחק" / "רישום ההתעוררות נמחק".
- Feedback list: the owner pastes it when they want; never ask for it; recognise items by their #number.
- The owner's private notes (for example from a clinic visit) are used only for structure: never stored in the repo, docs or
  memory.

## Learned (traps met while working here; add one line per new trap: what happened -> the rule)
- Tests about "today" or seeded dates: see "Learned across domains" in `CLAUDE.md` (`pinPageDay`, seed relative to today).
- A passing "does not move" test proves nothing until the drag helper is shown to move something (raw CDP touch events only).
- A browser test must wait for the state it means, not for a text shown one step earlier.
- `npx prettier` reformatted whole files -> never run it; edit only the lines you mean.
- A sheet behind the tab bar on iPhone could not be reproduced in Chromium -> test that the sheet is not inside `.main` and
  that `elementFromPoint` at its button hits the button.
- The phone stored question states but did not read them back -> unit-test the round trip of anything stored (`src/app/usage.ts`).
- The fake Google runtime had no 26-column limit, the real sheet has -> model real limits in `tests/gas-fake.ts` before trusting it.
- Playwright `toBeVisible` ignores opacity: a toast that "went" is invisible but present -> check `data-gone`, not visibility.
- Side-by-side icon and label broke "הנקה שמאל" on a small iPhone installed as an app (375 x 667), not only at 560 -> check
  layout at widths 393 / 375 / 360 too.
- A longer word in a Home tile wrapped it and squeezed the buttons at 560 -> keep tile values to one line (an emoji, not a word).
- Three-digit numbers overflowed half-width bar cards at 360 -> such a card spans the full width.
- A test titled "14 days by default" passed with any default against an empty store -> a test that claims a default seeds data
  on both sides of the boundary.
- A sleep is one row with one parent; the other parent's wake-up lost its name -> two moments of one row may need their own
  author: keep it in the detail (`woke:<name>`), and clear it when the moment is cleared.
- A field the server fills from who sent the request (`awake.user`) is never filled by an `update`, which carries no user ->
  every path that sets the same moment (the button, the form, "שכחתם התעוררות?") fills it; test each path.
- A detail that starts to carry something for a type that refused any detail makes a phone a version behind refuse patches
  on such rows until it reopens -> patches leave `detail` out unless they mean to change it, and the report names the window.
- Vitamin D once had its own logging path and missed a medicine feature -> one path for every medicine (`logMedicine`); every X
  hours fits more doses a day than floor(24 / X): end a day by "no further dose fits".
- An old browser test encoded an owner rule the owner later replaced (bottle-only families saw no nursing questions) -> when a
  decision replaces an earlier one, find the tests of the old rule and say in them which decision replaced it.
- Mockups: a temporary `e2e/zz-*.spec.ts` that injects markup into the real app and screenshots to the scratchpad; delete it after.
  The combined sheet: `file://` images in a `setContent` page stay blank -> embed them as `data:` URIs; a badge inside a
  `.grid` button is laid out LTR (the feed row keeps physical sides) -> give Hebrew in it `dir="rtl"`.
- Mock server `delay` of 10 s or more makes regular checks time out -> slow only the taps with `opsDelay`.
- A new sheet's paragraphs got the boxed look of the insight cards: `.q` is the question card's class -> grep a class name in
  `styles.css` before using it (F21 uses `.tq`).
- (F20) Press-to-press gaps are bounded by the merge window (20), and one feeding's last side + the next one's first also
  looks like a switch -> a length measure needs its own cap and never counts gaps of an hour or more (a test caught it).
- (F12) A sleep has no nap / night marker (detail is only `woke:<name>`): a nap statistic infers it from the hour and length;
  a night waking logged as an end and a new start makes a 10 to 40 minute "awake" gap -> awake-time numbers use daytime gaps.
- Sources: me.health.gov.il answers curl only with a browser User-Agent; its sleep page is under
  `/parenting/raising-children/early-childhood-care/sleep/` (the `age-menu/...` guesses answer 200 with an error body). AAP and
  CPS contradict each other on keeping a baby awake by day -> the app quotes neither as advice.
- (F1) A test seeded the other parent's entry in the same minute as the tap and got no warning: in one minute the later id
  is the one warned, and a seeded id sorts after a random one -> seed the other entry a minute earlier.
- (F12) A rule "only from day X" must say whether a sleep that began before X counts (it did, via its wake-up) -> decide
  and test the boundary on the start too.
- (F12) Overlaps over sorted intervals compared only neighbours; a sleep nested in a longer one made a gap -> keep the
  running maximum end.
- (F12) F20 added a question but not its `seen.<id>` usage name, so its card views were never counted -> a new question
  adds both `USAGE_QUESTIONS.<id>` and `seen.<id>` at the end of `LABELS`.
- Owner-server-only UI can be gated on `st.sheetUrl` (family servers never send it); the mock sends none, so its test needs a
  mock switch (F20's check had `__control?sheet=1`, removed with it).

- (F22) "measured only" was applied to the totals but not to the default-update offer (`suggestDefault`; the reviewer found
  it) -> a nullable amount (`given: number | null`) lets the compiler list most consumers; still grep every filter that compares amounts.
- (F22) "תמ״ל" contains "מ״ל": a test that "no ml is shown" passed on nothing and then failed on the label -> match `/\d+ מ״ל/`.
- (F22) A new detail format is refused by the server a version behind (`invalid_event`) and the pages ship before the servers
  (families last) -> say the window in the changelog; a new setting the old server drops keeps the old behaviour meanwhile.

- (F24) Day-only styling is the section at the end of `styles.css`, every rule prefixed `html:not([data-theme='night'])`; a
  base rule with its own selector outranks the day `.big` (the night's violet border stayed around "התעורר") -> set the
  property again in the day rule, and look at real-build screenshots, not only the tests.
- (F24) Removing a border changed a row's height by 1 px and broke an alignment test -> keep `border-color: transparent`, never
  `border: none` (a medicines test also reads the border style).
- (F24) A "fails without the change" check passed: the three-button feed row already stacked its icons -> test layouts at two
  and three feed buttons, with and without medicines and tummy time.
- (F1 test, failed on `main` 5 Dec) "the other phone logs while this one has not seen it yet" seeded after install, but the
  phone's own checks just after install could bring it before the tap -> order it explicitly (tap first, `opsDelay` holds the
  tap's sync, seed meanwhile); a race is forced by holding one browser request with `page.route` until the step it races.
- (F24) Screenshots taken right after a tap show the global toast on every tab and the other buttons dimmed by the tap lock
  -> wait for the toast to go (`toast` count 0) and the button to be enabled before a screenshot.
- (F24 s2) Proving a test with `git stash push src/` failed the build (tests import the new names; `npm run build` runs
  `tsc` over them) and the old build "passed" the new tests -> stash `src/` and `tests/` together and read `build=0` first.
- (F24 s2) An RTL line mirrors "‹" / "›" (and brackets): the day arrows pointed inward for months -> such buttons are
  `direction: ltr`; test the glyph by its ink in an element screenshot, not by its text.
- (F24 s2) A timeline layer off by default (diapers) broke older tests that counted its marks -> a test of a mark that can
  be hidden turns its layer on first, and says which decision made it optional.
- (F26) iOS shows `:active` only when the page has a touch listener (WebKit 138816): the old `.big:active` shrink most
  likely never showed -> a passive `touchstart` on the document (`main.tsx`); a press that must be seen goes with `flash` too.
- (F26) A "just changed" motion fired on the raw counter and on rows only entering a capped list (a dot popped beyond the
  goal, a delete brought up an older row that slid in; the reviewer found both) -> trigger on what is drawn (filled dots =
  min(times, goal); a row older than the oldest shown in a full list is not new; many rows at once, none).
- (F26) Five layout tests measured a window while it was still rising -> the suite runs with Reduce Motion
  (`playwright.config.ts`); `motion.spec.ts` and `home.spec.ts` (taps, toast, shield, double tap) turn the motion on. A new
  test of something animated or of positions just after a tap on Home says which it needs.
- (F26) Motion mockups: a temporary spec with `recordVideo` (viewport size), CDP `Animation.setPlaybackRate` for slow motion,
  ffmpeg to H.264 mp4 with `drawtext` (DejaVu does the Hebrew order itself: never reverse the string).

- (6 Dec) A geometry test of a Home row passed locally and failed in CI: the row was still easing in (F26 moves it 10 px)
  -> a test that measures positions on Home waits for `transform` to be `none` (prove it by slowing the motion).

## Verify
`npm test`, `npm run typecheck`, `npm run build && npx playwright test --trace off` (one Playwright run at a time), and for layout
or timing also `MOCK_DELAY=250` and the three heights. Screenshots of the change to the owner: day, night, 560.

## Open (keep current; details in `docs/PROGRESS.md` "Where we are")
- F17 visit journal: parked at low priority by the owner, open decisions in `docs/BACKLOG.md`; mockups before building.
- F11 Siri shortcuts: built and signed; the owner's test on the phones is on hold (owner).
- F8: which questions get used (usage counts per question in the "שימוש" tab).
- F24: Settings in the soft look (mockups first); F25 own icon set (the owner with an image model, after F24 and F26).
  F26: check on the phones that the press shows (`:active` with the touch listener) and that Reduce Motion turns it off in
  the installed app (neither can be checked in Chromium).
- F21b: keeping the tummy time sources current (a monthly check of links and quotes; research first, `docs/BACKLOG.md`).

Last reviewed: 6 December 2026 (F26 light motion; F24 stage 2, History and Summary). Over 150 lines: move older decisions
to the changelog.
