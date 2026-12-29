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
- `src/app/screens/`, `src/shared/`, `src/app/words.ts`, `src/app/labels.ts`, `src/app/questions.ts`, `src/app/actions.ts`,
  `src/app/visitRows.ts`, `src/app/styles.css`, `src/app/theme.ts`, `src/app/statusbar.ts`, `src/app/usage.ts`,
  `src/app/config.ts`, `src/app/overlay.ts`, `scripts/shortcuts/`, `docs/BACKLOG.md`
- `src/app/App.tsx` (tabs, toast view, sheets; `SyncMark` in it is performance's); `src/app/state.ts` (toast, prefs, usage
  counts; the engine wiring is performance's)
- `src/server/core.ts` (event validation, settings parsing, `usage`, Siri `status` / `next`, the visit questions),
  `src/server/gas.ts` (the Settings rows, the "שימוש" and "שאלות לביקור" tabs), `src/server/readme.ts`
- `src/app/screens/Privacy.tsx` (the privacy and terms wording the owner approved)
- (F29) `src/app/screens/People.tsx`, `src/app/screens/Sitter.tsx`, `src/shared/people.ts`, `src/server/people.ts`,
  `e2e/people.spec.ts`, `e2e/sitter.spec.ts` (caregivers and babysitters; spec
  `docs/F29_SPEC.md`; the request path and `join` are also performance's)

Shared: `src/app/screens/SyncLog.tsx` with performance, `src/app/screens/Feedback.tsx` ("משפחות נוספות") with families,
`src/server/core.ts` / `src/server/gas.ts` with both (request path: performance; admin and family parts: families). A change there
is reviewed against every skill that owns the file.

## How a feature is made (owner's rule)
1. Research, then a proposal; for anything visual, mockups as screenshots of the real app (day, night, 360 x 560).
   Before any screenshot reaches the owner, the `visual-qa` skill's measuring run and eye pass go over the views it shows.
   **Privacy page check in every proposal (owner, 17 Dec):** read the current "פרטיות ותנאים" (`src/app/privacyDoc.ts`,
   the cards and the full text) against the feature: what is stored, where, who sees it, what the app's maker receives, what it is used
   for, who joins. The proposal says "פרטיות ותנאים: ללא שינוי", or gives the new wording and whether it is material (a
   material change raises the page's version and asks everyone to agree again). The page changes only with the owner's
   explicit yes to that wording, and its ship waits for the owner's yes like every ship of the consent feature.
   (owner, 20 Dec) Caught on its own, told on its own: `scripts/skills-check.ts` prints "PRIVACY PAGE: CHECK" for every
   file that can change it; a possible change is raised with the owner as soon as it is seen (not only at the end).
   **Copy review (owner, 21 Dec):** every text the proposal or the build adds or changes passes the `copy` skill first
   (Hebrew, gender-free address, clear errors, glossary); a change to an existing screen's text waits for the owner's yes.
2. Wait for the owner's decisions; write them in `docs/BACKLOG.md` marked **(owner)** before building.
3. Build in small steps, each with a regression test proven to fail without it (see the routine in `CLAUDE.md`).
4. A fix from daily use goes before any feature (Track 1 in `docs/BACKLOG.md`).
5. (owner, 23 Dec) A feature that ships with its flag off (`src/app/flags.ts`) is listed under "Built, feature flag off" in
   `docs/BACKLOG.md` in the same commit; every backlog status to the owner shows that list as its own category.

## Rules that must not break (each came from a real bug; details in `docs/ARCHITECTURE.md`)
- Home is a fixed, non-scrolling screen; only the recent list scrolls in its own box; the button grid shrinks, never scrolls.
- Never define a component inside a component (lost taps on re-render).
- No `vh` / `dvh`; `#app` is `position: fixed; inset: 0`; content starts `--top-gap` (8 px, #19) below the safe area.
- The sync note is a floating pill under the status bar (#19): its longest words cover no text on any screen (test in
  `e2e/home.spec.ts`); a new element at the top of a screen keeps clear of it, lowered by the minimum.
- Buttons at least 56 px at every supported height; check heights 852, 700 and 560.
- Words about the baby come from `src/app/words.ts` (boy / girl); never write "נרדם" / "ישן" directly in a screen.
- Diaper wording "פיפי" / "קקי" / "פיפי + קקי" from `KIND_LABEL` in `src/app/labels.ts` only.
- Mixed Hebrew / Latin text inside `<bdi>`; ranges in words, never "a–b".
- iOS 26 tints the status bar from `#app`'s solid background colour: by day `--app-top` (the gradient's top; a gradient
  alone is transparent and made a white strip, #16), at night nothing bright at the top; every emoji in an element with class
  `ico`, `hi`, `ti` or `emo` (red night tint), drawn through `<Emo s=... />` (F25, below).
- The night theme rule lives twice (`src/app/theme.ts` and the inline script in `index.html`): change both together.
- No in-app calendar; the system date and time pickers only.
- No medical advice: medicine numbers are only what the parents entered; insights compare only with this family's own data
  (medians and the middle half, never means; minimum data per card).
- The look stays as it is: no visual polish unless the owner asks.
- (F25) Own icons: the code keeps emoji as keys (stored choices, copied texts, tests); the screen draws them with `<Emo s={emoji}
  v={variant} />` (`src/app/Emo.tsx`, map `EMOJI_ICON` in `src/app/icons.ts`, files `src/app/icons/*.webp` made by
  `scripts/icons-build.ts`). Variants: `wake` (the wake-up's sun; ☀️ alone is vitamin D), `formula`, `right` (nursing mirrored;
  `kindVariant(kind)`). A new feature uses the iOS emoji through `Emo` and lists it under "Added by later features" in
  `docs/design/icons/INVENTORY.md` (`tests/icons.test.ts` fails otherwise); the owner has it drawn (`STYLE-PROMPT.md`).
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
- F36 (owner, 27 Dec): on Home a faded medicine icon means one thing, "nothing to give now" (`nothingNow`): done for today, too
  early for the parents' own gap (regular and as needed alike, also over midnight), at the daily maximum, course over. The button
  goes quiet only when nothing else can be given; beside an as-needed medicine it stays active, icons shown, with "✓ המנות
  הקבועות ניתנו" (`medsButtonState`; "המנות", since "הקבועות" alone leaves out the supplements). Only as-needed ones: never quiet, no line.
- (owner, 25 Dec) A long press selects no text; a new field or a text worth copying (an error, a parent's own words) joins the
  `user-select: text` list in `styles.css`, with the `-webkit-` name (`e2e/select.spec.ts`).
- F33 insights in the widget (owner, 21 Dec; on `dev`): "בווידג׳ט" under a question in "בחירת שאלות", at most 2, a third
  asks to unmark one first; each parent marks for their own widget (`Settings.widgetQs1` / `widgetQs2` by place in
  `parents`; a phone sends only its own key; the server writes only that parent's rows of "Widget"), shown only with the
  sheet link and no role. A tab's header is written only when the tab is made: a layout change upgrades an old tab. A
  question's widget line is `widgetLine` in `src/app/widgetLines.ts`: a NEW question needs its line there too (or none), within
  60 characters, and an `until` when its answer goes stale with the clock (the widget cannot work anything out).
- F31 (owner, 15 Dec; built 20 Dec): the medicines window stays open only while another medicine, not marked in it, is
  owed now (`missing`); then it closes and the toast (`marksToast`) carries "היה לפני" / "בטל" for every mark and the
  archive offer; "סיום" stays for looking; "ביטול הסימונים" closes too, also with nothing marked (owner, 29 Dec). A test that marks in the window and expects it open needs a third medicine owed.
- F34 consent and "פרטיות ותנאים" (owner, 17 and 20 Dec; **ships OFF behind `CONSENT_ON` in `src/app/flags.ts`, owner 21
  Dec; turning it on waits for the owner's explicit yes in its thread**; tests turn it on with `consentFlag`): the text
  lives in `src/app/privacyDoc.ts` (a material change raises `DOC_VERSION`, everyone agrees again); a summary in six cards,
  each with its own drawing (no icon reused, batch 10), the full text as a document; the usage box checked by default; no
  "not now" in the window for phones already connected; Settings row "פרטיות ותנאים" last. Every feature asks whether the
  page is still true (step 1 above).
- F32 (owner, 17-18 Dec, feedback #22): a pump's minutes are typed like its ml (empty field, never a timer or a suggested
  number), in the same window and the edit form; the pill is "+ פרטים" until either is added. **Every recent row on Home is
  one line of one height** (owner: critical): extra details follow the label and give way ("…", or hidden), never a second
  line (`e2e/pump.spec.ts` "every recent row..."). The edit form picks a kind by category tile, then its options; a
  category with several options chooses none until tapped. Typed amount fields use the app's field look, not big boxes.
- (owner, 17 Dec) Every feature checks whether "פרטיות ותנאים" still holds (`CLAUDE.md`, privacy page check). The consent
  feature: a short summary screen with icons and headings first, the full text as a document behind it; it ships only
  with the owner's explicit yes, each time (`docs/PROGRESS.md`).
- (owner, 14 Dec) The caregivers' section in "אני והמשפחה" is titled "מטפלים ובייביסיטר" (not "בני המשפחה": it manages the
  helpers, not the family), plain masculine plural as elsewhere; its icon is the changing bag (`Emo s="👶" v="carers"`).
  A caregiver's windows say first that it stays until removed; the 24 hours appear only once the code exists, as
  "הקוד יפוג <time>" with what to do then (code window and shared message; "צריך להתחבר עד" sounded pushy), never as
  the caregiver's validity.
- F21b sources (owner, 13 Dec): every sentence taken from a public page lives in `src/app/sources.ts` (link, page date, ages,
  the English original of a translation); a monthly workflow (`sources.yml`, also by hand, never in the push pipeline) checks
  each is still on its page: a small change of wording warns, a missing quote or broken link fails, a page blocked twice in a
  row fails; the app never changes by itself; "נבדקו:" is the day a person read the pages (window and awake card).
- (owner, 13 Dec) Small heights (700, 560) are left to the visual QA's recommendation; the owner looks at 852. Built: one
  line for the icons of a Home row (the "הנקה הבאה" tag hangs above the icon inside `.inner`, the medicines button keeps an
  empty line for tummy time's dots; `e2e/soft.spec.ts`); the event form scrolling at 560 accepted (`qa/accepted.json`).
- (owner, 13 Dec, replacing the same day's "keep the small inset outside cards") Layout, text size and contrast go by the
  experts' standards (Apple HIG, Material 3, WCAG; `.claude/skills/visual-qa/standards.md`): one start line inside a card,
  a card's heading or note on its text line, page titles on the cards' edge; text at least 11 px; grey `--muted` at 4.5:1 by
  day and at night (`e2e/standards.spec.ts`). Kept: the kinds' tones, the red night tint, chips over 28 px.
- Medicines are "תוספים ותרופות" (owner, 13 Dec) in every title (Home, window, Settings, the screen, Summary, History filter,
  visit report; with tummy "תוספים, תרופות ופעילויות"): supplements first, never "illness". The category's icon is the
  `supplements` variant of 💊 (a dropper, drawn later; the capsule until then and for a chosen medicine).
- F29 (owner, 12-13 Dec; spec `docs/F29_SPEC.md`, stage 1 live): permanent caregivers, at most 2, one personal code per
  person (24 h, every device of that person); caregivers see Home as parents do, no feeding / activity / medicines settings,
  family details read-only. Names are the parents' choice: the same name is the same person in old entries; only a parent's
  name (now or before) is refused, and the two parents differ. Renames show in old entries (`settings.renamed`, entries not
  rewritten). Stage 2, the babysitter (13 Dec, built per the spec): a `#j=` link, one phone, 24 h from the link's making,
  sees 48 h, edits its own entries up to 6 h, no Summary; a parent or a caregiver invites and revokes; the Settings family
  line ends "· בייביסיטר" (cut first when too long, owner). Wordings beyond the spec approved 13 Dec (spec 6.4).
- Sync pill (owner, 9 Dec, sync log 7): "השרת לא עונה, מנסה שוב" when a request got no answer in time, "אין חיבור" only when the
  network refused at once (`noAnswer`; the widest words of the pill now, tested in `e2e/home.spec.ts`); engine side in `performance`.
- Medicines tile (owner, 9 Dec): every dose due today given -> "קיבל הכל" / "קיבלה הכל" (`gotAll`) with the drawn star at its end, and
  "כל הכבוד!", for one medicine or several.
- Own icons (F25, owner, 8 and 9 Dec; `docs/design/icons/`): 52 drawn in colour in one locked style, each inspired by its iOS
  emoji; the right side = the left mirrored; formula = the bottle with a scoop; the app icon is the sleepy moon with a swaddled
  baby, no nightcap. Gender-neutral families are drawn for later (`later/`), not in the app until the owner asks.
- Onboarding (F27, owner, 8 Dec; details `docs/BACKLOG.md` F27): one first-run screen for a new family (sex required, nothing
  preselected; bottles "ללא מדידה", no amount); a joining phone only chooses who it is. Gate `isNewFamily`, server settings.
- Visit report (owner, 8 Dec): tummy time not done daily is said as days ("ב-2 מתוך 7 ימים") with the usual minutes
  on those days; none logged is "אין רישום".
- Feedback #19 (owner, 8 Dec): the sync pill (option A, content 8 px under the status bar, confirmed on
  the phone), "עדכני לשעה" in it for an app left open, "מתעדכן…" during its slow checks; Home's four button rows the same height.
- Feedback #13-#18 (owner, 7 Dec): the insights call the baby by name when one is saved (`insightWords`; "התינוק/ת" without);
  every nursing length says "לפי הזמן בין הלחיצות, הערכה בלבד" (`NURSING_ESTIMATE`); Summary's third part is "ביקור רופא";
  in the visit report a medicine's icon follows its name.
- Feedback as a Settings category (owner, 7 Dec): "🐞 משוב" / "באג, רעיון או שאלה" above "מתקדם", opening the feedback screen
  itself (back "› הגדרות"), to encourage feedback; no button for it inside "מתקדם". Settings categories: `openSettings(page, cat)` in tests.
- Visit (F17, 7 Dec; every decision in `docs/BACKLOG.md` F17): Summary's "ביקור רופא" (`Visit.tsx`): the parents' questions
  in the sheet's own tab (never in the sync), the report over whole days to yesterday with the family's medians, never a norm,
  missing data said in the row; counting `src/shared/visit-report.ts`, words and the copy `src/app/visitRows.ts`.
- Light motion (F26, owner, 6 Dec; details in `docs/CHANGELOG.md`): press, toast, new recent row, tummy dot, windows; all in
  `src/app/motion.css`, transform and opacity only, never in the way of a log; off by `prefs.motion` or Reduce Motion.
- Soft look (F24, owner, 5 to 7 Dec; every detail in `docs/BACKLOG.md` F24, the way back in `docs/design/README.md`):
  one tone per kind (`toneOf` in `labels.ts`, `t-<tone>` classes with `--c` / `--t` / `--d` / `--k`) and **every Home
  kind clearly apart** (`e2e/soft.spec.ts` deltaE: circle >= 12, tint >= 6; a new kind or colour must pass it); emoji in
  coloured circles, white cards without outlines, Rubik; night the same look in its colours (one dark circle, hairlines for shadows); own icons are F25.
  **Settings**: a list of categories with a line of what is set, each its own page ("› הגדרות" back); "תרופות" opens the
  medicines screen; the tab starts over at the list. Parents rarely open Settings.
- Bottle without an amount (F22, 4 Dec): per kind "ללא מדידה" or a default amount; missing = measured; detail = the kind alone
  (`formula`); counts take every bottle, ml figures measured ones only ("180 (ועוד 2 ללא מדידה)"). Pumping is its own type (F30).
- Pumping (F30, 15 Dec): type `pump`, detail `left|right|both[:5-500[:1-180 min]]`, ml empty with minutes alone (F32; `src/shared/pump.ts`); off until `feeding.pump`
  (sheet `feedPump`); a one-side pump moves `nextSide` (shared with Siri), "both" never; never a feeding (not in
  `feedGroups`, the feed tile or the next-feed estimate). ml (F32: and minutes) later from "+ פרטים" (was "+ מ״ל") on every pump without either in the recent list (owner, 17 Dec; was the newest only): an EMPTY field, never a
  suggested number (owner: nothing that reads as a norm); no timers or targets. Icon per phone (a/b/c, `prefs.pumpIcon`);
  a babysitter sees no pumping (server: `sitterView` drops pumps, `sitterNoPump` refuses). A new event type needs a
  babysitter decision; a sitter visibility rule covers every answer's `event`, and its test the list, full and delta sync and ops.
- Double entry (F1, 4 Dec): the other parent's same kind up to 5 minutes before (`src/app/double.ts`; not sleep or medicines)
  -> the toast's row "👥 כבר נרשם ע״י X" with "מחיקת הרישום שלי"; only the later entry is warned; never a blocking dialog.
- Awake time (F12, 4 Dec): question `awake` from 3 months only, shown by itself once stable; never an age table,
  nothing on Home. A question's `gate` blocks "ready" beyond the count and is said instead of it. The forecast is its own question `tired` (card B, owner 21 Dec): same gate, a range from the last
  wake-up; with nothing measured to go by it says why there is no estimate, never a guess.
- Tummy time (F21, 30 Nov): type `activity`, detail `tummy:<minutes>`; off until the parents turn it on (shared `tummy:
  {on, goal}`); one tap logs about how long, no timer; the goal as dots, never red; icon per phone (🦭); sources only from
  authorities with link and date, only ways to encourage, never milestones or norms (`src/app/sources.ts`; F21b keeps them current).
- Nursing length (F20, 30 Nov): a side lasts until the other side's press 2 to 20 minutes later (`sideLengths`); a quiet
  change chip; no timer. Merge window (28 Nov): from each press to the next (`feedGroups`). Next feed: the last side of the
  last feeding plus the usual last-side-to-next-start gap by part of the day.
- Medicines (28 Nov): one logging path for all, vitamin D included (default course until the day before the first birthday);
  a course's end offers "העברה לארכיון"; `courseStart` is set by the server, `doseCount` covers older doses.
- Bottles (F18): "בקבוק" third in the feed row, LEFT of nursing; "מתוכן X עם בקבוק" only with nursing AND bottles
  (sensitive); out of scope: stash, timers, targets, solids. Details: `docs/BACKLOG.md` F18.
- Age (F19 C): "🌱 <name> בן / בת <age>" above Summary / insights, a quiet line on Home each whole month.
- Questions (F16): a question shows itself once it has enough data, each parent turns any on or off; every card has "מה זה
  אומר?" with "אם משהו מדאיג" and the not-medical note; every question listed for every family, unfit ones off. Medians,
  never means ("רווח רגיל בין האכלות"). Usage (F15 A): counts per parent per day, sent once a day.
- "התעורר" names who marked it; deleting on a sleep's wake-up side deletes only the wake-up; the timeline is 06:00 to 06:00.
- Feedback list: the owner pastes it when they want; never ask; recognise items by #number. The owner's private notes are
  used only for structure, never stored.

## Learned (general traps; the traps of each area, and of tests and mockups, are in `traps.md`: read its section first)
- Tests about "today" or seeded dates: see "Learned across domains" in `CLAUDE.md` (`pinPageDay`, seed relative to today).
- A browser test must wait for the state it means, not for a text shown one step earlier. Playwright `toBeVisible` ignores
  opacity: a toast that "went" is invisible but present -> check `data-gone`.
- A test titled "14 days by default" passed with any default against an empty store -> a test that claims a default seeds
  data on both sides of the boundary. A passing "does not move" test proves nothing until the drag helper moved something.
- Proving a test: `git stash push src/` alone failed the build and the old build "passed" -> stash `src/` and `tests/`
  together; a `sed` replacement with `&` in it inserts the matched text (a garbled line, a failed build, the old build
  passing) -> break a fix with an exact replace and read `build=0` before the run; rebuild before every run after a break.
  `git stash` leaves a NEW test file behind: its import of the stashed code failed the build (F25) -> move it aside too.
- (F25) A regex that moved emoji into `Emo` matched only `{expr}` and one character range: the visit screen's ❓ stayed an
  iOS emoji (the review and the owner caught it) -> after a mechanical conversion, a test that scans for what is left.
- An old browser test encoded an owner rule later replaced -> find the tests of the old rule and say which decision replaced it.
- `npx prettier` reformatted whole files -> never run it; edit only the lines you mean.
- (F29) Stamping `user` did not stop a caregiver naming a parent in `woke:<name>` (security review) -> every field that names
  a person is checked against the caller on the server, not only `user`.
- (F29 stage 2, reviews) A role-limited answer filtered only `events` / `changes`; a repeated write (`duplicate`, `event`,
  `results[]`, `speech`) handed back any entry -> a view filter covers the whole answer, retry paths included.
- (F29 stage 2) A link opened in the tab the app is already in changes only the hash: no reload -> read it on `hashchange`
  too. A one-use link must let the same phone ask again (its own random value) when the answer is lost.
- (F29 stage 2) A new identity on a phone kept the old queue -> `engine.reset()` before configuring another person.
- (13 Dec) "Not aligned" was 4 px of cell padding in Summary, while the visit report lined up -> measure start lines on the
  page (box and text ink via a Range) before changing; a drawing's width inside its circle also changes the gap the eye sees.
- (13 Dec, CI only) A motion test read a new row's animation after several expects and found its 1 s class gone -> a class
  that lasts a moment is read when it appears (MutationObserver, as `watchMoves` in `e2e/motion.spec.ts`), never later.
- (13 Dec) Each Home button centres its own contents, so an extra in one (a tag, dots) moves its icon off the row ->
  an extra stays out of the centred column, or its neighbours keep the same space; checked at 852 / 700 / 560.
- The phone stored question states but did not read them back -> unit-test the round trip of anything stored.
- (F21b) A quote looked for in the raw HTML was "missing" on WHO's page: the page bolds words inside the sentence -> a page
  is read as text, inline tags removed without a space; a test that passes with the tag handling broken proves nothing (the
  first one did: a tag next to a space changes nothing; it needs one closed right before punctuation).
- (F21b) Quotes lived outside the source files (the awake card's text in `questions.ts`, vitamin D on the install screen)
  -> every sentence the app takes from a page goes through `src/app/sources.ts`, so the monthly check sees it.
- (F21b review) Three tries of 40 s for each of 12 pages could outlast the job's 15 minutes and lose the "blocked" state ->
  a scheduled job that fetches other sites has its own deadline inside the job's limit and writes its state before it ends.

- (F32, 18 Dec) Details moved to a second line under a recent row's label made that row taller; the owner: every row one
  height -> extras stay on the label's line and give way (`flex-wrap` + a one-line clipped box hides what does not fit);
  measure every row's height at 393 and 360 with a parent's everyday name ("Parent One" fills the name column).
- (18 Dec) The F32 pump fields inherited 15px; tapping one made iOS zoom the whole app, and the zoom stayed after the window
  closed (Home cut on the right) -> every input, select and textarea is at least 16px (`e2e/addlate.spec.ts` checks the add form).
- (F32, 18 Dec) The option row kept labels on one line; a 30-letter medicine (and iOS's wider glyphs) pushed the edit window
  sideways on the owner's iPhone, while the first measure (element boxes) saw nothing -> a row of user-named options wraps
  inside each button (`min-width: 0`), test it with the longest name Settings allow and measure text ink with a Range.
- (F32) Two-step choosers hide the `kind-*` buttons of other categories: tests pick a kind with `pickKind` (`e2e/helpers.ts`),
  and a category label must keep the area's wording rules (the add form never says "חיתול": "פיפי וקקי").
- (14 Dec) An icon choice judged on the sheet misleads: in the 22 px heading a hand holding a hand blurred and a bag's contents
  became dots -> put each option into the real screen (swap the `img` src in a scratchpad spec) before the owner picks. A
  stand-in for an undrawn icon is a variant of a drawn emoji (as `supplements`, `carers`), never a ZWJ emoji such as 🧑‍🍼:
  `splitIcons` would draw its 🍼 part as the bottle and leave the rest as text.

- (17 Dec) A pump label was cut beside its "+ מ״ל" by a fixed 76px name column holding three-letter names -> the recent
  rows share one grid (`subgrid`, names `fit-content(76px)`); a new column or pill in a row is measured at 393 and 360 wide.

- (F33) A new action needs its role rule in the same commit: in `CARER_FORBIDDEN` (or allowed), in or out of
  `SITTER_ALLOWED`, and a `familyServer` answer; its test calls it with every kind of key.
- (consent) An emoji with no drawing of its own (☁️) showed as the iOS emoji even with a variant: `Emo` draws only the emoji
  `splitIcons` knows -> a variant's drawing also needs its emoji in `EMOJI_ICON` (tested in `tests/icons.test.ts`).
- (consent) Matching the phone's agreement by person asked a renamed parent again (the engine follows renames) -> it is
  matched by server only; every way of connecting another person records a new one.
- (consent) The owner's real name went into a new test as a sample once (caught before commit) -> tests use made-up names
  only; the guard's exception covers the one marked line of `privacyDoc.ts`, nothing else.
- (22 Dec) One error thrown while a screen was drawn stopped every tab until the app was closed (Preact's tree stays half changed)
  -> every part App draws sits in a `<Guard name=...>` (`src/app/Guard.tsx`); a new window goes inside the "window" guard. A guard
  empties first and builds again in a timer: at once, Preact hands a second failure to the guard above.

## Verify
`npm test`, `npm run typecheck`, `npm run build && npx playwright test --trace off` (one Playwright run at a time), and for layout
or timing also `MOCK_DELAY=250` and the three heights. Screenshots of the change to the owner: day, night, 560.

## Open (keep current; details in `docs/PROGRESS.md` "Where we are")
- F17 "ביקור רופא": all three steps live 7 Dec (questions with editing, the report, the copy); the owner looks again after
  the visits to Tipat Halav and the pediatrician (short wake-ups, a visit record, what the copied text should hold). Waiting
  for the owner: nothing.
- F11 Siri shortcuts: built and signed; the owner's test on the phones is on hold (owner).
- F8: which questions get used (usage counts per question in the "שימוש" tab).
- F25 own icons: live 9 Dec (`69a72d6`). A new emoji goes on the missing list; the owner has it drawn (`STYLE-PROMPT.md`).
  The phones' home-screen icon changes only when the app is added again (iOS keeps its copy): the owner's choice, no rush.
- F27 onboarding: live, the owner tries it with the next family.
- F21b: built 13 Dec; the monthly check runs on the 3rd (`.github/workflows/sources.yml`, report `sources` on ci-status). A
  failed run is a task: read the page, propose the new quote (or dropping it) to the owner, then update it and `CHECKED`.

Last reviewed: 25 December 2026 (long press). Before: 21 Dec (F33 insights in the widget, per parent). Before: 20 Dec, F31 the medicines window closes by itself. Before: 18 Dec, F32 pumping minutes, one-line rows, the edit form by category. Before: 17 Dec, "+ מ״ל" on every pump. Before: 15 Dec, F30 pumping. Before: 14 Dec, the caregivers' heading and its icon. Before: F21b, the sources file and the monthly check. Before: F29 stage 2, the babysitter.
