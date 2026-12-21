---
name: copy
description: BabyLog Hebrew proofreading and microcopy review - every text a parent sees or hears (buttons, titles, toasts, errors, empty states, insights, copied texts, Siri phrases, install texts, the privacy summary cards) checked for Hebrew correctness, gender-free address, clear errors, one term per thing and a calm tone, by a script and then by judgement. Load before writing or changing any user-facing text, before showing a new feature's texts or screenshots to the owner, and for the stage-by-stage sweep of the app's existing texts.
---

# Copy: Hebrew proofreading and microcopy

The owner's rule (21 Dec 2026): every user-facing text passes Hebrew proofreading and an industry-standard microcopy review,
and no text goes live without it. It came from a widget toast that was wrong in grammar and in Hebrew. The principles come
from research the owner accepted on 21 Dec 2026 (Kinneret Yifrah's guides, Google Israel's localization project, Apple's HIG
"Writing", NN/g's error-message guidelines, the Academy of the Hebrew Language's spelling rules, 2017). Two halves, always
both: the script (rules that need no judgement), then the review (judgement).

## Owns
- `scripts/copy-lib.ts`, `scripts/copy-check.ts`, `tests/copy.test.ts`
- `docs/copy/` (the ledger: each text's state)
- `.claude/skills/copy/GLOSSARY.md` (one word for each thing)

Shared with features (who owns what a parent sees; this skill only reviews its words) and visual-qa (a longer text can be
cut at 560 high). The features skill's "Owner decisions in force" win over any finding.

## Owner decisions in force (newest first)
- (21 Dec) One character per punctuation mark, everywhere in the app (the full legal text too): quotation marks and
  gershayim are ״ (ב״בחירת שאלות״, מ״ל); geresh ׳; hyphen - (ב-7, יום-יום, ב-Drive), never the maqaf ־ or an en dash; a
  pause in a sentence is " — " with spaces; an ellipsis is the one character …. Rule `punctuation` fails on every text,
  legacy and owner wording too. Straight quotes stay only around Latin in Latin text (the sheet's readme).
- (21 Dec) Findings go to the owner one per question, a decision card each: the question names WHERE the text appears
  (screen, element), the option "נוסח חדש" carries the proposed text whole, "להשאיר את הקיים" the current text whole.
- (21 Dec) Address: impersonal and gender-free, as the research recommends. Prefer "אפשר ל..." or "כדי ל..., ..." over "יש
  ל..." (correct but formal). The owner's own wording stays as it is (ledger state `owner`).
- (21 Dec) A change to the text of an EXISTING screen is made only with the owner's yes, shown one finding a card (before / after /
  why). A NEW feature's texts are shown to the owner only after this skill ran on them.
- (21 Dec) The sweep of existing texts goes in stages, each finding its own card for the owner: (1) the texts waiting on `dev` (F33, F31,
  consent, including the privacy summary cards), (2) errors and toasts, (3) screen by screen. The owner says when they want
  to see a stage on screen instead of cards.
- (21 Dec) "פרטיות ותנאים": the summary cards and the consent screen are reviewed; the full legal text (`DOC` in
  `src/app/privacyDoc.ts`) is not. A change to the cards also needs the privacy page check (`CLAUDE.md`).
- (21 Dec, stage 2) Errors: say what failed and what can be done ("השרת לא קיבל את הקוד. אפשר לנסות שוב בעוד רגע, ואם
  השגיאה חוזרת, ..."), never "שגיאה לא צפויה" / "השרת סירב" / "משהו השתבש". "ואם השגיאה חוזרת", not "ואם זה חוזר" (owner:
  more telling). A parent never meets "מפתח": the code is "קוד", a phone cut off is "הטלפון הזה כבר לא מחובר ליומן". A
  button that takes an action back is "ביטול" (verbal noun), like every other button. An error tells only the cases a
  parent can meet (owner: "or a former name of the other parent" was too rare to say).
- (21 Dec, stage 3) "מכשיר" everywhere, never "טלפון" (the app may run on any device; rule `term`). "הכל" stays (not
  "הכול"). A second-press confirmation reads "ללחוץ שוב כדי ...".
- (21 Dec) Siri phrases are reviewed but changed only with the owner's yes: a changed phrase breaks shortcuts already
  installed on the phones.

## 1. The script
```
npx tsx scripts/copy-check.ts                          # texts nobody reviewed (new or changed), with findings
npx tsx scripts/copy-check.ts --all legacy src/app/screens/Insights.tsx   # a sweep: every text with findings
npx tsx scripts/copy-check.ts --mark reviewed [file...]  # after the review passed: ledger them (refuses a fail finding)
npx tsx scripts/copy-check.ts --mark owner [file...]     # the owner's own wording, word for word
```
- It reads every Hebrew string, template and JSX text under `src/` and `scripts/shortcuts/` (Babel's parser: comments and
  Latin are not texts; `${x}` shows as `{}`). A line marked `privacy-guard` is never read (the owner's name stays out).
- The ledger `docs/copy/ledger.json` maps each text to `legacy` (in the app before 21 Dec, waiting for the sweep), `reviewed`
  or `owner`. `npm test` (`tests/copy.test.ts`) fails on a text that is not in it, on a `fail` finding in a text that is
  not legacy or owner, and on a ledger entry that left the app. So an unreviewed text cannot pass the pipeline, and cannot
  reach `main`.
- `npx tsx scripts/skills-check.ts` prints `COPY: CHECK` when texts wait for review.
- Changing one word of a text makes it a new text: it needs the review and `--mark` again; the old one drops as stale.

Rules (`RULES` in `scripts/copy-lib.ts`). `fail`: punctuation (above; on every text), masculine address ("הקש", "סנכרן עכשיו"), slash or dot gender forms
("מסכים/ה"), "אנא" / "נא", an error that does not say what to do ("שגיאה לא צפויה", "משהו השתבש"), interjections ("אופס"),
the Latin ' and " as a geresh or gershayim, a range with a dash, a word about the baby written in a screen, a banned glossary
term. `warn` (the reviewer decides and says so): "יש ל..." + infinitive, plural imperative (kept in a short error: "נסו שוב"),
"we" ("אנחנו", "נשמח"), more than one "!", a doubtful term ("משתמש", "מכשיר", "אירוע").

## 2. The review (judgement, on each new or changed text)
Read each text where it appears (its screen, its button, its toast), as a tired parent at 3 a.m.:
- **Hebrew:** full spelling (כתיב מלא, Academy 2017: וו / יי inside a word, "ייתכן", "בניין"); gender and number agree ("שתי
  תובנות", not "2 תובנה"); construct state and prepositions in the right place ("כדי להוסיף את התובנה לווידג׳ט"); punctuation;
  geresh and gershayim; reads naturally aloud.
- **Address:** gender-free. Buttons are verbal nouns ("שמירה", "מחיקה") or an infinitive; instructions "אפשר ל..." or "כדי
  ל..., ..."; direct address with multigender words ("סימנת", "לך", "רוצה"); first person for a choice the parent makes
  ("קראתי ואישרתי"). No slash forms, no masculine fallback.
- **Microcopy:**
  - A button says what happens when it is pressed.
  - An error says what happened and what to do now, next to where it happened, without blame. The parent's input is kept.
  - A confirmation is a short question ("למחוק את הרישום?").
  - An empty state says why it is empty and what fills it (Yifrah's 7 types; insights waiting for data are "come back soon").
  - A setting says what it does when on.
  - The tone matches the moment: plain when something failed, warm for good news; no slang, no exaggerated cheer.
- **One term per thing:** check `GLOSSARY.md`; a new term is added there.
- **The app's own rules (features skill):** baby words from `src/app/words.ts`; diaper words from `KIND_LABEL`; Latin isolated;
  a time of day "בסביבות השעה HH:MM"; no medical advice; numbers compare only with this family's own data.
- **Length:** a longer text can be cut at 560 high or in a toast: the `visual-qa` measuring run on the view.

Consistency is for terms and for the pattern of each message type, not for its own sake: two buttons in one flow can say
different things (Yifrah).

## 3. Where it runs in the work
1. **Proposal:** a new feature's proposal shows its texts (after this review) with the screenshots.
2. **Before the commit:** the script, then the review of every new or changed text, then `--mark reviewed`. A finding on a
   text of an existing screen goes to the owner as its own decision card (before / after / why) and waits for the yes.
3. **Report:** says "מיקרו-קופי: N טקסטים נבדקו" and lists any change to an existing text the owner approved.
4. **`close-task`:** new terms into `GLOSSARY.md`; a trap met into "Learned" below.
Reviews are done in the main conversation (the texts are short and need the conversation's context); no agent.

## Verify
`npx vitest run tests/copy.test.ts` (rules and the ledger), `npx tsx scripts/copy-check.ts` (0 unreviewed).

## Learned
- A text that shows a server's code ("(invalid_event: ...)") is a text too: the script reads only literals, so look at
  every `{...}` a parent sees and ask what it can hold.
- A sweep by regex over texts misses forms: "טלפון" was found, "הטלפונים" in JSX on other lines was not -> after a
  replace, run `copy-check --all` for the old word.
- Marking a whole file reviewed: only the files actually read in the sweep (`/tmp` lists by file), never by default.
- A prefix and a fallback joined: the toast adds "לא נשמר:" and `errorText` fell back to "לא נשמר", so an unknown refusal read
  "לא נשמר: לא נשמר" -> read a text together with what is put before it (`tests/labels.test.ts`).
- An error under a title: the sitter's "אין חיבור" title also stood over a non-network failure -> check the title against
  every text that can appear under it.
- Before saying what a limit or a check is, read the server (`src/server/core.ts`), not the message: the name check blocks
  only the other parent and permanent carers; sitters may share a name.
- TypeScript 7 (the Go compiler) has no JavaScript API: the texts are read with `@babel/parser` (a pinned dev dependency).

## Open
- The sweep is finished (21 Dec): 1,429 texts reviewed or the owner's. Left legacy on purpose: the "ער או ערה" examples
  (rule `baby-words` false positive). Quotes from health sources (`sources.ts`) are not reworded. Siri phrases unchanged
  (a change breaks installed shortcuts: only with the owner's yes).
- `src/app/styles.css` holds Hebrew in CSS `content`; not read by the script yet.

Last reviewed: 21 Dec 2026 (the skill built after the owner accepted the research).
