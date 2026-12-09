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
- Visit (F17, 7 Dec; every decision and the research in `docs/BACKLOG.md` F17): Summary's third part "ביקור רופא" (`Visit.tsx`).
  Questions in the sheet's own tab, read when the part opens (`visitList` / `visitAdd` / `visitDelete` / `visitEdit`; never in
  the settings or the sync); ✎ edits in place ("· נערכה"), ✕ deletes at once. The report: whole days to yesterday (default 7,
  at most `VISIT_MAX_DAYS` = 92, never before birth, the date not remembered), the basis "יש רישום ב-X מתוך Y ימים", a card
  per subject with the family's medians over days with any entry, never a norm; missing data said in the row ("אין רישום",
  never "בדרך כלל 0"). Counting in `src/shared/visit-report.ts`, words in `src/app/visitRows.ts`; "📋 העתקת הדו״ח והשאלות"
  copies `visitCopyText`. A visit record only if asked after the owner's visits.
- Light motion (F26, owner, 6 Dec): the press (button 0.95, circle pops with `flash`), the toast rises and fades out in place,
  a new row of the recent list eases in, the tummy dot that just filled pops, windows rise (`.sheet-backdrop` / `.sheet`);
  no tab fade; night the same as day; off by this phone's switch (Settings "תנועות עדינות", `prefs.motion`,
  `data-motion="off"`) or the phone's Reduce Motion. All in `src/app/motion.css`: transform and opacity only, never in the
  way of a log or the double-tap guard; the toast's box never moves during the tap shield.
- Soft look (F24, owner, 5 to 7 Dec; every detail in `docs/BACKLOG.md` F24, the way back in `docs/design/README.md`):
  one tone per kind (`toneOf` in `labels.ts`, `t-<tone>` classes with `--c` / `--t` / `--d` / `--k`) and **every Home
  kind clearly apart** (`e2e/soft.spec.ts` deltaE: circle >= 12, tint >= 6; a new kind or colour must pass it); emoji in
  coloured circles, white cards without outlines, Rubik; night the same look in its colours (one dark circle, hairlines for shadows); own icons are F25.
  **Settings**: a list of categories with a line of what is set, each its own page ("› הגדרות" back); "תרופות" opens the
  medicines screen; the tab starts over at the list. Parents rarely open Settings.
- Bottle without an amount (F22, 4 Dec): per kind "ללא מדידה" or a default amount; missing = measured; detail = the kind alone
  (`formula`); counts take every bottle, ml figures measured ones only ("180 (ועוד 2 ללא מדידה)"). Pumping: not wanted.
- Double entry (F1, 4 Dec): the other parent's same kind up to 5 minutes before (`src/app/double.ts`; not sleep or medicines)
  -> the toast's row "👥 כבר נרשם ע״י X" with "מחיקת הרישום שלי"; only the later entry is warned; never a blocking dialog.
- Awake time (F12, 4 Dec): question `awake` from 3 months only, shown by itself once stable; never an age table, no forecast,
  nothing on Home. A question's `gate` blocks "ready" beyond the count and is said instead of it.
- Tummy time (F21, 30 Nov): type `activity`, detail `tummy:<minutes>`; off until the parents turn it on (shared `tummy:
  {on, goal}`); one tap logs about how long, no timer; the goal as dots, never red; icon per phone (🦭); sources only from
  authorities with link and date, only ways to encourage, never milestones or norms (`tummy-sources.ts`, F21b).
- Nursing length (F20, 30 Nov): a side lasts until the other side's press 2 to 20 minutes later (`sideLengths`); a quiet
  change chip; no timer. Merge window (28 Nov): from each press to the next (`feedGroups`). Next feed: the last side of the
  last feeding plus the usual last-side-to-next-start gap by part of the day.
- Medicines (28 Nov): one logging path for all, vitamin D included (default course until the day before the first birthday);
  a course's end offers "העברה לארכיון"; `courseStart` is set by the server, `doseCount` covers older doses.
