# The app's look: what it was, and how to go back

## Before F24 (the look until 5 Dec 2026)
- The last version with it: `main` at commit `5a0dd37` (F22, 5 Dec 2026). `before-f24.png`: Home, History, Summary and
  Night as they were (test data). Plain off-white background, white buttons with a thin outline, the system font, a blue
  accent, "+ הוספה בדיעבד" and tummy time as quiet links under the grid.

## F24, the soft look by day (5 Dec 2026)
- `f24-home.png`: Home with one medicine, with two medicines and tummy time, asleep, and at night.

## Going back (owner, 5 Dec: keep the way back open)
Most of F24 is one layer of CSS on top of the old look, so it can be taken off without touching the rest:
1. The cards, circles and the toast: delete the section that starts with `(owner, F24) the soft look by day` at the end of
   `src/app/styles.css` (its rules start with `html:not([data-look='old'])`, both themes). The colours moved out of it on 22
   Dec (owner: what the file says at its top is what the app shows): both themes' colours are in `:root` and
   `:root[data-theme='night']` at the top, each once; the older ones are in that file at commit `5a0dd37`.
2. The font: delete the Rubik `@font-face` rules at the top of `src/app/styles.css`, `Rubik,` from `font-family`, and
   `src/app/fonts/`. The `woff2` in `globPatterns` (`vite.config.ts`) may stay.
3. These parts of F24 are in both themes and stay unless they are reverted on their own (each was the owner's choice):
   - tummy time as a grid button beside the medicines (`Home.tsx`; F21 had a quiet link beside "הוספה בדיעבד");
   - the status card's words: "האכלה אחרונה", the sleep tile without a title, "עדיין לא קיבל / קיבלה";
   - the `t-<tone>` classes (`toneOf` in `labels.ts`): harmless without the CSS.
4. Tests: `e2e/soft.spec.ts` checks the soft look and goes with it; `e2e/tummy.spec.ts` checks the grid button.
A complete return to the old look, words and layout included, is `git diff 5a0dd37 -- src/app` reverted by hand in a new
commit (never by rewriting history).
