# Handoff: read this first when resuming

Last updated with the commit that contains this file. Keep it short and current; history lives in `CHANGELOG.md`, design in `ARCHITECTURE.md`.
**Privacy rule for this public repo:** never write real names, e-mail addresses, device models, the baby's name, script/deployment ids, keys
or live server addresses into any file, commit message or log.

## What this project is
A shared baby log for two parents: one-tap logging of nursing, diapers, sleep and medicines (vitamin D by default) in an installable web
app (PWA, Hebrew, RTL),
data in the owner's private Google Sheet, server = Google Apps Script web app, hosting = GitHub Pages, everything deployed by GitHub Actions.

## Status snapshot
- Live: site on GitHub Pages (`version.json` shows the served commit), production + test Apps Script servers deployed by the pipeline.
- Tests: about 552 unit (Vitest) and 354 browser (Playwright, 4 workers in parallel, each with its own mock server); CI runs the
  browser suite at two speeds (normal and against a slow mock server), each split over two machines, all four at once, and job
  `test` checks that the parts ran every test of the full list (`scripts/e2e-parts.mjs`). The CI live test (real Google test
  server, real sheet) first waits until the server answers from this commit's build, then reports `LIVE TEST PASSED`. A push
  to `dev` is green in about 4 minutes, a whole ship (`dev`, then `main`, site, production, families) in about 8 (was 10 and 21).
- `dev` and `main` are identical except while a change is on its way: push to `dev`, wait for both `dev` reports, then `main`.
- The app is complete and used daily on two iPhones; every change comes from the owner's feedback. History: `CHANGELOG.md`.
- Third working session (details in `CHANGELOG.md`): the sync refactor (`REFACTOR_PLAN.md`, done: one `sync` round trip, settings
  copy, tail read, beacon/keepalive, adaptive polling, timings), parallel tests and a faster pipeline, iPhone status bar after a
  day/night change (reload), sleep editing by moment, quick "לפני X" buttons, "היה לפני" in the toast, undo of an edit (`prev`
  column), sleep tile / forgotten wake-up / overlap warning, the baby's sex with matching wording, "הנקה הבאה" tag, toast timings,
  the wake-up offer as its own row in the toast, and a sync log.
- Fourth session (details in `CHANGELOG.md`): two sync logs read; "changes since your version" (API 0.5.0: a phone a little
  behind gets only the changes, no sheet opened); re-sent entries and "היה לפני" moves no longer search the whole sheet; no second
  full list after a return; toast: one second of feedback after a used button, 3 s (5 s asleep), a tap shield when it goes;
  medicines: quiet dashed button when everything due today is given, a faded icon per medicine given, a ✓ in the window, and
  "היה לפני" / "בטל" under a marked medicine in the window; History "24 שעות אחרונות"; feedback in the app (🐞); Siri in Hebrew
  and English (two shortcut sets, an asking shortcut, "which side next"), with two fixes to `sign.sh` found on the owner's Mac.

## Where we are (open items only; rewritten short 13 Dec 2026)
Keep this section short: only what is open. What was done goes to `docs/CHANGELOG.md`; the longer text this section held
until 13 Dec is in `docs/archive/where-we-are-to-2026-12-13.md` (search it, do not read it whole).

**State:** everything built is live; `main` at `f61eda2` (22 Dec); no app change waits on `dev` (checked 24 Dec). Of 14 Dec (`9c4f5be`: a late copy of a wake-up after "היה לפני" no longer writes a second wake-up (`sleepId`); the caregivers' heading "מטפלים ובייביסיטר" with the bag icon; a caregiver's windows say it stays, the code window says when the code expires and where to make a new one). Nothing in progress.
`dev` may run ahead of `main` by docs only; they reach `main` with the next app change (owner: docs alone are not shipped).
Last features: F29 another caregiver, both stages live 13 Dec (spec `docs/F29_SPEC.md`); "תוספים ותרופות"; the
experts' design standards (`visual-qa` skill, `standards.md`).

