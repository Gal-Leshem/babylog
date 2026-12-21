---
name: visual-qa
description: BabyLog visual QA - measures every screen and window (day, night, 560 high) for misaligned text and icons, icons off the middle of their text, cut-off or hidden content, overlaps, tiny text, weak contrast and small tap targets, then a parent's-eye look for anything unclear or unpleasant, and proposes improvements. Load after any change a parent sees (screens, styles, wording that changes length), for every new screen or window, before showing screenshots or a proposal to the owner, and for a periodic sweep of the whole app.
---

# Visual QA

The owner asked (13 Dec 2026) for a check that goes over new screens and changes before the owner sees them: misalignment
(mainly text against text and icon against icon), anything unclear or not pleasant to the eye, and proposals for better
screens. Two passes, always both: the measuring run (numbers, cannot get tired), then the eye pass (judgement).

## Owns
- `qa/` (the measuring run: `qa/visual.spec.ts`, `qa/measure.ts`, `qa/playwright.config.ts`, `qa/accepted.json`)

Shared with features (who owns what a parent sees; this skill only checks it): `src/app/styles.css`, `src/app/motion.css`,
`src/app/screens/`. A change there loads both skills; the features skill's "Owner decisions in force" win over any finding.

## 1. The measuring run
```
npm run build && npx playwright test --config qa/playwright.config.ts --trace off      # about 1 minute, all views
QA_VIEWS=summary,settings-family npx playwright test --config qa/playwright.config.ts --trace off   # only these views
```
- It is a measuring run, not a test: it never fails on findings and lives outside `e2e/`, so the pipeline never runs it.
  It uses the same mock servers (ports 8787 to 8790): never at the same time as another Playwright run.
