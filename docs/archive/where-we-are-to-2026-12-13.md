# "Where we are" as it stood until 13 Dec 2026 (archive; search it, do not read it whole)

Everything built is live; the three parallel sessions are closed and their knowledge is in the skills (`CLAUDE.md`).
**13 Dec (owner):** "תוספים ותרופות" as the title everywhere, the dropper icon, and one start line in the Summary cards
(after a racy motion test was fixed): see the changelog's 13 December entries.
**13 Dec (owner): visual QA skill** (`.claude/skills/visual-qa/`, the run in `qa/`). Round 1 (Home's icons on one line)
and the experts' standards (owner: "go by them"; `standards.md` beside the skill: alignment by rounded cards, 11 px text,
grey at 4.5:1, tap targets) built and shipped; nothing waits for the owner.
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