**Bug closed by the owner with a guard (22 Dec, live in `f61eda2`): stuck on one screen after a sync.** The original error was never seen; `Guard.tsx`
keeps the tabs working and writes such an error in the sync log. If the owner pastes a "תקלה בתצוגה" line, it names the place in
the code: fix the cause. Stuck again with no such line = another cause (while stuck, the screen's own buttons do work).

**"ביטול הסימונים" in the medicines window (29 Dec):** always closes it, also with nothing marked; ships with this commit.

**F36, the medicines button beside an as-needed medicine (27 Dec):** shipped on the owner's yes; waits for daily use.

**Added to the backlog (owner, 29 Dec):** F37 to F43 (solids, fever, reminders, several children, PDF of the visit report, Tip Up, Android
checks) and F44 to F47 (tiredness range on Home, what the other parent logged, one day enlarged, a babysitter's information page).
Nothing started; each begins with research or a sketch and a proposal. The order waits for the owner.

**Long press (25 Dec):** live in `e150882`, confirmed by the owner on the iPhone (26 Dec). Offered, not decided: no link previews on a long
press, no double-tap zoom outside buttons.

**Waiting for the owner's decision** (ask when it fits, never build before):
1. **F28 way A, the family owns its sheet**: the experiment waits for the owner's step 1 with a second personal Google
   account. Tooling on `dev` (`3ab7c19`); the steps: share "BabyLog TEST" as editor and transfer ownership; the other account
   accepts; a docs push and a "[redeploy test]" push; what the new owner sees; whose account writes; the new owner removes the
   owner (a push, expected to fail), shares again, a push; transfer back. No ship while the test server is away. Results
   into `docs/BACKLOG.md` F28.
2. **F34 consent at install** (families; number given 21 Dec): built 20 Dec on `dev` (`48af0be` server, API 0.8.0; `3bbaf6d`
   phones). **21 Dec (owner): behind a flag, `CONSENT_ON = false` in `src/app/flags.ts`, so other work can ship; off = the app
   as before (old page `PrivacyOld.tsx`). Turning it on (flag, `tests/flags.test.ts`, drop `PrivacyOld`) waits for the owner's
   explicit yes in its thread** (resume prompt). The owner's 20 Dec answers are in
   `docs/BACKLOG.md` (usage box checked by default, full no-liability, no reused icons). Built: the summary in six cards and
   the full text (`src/app/privacyDoc.ts`, `DOC_VERSION` 1), a required box at install / for a joining parent / before a
   caregiver joins, a one-time window on every connected phone (no "not now"), a babysitter notice, usage counts only with
   the box (Settings switch), the "הסכמות" tab. Icons batch 10 in (20 Dec); `privacy_medical` (a stethoscope) does not read
   at 24 px: replaced by a head mirror the same day. Next: the owner's yes
   to ship (screenshots in the project's `consent/` folder), then `ship.sh`, then `close-task`.
3. **F30 pumping with a side**: live 15 Dec (`34e2483`), off until a parent turns it on. A babysitter sees no pumps (owner, 15 Dec). "+ מ״ל" on every pump without an amount and the label no longer cut (17 Dec). F32 (18 Dec): minutes per pump, the pill "+ פרטים", one-line rows, the edit form by category. Fix 18 Dec: the pump fields 16px (iOS zoom stayed after adding a pump). Open: how the pill is used in practice. **F31** the medicines window closing by itself: live 21 Dec (`870244a`).
3c. **F33 insights in the widget**: live 21 Dec (`870244a`, with F31 and the copy sweep; consent stays off behind its flag): the
   "בווידג׳ט" mark (up to 2 for EACH parent, `widgetQs1` / `widgetQs2`), the `widget` action (API 0.9.0) and the sheet's
   "Widget" tab (rows 2-3 parent 1, 4-5 parent 2). The widget artifact reads `Widget!A2:G5` and keeps its `PARENT`'s rows;
   its tiles are Home's (fixed size). The owner is the first parent (`PARENT` 1). 22 Dec: the widget got
   Home's colours, cards and shadow, and `styles.css` holds each theme's colours once, at its top (live in `f61eda2`, no visible change).
3d. **Copy skill** (owner, 21 Dec): built on `dev` (skill `copy`, `scripts/copy-check.ts`, ledger `docs/copy/ledger.json`).
   Stage 1 (texts waiting on `dev`) done 21 Dec with the owner's answers; it ships with consent. The punctuation rule is in
   (owner's 4 answers, 21 Dec). Stage 2 (errors and toasts, 36 cards) and stage 3 (the screens, 23 cards) done 21 Dec. The sweep is finished (21 Dec): every text reviewed or the owner's; new texts go through the skill.
   All of it ships with F12 card B (21 Dec, owner's yes).
3b. **Next feature**: the owner picks from `docs/BACKLOG.md` "Summary". F21b is built (13 Dec): its monthly check runs on the
   3rd (`scripts/read-ci.sh sources`); a failed run is a task: update the quote and CHECKED with the owner's yes, or drop it.

**Waiting for the owner's daily use:**
3e. **I21 free-text questions** (feedback #21): the spec (17 Dec, a Claude Doc in the project) waits for the owner's decisions; `docs/BACKLOG.md` Summary.
4. **F29 on real phones**: a real caregiver joining with a personal code; a babysitter link on a real phone.
5. **The next sync log** (Settings > מתקדם > "יומן סנכרון" > "העתקה"): compare openings and returns with log 8 after the
   preconnect experiment and the cut-by-reload wording (13 Dec; `REFACTOR_PLAN.md` section 8). Script cache stage 1: not
   now (look again when a family is added or a day goes above about 20% of the quota).
6. **F12 awake time** shows by itself from 3 months once stable: hear whether it reads right. **Card B, "מתי
   צפויה עייפות?"** (owner, 21 Dec: build now): live 21 Dec (`292abb1`) with the copy sweep's stage 3; it appears with card A. Hear whether the range fits the days. **F17 "ביקור רופא"**: a pediatrician visit (13 Dec) was not very relevant to it; the owner
   refines the tab after the טיפת חלב visit. **F22** bottle without amount: hear in use.
   **F27 onboarding**: seen with the next family. **F25**: the new home-screen icon after the app is added again.
7. **Feedback list** (Settings > מתקדם > "🐞 משוב"): the owner pastes it when they want; never ask for it.
8. **Which questions get used** (F8 / F16): the per-question states in the usage days ("העתקת נתוני שימוש").
9. **Deletes on one phone** (about one in 10 entries): the owner checks whether they are mistaken taps; not urgent.
10. "Could not get back" after a toast was never reproduced: ask for a screenshot if it happens again.
11. **The first family** is live (`families.json`); the owner passes on their notes. Adding another: the `families` skill.

**On hold by the owner:** **Siri (F11)**: 58 shortcuts signed; the test on the phones is on hold (when resumed: the list in
the archive above, item 7).

**Repository visibility** (13 Dec): `LICENSE` is now "all rights reserved" with a notice to AI agents (`AGENTS.md`).
Going private is the owner's decision (repository settings are never changed from a session): it needs GitHub Pro for
Pages and paid Actions minutes, about 18-31 USD a month at the current pace (`docs/CHANGELOG.md`, 13 Dec); if chosen, offer
to trim the pipeline first.

**Upkeep:** old session branches: the owner deletes them in GitHub (this environment refuses ref deletes with 403).
  Checked 14 Dec (full history): all 25 `claude/*` branches are in `dev` or hold only throwaway work (F27 mockup
  prototype, F21b probes, a test fix already in `dev`): all safe to delete, except a branch of a session still open.

## How to resume (first 10 minutes in a new session)
1. Attach the repository with push access (`add_repo`), clone it, `npm ci` (Chromium and Playwright are preinstalled in the sandbox).
2. `git config user.name Claude && git config user.email noreply@anthropic.com`
   `git config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*' && git fetch origin` (otherwise a session hook mis-counts unpushed commits).
3. Read "Where we are" here and the skill of the area; other docs only in the parts the task needs (grep, not whole files).
   Tests at the start (owner, 13 Dec 2026: save tokens): if both `dev` reports on `ci-status` say "success" for the commit
   you start from (`origin/dev`), do not run the suites at the start: CI just ran them. Run them locally only before your
   own first push (the routine in `CLAUDE.md`), or at the start when a report for that commit is missing or failed. Read
   only the summary lines of a test run (`| tail`, the exit code), never the full list.
4. Check the latest pipeline results: `scripts/read-ci.sh` (test | server | pages). Trust a report only if its `sha` equals `git rev-parse --short=7 HEAD`;
   better, find a commit's own reports on `ci-status` (see the rule below).
5. Work on `dev`; commit with the attribution trailers the session asks for; `git push origin HEAD:refs/heads/dev`; then run
   `bash scripts/ship.sh <sha7>` in the background: it waits for BOTH `dev` reports to be "success", only then pushes the same commit
   to `main`, waits for the `main` test, server and prod reports and for the live site to serve the commit, and prints the
   "LIVE TEST PASSED" and "prod server deployed" lines, then waits for the family servers (job `families`) and prints one line
   per family. It stops at the first failure without going further.

## Environment and secrets (what lives where)
- GitHub repository secrets (readable only by Actions): `CLASPRC_JSON` (Google credential for clasp, personal account), `PRIVACY_DENYLIST` (forbidden words).
- Each Apps Script project has script properties `API_KEY` (shared secret) and `REV` (data revision). `ci-status` branch: `reports/*.json`
  (sanitized pipeline results) and `envs/{test,prod}.json` (script ids). `gh-pages` branch is generated: never edit it.
- Sandbox limits: the GitHub Actions/Pages API paths are blocked (use `scripts/read-ci.sh` and the live site); foreground commands stop at 5 minutes,
  so wait for CI with short polling loops (a ship takes about 8 minutes: `dev` about 4, then `main`); the environment's network policy must allow Google
  and GitHub Pages hosts (the owner enabled it).
  If a session's proxy still refuses the Pages host (`ship.sh`'s curl prints "CONNECT tunnel failed, response 403"), the
  `pages` report's "site is live and serves <sha>" and `version.json` on `origin/gh-pages` confirm the live version instead.
- From December 2026 the work runs from another Claude account, in a new cloud environment named `babylog`; earlier
  sessions and branches not named in "Where we are" can be ignored.
- Force-push is blocked by the environment and was not approved. A local-only branch from an earlier session (`dev-reauthored`) is gone with that sandbox; ignore it.

## Owner-only actions (status)
- Done: GitHub Pages enabled; `setup` run in both Apps Script projects; production key rotated once (`rotateKey`) and a working `/exec` setup code used;
  app installed on the owner's phone and used daily.
- Done (seen in the usage days, 27 Nov): the app runs on both parents' phones.
- Done (owner, 4 Dec 2026): `rotateKey` a second time and the new code on both phones; the date of birth saved again (vitamin D's course).
- Pending / optional:
  share the sheet (Viewer) with the second parent's Google account only if they want to read it or use their AI assistant on it;
- Siri shortcuts: signed on the MacBook (done); AirDrop each parent the folder of their Siri language (owner English, the other parent Hebrew), then delete the folder from the Mac.

## Rules and lessons (each came from a real bug; details in ARCHITECTURE.md)
- Never define a component inside a component; never use vh/dvh; Home must never be scrollable; each tab has its own scroll container.
- When a trigger can arrive during work in progress, queue it; do not drop it.
- Apps Script: entry points must be top-level `function` declarations; never print the editor `/dev` address in a setup code.
- Push to `main` only when BOTH the `dev` test report AND the `dev` server report are "success" (check the status field, not only
  that the reports exist); stop at the first failure.
- When breaking a fix on purpose to prove a test, check that the build still compiles: a failed build leaves the previous
  build in place and the test "passes" against it.
- A browser test must wait for the state it means, not for a text that is also shown one step earlier (the beacon test went on
  at "1 waiting", which is shown while the request is still on its way; it failed only in CI).
- A passing "does not move" test proves nothing until the drag helper is shown to move something (raw CDP touch events work; synthesized touch gestures do not).
- After pushing to `main`, check that the `prod` report says "prod server deployed" (the site can be published while the
  server job failed: pages wait only for the tests; production waits for tests AND the live test).
- Never push to `dev` while a `main` run is still going (or the other way round) unless you must: the server jobs now queue
  (`concurrency: test-server`), but only one can wait; a third push cancels the waiting one.
- Run one Playwright run at a time: inside a run the workers have their own mock servers (ports 8787-8790), but two runs would
  share them and reset each other.
- Test new behavior at several phone heights (852, 700, 560) and against `MOCK_DELAY=250`.
- `dev` and `main` runs write the same report files on `ci-status`, so the current file may belong to the other branch. Find a commit's
  report by its own commit on `ci-status` (`git log origin/ci-status --format='%h %s' | grep "report: server <sha>"`, then
  `git show <that>:reports/server.json`) and wait for the `dev` test AND server reports before pushing to `main`.

## Working model (owner, 26 November 2026)
One conversation runs the development: it loads the domain skill of each area (`.claude/skills/`: `features`, `performance`,
`families`), hands bounded work to agents (`.claude/agents/`), and closes every task with the `close-task` skill (changelog, skills
corrected and taught what the task found, this file current). See `CLAUDE.md`. Until then three sessions ran in parallel, one per
area; their knowledge was moved into the skills.

## Sessions in parallel (only when a separate session runs beside the main conversation)
A large piece of work may still get a session of its own. Then both push to the same `dev` and `main` and share one pipeline, so:
- Ownership: the "Owns" section of each domain skill (`npx tsx scripts/skills-check.ts` maps changed files to skills). A session
  that needs another area's files tells the owner first.
  - Coordination note (features session, owner approved, 26 Nov 2026): F18 bottles adds the event type `bottle`; its amounts
    live in the detail (`formula:120:30`), so there is NO new column and no change to the event row read / write or to
    `protocol.ts`; only the event validation in `core.ts` and the Settings rows in `gas.ts` changed. Feeding "episodes" (stage 2:
    a bottle within the merge window of a nursing is one feeding) will change the feed counts used by the insights. A change that touches the server API (`protocol.ts`) or the
  pipeline, or that could slow the owner's own app, is said in the report to the owner.
- Before every push: `git fetch origin` and merge `origin/dev` into your work (never force-push, never rebase pushed commits);
  rerun the tests if the merge brought changes. Conflicts in `CHANGELOG.md` / `PROGRESS.md`: keep both sides.
- One pipeline run at a time: before pushing, check that the newest commits of `origin/dev` and `origin/main` already have their
  reports on `ci-status` (`git log origin/ci-status --format='%h %s' | grep <sha7>`: test and server for `dev`; test, server,
  prod and families for `main`). If one is missing, another session's run is still going: wait, then fetch and merge again.
- `ship.sh` pushes the given commit to `main`: run it only for a commit that contains `origin/main` (otherwise the push is refused,
  and that is correct: fetch, merge, push to `dev` again).
- A server whose bundle did not change is not deployed again (Apps Script keeps only 200 versions a script; `deploy-skip.ts`):
  reports then say "unchanged since <sha>", which is fine. If a deploy ever fails with "limit of 200 versions", the owner deletes
  old versions in that project's history by hand.

## Open risks (cannot be tested in the sandbox)
- Whether `shortcuts sign` accepts the generated files and iOS imports them (only simulated). Whether a network shortcut runs on a locked phone.
- Whether Gemini can read a sheet shared from another account. Behavior of the system date/time pickers on every iOS version (they follow the phone's language).
- The iOS 26 status bar tint (sampled from the page) cannot be reproduced in Chromium; the owner confirms on the phone.
- iOS elastic scrolling cannot be reproduced in Chromium; the fix removes the scrollable area on Home instead.

## Resume prompt (paste into a new session with the repository attached)
```
You are continuing BabyLog, a shared baby-tracking PWA for two parents (Hebrew, RTL). It is live and in daily use on two iPhones. The repository is attached.

CLAUDE.md (loaded by itself) says how the work is run: one conversation, domain skills in .claude/skills, agents in .claude/agents, and the close-task skill at the end of every task.
First read only docs/PROGRESS.md ("Where we are", "How to resume") and the skill of the area you will work in; read docs/BACKLOG.md, docs/CHANGELOG.md, docs/ARCHITECTURE.md and the plan documents only in the parts a task needs (search them, do not read them whole: saving tokens, owner 29 Nov 2026). Then follow "How to resume": git identity and fetch refspec, npm ci, pipeline status (a commit's own reports on the ci-status branch; the local test suites only as "How to resume" step 3 says).

Then tell me briefly in Hebrew whether everything is green (or what is not), and what is open, in a few lines.

Feedback: do not ask for it. I may paste the feedback list from the app (Settings > מתקדם > משוב > העתקה); show it to me and let me decide what to act on. Recognise items already seen by their #number.

Open topics are listed in PROGRESS.md "Where we are". Usually I come with feedback from daily use (bugs, ideas, the feedback list, a sync log, Siri results); handle what I bring, and for anything new propose first.

Standing approvals: push to dev and main, deploy to GitHub Pages, deploy the Apps Script servers through GitHub Actions with the stored credential.
Exception (owner, 17 Dec 2026; 21 Dec): the consent and privacy feature (F34) ships OFF behind `CONSENT_ON` (`src/app/flags.ts`), so other work ships as usual; turning the flag on, and any ship that turns it on or changes the feature's screens while on, waits for the owner's explicit yes in its thread.
Not approved: force-push or rewriting history; changing repository settings, secrets or collaborators.

Hard rules: CLAUDE.md ("Rules for every task", "The routine for every change") and the skill of the area ("Rules that must not break"); they are not repeated here. Also: when I send a screenshot or a screen recording, study it (extract frames from video) before changing layout code, and show me screenshots of what you changed (day, night, and at 560).

Saving tokens (owner, 29 Nov 2026): one conversation per feature or topic (a new one for the next; the files carry the state); agents run on Sonnet; one task at a time unless I ask for parallel work; close-task sized to the task; screenshots as one combined sheet.

Report to me in Hebrew: what changed, how it was verified, and what I need to do on the phones (usually: close the app fully and reopen; Settings > מתקדם shows the new version).
```
