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

## Where we are (open items with the owner; one list for every area, 29 November 2026)
Everything built is live; the three parallel sessions are closed and their knowledge is in the skills (`CLAUDE.md`).
**13 Dec (owner):** "תוספים ותרופות" as the title everywhere, the dropper icon, and one start line in the Summary cards
(after a racy motion test was fixed): see the changelog's 13 December entries.
**13 Dec (owner): visual QA skill** (`.claude/skills/visual-qa/`, the run in `qa/`): built and on `dev` (tooling only, not
shipped). Waiting for the owner's decisions on its first sweep (changelog, "a visual QA skill"): the 2 px labels in windows and
Settings cards, Home's icons at 560 high, the event form at 560 high, contrast / tiny text / chips. Nothing built before that.
**Sync log 7 (9 Dec, owner):** a second request when the first is stuck (4 s / 6 s), "נשלחה בקשה שנייה" in the sync log,
"השרת לא עונה, מנסה שוב" for no answer (`REFACTOR_PLAN.md` section 8, log 7). Live in `9e6d99d` (9 Dec, LIVE TEST
PASSED; servers unchanged since 9aa9ec3). Next: the owner's next sync log shows whether the second request
answers while the first is stuck; the owner may look at the production script's Executions page for 22:42 on 9 Dec.
`dev` may be ahead of `main` by guides and docs only; they reach `main` with the next app change (owner: docs alone are not
shipped). Last ship: F24 soft look by day, Home and the shared pieces (5 Dec, `1db6f75` with a fix to a racy F1 test; LIVE TEST
PASSED, pages deployed; the servers unchanged since `5a0dd37`); F22 bottle without a measured
amount before it (4 Dec, `5a0dd37`, the last version with the old look: `docs/design/README.md` says how to go back).