- It seeds a realistic day (feeds, a bottle, diapers, sleeps, a dose, tummy time, a note; every feature switched on), opens
  each view in `VIEWS` (Home, every window, History, Summary's three tabs, every Settings section, People, Sitter) in four
  passes: `day` (393 x 852), `night` (night mode always on), `h700` (393 x 700) and `h560` (393 x 560, the small phone).
- Report in qa/report (ignored by git; `QA_OUT` moves it): `report.md` (each finding once, numbered per view, with the
  passes it showed in), `report.json`, `<view>-<pass>.png` with numbered red frames on the findings, and `sheet.png` (every
  view, day and night, side by side) for the eye pass.
- A long screen is measured whole: the page itself never scrolls (`.main` does), so the run grows the viewport by the
  overflow; a window (`.sheet`) is measured as the parent sees it, and content hidden below its fold is a finding.

## 2. What it finds (thresholds in `qa/measure.ts`)
Alignment is measured against the right edge (RTL: lines START on the right).
- **start line**: inside one card (or the screen outside cards), text, icon and card starts within 0.75 to 6 px of each other
  are one finding with a frame on each ink involved. Below 0.75 px is the same line; above 6 px is a deliberate indent. Inside
  a card text and icons are compared together (one start line, the owner's Summary rule); outside cards only like with like.
- **icon column / icon row / icon size**: icons in one card (or sibling cards of one kind) whose edges, middles or sizes
  differ by a little (0.75 to 8 px between centres; sizes 1 to 6 px; up to 24 px for tiles of one height side by side, like
  Home's buttons, which each centre their own contents). Only icons in the same layer (screen, window, tabs).
- **icon middle**: an icon whose middle is 2.5 to 12 px off the middle of the text block beside it (a title and its subtitle
  count as one block); also icon-to-text gaps that differ within one list.
- **cut off / off screen / overlap**: text clipped by its box (ellipsis or overflow), content outside the viewport, inks
  overlapping each other. **window scrolls**: content of a window hidden below the fold (a parent may not know it is there).
- **outside line**: a heading, note or icon outside the cards that starts neither on the cards' edge nor on the text line
  inside the card it belongs to (the nearest card below within 60 px, else above); a deeper indent is left alone.
- Design-wide (one section at the end, counted across views, not per view): **contrast** under WCAG 4.5:1 (3:1 for large
  text; bold text that meets Apple's 3:1 is **contrast (bold)**, reported, not a fault), **tiny text** under 11 px,
  **small target** under 28 px (Apple's minimum) and **target under 44** (Apple's default; kept where 560 high needs it).
Not counted on purpose: centred content (centred text, a tile's icon over its label, flex-centred blocks), a label over its
field, the tab bar against the screen, the emoji fallback `.ic-t`.

## 3. The eye pass (always, after the numbers)
Open `sheet.png`, then the marked shots of the views the change touched, and look as a tired parent at 3 a.m. would:
- Is the one thing to do on this screen obvious? Does the hierarchy read (title, then the number that matters, then detail)?
- Words: short, Hebrew a parent uses, the same word for the same thing everywhere (the `copy` skill reviews every text;
  its glossary is `.claude/skills/copy/GLOSSARY.md`).
- Consistency with sibling screens: card style, spacing, icon set, button shapes, where the save button sits.
- Night mode: nothing glaring white, nothing lost in the dark; 560 high: nothing important pushed below the fold.
- Empty states and long values (a long medicine name, a three-digit amount) when the change can produce them.
The rules behind every check, with their sources, and what was kept on purpose: `standards.md` beside this file.
Then for each finding decide: real (a fix to propose), deliberate (an owner decision: add it to `qa/accepted.json` with the
decision as its `why`), or noise of the measure (fix `qa/measure.ts` so it stops, and prove it still catches the real case).

## 4. Proposing (the owner decides; nothing is built before)
- One short list in Hebrew: what a parent would notice, where, and the proposed fix; group a pattern (the same 2 px in ten
  cards) as one item. Screenshots, not descriptions: a before / after of the real app, made by injecting the proposed CSS in a
  throwaway spec (`page.addStyleTag`) with a thin guide line at the edge being compared, scaled into one combined sheet.
  Keep throwaway specs in the scratchpad, never in `e2e/` (CI runs every spec there).
- After the owner's answer: build with a regression test (features routine), add rejected items to `qa/accepted.json` with
  the owner's words and date, and the decision under "Owner decisions in force" in the features skill.
- Before any screenshot or proposal goes to the owner, and before committing a visual change, the views it touches run here
  and show no new finding (or each new one is explained in the report to the owner).

## Owner decisions that shape findings (the full list: features skill, "Owner decisions in force")
- (13 Dec, replaces the same day's "keep the small inset outside cards") Go by the experts' standards (`standards.md`),
  not taste invented here: one start line inside a card; a card's heading or note on its text line; page titles on the edge.
- (13 Dec) The 560 high screen is left to the QA's recommendation.

## Extending
- A new screen or window: add one line to `VIEWS` in `qa/visual.spec.ts` (how to open it from Home) and, if it needs data,
  to the seed. The seed is relative to now, like the e2e tests.
- A new kind of check goes in `measurePage` (self-contained: it runs inside the page). Prove it on a broken build: break the
  CSS on purpose, see the finding with its frame, restore, rebuild, and check `git diff` shows no app file.

## Learned (one line per trap: what happened -> the rule)
- (13 Dec) The first proof missed the owner's own Summary misalignment: the "is it centred?" test looked at the icon circle's
  own flex centring -> centring is judged from the icon's PARENT; every new check is proven against a broken build.
- (13 Dec) Long screens came out cut off: `html, body` never scroll, `.main` does -> grow the viewport by the overflow; marks
  go in a `position: fixed` layer.
- (13 Dec) A run hung 5 minutes: switching night mode with a window still open blocked every click -> go Home and close
  windows before opening Settings; `actionTimeout` 10 s so a stuck step fails fast.
- (13 Dec) Pairwise comparisons buried the report (hundreds of lines) -> group lines that share a start into one finding, and
  send contrast, tiny text and small targets to one design-wide section.
- (13 Dec) `skills-check` gave `qa/` to features: the guide checker reads only paths under the folders it knows -> a new
  top folder goes into `ROOTS` in `scripts/skills-lib.ts` (tested in `tests/skills.test.ts`).
- (13 Dec) The report sat under `test-results/`, and the next Playwright run (any spec) wiped it -> it lives in qa/report.
- (13 Dec) The ship stopped on `dev`: this guide named the report folder in backticks, and the guide check found no such path
  in CI (git ignores it; locally it existed, so `npm test` passed) -> a path git ignores is written without backticks.
- (13 Dec) The row check looked only within 8 px, and there was no 700 pass: Home's tummy icon 8.5 px off at 852 and the
  tagged feed icon 10.5 px off at 700 went unseen -> tiles of one height side by side are compared up to 24 px; four passes.
- (13 Dec) Taking a whole rule out with `grep -v "max-height: 112px"` also took an `@container` opener: the build failed and
  the old build "passed" -> remove exactly the line (`grep -vF` with the whole line) and read `build=0` before the run.
- (13 Dec) A Home tag that fitted in the QA's seed did not fit in a test with tummy dots (a 67 px tile, not 75) -> check a
  size change against the e2e tests at every height, not the QA seed alone.
- `qa/` runs under the package's ES modules: `import.meta.url`, never `__dirname`.
- (21 Dec, CI) A toast's position was read while its CSS rise ran (real time; `page.clock` does not hold it) -> a test
  that measures something animated waits for `el.getAnimations({ subtree: true })` to finish first.

## Open
- Round 1 and the standards (13 Dec): built and live; nothing waits for the owner. Next sweep: after the next visual change.
- Not in `VIEWS` yet: the first-run screen, the questions' "מה זה אומר?" window and the tummy sources window (F21b measured
  them with a scratchpad spec: the vitamin D link fixed to the note's line and 28 px). Add them at the next sweep.

Last reviewed: 21 December 2026 (F33: view `summary-pick`, the run turns the sheet link on). Before: 13 December 2026 (the experts' standards: `standards.md`, the outside line, Apple's contrast and target tiers;
before it round 1: the 700 pass, the row check for tiles).