- Bottles (F18): "בקבוק" third in the feed row, LEFT of nursing; "מתוכן X עם בקבוק" only with nursing AND bottles
  (sensitive); out of scope: pumping, stash, timers, targets, solids. Details: `docs/BACKLOG.md` F18.
- Age (F19 C): "🌱 <name> בן / בת <age>" above Summary / insights, a quiet line on Home each whole month.
- Questions (F16): a question shows itself once it has enough data, each parent turns any on or off; every card has "מה זה
  אומר?" with "אם משהו מדאיג" and the not-medical note; every question listed for every family, unfit ones off. Medians,
  never means ("רווח רגיל בין האכלות"). Usage (F15 A): counts per parent per day, sent once a day.
- "התעורר" names who marked it; deleting on a sleep's wake-up side deletes only the wake-up; the timeline is 06:00 to 06:00.
- Feedback list: the owner pastes it when they want; never ask; recognise items by #number. The owner's private notes are
  used only for structure, never stored.

## Learned (general traps; the traps of each area are in `traps.md`: read its section before working there)
- Tests about "today" or seeded dates: see "Learned across domains" in `CLAUDE.md` (`pinPageDay`, seed relative to today).
- A browser test must wait for the state it means, not for a text shown one step earlier. Playwright `toBeVisible` ignores
  opacity: a toast that "went" is invisible but present -> check `data-gone`.
- A test titled "14 days by default" passed with any default against an empty store -> a test that claims a default seeds
  data on both sides of the boundary. A passing "does not move" test proves nothing until the drag helper moved something.
- Proving a test: `git stash push src/` alone failed the build and the old build "passed" -> stash `src/` and `tests/`
  together; a `sed` replacement with `&` in it inserts the matched text (a garbled line, a failed build, the old build
  passing) -> break a fix with an exact replace and read `build=0` before the run; rebuild before every run after a break.
- An old browser test encoded an owner rule later replaced -> find the tests of the old rule and say which decision replaced it.
- `npx prettier` reformatted whole files -> never run it; edit only the lines you mean.
- A sheet behind the tab bar on iPhone could not be reproduced in Chromium -> test that the sheet is not inside `.main` and
  that `elementFromPoint` at its button hits the button.
- The phone stored question states but did not read them back -> unit-test the round trip of anything stored.
- The fake Google runtime had no 26-column limit, the real sheet has -> model real limits in `tests/gas-fake.ts` before trusting it.
- Mock server `delay` of 10 s or more makes regular checks time out -> slow only the taps with `opsDelay`.
- Mockups: a temporary `e2e/zz-*.spec.ts` that screenshots the real app to the scratchpad, moved out before any commit; the
  combined sheet embeds images as `data:` URIs (`file://` stays blank); Hebrew in a `.grid` button badge needs `dir="rtl"`.
  Real screenshots with realistic data find what tests do not (F17's "בדרך כלל 0").

## Verify
`npm test`, `npm run typecheck`, `npm run build && npx playwright test --trace off` (one Playwright run at a time), and for layout
or timing also `MOCK_DELAY=250` and the three heights. Screenshots of the change to the owner: day, night, 560.

## Open (keep current; details in `docs/PROGRESS.md` "Where we are")
- F17 "ביקור רופא": all three steps live 7 Dec (questions with editing, the report, the copy); the owner looks again after
  the visits to Tipat Halav and the pediatrician (short wake-ups, a visit record, what the copied text should hold). Waiting
  for the owner: nothing.
- F11 Siri shortcuts: built and signed; the owner's test on the phones is on hold (owner).
- F8: which questions get used (usage counts per question in the "שימוש" tab).
- F25 own icon set (the owner with an image model). F27 onboarding: live, the owner tries it with the next family.
  F26: check on the phones that the press shows and that Reduce Motion turns it off in the installed app.
- F21b: keeping the tummy time sources current (a monthly check of links and quotes; research first, `docs/BACKLOG.md`).

Last reviewed: 8 December 2026 (F27 onboarding; before it feedback #19, the sync pill and equal button rows).