**F24 soft look** (5 Dec, owner): stage 1 shipped (decisions in `docs/BACKLOG.md` F24 and the `features` skill). **Stage 2
(6 Dec):** History and Summary with insights (option A) live, shipped with F26 in `8dceac9` (LIVE TEST PASSED, pages report
success, servers unchanged since 5a0dd37). Fixes live in `bc10ea4` (6 Dec): the other phone's glow inside the list's round
corners; History's filter "פעילות"; and in `55b672f` "העתקת נתוני שימוש" in Settings > מתקדם > סנכרון (owner's server only). **Live in `97861fa` (6 Dec, LIVE TEST PASSED, pages report success, servers unchanged since 5a0dd37):** the owner's
decisions of 6 Dec (`docs/BACKLOG.md` F24): colours A with every Home kind clearly apart (`e2e/soft.spec.ts` deltaE check),
and Settings option 2 (a list of categories, each its own page; the open category survives a theme reload). Then live in
`fb06625` (owner, 6 Dec): "חלון איחוד האכלות" under feeding, "תרופות" opens the medicines screen itself, and a fix for a
scroll reset that ran after paint (found by CI). Then live in `411b84e` (owner, 7 Dec): night in the new look with
the night's colours, the status tiles centred, nursing / diaper / sleep buttons one size, "הנקה הבאה" clear at a glance.
Then `b2c4ce2` (owner, 7 Dec): the feed tile "לפני 1:24" with "בצד שמאל" on the line below. Then live in `253f994` (owner, 7 Dec): "🐞 משוב" aligned with the other advanced rows; a clear gap
between the recent list's icons and labels.
**F17 "לביקור" step 1 live in `6b96e08` (7 Dec; with `2e79d53`; LIVE TEST PASSED, prod and the family server deployed)**:
the parents' questions for the visit in Summary's third part. On the way `main` failed once on an older test ("socket hang
up" on the mock): the mock now keeps connections 65 s and `api()` retries (watch for a repeat). Next: the owner tries the
questions on both phones. **F17 step 2 (the report) live in `6c4182d` (7 Dec; with the feedback category; LIVE TEST
PASSED, servers unchanged)**. Then editing a question (owner, 7 Dec: ✎ beside ✕, "· נערכה"; `visitEdit` on the servers) and
the title "הדו״ח במספרים", live in `4e9e06d` (LIVE TEST PASSED, prod and the family server deployed). Then step 3, the copy button, and the
report's earliest day at the date of birth (7 Dec), live in `9aa9ec3` (the first `main` live test failed on Google: 4
checks got no answer; the owner approved a rerun of the failed job: LIVE TEST PASSED, prod and the family server deployed). F17 is complete: the owner tries it on the phones and looks again after
the visits (`docs/BACKLOG.md` F17).
Then on `dev`, approved by the owner (7 Dec) but NOT shipped: "🐞 משוב" as a Settings category above "מתקדם". The ship
waits because `dev`'s test report fails on `2575431` and after it: `e2e/visit.spec.ts` lines 202 and 248 (F17 step 2) get "7
מתוך 20 ימים · חלק מהימים לא נטענו" in CI, pass locally. The owner chose (7 Dec) that the F17 session fixes it; then ship
everything together once both `dev` reports say success. Fixed in `6da0b16` (an app race: a sync landing during the older
days' fetch; `ensureRange` asks again); both live in `6c4182d`.
**Feedback #13 to #18** (owner, 7 Dec: yes to all; `docs/BACKLOG.md` Track 1): arrows in tummy time's sources, the
medicine icon after its name in the visit report, the white status-bar strip by day (`--app-top`), the nursing-length note,
the baby's name in insights, Summary's third part "ביקור רופא". Live in `80294ee` (LIVE TEST PASSED, pages report
success, servers unchanged since 9aa9ec3; the first try failed once on the live test's "second asleep is a no-op", which now
prints the server's answer: watch for a repeat). The owner confirmed on the phones (8 Dec): everything looks right, the status bar by day included, and editing a
question in "ביקור רופא" works. Then (owner, 8 Dec): tummy time on some days only is said as days in the visit report, with its minutes (live in `d8eee06`,
LIVE TEST PASSED, servers unchanged).
**Feedback #19** (owner, 8 Dec: option A, 14 px): the sync note is a floating pill (with "עדכני לשעה" / "מתעדכן…" for an app
left open), the screen starts 8 px under the status bar (was 22), Home's four button rows the same height. Live in `2d02074`
(LIVE TEST PASSED, servers unchanged). The owner confirmed it on the phone (9 Dec): 8 px under the status bar stays. Done.
Next: the owner
looks at it on the phones. **F27 onboarding for a new family** (owner, 8 Dec, `docs/BACKLOG.md` F27): built (a welcome, one first-run screen, the joining phone only says who it is; "פרטיות ותנאים" on the first screen as a window with a purple "סגירה"), live in `c7e24e0` (8 Dec; LIVE TEST PASSED, pages deployed, prod and the family server unchanged since 9aa9ec3); next: the owner sees it with the next family (the existing phones never see it). Then F25 own icon set.
**F25 own icons**: live 9 Dec in `69a72d6` (LIVE TEST PASSED; prod and the family server unchanged since `9aa9ec3`): 52 icons drawn by the owner with an image model (style locked, `docs/design/icons/STYLE-PROMPT.md`; inventory and missing list `INVENTORY.md`; master sheet `master.png`) replace the emoji on every screen through `Emo`, and the new app icon (the sleepy moon with a swaddled baby). The phones show the new home-screen icon only after the app is added again (iOS keeps its copy; add the new one first, connect with the setup code, then delete the old; per-phone settings start over): the owner's choice, no rush. Ready for later, not in the app: gender-neutral families (`docs/design/icons/later/`). Next: a new emoji in a feature goes on the missing list; the owner has it drawn with STYLE-PROMPT and the master sheet, then `scripts/icons-build.ts`. Done. After it (owner, 9 Dec): the sleep tile's icon bigger (`daba4fe`); bugs: Home's bottle button shows the kind it logs (formula alone: formula) and Summary's row lines are straight beside a two-line cell (`30a2d5d`); the medicines tile's star with "קיבל/ה הכל" / "כל הכבוד!" (`0065e8f`), the star moved to the end of the words (`92ca15d`); all live, LIVE TEST PASSED.
**F26 light motion** (6 Dec, another conversation): live with F24 stage 2 (`8dceac9`, the owner approved shipping them
together). The owner confirmed on the phones (8 Dec): the press shows and Reduce Motion turns it off. The features skill was condensed on 7 Dec (area traps in `.claude/skills/features/traps.md`).

**Competitor scan (9 Dec, research only)**: `docs/BACKLOG.md` "Competitor scan, 9 Dec 2026"; candidates sent to the owner
answered by the owner 9 Dec: iron and the handoff text declined; **next, each in its own new conversation: F29 another
caregiver** (deep research and a spec together with the owner) and **F28 way A** (spike, then spec; `docs/BACKLOG.md` F28);
F12's forecast card B waits until card A shows at 3 months.

**Faster pipeline** (owner, 9 Dec: "faster, without weakening the tests"): every browser test read; none cut; the suite runs in
four parts at once with a check that every test ran at both speeds (`CHANGELOG.md` 9 Dec); two tests made safe across
midnight; `ship.sh` reads the bigger report whole. Live in `5ca3381` (LIVE TEST PASSED; servers unchanged since 9aa9ec3):
a `dev` run 4 minutes (was 10), a ship 8 (was 21). Owner (9 Dec): `main` keeps running the tests again (skipping
it would save only about 2 minutes; that second run caught 4 racy tests since 26 Nov). Done.

**F29 another caregiver** (owner, 9 Dec: deep research, then a spec together; nothing built before the owner decides):
research and the owner's decisions of 9 and 10 Dec in `docs/BACKLOG.md` F29 (merged into `dev` 12 Dec): caregivers get
their own single-use codes and keys; the caregivers list is by person. Next: rebuild the "אני והמשפחה" mockup (list by
person; the earlier mockups are lost) for the owner's approval, then the final spec, then stage 1 (a key per person and
caregivers; a security change: a review before shipping).
Mockup rebuilt and sent (12 Dec, nothing built): Settings > "אני והמשפחה" keeps its card and gains a second card "בני המשפחה":
caregivers one row per person ("2 מכשירים מחוברים"; "קוד למכשיר נוסף", "שינוי שם", "הסרה"; a pending one "ממתין לחיבור" with
"קוד חדש" / "ביטול הקוד"), babysitters below with "ביטול גישה" and "הזמנת בייביסיטר"; windows for adding (name, "יצירת קוד"),
the code (copy, works once, 24 hours) and removal; on a caregiver's phone no managing of caregivers. Owner (12 Dec): ONE code per person (not per device); the babysitter's screens
mocked up and sent with a permissions summary (`docs/BACKLOG.md` F29, 12 Dec). Second round (12 Dec): wording rewritten on both
mockup sets, babysitter edits up to 6 hours and may send feedback; third round (12 Dec): the owner's wording tightened, caregivers read-only on family settings; approved by the owner (12 Dec).
**Final spec: `docs/F29_SPEC.md`** (12 Dec, approved with its two wordings). **Stage 1 (permanent caregivers) shipped 13 Dec
in `ad662a2`** (API 0.6.0, every family server too): "בני המשפחה" card, BL2 personal codes (24 h, every device of the person),
caregivers log under their own names, family details read-only, removal shows "המכשיר נותק", renames show in old entries;
privacy page names the caregivers (owner approved); names are the parents' choice except a parent's (owner, 13 Dec).
Reviewed (change-reviewer and a security review; all findings fixed or answered, `docs/CHANGELOG.md` 13 Dec). Next: the
owner tries it with a real caregiver.
**Stage 2 (the babysitter) live 13 Dec in `53e5a74`** (API 0.7.0; LIVE TEST PASSED, prod server deployed, the family
server answers from this build, the site serves it): link `#j=` on one phone, 24 h, 48 h seen, own entries 6 h, no Summary;
"· בייביסיטר" in the Settings family line; the owner approved every wording (spec 6.4). Reviewed (change-reviewer and
security; all fixed, `docs/CHANGELOG.md` 13 Dec). Next: the owner tries a babysitter link on a real phone. F29 is complete.
**"תוספים ותרופות"** (owner, 13 Dec) live in `ff525c8` (LIVE TEST PASSED; servers unchanged): every medicines title, the
same order in Summary, History and the visit report. The category's dropper icon (batch 7, the compact one with a drop,
owner's choice) shipped after it.

Next up: nothing else in progress. **F21 tummy time** is live (30 Nov): off until the owner turns it on in Settings > "פעילות"
(shared by both phones; goal and icon there); decisions and what is not in this version in `docs/BACKLOG.md` F21; F21b
(keeping the sources current) waits for research. **F20 nursing length** is live too ("כמה זמן נמשכת כל הנקה?", `9b233e4`).
**F1 double-entry guard** is live (4 Dec, `a75d5fb`; the owner's decisions in `docs/BACKLOG.md` F1). F2 and F3 dropped,
F9 is part of F17 (owner, 3 Dec). **F12 awake time** ("כמה זמן ערות בין שינה לשינה?", 4 Dec): built and shipped; shows by
itself only from 3 months and once stable (`BACKLOG.md` F12). F1 (owner, 8 Dec): not needed yet at night, kept. Next: hear whether
F12 appears and reads right once the baby is 3 months.
**F22 bottle without a measured amount** (feedback #12, 4 Dec): live (`5a0dd37`, LIVE TEST PASSED, prod and the family
server deployed). Kinds already on keep measuring; the owner switches "ללא מדידה" per kind in Settings > האכלה. Next: hear
whether it reads right in daily use. **F23 pumping** (feedback #11): dropped by the owner (4 Dec).

Waiting for the owner (ask when it fits, do not build before):
1. **Families, consent at install**: on hold until the owner's legal research (`docs/BACKLOG.md`).

Moving a family's sheet to its own Drive: not now (owner, 27 Nov); in the backlog as F28 (owner, 8 Dec): offer it to new
families, needs a spec first (`docs/BACKLOG.md` F28).
**F28 direction A (owner, 9 Dec: ownership transfer of the sheet; first an experiment on the test server, then a proposal
and a spec).** Tooling on `dev` (`3ab7c19`): the test deploy prints "sheet access: owned by the deploying account=..., access:
owner 1, writer 1, pending owner=..." (counts only; `scripts/google-api.ts`), "[redeploy test]" in a commit message forces a
test deploy, and the live test now FAILS (was a silent pending) when a web app that existed before shows a sign-in page.
Steps (the owner's hands, a second personal Google account): 1 share "BabyLog TEST" as editor and transfer ownership; 2 the
other account accepts; then a docs push (same deployment) and a "[redeploy test]" push; 3 what the new owner sees (code,
script properties: values never sent); 4 whose account writes (version history); 5 the new owner removes the owner, a push
(expected to fail), shares again, a push; 6 transfer back. No ship while the test server is away. Results go into
`docs/BACKLOG.md` F28. State: baseline run on `3ab7c19`; waiting for the owner's step 1.

Waiting for something from the owner's daily use:
2. **The next sync log** (Settings > מתקדם > "יומן סנכרון" > "העתקה"): log 6 (3 Dec, `REFACTOR_PLAN.md` section 8) was
   read: nothing to change, 4% of the quota. Log 8 (13 Dec, `REFACTOR_PLAN.md` section 8): the hour open untouched seen and
   working (60 s checks, a full list every 30 min); one timeout where both requests hung; 3% of the quota; (a) the cut-by-reload
   wording and (b) the preconnect experiment approved and built (13 Dec); next log: compare openings and returns with log 8. Script cache
   stage 1: not now (owner; `BACKLOG.md`, look again when a family is added or a day goes above about 20%).
3. **The first family** (live, `families.json`): the owner is in touch with them and passes on their notes (owner, 9 Dec): not
   followed here. Adding another: the `families` skill ("Adding a family, end to end") and `INSTALL.he.md` "משפחה נוספת".
4. **Feedback list** (Settings > מתקדם > "🐞 משוב"): the owner pastes it when they want; never ask for it. Items #2 to #5 handled and live (27 Nov);
   the owner clears the list.
5. **Which questions get used** (F8 / F16): the per-question states in the usage days ("העתקת נתוני שימוש" under "משפחות
   נוספות": every server's 14 days in one tap).
5b. **Deletes on one phone** (usage: 3 to 6 a day, about one in 10 entries): the owner checks when it fits whether they are
   mistaken taps (owner, 8 Dec: not urgent); if so, a topic to look at.
6. A tap that went through a disappearing toast was fixed (tap shield); "could not get back" was never reproduced: ask for a
   screenshot if it happens again.

On hold by the owner:
7. **Siri shortcuts (F11)**: 58 shortcuts signed on the Mac; the test on the phones is on hold. When resumed: AirDrop English
    (owner) and עברית (the other parent), try open and locked, report seconds until Siri answers, Face ID, Hebrew names.
    Not verified on a real iPhone: Show Result spoken, the asking shortcut by voice in Hebrew, network from a locked phone.
    Lessons from the Mac: Google answers a POST with a redirect that takes only GET; `shortcuts sign` needs the `.shortcut` extension.
8. **F17 visit journal**: resumed by the owner 7 Dec (a report from the log for the visit): third research round done and
    proposal sent; the owner decided the same day (`docs/BACKLOG.md` F17: a report screen in Summary, 7 days or from a
    date, copy as text, a shared questions list). All three steps (questions with editing, the report, the copy) live 7
    Dec; the owner looks again after the visits.

Owner-only, optional steps: all done (owner, 4 Dec 2026): the date of birth saved again (vitamin D's first-year course), the
app on the second parent's phone, the second `rotateKey` with the code reinstalled on both phones.

## How to resume (first 10 minutes in a new session)
1. Attach the repository with push access (`add_repo`), clone it, `npm ci` (Chromium and Playwright are preinstalled in the sandbox).
2. `git config user.name Claude && git config user.email noreply@anthropic.com`
   `git config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*' && git fetch origin` (otherwise a session hook mis-counts unpushed commits).
3. Read "Where we are" here and the skill of the area; other docs only in the parts the task needs (grep, not whole files). Run `npm test`, `npm run typecheck`, `npm run build && npx playwright test --trace off`.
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
First read only docs/PROGRESS.md ("Where we are", "How to resume") and the skill of the area you will work in; read docs/BACKLOG.md, docs/CHANGELOG.md, docs/ARCHITECTURE.md and the plan documents only in the parts a task needs (search them, do not read them whole: saving tokens, owner 29 Nov 2026). Then follow "How to resume": git identity and fetch refspec, npm ci, unit and browser tests, pipeline status (a commit's own reports on the ci-status branch).

Then tell me briefly in Hebrew whether everything is green (or what is not), and what is open, in a few lines.

Feedback: do not ask for it. I may paste the feedback list from the app (Settings > מתקדם > משוב > העתקה); show it to me and let me decide what to act on. Recognise items already seen by their #number.

Open topics are listed in PROGRESS.md "Where we are". Usually I come with feedback from daily use (bugs, ideas, the feedback list, a sync log, Siri results); handle what I bring, and for anything new propose first.

Standing approvals: push to dev and main, deploy to GitHub Pages, deploy the Apps Script servers through GitHub Actions with the stored credential.
Not approved: force-push or rewriting history; changing repository settings, secrets or collaborators.

Hard rules: CLAUDE.md ("Rules for every task", "The routine for every change") and the skill of the area ("Rules that must not break"); they are not repeated here. Also: when I send a screenshot or a screen recording, study it (extract frames from video) before changing layout code, and show me screenshots of what you changed (day, night, and at 560).

Saving tokens (owner, 29 Nov 2026): one conversation per feature or topic (a new one for the next; the files carry the state); agents run on Sonnet; one task at a time unless I ask for parallel work; close-task sized to the task; screenshots as one combined sheet.

Report to me in Hebrew: what changed, how it was verified, and what I need to do on the phones (usually: close the app fully and reopen; Settings > מתקדם shows the new version).
```
