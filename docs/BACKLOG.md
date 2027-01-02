# Backlog

Two tracks run side by side: **fixes** (bugs and small annoyances the owner reports from daily use; they always go first) and
**features** (one at a time, in the order the owner picks). Every item still follows the normal routine: small step, regression test,
dev, green CI, main, live version check. Sizes: S = one session, M = one or two sessions, L = several.
No names or private details here (public repository).

## Summary (12 Dec 2026, checked against the code and the live site 24 Dec; the details are in the entries below, which decide)
By how ready each item is. The owner sets the order; the proposed order is below the table.

| Ready | Item | Where it stands | Size |
|---|---|---|---|
| Live, waits for daily use | F29 another caregiver | Both stages live 13 Dec (`docs/F29_SPEC.md`): the owner tries a real caregiver and a babysitter link on the phones. | - |
| In progress, waits for the owner | F28 the family owns its sheet (way A) | Tooling on `dev`; the experiment's steps need the owner's second Google account (`PROGRESS.md`). No ship while the test server is away. | M |
| Live, waits for daily use | Sync log 7 (a second request when the first is stuck) | The owner's next sync log shows whether it helps. | - |
| Live, waits for time or use | F12 awake time; F17 "ביקור רופא"; F22 bottle without amount; F27 onboarding; F25 icons; F16 / F8 which questions get used | F12 shows from 3 months once stable (card B, "מתי צפויה עייפות?", built and approved 21 Dec; hear in use); F17: a pediatrician visit (13 Dec) was not very relevant to it, the owner refines it after the טיפת חלב visit; F27 with the next family; F25's new home-screen icon after the app is added again. | - |
| Live, waits for time | F21b keeping sources current | Built 13 Dec; the first monthly run on the 3rd; a failed run is a task. | - |
| Needs research or a decision | F11 Siri | Signed, the test on the phones on hold; F29 wants Siri for caregivers later. | - |
| Needs research or a decision | Script cache stage 1 | Not now; again when a family is added or a day goes above about 20% of the quota. | S |
| Live, waits for daily use | F33 a Home Screen widget (Claude's iPhone widgets) | Built 20 Dec as the owner's private Claude widget, read only; the owner connects it to the sheet from the iPhone. Log buttons and other families moved into F13 (owner, 22 Dec). 21 Dec: up to 2 insights marked "בווידג׳ט" in the large widget (live 21 Dec, `870244a`). | - |
| Specified, waits for the owner | I21 free-text questions (feedback #21) | Spec ready 17 Dec, a Claude Doc in the project; a parent's words become a fixed form, the phone computes the answer. The owner decides the table at its end (which model, an API account, who pays, the privacy wording); then mockups. Not AI chat, which stays declined. | L |
| Researched, waits for F28 | F35 a widget guide in Settings | Screen and texts approved by the owner 23 Dec; building waits until each family owns its sheet (F28). Entry below. | M |
| New, not started (owner, 29 Dec) | F37 tastings and solids | Research and a proposal with sketches first. Entry below, like F38 to F43. | M |
| New, not started (owner, 29 Dec) | F38 fever log | Research and a proposal first. | S to M |
| New, not started (owner, 29 Dec) | F39 reminders | A feasibility check of web push first, apart from F13. | M to L |
| New, not started (owner, 29 Dec) | F40 more than one child | Research first; it touches the sheet's structure, so better settled before the wider opening. | L |
| New, not started (owner, 29 Dec) | F41 the visit report as a PDF | A sketch of the page first; beside the text copy, which stays. | S to M |
| New, not started (owner, 29 Dec) | F42 connect with, or complement, the Tip Up app | Research first: is any connection possible, and if not, what to complement. | ? |
| New, not started (owner, 29 Dec) | F43 Android checks | Claude checks on an emulated Android browser; then a short list for a real phone. | S to M |
| New, not started (owner, 29 Dec) | F44 the tiredness range on Home | A sketch first; the calculation exists (F12 card B). Entry below, like F45 to F47. | S |
| New, not started (owner, 29 Dec) | F45 a mark on what the other parent logged since you last looked | A sketch first. | S |
| New, not started (owner, 29 Dec) | F46 one day enlarged, from Summary's timeline | A sketch in the real app first. | M |
| New, not started (owner, 29 Dec) | F47 an information page for the babysitter | A proposal first; changes "פרטיות ותנאים". | S to M |
| Proposed, waits for the owner (2 Jan 2027) | F48 more activities: a bath, a walk, a story | Asked for by users (owner). One button, three new activities, a soft goal each (owner); round 2 of the sketch and the missing icons wait for the owner. Entry below. | M |
| Needs research or a decision | F13 a real app (push, widgets, F33's log buttons) | Very low priority, not planned until the owner shows it is feasible (22 Dec); deep research before any proposal. | L |
| Needs research or a decision | Deletes on one phone (about 1 in 10 entries) | The owner checks whether they are mistaken taps; not urgent. | - |
| Upkeep | Old session branches (34 on 24 Dec) | The owner approved the cleanup (20 Dec) and deletes them by hand in GitHub (refused from a session). Keep three with content of their own: dreamy-cannon, blissful-hawking, stoic-dirac. | - |

**Built, feature flag off** (owner, 23 Dec 2026: every backlog status shows this list as a category of its own, "פיתוחים עם פיצ׳ר פלאג
כבוי", so everything open this way is in one place). The flags are in `src/app/flags.ts`: a new flag is added here in the same
commit, and an item leaves the list when its flag is on for everyone.

| Item | Flag | What turning it on waits for |
|---|---|---|
| F34 consent and "פרטיות ותנאים" | `CONSENT_ON` (off) | Built 20 Dec, live with the flag off. The owner's explicit yes in its thread, after the last changes. |

Will join once built: F35 the widget guide (a flag per family; not built, waits for F28).

In development now (27 Dec): nothing. F36, the medicines button beside an as-needed medicine, shipped 27 Dec on the owner's yes
(decisions in the features skill). F28 comes before F35.
Proposed order (13 Dec, after F21b shipped): consent at install before more families; F28 at the owner's pace; F17 refined after the טיפת חלב visit.
F37 to F47 (owner, 29 Dec) have no order yet; the owner sets it.
Declined (do not propose again): F2, F3, F5, F10, F23, an iron preset, a caregiver handoff text, AI chat, an in-app calendar, ads.
Exception (owner, 29 Dec 2026): growth, percentiles and an appointments log are open again, only inside F42 (with the Tip Up app).

## Track 1: fixes and quality of life
- Feedback list of 27 Nov 2026 **(owner)**: #4 (a wake-up marked by the other parent showed who marked falling asleep) fixed,
  the "התעורר" row in the recent list names who marked it (History unchanged); #5 every question listed in "בחירת שאלות" for
  every family, the ones its kinds of feeding do not offer off (nursing questions too for a family that gives bottles only:
  replaces the F18 rule that left them out); #3 the timeline keeps 06:00 to 06:00 rows (a night stays whole) with a midnight
  line and notes on both sections; #2 already handled (F15, F16, F17, the age line) and cleared.
- Feedback list of 7 Dec 2026 (#13 to #18) **(owner: yes to all)**: #13 the tummy-time sources' age arrows were mirrored by
  the RTL line (fixed like the day arrows); #17 in the visit report a medicine's icon goes after its name (on that screen only);
  #16 the white strip behind the iPhone clock by day (the soft look's gradient has no solid colour, which iOS reads: the
  gradient's top colour is now the solid colour; the owner confirms on the phone); #18 beside every nursing length "לפי הזמן
  בין הלחיצות, הערכה בלבד" (insight card, visit report and its copy); #14 the insights call the baby by name when one is saved
  ("התינוק" / "התינוקת" without one); #15 Summary's third part is called "ביקור רופא" (was "לביקור"; the usage counters and the
  sheet's tab keep their names).
- Visit report, tummy time **(owner, 8 Dec 2026)**: not done daily -> "ב-X מתוך Y ימים" with the usual minutes on those
  days (built 8 Dec).
- Feedback #19, the sync note **(owner, 8 Dec 2026: option A, 14 px)**: the note floats as a small pill over the top edge of the
  first card (no text covered), with a gentle motion in and out; the content starts 14 px higher (8 px under the status bar
  instead of 22; the owner confirmed 8 px on the phone, 9 Dec). The pill carries every state: "מתעדכן…"
  while checking, "עדכני לשעה HH:MM" while an app left open checks slowly (the pill shows it, then switches to "מתעדכן…" when
  a check runs), sending and no connection as today. The height gained goes to Home's buttons: the medicines / activity row
  grows so the four rows of buttons are the same height. (owner, same day) The pill may lie over Summary's tab switcher; where
  its words would cover text, that text is lowered by the minimum needed, no more (built 8 Dec).
- Stuck requests and "אין חיבור" with a working network **(owner, 9 Dec 2026; sync log 7: four requests stuck 10 to 20 s
  between answers of 1.5 s)**: (1) a `sync` with no answer after 4 s (check, opening, return) or 6 s (with entries, or the
  full list) goes out a second time, the first answer wins, at most one more, both end at the first one's limit; (2) the sync
  log says "נשלחה בקשה שנייה" and which one answered; (3) the pill says "השרת לא עונה, מנסה שוב" for a request with no answer in
  time and "אין חיבור" only when the network refused at once (built 9 Dec).
Add items here as the owner reports them (date, what was seen, screenshot/recording studied). Move done items to `CHANGELOG.md`.
- In progress **(owner, November 2026)**: (a) done: "undo edit". (b) done: "earlier" buttons in the toast. (c) done: the sleep improvements (forgotten wake-up, length, since when, overlap). (d) done: the wording ("שעת ההתעוררות לפני שעת ההירדמות").
- Slow sync and performance **(owner report)**: diagnosis and a phased plan in `docs/REFACTOR_PLAN.md` (owner: the full plan).
  Phases 0 and 1 are done; the order of the rest is in `PROGRESS.md`. Phase 5 (look and feel): screenshots to the owner first.

- Feedback from the app **(owner, November 2026)**: built (Settings > מתקדם > "🐞 משוב"). The owner pastes the list into a
  session now and then; later, if wanted: a 🐞 shortcut elsewhere, a screenshot with an item, or statuses.

Owner-only steps: all done (owner, 4 Dec 2026): the second parent's phone, a second `rotateKey` with the code reinstalled.

## Track 2: features (proposed order; the owner decides)
Owner's choice so far: F4 (done) and F8 (done: insight cards, the 7-day timeline and daily counts under "תובנות").
The owner will watch which of "סיכום" / "תובנות" gets used and which insights help, and reshape from there. Keep the app uncluttered.
Based on a scan of similar apps (Huckleberry, Baby Tracker, Nara, Baby Daybook, Glow, Baby Connect, Sprout, BabyBuddy, an Israeli
Hebrew tracker) and parents' reviews, November 2026. What parents value most: fast logging, "when was the last feed and which side",
reliable partner sync at night, and an app that is not overwhelming. Most complaints: paywalls, partner devices out of sync, lost data,
cluttered screens. BabyLog already covers the core (one tap, next side, who logged it, two-phone sync, black night mode, the sheet as an
export that cannot be lost), so the list below adds only what fits a small private two-parent app. Keep Home calm: new things go to
other screens or into the existing tiles unless the owner asks otherwise.

### Next (small, high value)
| # | Feature | Why | Size | Notes |
|---|---------|-----|------|-------|
| F1 | Double-entry guard between parents **(owner, 3 Dec 2026: go ahead; the next feature, in its own conversation: proposal and mockups first)** | Both parents logging the same feed or diaper at night is a top sync complaint elsewhere | S | When a tap repeats the same kind the other parent logged in the last few minutes, the toast says so ("כבר נרשם ע״י ... לפני 2 דק׳") with undo. No blocking dialog. Proposal and mockups sent 3 Dec (A day / night / 360 x 560, a nursing side, after deleting; B): code checked: medicines already ask before a dose (`doseWarnings`), sleep toggles by state and the server refuses a second open sleep, a tap re-sends nothing for a moment (`held`); a tap's own sync answer (about 1.3 to 2.8 s) brings the other parent's entries. Recommended: a diaper of any kind, the same nursing side (the other side is a switch), a bottle of the same kind, tummy time; the other parent only; 10 minutes; A = a row of its own "👥 כבר נרשם ע״י X לפני 2 דק׳" with "מחיקת הכפילות" in place of "היה לפני", a longer toast; checked again when the tap's sync answer arrives while the toast is up; only the later entry (start, then id) is warned, so two phones never both delete; usage names for shown / deleted. **Owner, 4 Dec**: (1) exactly the same kind only (פיפי is not קקי; the same nursing side; a bottle of the same kind; tummy time); (2) the other parent only; (3) 5 minutes; (4) A; a clearer button than "מחיקת הכפילות" asked for -> "מחיקת הרישום שלי", then "נמחק · נשאר הרישום של X" (screenshots to the owner); a deleted double counts nowhere (soft delete, as every delete); (5) check again when the tap's sync answer arrives and update the toast. **Built** (`docs/CHANGELOG.md`, 4 Dec). |
| F4 | ~~Dim red night theme~~ done (Settings, per phone) | Less light in a dark room | S | See `CHANGELOG.md`. |

### Then (medium; may change the sheet)
| # | Feature | Why | Size | Notes |
|---|---------|-----|------|-------|
| F5 | ~~Optional nursing duration~~ not wanted for now **(owner)** | Most trackers time feeds; useful for the pediatrician | M | Feed row gets an end time; one tap still logs as today. Screen stays on while timing (Wake Lock, newer iOS only). Owner decision: is duration wanted at all? |
| F6 | Bottle / expressed milk with amount (ml) | Common as soon as a bottle is introduced | M | New type, amount column in the sheet, Summary total per day. |
| F7 | ~~Medicines (more than one)~~ done | Fever and dosing come up in the first months; "when is the next dose allowed" | M | All four stages live; spec below. |
| F8 | ~~7-day trends and insights~~ done (first version) | Patterns and the last week at a glance | M | Reshape after the owner sees which parts get used. Ideas: cluster feeding in the evening, a trend note when the last 3 days differ from the week. |
| F9 | ~~Report for the pediatrician~~ part of F17 **(owner, 3 Dec 2026)** | The goal is to come prepared to the pediatrician or טיפת חלב | M | Lives on as the one-page summary before a visit in F17. |

### F7 research: several medicines (November 2026, before any design)
What others do: baby trackers mostly log medicine as a plain entry behind one "health/medicine" category (no tile per medicine);
dedicated apps (Apple Health Medications, MyTherapy, Medisafe) define each medicine once with a schedule: daily, as needed (minimum gap,
optional maximum per 24 h) or a course with an end date; doses are "given" (or "skipped" for scheduled ones); finished medicines are
archived with their history; kids' fever apps show "next dose allowed at HH:MM" and a soft "daily maximum reached" note and remind
caregivers to confirm with each other. Official numbers differ between sources (NHS / AAP / Israeli HMOs), so the app must only use
numbers the parents enter and never suggest doses.
Recommended for BabyLog (calm Home, two parents, iPhone web app):
1. One "תרופות" button replaces the vitamin D button (still 7 buttons); it opens a sheet with one big row per active medicine: name,
   status ("ניתן היום 08:10 · <who>" / "עדיין לא" / "מנה הבאה מ-14:30" / "מנה 5 מתוך 14") and one-tap "ניתן עכשיו"; the Home tile
   becomes a one-line summary ("תרופות: הכל ניתן" / "מגיע: ..."). Vitamin D becomes a daily medicine; old rows map to it.
2. One tap logs the saved dose; edit for another time or dose; undo toast as today.
3. Who gave it is always shown; the soft warning ("ניתן לפני 2:10 ע״י ..., לרשום בכל זאת?") appears only within a gap / over a maximum
   the parents set; never a block; nothing when no numbers are set.
4. Courses end by themselves (archived, history kept); manual archive.
5. Leave out: stock, drug lists, interactions, dose calculators, reminders (no local notifications in iPhone web apps; push needs a
   server; a possible later alternative is a prefilled calendar event).
Data sketch: a "Medicines" list in the sheet (id, name, dose text, schedule type and its numbers, start/end, active) and dose rows as
events (type `medicine`, which medicine, time, who, dose note, given/skipped). Open questions for the owner are in the session report.

### F7 agreed spec (owner, November 2026)
- **Where:** medicines are managed in Settings ("תרופות" opens a medicines screen). Both parents can do everything. No reminders.
- **Vitamin D** is built in and always there: it cannot be archived. The Home button reads "ויטמין D" while it is the only medicine and
  "תרופות" once others are active; the tile then shows one line: "הכל ניתן" / "חסר: <name>" / "הבאה מ-HH:MM" (warning colour while
  something is missing today).
- **Schedules:** once a day; X times a day (optional minimum gap); every X hours (gap = X); as needed (optional minimum gap, optional
  maximum per day). Clock times are not used for warnings (babies do not keep a clock). "Today" = midnight to midnight.
- **Course** (optional): X doses or X days, counted from the first dose given; missed doses do not count (a dose course simply runs
  longer). When the target is reached the row says so and offers "archive" or "extend by X doses / days". A medicine ends only when it
  is archived by hand. Archived medicines keep their history and can be restored; full delete only before any dose was logged.
- **Window** (Home button when more than vitamin D is active): one big row per active medicine with name, dose, who gave it and when,
  and course progress ("מנה 5 מתוך 14" / "יום 3 מתוך 7"); a tap logs it; the window stays open to mark several; close button and tap
  outside; undo for mistakes. Opening it refreshes from the server first.
- **Warnings** (the only case with an extra tap): too early (within the minimum gap / every-X-hours), today's doses already given
  (once a day, or X times a day reached, or the as-needed daily maximum), course already complete. Shown as a highlighted line in the
  window and as a confirmation after the tap. Applies to vitamin D too (a second dose on the same day asks first), also as the only button.
- **No medical advice:** every field starts empty; a fixed line on the medicines screen: "המינונים והמרווחים לפי הנחיית הרופא או העלון".
- **Other screens:** add-after-the-fact / edit pick a medicine (no warnings for past entries); history shows the medicine's name and
  the filter becomes "ויטמין D ותרופות"; the day summary gets a row per active medicine. Siri unchanged.
- **Changes (owner, later the same day):** vitamin D is added by default but can be archived (after a year it is not needed); a dose
  is an amount plus a unit picked from a wheel (מ״ל, מ״ג, טיפות, יחב״ל, כדור, ...); a course can also run "until a date" (e.g. vitamin
  D until the first birthday), with the same archive-or-extend choice when it ends; the medicine form keeps "חזרה להגדרות" and the
  Settings tab always returns to Settings; Settings is split into sections with icons.
- **Icons (owner):** every medicine has an icon picked from a palette of cheerful ones plus standard ones for those who prefer them
  (☀️ for vitamin D by default, 🧸 included); a new medicine gets an icon no other active medicine uses. Home button: one active
  medicine shows its own icon and name (one tap logs it); several show their icons side by side above "תרופות" (more than three: 🧸);
  none: the button leaves Home.
- **Stages** (each shipped on its own): 1 medicines list in the sheet and server + the Settings screen (Home unchanged) **done**;
  2 Home button, window and tile, without warnings **done** (with the owner's changes to vitamin D, units, icons and "until a date"); 3 warnings and confirmation **done**; 4 history, summary and add-after-the-fact **done**. F7 is complete; next changes come from use.

### Later or needs a decision
- Script cache, stage 1 **(owner, 27 Nov 2026: not now, look again later)**: the per-request properties read from the script
  cache (`REFACTOR_PLAN.md` section 8, "Proposal: the script cache"). At 2% of the shared daily quota it saves nothing that
  matters and makes nothing faster. Look again when a family is added or "עומס על השרתים (אתמול)" goes above about 20%.
- F11 Siri / Shortcuts quick logging **(owner, November 2026: wanted, for logging hands-free while nursing)**: built in English and
  Hebrew with alternative names, an asking shortcut ("יומן תינוק" / "Baby log") and "which side next"; answers in the phone's Siri
  language. Signed on the owner's Mac (58 shortcuts); waiting for the owner's test on the phones.
  Later: more phrasings as the parents find them (duplicate and rename on the phone, or add them to `builder.ts`).
- F12 Wake windows / next nap estimate: only meaningful from about two months; often criticized as inaccurate elsewhere.
  Explained to the owner 3 Dec 2026 (generic age tables vs. this baby's own usual awake time by part of the day, like the
  next-feed estimate; needs naps logged reliably). **Owner, 3 Dec: deep research first; if anything, an insight in
  "תובנות", not a toast.**
  **Research (3 Dec 2026, two `feature-researcher` agents; the key quotes re-checked by curl the same day):**
  - Evidence: no study tests wake windows; no authority publishes awake-time numbers (Cradlewise says so itself). The age
    tables (Sleep Foundation, Cleveland Clinic, consultants) disagree by 2x and cite nothing. MoH "הרגלי שינה והיגיינת שינה"
    (me.health.gov.il/parenting/raising-children/early-childhood-care/sleep/sleeping-habits/, 30 Jun 2026): tired signs
    ("סימנים כמו עיניים אדומות או שפשוף העיניים..."), no body clock "עד גיל 3 חודשים", "סדר יום קבוע (עם גמישות)". CPS
    Caring for Kids (Nov 2024): more predictable "Sometime after 3 months"; "Trust your baby's cues... A sleep diary might
    help you to recognize their regular sleeping pattern"; and "keeping your baby awake during the day will not help" while
    AAP HealthyChildren says "Keep babies awake longer during the day": the authorities disagree, the app quotes neither as
    advice. Sleep Medicine 2026 (doi 10.1016/j.sleep.2026.109276, 175,593 infants, app logs): naps 3.9 a day at 3 months to
    1.0 at 18; large stable differences between babies, "individually tailored guidance".
  - Apps: all start from an age table and adjust it with the baby's recent sleep (Huckleberry SweetSpot, Napper, Baby
    Daybook), mostly paid; the common complaint is that the forecast follows the table, not the baby (short naps,
    regressions); the common praise is a second caregiver knowing when to put the baby down. No Israeli tracker found with it
    (3 Dec; not true any more: the 28 Dec map found new Israeli-looking apps that predict the next sleep).
  - Fit: a sleep has no nap / night marker (detail is only `woke:<name>`): naps are inferred from the hour and length. Night
    wakings logged as an end and a new start make 10 to 40 minute gaps: daytime gaps only. Reuses the next-feed estimate's
    parts of the day, `spread` and the progress text; client only, no server or sheet change.
  - Proposed: card A "כמה זמן <name> ער בין שינות?" (the family's own median and middle half by part of the day, the first
    window of the morning apart; nothing on Home, no forecast); a forecast card B ("מתי כנראה יתעייף?", a range) only if
    a data check shows stable numbers; never the age tables. The owner cannot export the sheet, so the check would be a
    temporary read-only screen like F20's (counts and histograms only, removed after).
  Decisions asked (3 Dec): card A at all; from about 3 months (MoH and CPS) or from the first sleeps; which gaps count
  (daytime 07:00 to 19:00 by the wake-up, at least 15 minutes, sleeps of at least 20 minutes: to tune by the check); the
  temporary check first; card B later or never; the MoH and CPS lines under "מה זה אומר?".
  **Owner, 4 Dec 2026 (approved as recommended, plus):** shown only from 3 months, and its explanation says so, why, and
  links the sources; off by default and shown by itself only after 3 months AND once enough stable data was logged since
  then. Built as card A only (`awake` in "תובנות"): the stability gate in the card stands in for the temporary data check
  (nothing shows until the numbers are stable); card B (an estimate) not built.
  **Owner, 21 Dec 2026:** card B to be built now, without waiting for card A. Built (`tired`, "מתי צפויה
  עייפות?"; `docs/CHANGELOG.md`); the owner approved the screens and the ship the same day.
- F14 Other families **(live: one server per family, the first family since late November; the `families` skill and `families.json`. The text below is the original plan)**: full plan in
  `docs/MULTI_FAMILY_PLAN.md` (inventory of single-family assumptions, three directions, recommended direction B: one shared
  server with a sheet per family, data in the family's Drive or with the owner; stages; decisions for the owner). Waiting for the
  owner's decisions (section 8 of the plan) before anything is built.
- F13 A real app instead of a web app, with what only a real app can do **(owner, 9 Dec 2026: widened from push notifications;
  in the backlog, very low priority; needs deep research and understanding before any proposal)**: turn BabyLog from a
  home-screen web app into an installed app, and add advanced features such as notifications ("the other parent logged a
  feed", a medicine or vitamin D reminder). Today's limits it would lift are under "Not possible or not wanted" below
  (widgets, Live Activities, the Watch, haptics, local reminders). Known so far: iPhone home-screen apps can receive web push,
  but someone must send it (a small extra server with signing keys, `docs/REFACTOR_PLAN.md`). To research when it comes up:
  the ways there (a wrapper around the web app or a native app), the App Store and its developer account and review, what
  changes for updates (today every push to `main` reaches the phones), the cost, and what it means for other families.
  **Owner, 22 Dec 2026:** F33's next steps (log buttons from the widget, the widget for other families or the other parent)
  are part of F13, with notifications and the other abilities of a real app. Not planned: nothing is built until the owner
  shows it is feasible, which is far off today.

### From the owner's ideas (feedback #2, November 2026)
- **F15 Usage measurement (owner: wanted, with conditions)**: per parent (not per family); no cost to the app's speed (if there
  is any doubt, no measurement); the founder sees everyone's numbers, families included. **Option A built** (counts per parent,
  phone and day in each family's "שימוש" tab; every family's sheet is in the owner's Drive). **Option B built (owner, 27 Nov 2026)**: the owner's phone copies every
  server's usage of the last 14 days at once ("העתקת נתוני שימוש" under "משפחות נוספות"; action `usageDays`, the admin code on
  a family's server), parents as "הורה 1" / "הורה 2" and phones as numbers, never names.
- **Consent at install: research done (15 Dec); the owner agrees in general (17 Dec)**, decisions 5-7 being clarified. **(owner,
  17 Dec)** The page: a short summary screen with icons and headings first, the full text behind it as a document; every
  ship of this feature waits for the owner's explicit yes; every feature checks whether the page needs updating (`CLAUDE.md`).
  **(owner, 17 Dec) Decisions:** all the research's recommendations agreed: a box for each parent and permanent caregiver,
  a notice and "המשך" for a babysitter, usage counts as a separate optional box with a switch in Settings, one agreement
  from everyone already joined, consent again on a material change, a lawyer before a wide opening; the controller is the
  owner by name, written in the page's code (the owner's exception to the no-names rule, like `LICENSE`; the privacy guard
  needs a matching skip); deletion within 30 days; 60 days' notice before the service closes, with an export; a short
  terms part (private, free, family use; no availability promise; the code is the family's to keep; no medical advice;
  a reasonable limit of liability, not a full exemption). Draft the page with F28 way A in mind (the owner's wish), shown
  only where it is true. Icons for the summary screen: the owner can make them.
  **(owner, 17 Dec, more):** contact = "through the feedback screen, or whoever sent you the code" (no phone or e-mail in
  the code); the page goes live only after F28 way A is live: write both versions of "where / who sees / deletion" now,
  ship the one that is true; the consent step is part of the F27 onboarding flow, beside its details (baby's date of
  birth and sex); F13 out of scope; the next opening is to people the owner picks one by one (not the public): no
  "friends only" wording, "by personal invitation" instead. "What is stored" lists the parents' questions for the
  visit (F17, the sheet's visit tab), which may be about a parent's own health.
  **(owner, 20 Dec) On the proposal of 17 Dec (a Claude Doc in the project, prototype patch in its files):** the
  controller's name as proposed; keep "he does not open the sheet except to handle a fault or your request"; keep "if the
  family's data is exposed you are told promptly"; the usage box **checked by default** (not the research's unchecked
  opt-in: the owner's choice; it can be unticked at install and switched off in Settings); no "not now" in the one-time
  window for those connected; liability: **no liability at all**, the use and its results are each family's own
  responsibility (the owner knows a court may strike it); icons: new ones for every summary card and the consent heading,
  none reusing an icon the app already shows (brief: `docs/design/icons/STYLE-PROMPT.md` batch 10).
  Earlier (27 Nov, on hold for research). Proposed: an explicit "קראתי
  ומסכים/ה" to the privacy and terms page at install, required before "התחברות", with the date and page version saved in the
  family's sheet (the privacy law since Amendment 13 may treat consent taken only from use as doubtful); and a lawyer's reading
  of the page before a wider opening. "בלי התחייבות" was removed by the owner; back if the app goes commercial.
- **Move a family's sheet to its own Drive: not now (owner, 27 Nov 2026).** Little privacy gain (the server keeps the owner's
  access), untested between free accounts; look into it only when a family asks.
- **F28 Offer new families their own Google Drive as the data store (owner, 8 Dec 2026: in the backlog, needs a spec)**: when a
  new family starts, offer to have the app work against a sheet / database kept in the family's own private Google Drive
  instead of the owner's. This updates the "not now" of 27 Nov above: offered to new families, not only when one asks. Needs
  a spec and research first: how a family's Drive is reached (ownership transfer of the sheet, or Google sign-in with only
  `drive.file`: directions B and C in `docs/MULTI_FAMILY_PLAN.md`), whether the owner keeps any access, what moves for an
  existing family, the install steps, the quota (whose Google account runs the server), and what happens if the family
  revokes access. Ties in with F27 (onboarding) and the consent at install.
  **Owner, 9 Dec 2026: way A now** (hand the family's sheet's ownership to the family; the app and the phones work as today;
  the family can open, export, delete or leave; the server still runs in the owner's account, so the owner keeps edit access,
  and the privacy page says so). Way B (Google sign-in with `drive.file`, a server outside Apps Script, the owner out) only
  as the base of a move from the web app to a real app (F13). Next, in its own conversation: a spike on the test server
  (ownership transfer between two free Google accounts; does the bound script keep running and keep receiving the
  pipeline's deploys after it), then a spec with the install step and moving the existing family.
- **F29 Another caregiver (owner, 9 Dec 2026: wanted; deep research and a spec together, in a new conversation)**: mostly a
  trusted relative (a grandparent) who logs like a parent; the owner also liked letting a family give temporary access (a
  babysitter) that can be taken back. Known from the code (9 Dec): the app holds exactly two parents (`parents: [string,
  string]` in `src/shared/types.ts`, rows `parent1` / `parent2` in the server's settings, Settings, Install, usage
  "הורה 1/2"); the double-entry guard already works against anyone who is not me (`src/app/double.ts`); every phone of a
  family shares one key, so access cannot be taken back from one phone without `rotateKey` and reinstalling every phone.
  Proposed shape to research: stage 1 a third (or fourth) person with full access; stage 2 limited, revocable access (a
  key per device on the server: a security change). Siri for the new person not in stage 1.
  **Research (9 Dec 2026, four `feature-researcher` agents; key facts re-checked in the code and one store page the same day;
  nothing decided or built):**
  - Code (checked): a person is a plain name everywhere: the event row's `user` (any 1-20 characters, `core.ts` event
    validation), `woke:<name>`, the double guard (`e.user === me`), "me" on the phone. Only the settings hold exactly two:
    `parseSettings` requires `parents.length === 2`, `readSettings` / `writeSettings` rows `parent1` / `parent2`,
    `Install.tsx` and `Settings.tsx` (two inputs, "me" chips), `usageDays` labels "הורה 1/2", `sign.sh` (a regex for two names).
    No insight, question or visit report splits by person; no colour tied to a parent. `parseSettings` drops unknown keys, so
    an additive field (`others?: string[]`, rows `parent3` / `parent4`) keeps older phones and the older server working; the
    UI to add people must stay hidden until the server's settings carry the field (pages goes live before prod). Size about
    12 files, 150-220 lines plus tests. Names must be unique across everyone (the double guard and usage labels compare names).
  - Security (checked): one shared `API_KEY` for every phone (`makeCheckKey`, `handle()` in `core.ts`); the server trusts the
    `user` the phone sends; the owner's server returns `sheetUrl` to every valid key (only family servers strip it). So a
    full-access grandparent gets exactly what a parent gets, and a lost phone means `rotateKey` and every phone again.
  - Stage 2 design (proposed): a single-use invite (long random, link or QR, valid hours) exchanged once for the phone's own
    token; tokens in one script property read in the existing `getProperties()` snapshot, the master key compared first (the
    owner's path costs nothing extra); revoke works on the next request; a guest role enforced on the server (log and see a
    window; no settings, visit questions, feedback, Siri, others' edits; `sync`'s ops filtered; `user` set from the token;
    `sheetUrl` stripped). Rejected: HMAC tokens (no gain at ten guests), a second shared guest key (cannot revoke one person),
    a sheet tab for tokens (0.2-0.8 s a read). Open for later: expiry, how far back a guest sees, editing own entries, what
    a revoked phone does with its queue (today it only shows the "auth" status).
  - Other apps (vendor pages, 9 Dec): invites by link / QR / e-mail, roles from one (Huckleberry: a shared login) to five
    (Baby Connect); Tinytend's "Caregiver Mode for grandparents and nannies: six big buttons, today only, settings locked"
    (App Store, checked); Cradlewise sets an access duration in the invite; revocation and the fate of a removed person's
    entries are almost never documented; caregivers never pay. Reddit / review complaints not reached (thin evidence).
  - Needs (thin evidence): grandmothers are the main informal childcare in Israel (PMC 2025); one person gives a day's
    medicines and checks before dosing (childcare licensing guidance); grandparents drift from safe-sleep advice (studies;
    the app gives no advice). Android is about two thirds of Israel's mobile web traffic (StatCounter, all ages); the app has
    no Android code or test (checked), so a grandparent's Android phone must be tried before it is promised.
  **Owner, 9 Dec 2026 (decisions):** both stages are built one after the other in this conversation. Stage 1: permanent
  caregivers named like the parents, "מטפל/ת 1" and "מטפל/ת 2" by default (up to two), with full access, the same family
  code; temporary ones get a similar default name. Both iPhones (no Android work). No new dedicated screens (no "caregiver
  mode"): the existing screens, with parts hidden for the temporary role. A lost phone in stage 1 means `rotateKey` and
  every phone again, as today: fine. Stage 2 (temporary, limited): access lasts 24 hours; sees 48 hours back; may edit or
  delete only what it logged itself, up to 3 hours after; never what the parents or caregivers logged. Entries waiting on a
  phone whose access ended: an edge case to the owner (default proposed: refused, the phone says access ended). The rest
  of the temporary role's permissions: to be specified next.
  **Owner, 9 Dec 2026 (the temporary role, approved):** a waiting entry refused once access ended: yes (the phone says
  access ended). The babysitter opens a link in Safari, no install and no code. Invite: Settings > "בני המשפחה" >
  "הזמנת בייביסיטר"; the person creating the link (a parent or a permanent caregiver) gives the name then (default
  "בייביסיטר 1" / "בייביסיטר 2"), and every entry is logged under that name; up to two at once; the link works once; access
  ends 24 hours after the link was CREATED (opened or not); no extend button (a new link); the page shows whether it was
  opened, the time left and "ביטול גישה" (at once). Screens: Home as a parent; History the last 48 hours, editing or
  deleting only its own entries up to 3 hours after; Summary (insights, "ביקור רופא") hidden; Settings only the phone's own
  preferences (night, motion), no family settings, medicines editing, feedback or "בני המשפחה"; no Siri. Its entries stay in
  the log under its name after access ends; the double guard works against it. Next: mockups (day, night, 560), then the spec.
  **Owner, 10 Dec 2026 (mockups approved; caregivers get their own codes):** a permanent caregiver gets its own single-use
  invite CODE (not the family code), entered in the app opened from the icon like today's setup code (a link would open in
  Safari, whose storage is apart from the home-screen app's); the phone exchanges it once for its own key, so "הסרה"
  disconnects only that caregiver, at once, and the server stamps its entries with its name. An unused invite stops working
  after 24 hours. Only parents manage caregivers (invite, rename, remove); caregivers may invite and revoke babysitters.
  A caregiver can do everything a parent can, family settings included, except managing people. Siri for caregivers: wanted
  once F11 is tried and ready (later). So the per-person key mechanism comes in stage 1 (a security change: a review before
  shipping), and stage 2 adds the babysitter's limits. The owner (founder) is not a role in the app: a parent in the own
  family, and on other families' servers only the admin code (numbers and feedback, never a family's data), as today.
  Several devices: the owner does not care which device was used (beyond usage numbers); the list is by PERSON (see the
  answer of 10 Dec below).
  **Owner, 10 Dec 2026 (the caregivers list is by person):** several devices for one person are fine. "אני והמשפחה" lists
  caregivers one row per PERSON ("סבתא · מחוברת ב-2 מכשירים"). "קוד למכשיר נוסף" gives that person a new single-use code for
  one more device; "הסרה" disconnects every device of that person. Parents keep entering the family code on as many devices as
  they like, as today. Open with the owner: approve the updated "אני והמשפחה" mockup (the list by person); then the final spec
  here and building stage 1 (a key per person, caregivers). The earlier mockups stayed in a session that is gone: rebuild them
  from this entry (day, night, 560).
  **Owner, 12 Dec 2026 (one code per person):** a caregiver gets ONE invite code per person, not one per device (the
  rebuilt mockup offered "קוד למכשיר נוסף" per device; replaced). Proposed with it, waiting for the owner: the code works on
  any number of that person's devices until 24 hours after it was created; after that "קוד חדש"; the row shows how many
  devices are connected, so an unexpected one is seen. Next: the owner looks at the babysitter's screens (mockup sent 12 Dec:
  welcome, Home, History 48 hours with ✎ on its own entries up to 3 hours, Settings "הגישה שלי" and night/motion only,
  "הגישה הסתיימה") and the permissions summary sent in the conversation; then the final spec.
  **Owner, 12 Dec 2026 (second round):** the Hebrew of the screens rewritten (natural, "נפתח בדפדפן", not Safari) and checked on
  both mockup sets; the owner refines the wording before any build. A babysitter edits or deletes its own entries up to **6
  hours** after (was 3). A babysitter may send feedback (Settings shows "משוב" to it, send-only); the item is marked as from a
  babysitter ("<name> (בייביסיטר)"). A caregiver's code: valid 24 hours only; another device later needs "קוד למכשיר נוסף". The
  sheet's link is for parents only (no `sheetUrl` to caregivers or babysitters: later the parents control the sheet, its place
  and ownership). Renaming a person who already logged (parent or caregiver): the history shows the new name (today a parent's
  rename leaves old rows under the old name: checked, nothing in `gas.ts` / `core.ts` renames rows); how (a display mapping or
  rewriting rows) goes into the spec. The babysitter's welcome screen: yes. Its Home: the same as a parent's.
  **Owner, 12 Dec 2026 (third round, wording):** "בני המשפחה" opens with three lines (parents join with the family code from
  the first install; permanent caregivers with a personal code valid 24 hours; a babysitter gets temporary, limited access
  for 24 hours); the code and link windows say that "שיתוף" sends a ready message with the code or link and short
  instructions (no "send it to <the person>" wording); the babysitter's welcome: "ההורים של <baby> הזמינו אותך לתעד את השגרה
  שלו..." (his / hers from `words.ts`). **Caregivers do NOT change family settings** (the baby's details, the parents'
  names and the like: read-only for them); proposed with it, waiting for the owner: a caregiver's Settings list has no
  "האכלה", "פעילות" or "תרופות" (it still logs doses from Home).
  **Owner, 12 Dec 2026: approved** (the wording and the caregiver's shorter Settings list). The final spec: `docs/F29_SPEC.md`.
- **F30 Pumping with a side (owner, feedback #20, 14 Dec 2026): live 15 Dec (`34e2483`)**: reopens F23
  (dropped 4 Dec) and F18's "pumping: out of scope". The owner's idea: one "שאיבה" button opens a side picker like the
  medicines window, no confirm button (a side logs it with the usual toast); the side pumped moves the "הנקה הבאה" tag too, to
  keep the breasts balanced; ml later, from the edit form (a pump is marked at its start). Research (14 Dec): trackers log
  pumping as its own type with left / right / both, optional timer, ml per side or total, a stash in paid tiers; none found
  that moves the nursing side hint (BabyBuddy: start, end, amount, no side); MoH: pump at least 8 a day when apart, switch
  breast when the flow slows; no source on balancing sides. Fit: type `pump`, detail `left` / `right` / `both` (later
  `:ml`), off by default; outside `feedGroups` (never a feeding), the feed tile and the next-feed estimate; only `nextSide`
  changes (Siri `next` follows); a pump press already ends a nursing side's measured length (`sideLengths`: any entry is a
  boundary). Proposed questions to the owner: sides offered (right / left / both); "both" leaves the next side alone; a
  pump on the side just nursed (finishing it) changes nothing by itself (the rule gives the same answer); where the button
  goes on Home (560 high); the setting; the icon (a new drawing); a count in Summary; medicines without confirm is already
  so except when the parents' limits warn (the window stays open for several).
  **Owner, 15 Dec 2026 (decisions):** a new type, not tied to bottles. No timers and no ml or time targets, ever: the aim is
  to record that a pump happened and keep nursing and pumping even between the sides (engorgement, uneven supply). Window:
  right / left / both, a tap logs at once with the usual toast, no confirm ("both" kept since double pumping exists; dropped
  later if unused). **Rule (also stated in the app): the next side is the opposite of the side emptied last, by nursing or
  by a one-side pump, in the order entered; "both" changes nothing.** Pumping during nursing is two entries (the feed and
  the pump) and the order they were entered decides. Home: in the bottom row, pumping on the LEFT, medicines in the middle,
  tummy time on the right. ml: an optional field in the edit form from the start (also for the data); how to ask for it
  inside the natural flow is studied with use. A new icon (what is needed: to be specified). Summary: pumps per day, ml
  when entered. A permanent caregiver sees the button like a parent, a babysitter does not. Open: the research again
  with more sites opened by the owner (app stores, apps' and lactation sites), the ml flow, the icon brief, screenshots.
  **Owner, 15 Dec (second round):** the rule is shown in the app (a line in the pumping window and in the side-balance
  card's "מה זה אומר?"); one icon, `pump` (brief: `STYLE-PROMPT.md` batch 9): right is its mirror, "both" the two side
  by side in the window, one icon with the words elsewhere. Research round 2 (15 Dec, search summaries mostly): no app
  found that counts pumps in the next-side hint (Which Side?, FeedSide hint from nursing only); pump apps log left / right /
  both and ml by a timer's stop or an edit form, none asks for ml later; open-source Newbee added "total only" because
  per-side ml was a burden. Open question for the owner: the next side by the entries' TIME (the app's rule today; a pump
  entered late with an earlier time stays in the past) or by the order entered; recommended: time, entry order only within
  the same minute. The full research runs in a separate conversation (`docs/research/F30-pumping-research-prompt.md`).
  **Owner, 15 Dec (third round, after mockups on an iPhone-size screen):** Home bottom row, RTL: pumping on the RIGHT,
  medicines in the middle, tummy time on the LEFT (swapped from the first mockup). The window's text: „הבא" מסמן את הצד
  שהגיע תורו, כדי ששני הצדדים יתרוקנו באותה מידה. / את הכמות אפשר להוסיף אחר כך, בהקשה על השאיבה ברשימה. ml later:
  a soft "+ מ״ל" pill (4B: pump colour, no border, small) on the newest pump without an amount in the recent list (owner, 17 Dec: on every pump without one); its window
  opens EMPTY with the number pad, never a suggested number (no last amount, no average: nothing that reads as a norm). The
  amount shows grey, regular weight, after a "·" (6A). Haakaa: not now. Three drawn icons (batch 9 a, b, c); Settings lets
  each phone pick one (default a), so the pumping mother feels at ease. Defaults (Claude, owner did not object): the switch
  in Settings > האכלה, off by default, for both phones; no Siri phrase for pumping yet. A babysitter sees no pumping at all
  (owner, 15 Dec: no button, no rows; the server filters and refuses). Siri's "which side next" follows pumps too (`nextSide` is shared).
  Built: type `pump`, detail `left|right|both[:5-500]` (`src/shared/pump.ts`), sheet row `feedPump`, `PumpWindow.tsx`,
  the rule also in the side-balance card's "מה זה אומר?" when pumping is on.
- **F32 Pumping minutes, and the edit form by category (owner, feedback #22, 17-18 Dec 2026): built 18 Dec**: #22 asked to mark
  how many minutes a pump lasted. **Owner, 17-18 Dec (after screenshots of the real app):** the minutes are optional, typed
  in an EMPTY field like the ml (no number suggested, no timer, no target), in the same window as the ml ("כמה נשאב, ובכמה
  זמן?", either field alone is enough) and in the edit form; the pill on a pump without either is **"+ פרטים"** (chosen from
  six wordings shown at 393 and 360 wide: "מ״ל ודקות", "כמות וזמן" and "פרטי שאיבה" ran into the time at 360); it goes once
  either is added. **Every recent row stays one line and the same height** (owner: critical, no row "lost"): the amount and the
  minutes follow the label after "·" and give way first ("…" when there is no room; the whole entry in History and on tap).
  The amount fields look like the app's other fields (the soft name field in the window, the date and time fields in the
  form), not big outlined boxes. Summary unchanged (pumps and ml). Detail `side[:ml[:min]]`, ml empty when only minutes:
  `left:90:15`, `left::15` (minutes 1-180). **The edit form picks the kind in two steps** (owner, 17 Dec: "too many events to
  choose from"): six category tiles in Home's tones (האכלה, חיתול, שינה, שאיבה, תוספים ותרופות, זמן בטן; only those the
  family uses or the entry is), then the options of the one chosen in a segmented row, without repeating the category's
  word (שמאל / ימין / בקבוק חלב שאוב / בקבוק תמ״ל); a category with one option has no second row. Switching to a category
  with several options chooses none of them (no wrong side saved by mistake): save asks for one. Privacy page: unchanged.
- **F33 A Home Screen widget, made with Claude's iPhone widgets (owner, 15-20 Dec 2026): built 20 Dec, read only, for the
  owner only**: no change to the app, the server or the repository. The widget is a private artifact in the owner's Claude
  account (its ids are not written here), drawn by the Claude app on the iPhone; it reads the sheet through the Google Sheets
  connector of the owner's Claude account (the Apps Script server is out: it needs the key, and a widget may hold no key).
  **Owner, 20 Dec:** the app's own look, day and night; large and medium = Home's three status tiles (last feed with its side
  and the next side, awake or asleep, supplements with the star) and the latest entries under them (pages with arrows: a
  widget cannot scroll); small = the three tiles as rows, the awake/asleep one larger; the app's drawn icons are a must
  (refreshing once an hour to load them as pictures was declined). How: a widget that uses a connector may load no picture,
  so the 13 icons are traced into vector paths inside the widget's code (packed to fit its 64 KB); its times run as live
  timers with seconds (a picture per minute is too heavy with the drawings). The rules (next side, sleep state, the
  medicines tile) are copied from `domain.ts`, `medicines.ts` and `Home.tsx`; a medicine's course is not followed. Changes
  to the widget are made in the Claude app (the artifact's own change button), not in this repository. **Later, not
  decided:** log buttons through an "inbox" tab the server moves into Events under the lock (a server change: security and
  performance review); other families (each parent needs Claude, iOS 26.4 and access to the family's sheet: after F28).
- **F35 A widget guide in Settings (owner, 22-23 Dec 2026): researched, not built, waits for F28.** A category "ווידג׳ט": what is
  needed, how to make the widget, a button that copies an exact prompt, and how to update. **Owner:** the screen and its texts
  are approved; a new version is told in Settings and by a small mark in the large widget; a flag per family, off by default,
  opened gradually; the prompt downloads the code from a separate public repository that holds only the widget (not created
  yet). Found: Claude's widgets cannot be shared, each person makes their own (paid plan, iOS 26.4). The prompt downloads the
  code and checks its sha256; the phone fills in the sheet's id and the parent's number, which are never public. The download
  works from the owner's Claude chat (23 Dec). **Open:** whether the widget builder's checker lets an exact copy through (it
  objects to the refresh button's place, the cards' corners and insights only in the large size): a full trial, making and
  updating, on the owner's iPhone comes first. The widget has under 1,000 bytes free for the mark. Before other families: their
  server sends no sheet link, and "פרטיות ותנאים" needs a material change (the data passes through the parent's Claude account).
- **F31 The medicines window closes by itself (owner, 15 Dec 2026): live 21 Dec (`870244a`)**: after two once-a-day
  supplements are marked, "סיום" is one tap too many. Proposed rule: after a mark (or "לרשום בכל זאת"), the window stays
  open only while another medicine, not marked in this window, is still owed now (`medicineToday().missing`: once a day not
  given; X a day below X and not too early; every X hours and due); as-needed, too-early, done-for-today medicines never
  hold it open. On closing, the toast takes over the window's per-row lines: "היה לפני" / "בטל" for what was marked in the
  window, and "העברה לארכיון" after a course's last dose (the Home one-tap path already does both). Opened when nothing is
  owed: the first tap closes it. "סיום" stays for opening just to look.
  **Owner, 15 Dec 2026: accepted** as proposed; after several marks the toast's "בטל" and "היה לפני" act on all of them.
- **F16 Questions instead of insight cards (owner: liked)**: every insight is a question with a short answer, grouped by topic
  (feeding, sleep, diapers, general, visit); each parent picks the questions that interest them ("בחירת שאלות", "לא להציג
  יותר"), and a "הציעו שאלה" link sends a suggestion through the feedback. Mockups shown (owner liked the design).
  Owner decisions: every question is on by default (a parent turns off what is not relevant); a question without enough
  data still shows, with "עוד אין מספיק נתונים" and how much is still needed; trend labels compare only with what this family
  logged ("כמו הרגיל אצלכם", more / less, orange only when clearly unusual), with a clear note that this is not a medical
  comparison or advice; "מתי ההנקה הבאה צפויה" stays in the list; a question without enough data is off until it has
  enough, then turns on by itself; the timeline and daily counts go under the day table in "סיכום" (a dashboard). **Stage A
  built** (structure with the four existing insights). **Stage B built** (ten new questions and the labels). Next: whatever
  the parents' use and the usage counts show (which questions are hidden, which are opened), and suggested questions.
- **F17 Visit journal (owner: valuable; F9, the report for the visit, is part of it: owner, 3 Dec 2026, the goal is to come
  prepared to the pediatrician or טיפת חלב)**: visits to the clinic / pediatrician with measurements, notes and "questions for the
  next visit", plus a one-page report for the visit (F9). Research (November 2026): the Ministry of Health's own apps (טיפ UP,
  טיפת חלב) already hold appointments and reminders, the digital vaccination booklet, growth measurements and screening
  results, so BabyLog should not copy them; other trackers offer a doctor-visit log, "questions for the doctor" and a PDF
  summary for the visit (often paid). The owner's notes from one visit (structure only, never stored): most items were
  guidance to remember and tasks with a deadline, a few appointments, two things to follow in the log, and some items about
  the parent rather than the baby. Proposal sent to the owner (tasks, questions for the next visit, the next appointment,
  guidance, follow-ups linked to the questions, pasting notes and sorting each line with one tap, a summary before the visit);
  waiting for his decisions.
  **Deep research (owner, 25 Nov 2026), three tracks: parents' problems (evidence), competing apps, the Israeli system.**
  Evidence: people forget much of what clinicians say (often quoted 40-80%; recall falls as topics pile up), written notes
  help; question lists before a visit raise questions asked (not tested for well-baby visits); mothers carry most of the
  anticipating and scheduling of children's care (one study: 92% vs 51% schedule appointments); reminders raise vaccination by
  about 8 points but mostly where coverage is low; no evidence that consumer milestone tracking helps, some of anxiety, and
  parents log milestones rarely. Market: growth charts, vaccine logs, milestone checklists, age content, activities, PDF exports
  and partner sync are commoditised; thin: the loop around a visit (questions before, what was said, follow-ups after, tied to
  the daily log and seen by both parents) and a pre-visit summary built from what was already logged. Israel: the official
  Tipat Halav app (Tip UP) has booking, reminders, the vaccine booklet and growth data, only for Ministry / Jerusalem stations,
  one login, 2.5 stars (login and crashes); the national digital vaccine register exists since 2025; Tipat Halav and the
  health-fund pediatrician are two systems that do not share information (parents carry results between them); many Hebrew
  indie trackers appeared in 2026 with almost no traction. Conclusion sent to the owner: no market gap; a modest personal gap
  (the visit loop shared by both parents, bridging the two systems), to be tried by hand before anything is built.
  **Second research round (owner chose three features: questions before the visit, what happened at the last visit, a
  pre-visit report).** Evidence: a patient's short agenda before a visit is rated helpful by 97% of clinicians but was used
  before only 9% of visits (OurNotes): uptake is the risk; questions written down are often not asked (prioritise a top 3,
  raise them at the start); recall improves with categorised notes; in the one study of parent-tracked baby data shown to
  clinicians (CHI 2018), raw logs overwhelmed them, and what worked was a parent question with only the relevant data. Apps:
  Sprout has a visit planner with questions, answers and an "Answered" section and a summary on the upcoming appointment;
  Nara has questions and post-visit notes; the CDC app has a "show doctor" screen; patient AI recorders exist but the best-known
  closed its consumer app. Proposal sent: one shared "for the visit" list (like the feedback screen), a visit mode that turns
  the questions into the visit record (answers, what was said, next steps), and a report on screen built from the list, the
  last visit's next steps and a small snapshot of the log since then (no raw logs, no flags, "recorded by the parents");
  waiting for the owner's decisions.
  **Status (owner, 26 Nov 2026): low priority, parked.** The owner chose the three features (questions before a visit, the
  last visit, a pre-visit report) and the proposal is written; open decisions when it is resumed: where it lives (a fifth tab
  "ביקור" or a third part of "סיכום"), the kinds of items (שאלה / לעקוב / לספר, maybe "לאמא"), what the visit record holds
  (text and next steps, maybe weight), sharing the report as text. Then mockups before building.
  **Third research round (owner, 7 Dec 2026: a report from the log for the questions Tipat Halav and the pediatrician ask; two
  `feature-researcher` agents, key quotes re-checked by curl the same day).**
  - What the clinic asks: the MoH schedule page (me.health.gov.il/.../tipat-halav/tipat-halav-schedule/) has the nurse listen
    and guide ("תדריך בנושאי האכלה, שינה, בטיחות, התמודדות עם בכי, מתן ויטמין D"), measure weight, length and head every visit,
    the discharge letter and jaundice at the first, the doctor at 2 months (moved to 6 weeks) "ישאלו אותך שאלות לגבי המצב
    והתפקוד של התינוק מאז הלידה", vitamin D to 1 year and iron to 18 months, milestones checked by the clinic, "מה שלומך" to
    the mother; what to bring: "כדאי להגיע עם שאלות מוכנות", no log. Diapers per day and safe sleep are NOT on the MoH pages
    (an AI answer the owner saw cited GOV.IL for them): they come from AAP Bright Futures' 3-5 day form ("5 or 6 wet
    disposable diapers ... and 3 or 4 stools a day?", vitamin D drops; checked) and the Rourke Baby Record (urine output and
    stool pattern in the first 2 weeks); Maccabi has the diaper counts in Hebrew. The numeric history a log answers: feedings
    per 24 h, hours between, minutes per feeding, ml per bottle, wet and dirty diapers, vitamin D given, sleep pattern. Clinic
    side only: growth, exam, jaundice, milestones, the mother's EPDS screen.
  - Apps: pediatrician PDFs from the log are common and often free (Baby Tracker, My Baby one page, BabyTrack paid 2-week PDF,
    Sprout's visit planner for sick visits: symptoms, medicines, temperature); no review or forum post found saying a doctor
    actually read one; parents' prep is weak (US poll: 25% often write questions, 21% never; recall falls with more topics).
    No study of what clinicians want from parent logs; CHI 2018 is 5 families, abstract only: "raw logs overwhelmed
    clinicians" (round 2) is unverified.
  - Fit: answerable now from `questions.ts` medians (feeds, gaps, nursing length, bottles, diapers, poop, sleep, night) and
    medicines (vitamin D X of Y days), tummy time; small additions: free-text questions, iron as a course, a visit-day
    weight (growth tracking, F10, removed by the owner 9 Dec); out: crying, milestones, stool colour (weak case), the mother's mood. Rule for any report: counts and the
    family's own medians only; every threshold on those forms is a norm and stays out.
  - Proposal sent (7 Dec): a "for the visit" screen (not a PDF), the last 7 days' medians plus the shared questions list,
    copy as text; decisions asked: form, period, where it lives, what it holds, questions list, measurements; and a trial by
    hand at the next visit first.
  **Owner, 7 Dec 2026 (decisions):** (1) a screen in the app: the report's data can be copied as text; beside it a questions
  list both parents add to by hand, each question deleted on its own or all at once. (2) Default the last 7 days; a date
  can be chosen and the report runs from that date. (3) A third part of "סיכום" (a "ביקור" tab is overkill: used rarely).
  (4) Only the report (the data as text with a few icons, pleasant) and the parents' questions; no growth tracking (the
  Tipat Halav app has it automatically). (5) The visit record (what was said, next steps, per visit): an option to look at
  again after the owner's visits or if a family asks. (6) No measurements (no parallel tracking of the Tipat Halav app).
  (7) No stool colour or texture (against one-tap logging). (8) The owner updates the feature after the visits to the
  pediatrician and Tipat Halav.
  **Two apps' reports (asked by the owner, 7 Dec; App Store pages read with a browser User-Agent):** "Baby Tracker - Newborn
  Log" (Nighp): "Export records as a PDF" to email or print, and day / week / month charts, are listing and website claims
  only; no sample, help page or review shows what the PDF holds (the earlier lead id1561787685 is another developer's app
  with no report). "My Baby" (renamed "Lumo Baby" on the App Store, Dec 2026): its own screenshot (demo data) shows, top to
  bottom, the baby's age and birth date, "Based on entries from the last 30 days ... entries on 11 of them", a 7 / 30 / 90
  days switch, a "For the doctor" box with Copy (highest temperature, vitamin D doses, new foods, reactions), four tiles
  per day (feedings, volume, sleep, diapers; averages by appearance), a weight-gain line and a weight chart against WHO
  bands; free for one phone; a shared to-do list ("ask the doctor") exists but is not part of the report. To take: what the
  numbers rest on ("entries on N of 7 days"), a short copyable text, a few plain tiles. To avoid: growth and WHO bands,
  averages. A questions list inside the report is found in neither.
  **Mockups sent (7 Dec)**: a third part "לביקור" in Summary's switch: the age line; "הדו״ח מתאריך" (a date and a "7 ימים
  אחרונים" chip; "מ-1 עד 7 בדצמבר · יש רישום ב-7 מתוך 7 ימים"); "שאלות לביקור" (who and when under each, ✕ each, a field
  and "הוספה", "מחיקת כל השאלות"); "השבוע במספרים": a card per subject in its tone (feeding, diapers, sleep, medicines and
  activity) with "בדרך כלל X" and "בין a ל-b"; a note on what the numbers are; "העתקת הדו״ח והשאלות" and the pasted text.
  **Owner, 7 Dec (on the mockups):** (1) questions above the numbers; (2) "delete all" asks once more, and looks like a
  button, not text (proposed: an outlined danger button "🗑️ מחיקת כל השאלות", then a box "למחוק את כל 3 השאלות?" with
  "ביטול" / "מחיקה"; one question is deleted without asking); (3) keep "who · when" under each question; (4) keep
  "התעוררויות בלילה", its exact definition to be agreed (proposal sent: wake-ups between 19:00 and 07:00 that are followed by
  another sleep before 07:00, only nights with a logged sleep, median and middle half of the nights); (5) one copy button
  for the report and the questions; (6) the name "לביקור" for now.
  **Owner, 7 Dec (second round):** "delete all" lighter, smaller and on the left (a small button with a pale danger outline;
  mockup sent). Night wake-ups: as proposed (19:00 to 07:00, a wake-up counts when another sleep is logged before 07:00, the
  morning's last wake-up not; a sleep from before 19:00 counts; only nights with a logged sleep; at least 4 nights; median and
  middle half); every gap counts, and a line "מתוכן X קצרות מ-10 דק׳" shows the short ones for now (look again after the
  owner's visits). Also a row "האכלות בלילה": feedings (after the merge window, `feedGroups`) starting 19:00 to 07:00 per
  complete night, nights with a logged feed only, median and middle half.
  **Built (7 Dec):** step 1 (the questions) live in `6b96e08`; step 2 (the report) in `2575431`. Refined while building, to
  confirm with the owner: night feeds counted per night with any entry in it (a night with nothing logged is not a night with
  no feeds); bottles not given every day said as days ("ב-2 מתוך 7 ימים", seen in the screenshots); the report reaches at
  most 92 days back (the reviewer: an old date fetched and counted years); the chosen date is not remembered. **Asked by the
  owner (7 Dec): editing a question** (proposal sent: a ✎ beside ✕ opens the text in place with "שמירה" / "ביטול"; a
  `visitEdit {id, text}` action under the lock keeps who asked and when; a question deleted meanwhile says "השאלה נמחקה
  בינתיים"). Then step 3, the copy.
  **Owner, 7 Dec (third round):** editing as option A, a ✎ beside ✕ (not a tap on the text); a question that was edited shows
  "· נערכה" after who · when (without who edited). The numbers' title is "הדו״ח במספרים" for any range (the period itself is
  in the line above), replacing "השבוע במספרים" / "במספרים". **Built and live 7 Dec**: editing (`4e9e06d`), then step 3
  and the date of birth as the report's earliest day (the owner's "go on with the fix and the next step"). The copied
  text follows the mockup: "לקראת הביקור · <name> בת <age>", the range and basis, "❓ שאלות", a section per card with
  "• label: value (sub)", and a note; rows still waiting for data are not copied. F17 is complete; the owner looks again
  after the visits (short wake-ups, a visit record, the copied text).
  Owner (13 Dec): a pediatrician visit was not very relevant to the tab; the owner waits for the טיפת חלב visit to refine
  "ביקור רופא" and brings the notes then (nothing to build before).
- **F18 Bottles: expressed milk and formula (owner, 26 Nov 2026, asked by the second family)**: Settings toggles per family for
  feeding modes (breastfeeding, expressed-milk bottle, formula bottle); Home buttons follow them. Research: trackers model a
  bottle as its own entry with the milk type and an optional amount (ml), saved in one tap with the last amount, corrected in
  the undo toast; a mixed bottle is two entries; pumping is a separate optional type (the mother's supply, never a feed); a
  milk stash and discard timers are left out (inventory work, and storage rules differ between sources: medical-advice risk).
  Pitfalls seen elsewhere: a bottle changing the "next side", a breast feed plus a top-up counted as two feeds, a daily volume
  total that ignores breastfeeding, too many Home buttons. **Agreed with the owner (26 Nov 2026):**
  - Settings (per family, both phones): feeding modes הנקה / בקבוק חלב שאוב / בקבוק תמ"ל (at least one on; default: only
    breastfeeding, so nothing changes for existing families), and a default amount in ml per enabled bottle type.
  - Home: breastfeeding as today. One bottle type on: its own button. Both types with breastfeeding: one "בקבוק" button that
    opens a small window like the medicines window (type, amount prefilled from the default, "רישום"): a bottle is less rushed
    than nursing, clarity first. Both types without breastfeeding: a button per type. A dedicated type button logs in one tap
    with the default amount; its toast offers -10 / +10 ml and size chips, "היה לפני" and "בטל" (the change is for this
    bottle only). The amount is what the baby drank (ml); optional.
  - Amount in the edit / add-after-the-fact forms and in the lists ("🍼 בקבוק תמ\"ל · 90 מ״ל").
  - Logic: the next side and left / right balance come from breastfeeding only; a bottle within the merge window of a nursing
    or another bottle is the same feeding (episode); feeds, gaps, the next-feed estimate and "after a feed" use episodes.
  - Summary table: nursings as today, plus bottles (count) and total ml.
  - Questions: review all (feeds today count every feeding; sides and cluster only with breastfeeding on) and add bottle
    questions (bottles and ml today vs a usual day; bottle size over the week; share of feeds with a bottle).
  - Out of scope: pumping (the owner decides later), stash, discard timers, volume targets, a mixed bottle type, solids (later).
  **Second round (owner):** the edit form has "כמה נשאר" (leftover; the app computes what was drunk; default: all of it); every
  new bottle starts from the default of its type (never the previous bottle); the toast after a bottle (one tap or the window)
  offers -20 / -10 / +10 / +20 ml; proposed: when the last bottles of a type keep the same amount that differs from the
  default, offer to update the default; "מתוכן X עם בקבוק" only when breastfeeding and bottles are both on (sensitive: some
  mothers cannot nurse); be careful with bottle volume in "היום חריג" for combined feeding (open).
  **Third round (owner):** "נשאר" is picked on a wheel (0 = ate it all, up to the amount given = did not eat; steps of 10, or 5
  for small bottles), no vague chips; the bottle toast stays while it is used (an amount and "היה לפני" can both be set; each
  tap restarts a short time, not an excessive one); the default-update suggestion after 5 equal bottles: build it; bottle
  volume left out of "היום חריג" when breastfeeding is on; "כמה מההאכלות עם בקבוק?" only when turned on by hand.
  **Fourth round, after the mockups (owner):** the bottle is a third button in the feed row (logically one with the nursing
  buttons). With three in a row the icon stays above the label at every height, smaller on short screens (side by side broke
  "הנקה שמאל" into two lines on a small iPhone installed as an app, not only at 560); checked at widths 393 / 375 / 360.
  Bottles without breastfeeding: two buttons per type in the feed row (or one across it for a single type). "כמה נשאר" uses
  the same -10 / +10 buttons as the amount given, from 0 (default) up to the amount given; "נאכל" is computed. Summary: the
  gap between feeds is the median, "רווח רגיל בין האכלות" (done); with bottles the rows are "האכלות" (all), "הנקות",
  "בקבוקים", "מ״ל בבקבוקים"; breastfeeding only keeps today's "הנקות (האכלות)".
  Build: stage 1 settings, the event type and its amount, the buttons, the window, the toast, the edit form, the lists (done);
  stage 2 one feeding and the next side, the summary, the new questions, the default-update suggestion (done).
  Then (done): Siri's "last feed" with bottles; bottles and ml as their own bars in the week view. F18 is complete.
- Age-based "things to watch": postponed **(owner)**; it belongs with the visits (F17). The date of birth is in Settings,
  the age above Summary / "תובנות" and a line on Home on each whole month (done). Explanations that mention the first weeks
  stay as they are **(owner, 26 Nov 2026)**: nothing in "תובנות" disappears by itself because of the age; the parents hide a
  question themselves when they no longer want it.

### Next up (owner's feedback list of 29 Nov 2026; #6 and #7 were already live)
Order agreed with the owner: F19, then F20, then F21. **Owner, 30 Nov**: F21 moves before F20 (F20 was paused waiting for its
last answer, the trend chip; the owner then answered and F20 was built the same day). For F20 and F21: research first (the `feature-researcher` agent, one at a
time and each in its own conversation: owner, 29 Nov, saving tokens), one proposal each with screenshots of the real app, the owner's decisions written here, then build.
- **F19 A happier age line (feedback #8, small): built (variant C, owner, 29 Nov)**: "🌱 <name> בן / בת <age>" and under it
  "היום ה-X שלו / שלה בעולם". Was: Summary shows "גיל: X ימים/חודשים", which feels dry. The owner wants something
  warmer: an icon, a more personal text ("<the baby's name> בן/בת X ימים", wording from `words.ts`), a little larger. Next: two or
  three mockups as screenshots (day, night, 360 x 560), the owner picks, build. Keep it calm (Summary, not Home).
- **F20 Nursing length without a timer (feedback #9): built (30 Nov, card A)**: clinics ask how much a baby eats: ml for
  bottles, minutes for nursing; the app has ml but no nursing length, and the owner does NOT want a timer. Idea: in a feeding of
  several sides, the time from one side to the next (with no diaper change or other entry between) approximates how long the
  first side lasted; with enough days, a usual length per side, shown first as an insight card and later in the visit report
  (F17, parked). Before any design: check that the numbers are stable on the family's own data (an export of the feed rows,
  start and side only, analysed in the session's scratchpad and never committed; ask the owner for it), and research what
  clinics ask and how other apps estimate length. Open questions: the last side of a feeding has no "next" (its length is
  unknown); a side switched quickly by mistake; night feeds versus day.
  Research done (29 Nov, `feature-researcher`, checked against the code): clinics ask for feeds a day, wet and dirty diapers and
  weight, not minutes (CDC, 16 Apr 2026: some sessions long, some short, "That's OK"; Maccabi: at least 6 wet diapers a day after
  day 5); session length is a weak proxy for intake (PubMed abstracts, not verified) -> at most a quiet "תובנות" question, never a target or norm. Other apps: a
  timer, a manual length or edit after; none found that estimates from switching sides. Traps: `feedGroups` merges presses within
  `mergeWindowMin` (20), so the method needs its own cap (try 20 / 30 / 40) or long sides vanish; `nextSide` makes a new feeding
  start on the other side, which looks like a switch when gaps are long. Method: consecutive opposite-side `feed` presses with no
  other entry between, gap 2 to cap minutes, first side only (the last side is unknown: say "first side"), median and middle half,
  at least 20 pairs (`MIN_SIDES`) on 5+ days. The owner cannot export the sheet -> the feasibility check runs on the phone over
  the loaded days and shows only aggregates safe to paste (counts, a gap histogram 2/5/10/15/20/30/40, medians and quartiles per
  cap, day / night, first / second half of the days). Owner's decisions open: (1) is a side pressed at its start or its end (end or
  mixed = drop the idea; ask first); (2) build the hidden check (recommended); (3) last side: say "first side" only; (5) one number
  or day and night; (6) worth it at all, given feeds and diapers already answer the clinic.
  **Owner, 29 Nov**: build the check (2), one number unless the check shows a clear day / night difference (5), build the quiet
  question if the check passes (6); the owner also wants to see how many switches were over 20 minutes (they expect none: that
  would also confirm the merge window). Built (temporary, Settings > מתקדם > "בדיקת אורך הנקה"). Still open: (1) start or end of
  a side; next: the owner pastes the check's numbers, then a proposal for the question.
  **Check result (owner's phone, 29 Nov; aggregates only)**: a side is pressed at its START (owner) -> the method holds. 15 days,
  280 presses, 141 feedings (51 a single press, 90 of two or more, 30 with three or more). First side, cap 20: 79 measurements on
  14 days, median 12, middle half 10 to 15, day 12 = night 12, halves 13 / 12; switches under 5 minutes 4 of 117 -> passes every
  threshold. Caps 30 / 40: median 14 / 15, middle half up to 22, halves 16 / 12 (the long switches sit in the older days).
  Owner expected no side over 20, but 32 switches of 21 to 59 minutes had no entry between; all gaps between presses fall
  steadily to a low around 40 to 59 minutes, with no break at 20 -> those are most likely a pause and another short feeding on
  the other side, which the 20-minute window counts as a new feeding (more feedings a day, shorter gaps). Open for the owner:
  the question with cap 20 (recommended), and whether to look at the merge window (Settings has it) before or after.
  **Owner, 30 Nov**: build the question with cap 20 (decision 1); next: mockups (day, night, 360 x 560) and wording. The merge
  window question was explained again. **Owner, 30 Nov**: the merge window stays as is; F20 counts only nursing length, and a
  switch after more than 20 minutes is a pause too long for this statistic only (= cap 20), nothing else changes.
  Mockups sent (30 Nov): question "כמה זמן נמשך הצד הראשון?", card A (about 12 min, "רוב ההנקות: בין 10 ל-15", a quiet
  trend chip, the basis) or B (the same with a bar per day); the "מה זה אומר?" sheet with five method lines (only switches with
  nothing between, 2 to 20 minutes, first side only, includes the pause between sides, median / middle half / trend rule).
  Trend: a chip in the same card, last 3 days against the 4 before, only at 2 minutes or more. Waiting for the owner's pick.
  **Owner, 30 Nov**: card A; title "כמה זמן נמשכת כל הנקה?"; only the explanation says the last side of a feeding is not
  measured. Every side followed by the other side counts (right, left, right: the right and the left are measured), as the
  check already did; the mockup's "only the first side" was wrong and is corrected in the build. Trend: a separate card or
  the chip in card A (recommended: the chip) - asked.
  **Owner, 30 Nov**: the chip in card A, no separate trend card. **Built** (see `docs/CHANGELOG.md`); the check is removed.
- **F21 Tummy time / activity routine (feedback #10, large)**: follow that the baby gets enough tummy time now, and later other
  activities; the owner's aim is about 5 or 6 short sessions a day that grow longer as the baby is ready. Open: its own screen or
  part of the existing ones (Home button or tile, History, Summary), how a session is logged (one tap with a length, start and
  stop, or "done"), a daily goal and its progress, and wording that gives no medical advice (only what the parents set). Next:
  research (age-based guidance as public information, what other apps do, what parents find useful) and the owner's first
  draft spec from another chat (the owner pastes it), then a proposal with mockups.
  Owner's draft (30 Nov, inspiration only): a card "שגרת האימונים הקטנה", a target length per session (1 / 2 / 3 / 5 min), "X / 6
  דקות זמן בטן" with a ring, 5 or 6 short sessions that grow; later other activities by age and what helps the parents make it
  possible. Research done (30 Nov, `feature-researcher`, checked): AAP (healthychildren.org, updated 9/8/2026, read): start the day
  home, awake and watched, 2 to 3 times a day 3 to 5 min, grow as the baby enjoys it, "15 to 30 minutes each day by 7 weeks", good
  after a diaper change or a nap. Israeli Ministry of Health (page of 16 Jul 2025, read): on the tummy awake and watched, no
  minutes or count. WHO (30 min a day for babies not yet mobile) and NHS / Clalit / Maccabi: search summaries only. Other apps:
  a timer or a plain "did it" (Huckleberry, Pathways' widget timer, Tummy Time Table); no parents' reviews found (the problems
  below are reasoned, not measured): a timer left running, a crying baby cuts a session short, guilt from rings and streaks,
  two parents logging the same session. Code (checked): `validateEvent` refuses unknown types and every `end` but sleep's;
  **`kindOf` (labels.ts) shows any unknown type as vitamin D** on a phone that has not reloaded (label and icon only: vitamin D
  doses are counted by `e.type`, `medicines.ts`) -> before the type, a test that every `EVENT_TYPES` entry has its own kind.
  Proposal sent (30 Nov, mockups day / night 360 x 560): type `tummy`, detail = minutes (no new column, no `end`, no open state);
  Home: a quiet link "🧸 זמן בטן ●●●○○○" on the "+ הוספה בדיעבד" line (no row lost at 560) opens a sheet: today's count and
  minutes, length chips 1 / 2 / 3 / 5 / אחר (the last used one selected: the sessions grow by themselves), logged at "now" and
  fixed in the list, the parents' goal "6 פעמים ביום · שינוי" (per family, server Settings key), "מה זה זמן בטן?" (AAP and
  Ministry quotes with dates); Summary: a row "זמן בטן" (times, minutes under them); History and the recent list as any entry.
  No timer, ring, streak or red. Later: other activities (the parents' own list), "what helps" tips from the sources, a
  "תובנות" question (best time of day). Owner's decisions asked: (1) where to log: Home link + sheet (rec.) / a grid button /
  only from Summary or the add form; (2) how: length chips (rec.) / start-stop / "done" without length; (3) goal: times a day
  as dots (rec.) / minutes a day with a ring (the draft) / no goal; (4) name: "זמן בטן" (rec.) / "משחק על הבטן" / "פעילות"
  now ("אימונים" reads as pressure); (5) public information behind "מה זה?" (rec.) / none.
  **Owner, 30 Nov**: public information only from authoritative sources (ministries of health, WHO, AAP, CDC, national NHS,
  the HMOs' official pages), each with its link both in the app and in the report to the owner; the Ministry of Health's
  public health nursing publications (gov.il "public-health-nursing-publications") are a source too. The owner asked how the
  feature lives on after tummy time (activities by age that the parents make room for, and whether tracking them has value):
  follow-up research done (30 Nov, `feature-researcher`, quotes checked by curl): only tummy time has amounts (AAP 15 to 30
  min a day by 7 weeks; MoH "אפילו של דקה-שתיים בכל פעם" at the start, me.health.gov.il 0-6 weeks, 16 Jul 2025; WHO 30 min a
  day for babies not yet mobile, from a summary, not quoted in the app until read verbatim). MoH "אבני דרך בהתפתחות" pages
  (me.health.gov.il/parenting/age-menu/<range>/grow-<range>/, 0-6 weeks to 2-3 years, 2025) give activities per age with no
  counts: 6-9 months "זמן בטן הוא עדיין חשוב" (crawling, sitting), 9-12 standing and walking with support, 18-24 ball,
  playground, balance bike. AAP baby activity: "5 to 10 minute active breaks throughout the day", "a swing or bouncy seat
  doesn't count as active play". No authority suggests logging activities beyond tummy time. gov.il pages (the owner's link,
  the pamphlet index) answer 403 to automated reads. Proposed to the owner: tummy time now plus ideas by age (MoH quote and
  link for the baby's age) in "מה זה?"; store it as type `activity` with detail `tummy:<minutes>` so other activities need no
  new type later; never a milestone checklist or the 180 minutes; nothing disappears by itself with age (the parents turn it
  off). Decisions 6 (long-run scope) and 7 (ideas by age) asked.
  **Owner, 30 Nov (decisions)**: only tummy time is logged now; ideas by age in "מה זה?" (yes); no milestone checklist and no
  180 minutes (agreed); a Settings switch "מעקב אחר פעילות" turns the feature on and off (owner's idea; proposed: per family on
  the server, off by default, the history stays when off); stored as type `activity`, detail `tummy:<minutes>` (6A); sources
  in the app: Israeli MoH first, then AAP, WHO and NHS where a page exists (7A). Checked 30 Nov: WHO press release of 24 Apr
  2019 holds the exact text ("at least 30 minutes in prone position (tummy time) spread throughout the day while awake"); no
  national NHS tummy time page found (404 at every known address), so NHS is left out until one is found. Still open: where to
  log (Home link + sheet, rec.), how (length chips, rec.), goal (times a day as dots, rec.; set under the switch), the name
  ("זמן בטן", rec.), and the switch's scope and default.
  **Owner, 30 Nov (round 2)**: a quiet link on Home opening a sheet, no new button or screen; no timer: logged after the fact
  by about how many minutes, one tap (the earlier "last length pre-selected" is dropped: nothing is set in advance); the goal
  as dots of times a day; the name "זמן בטן" (icon to pick: 🦭 seal rec., 🐢, 🐸, 🐛, 🐻; 🧸 and 🐣 are medicine icons); the
  switch shared by both phones. Asked: why vitamin D is so prominent (answer: the only medicine active by default; its row and
  tile show only while a medicine is active); how a slower baby is kept from standing out (proposed: only the sources' ways to
  encourage, never their milestone lists; the MoH line "כל תינוק ותינוקת שונים זה מזה ומתפתחים בזמנם" on top; opens at the
  age band with free browsing to any band; nothing on Home or in Summary depends on the age; the app never compares the
  baby with a source). Mockups round 2 sent (30 Nov): sheet "כמה זמן היה, בערך?" with chips פחות מדקה / דקה / 2 / 3 / 5 / 10 /
  15 (MoH 1-2 at first, AAP 3-5 a session, 10-15 when sessions grow: the last two are our reasoning, not a source), one tap =
  logged now + toast with "בטל", fixed in the list; the sources sheet (age band with ‹ ›, "כמה זמן?" MoH / AAP / WHO quotes,
  links with dates, not-advice line, "המקורות נבדקו: <date>"); Settings section "פעילות": switch "זמן בטן" and the goal
  chips בלי / 3-8. Stored: type `activity`, detail `tummy:<minutes the parent tapped>`. Note: the AAP page's "9/8/2026" is a
  US date (8 Sep 2026). Open: the icon, the chip set ("פחות מדקה" in or out), showing the AAP quote with "by 7 weeks".
  **Owner, 30 Nov: "לפי ההמלצות"**: icon 🦭 by default, and each phone picks its own icon in Settings (local, from the five
  offered); the chip set as in the mockup (with "פחות מדקה"); the AAP quote in full; browsing between age bands kept.
  **Built (30 Nov, `docs/CHANGELOG.md`)**: off by default; the owner turns it on in Settings > "פעילות". Not in this version:
  the Summary week view, a "תובנות" question (best time of day; the length over the weeks), other activities, Siri.
- **F21b Keeping the sources current (owner, 30 Nov: "make sure we overcome it")**: quotes in the app are a copy as of the day
  they were read, and links can move. Proposal to research before building: a monthly job (beside the pipeline's scheduled
  jobs) fetches every source link and checks that each quoted sentence is still on its page; a failure lands in the
  `ci-status` report and becomes a task (update the quote and its date, or drop it); the sources live in one file with the
  date each was checked, shown in the app; a unit test that every source has a link, a date and an age band. gov.il refuses
  automated reads (403) -> prefer me.health.gov.il pages, and check gov.il ones by hand.
  **Research (13 Dec):** every quote and claim taken from a page: tummy-sources.ts then (15 quotes, 9 pages), the awake card's
  "מה זה אומר?" in `questions.ts` (2 MoH quotes, 2 CPS sentences translated, "יועצות שינה" in Tipat Halav; links only in
  sleep-sources.ts, whose CHECKED is not shown), and Install's vitamin D line (no link). On 13 Dec all 11 links answered 200
  and every quote was on its page word for word (Hebrew) or in its English original; the pages' dates match. The pages are
  plain HTML (no browser needed). A probe from GitHub's runners (session branch, two runs) read all 11 pages with their
  quotes: me.health.gov.il does not block them. Traps met: a quote can have markup inside it (WHO's `<b>`), so the check
  reads the page as text; a step shows at most 10 notices. There were no scheduled jobs in the pipeline.
  **Owner, 13 Dec: all recommendations.** (a) One sources file for every source and quote (the awake card's included), each
  with link, page date, age band or "general", and the English original of a translation. (b) A separate monthly workflow
  (and by hand), never in the push pipeline; its own `sources` report on `ci-status`, by date, outside the dev/main rule; a
  failed run is the alert (GitHub's e-mail), no issue. (c) Matching after normalising (niqqud, quote and dash forms, spaces,
  direction marks); a small change of wording is a warning with the page's new sentence, a missing quote or a dead link a
  failure; a blocked site its own state, a task only when blocked again the next month; a page's new date is information.
  (d) When a source changes the app stays as it is until a conversation updates the quote with the owner's yes; "נבדקו:"
  is the date a person read the page, never written by the job. (e) Scope: the awake card's quotes too; a source with a link
  for the vitamin D line at install; "נבדקו:" also in the awake card.
- **F22 A bottle without a measured amount (feedback #12, owner, 4 Dec): live 4 Dec (`5a0dd37`)**:
  with nursing beside the bottles there is no real daily amount to measure, so the owner wants "ללא מדידה" as an option and as
  the default. Proposed: per bottle kind in Settings the default is "ללא מדידה" or an amount; an unmeasured bottle is logged in
  one tap as the detail `formula` / `expressed` with no numbers (no new column; the server accepts it; a phone a version behind
  shows "בקבוק תמ״ל" with no amount); the toast, the bottle window and the edit form can still add an amount to one bottle
  ("+ כמות"), and "כמה נשאר" only for a measured one; counts of bottles and feedings take every bottle, ml totals, the ml
  questions, the bottle-size question, the week view's ml bars and the default-update suggestion take only measured ones (a mixed
  day is said, never summed as if complete); Siri says the bottle without ml. Open for the owner: per-kind setting vs per
  bottle; whether a kind already on keeps measuring (recommended: no silent change; kinds turned on from now start
  unmeasured); how a mixed day reads in Summary and in the ml questions. Then mockups (day, night, 360 x 560), then build.
  **Owner, 4 Dec: the three recommendations.** (a) Both: a default per kind in Settings ("ללא מדידה" or an amount) and each
  bottle can differ (the toast's "+ כמות", the window, the edit form). (b) No silent change: a kind already on keeps measuring;
  a kind turned on from now (whose choice was never made) starts as "ללא מדידה". (c) A mixed day reads "180 מ״ל (ועוד 2 ללא
  מדידה)"; the ml-today-vs-usual question compares only days on which every bottle was measured.
  **Owner, 4 Dec, after the screenshots:** the behaviour as shown is accepted (the window's "ללא מדידה" / "עם כמות" choice,
  "+ כמות" in the toast, the Settings switch per kind that hides the amount); the window stays for choosing the kind.
- **F23 Pumping (feedback #11): dropped (owner, 4 Dec)**: #11 asked for a pumping entry (side, length, ml); the owner then
  said it is not really a bug and the app does not need it. Not built; F18's "the owner decides later" on pumping is decided: no.
- **F24 A soft, pastel look (owner, 5 Dec): Home and the shared pieces shipped 5 Dec; History, Summary (with insights) and Settings 6 Dec (`97861fa`)**: the owner saw another parent's baby app and asked for a
  softer, friendlier look that feels like a professional app for parents. Research: App Store screenshots of eight leading
  trackers (Huckleberry, Nara, Glow, Sprout, Baby Tracker, PiyoLog, Baby Daybook, My Baby): none uses emoji (each has its own
  drawn icon set in a coloured circle); one colour per activity everywhere; colour in the icon and a light tint, text a neutral
  dark grey; warm off-white background with white cards and no outlines; several sell a dark night mode. Round 1 (borders to
  shadows, colour rings) was "clunky, web app" (owner); round 2 (pastel tint per button, the icon in a coloured circle, one white
  status card with hairlines, the recent list in a white card, a softer toast, Rubik font, line icons in the tab bar) was liked.
  **Owner, 5 Dec:** (a) keep emoji for now (medicines and tummy time let parents pick emoji), each inside the coloured circle;
  drawn icons wait for F25. (b) Every button alike: the icon above the label, inside the circle; two emoji (pee + poop, several
  medicines) make the circle a longer pill. (c) The toast and the top status card as in round 2. (d) Try the buttons at the
  bottom (one-handed reach) and the recent list above them, with a title; see whether "הוספה בדיעבד" and tummy time need room.
  (e) Mockups at iPhone 14 Pro size (393 x 852) only; the other sizes are checked but not sent. Night stays as it is.
  Open: time since the last one inside the buttons (round 2 research): F2 and F3 (3 Dec) already said no for diapers.
  Round 3 (5 Dec, sent): order status card, then the recent list in a card titled "רישומים אחרונים" with "+ הוספה בדיעבד"
  and tummy time (the seal and its dots only, no words) as small pills in its header, then the buttons at the bottom; every
  button the emoji in a coloured circle (a pill for two) above the label, at every height. Checked at 393 x 852, 390 x 844,
  430 x 932, 375 x 700, 375 x 667, 360 x 560, plain and with tummy time and two medicines: home never scrolls; at 560 the list
  shows about two rows and the medicines row is 54 px (2 short of the 56 px rule: to fix when building). Found: with the
  buttons at the bottom the toast (bottom today) covers the sleep and medicine buttons for its seconds -> mocked at the top
  (over the status card and the list; its buttons are then further from the thumb). Waiting for the owner on: the order, the
  toast at the top, and whether time-since in the buttons is dropped as F2 / F3 decided.
  **Owner, 5 Dec, after round 3:** (a) back to the old order: buttons on top, the recent list at the bottom, the toast at the
  bottom (no trouble one-handed so far). (b) No time-since in the buttons (not worth the noise). (c) "הוספה בדיעבד" and
  tummy time as pills in the list's header felt awkward: show clearer ways for them. (d) "התעורר" looked like night (still
  asleep): use day / waking colours.
  Round 4 (5 Dec, sent): the old order; "התעורר" in sunrise colours (a light yellow-to-peach tint, a golden ring and circle).
  Three ways for the two links: 1. two white buttons side by side under the grid ("+ הוספה בדיעבד" with a lilac "+" circle,
  tummy time with its seal in a teal circle and its dots), one full-width when tummy time is off; 2. tummy time as a button in
  the grid beside the medicines (its dots under the label) and "+ הוספה בדיעבד" as a full-width white button; 3. one white card
  split in two by a hairline, like the status card. Checked at the six sizes, plain and busy: home never scrolls, buttons >= 56
  px, the next tag never covers the icon; for that, at heights up to 620 px the grid's four rows are equal and the list shows
  about two rows. Option 2 changes F21's "a quiet link, never a button" (owner, 30 Nov), so it needs the owner's word.
  **Owner, 5 Dec, after round 4:** option 3 (one white card split in two; tummy time more present, as a gentle reminder: the
  other parent forgets it), option 1 as the fallback if 3 is not comfortable; the morning colours of "התעורר" are fine.
  Build order: Home with the shared look (colours, font, toast, tab bar, cards) first; History, Summary and Settings next.
  **Owner, 5 Dec, after the first build's screenshots:** option 2 after all (the earlier "3" was a mix-up), option 1 as the
  fallback: tummy time a button of the grid beside the medicines (alone in their row when there are none), its dots under
  the label; "+ הוספה בדיעבד" a white button the width of the screen. This replaces F21's "a quiet link, never a button".
  **Owner, 5 Dec, the status card:** the feed tile says "האכלה אחרונה" where the tile has room ("האכלה" on a narrow phone);
  the sleep tile has no title, its sun or moon on top, then "ער כבר" / "ישן כבר"; the medicine tile's dot is gone (unclear),
  and a dose not yet given reads "עדיין לא קיבל" / "עדיין לא קיבלה" instead of a bare "עדיין לא" (several medicines keep
  "חסר: ..." and "ועוד N", which name what is missing).
- **F25 The app's own icon set (owner, 5 Dec; the owner makes it with an image model)**: **done, live 9 Dec** (`69a72d6`).
  The owner's decisions changed the first plan: colour pictures like the emoji (not one-colour SVG), the parents' choices drawn
  too, the iOS emoji as each icon's inspiration; see `docs/CHANGELOG.md` (9 Dec) and `docs/design/icons/`. Later (owner):
  the gender-neutral families, drawn and kept in `docs/design/icons/later/` for when the app is offered more widely.
  (The F24 stage 2 rounds below stayed under this item.)
  **Stage 2, round 1 (6 Dec, sent; day only, night unchanged):** History: the filter chips in one row that scrolls sideways
  (the chosen one dark), each day's entries in a white card, every icon in a circle of its kind's colour, the time on the
  left in bold. Summary: the age line in a white card with the sprout in a green circle; the day table as four cards by
  subject (האכלה, חיתולים, שינה, תרופות ופעילות; a header with a coloured circle, "היום / אתמול" once above), the timeline
  in a white card with pee and poop in their colours, each daily count card in its kind's colour. Insights: each section in
  its colour (the header's circle, bars, chips, day-part tiles; the newest night stays the dark square). Checked at 393 x
  852 and 360 x 560.
  **Owner, 6 Dec, after round 1:** (1) the filter "ויטמין D ותרופות" becomes "תרופות ותוספים"; the chips wrap as today, no
  sideways scroll; when they do not fit one row, "הכל" on a row of its own and the kinds below it; the day arrows point the
  wrong way (bidi mirrors "›" / "‹": live today, to fix); two emoji make a longer pill, not a squeezed circle, and the
  column is as wide as that pill so the rows line up. (2) The day table as cards by subject: yes. (3) and (4): asked how to
  simplify the timeline further and what a stronger insights change would be. Round 2 (sent): the chips and pills as asked;
  timeline A (sleep and feeds only; diapers stay in the daily counts) and B (a switch: one layer at a time); insights
  "stronger": each card in its section's tint, the answer in its colour, "מה זה אומר?" a white pill.
  **Owner, 6 Dec, after round 2:** (1) History as shown; the filters are toggles, several kinds together (each one on and
  off). (2) The timeline switch, also several layers together: sleep and feeds on by default (the most value; diapers are in
  the daily counts), each of the three can be turned on or off. (3) Insights: the subtle look, with a little more of the
  section's colour (headings, chips): round 3 offers A (the heading as a soft band in its tint), B (a stripe along each
  card's edge), C (the question line in the section's colour). Waiting for the owner on (3); building (1), (2) and the
  Summary cards meanwhile. Built choices of ours: the timeline's layers are remembered on the phone; the last layer on
  cannot be turned off; "הכל" on = every kind, a kind turned on turns "הכל" off, the last kind turned off turns it back on.
  **Owner, 6 Dec, after the real-build screenshots:** insights option A (as recommended: the heading a soft band in its
  tint, the chips, bars and "מה זה אומר?" in the section's colour); ship. Shipped 6 Dec. Our wording for the fourth Summary
  card: "תרופות ופעילות" with tummy time, "תרופות ותוספים" without, "פעילות" with tummy time alone. Next: Settings.
  **Owner, 6 Dec, colours and Settings (after the mockups):** colours as recommended (A: feeding apricot, sleep a clearer
  indigo, "כללי" / other slate), and every tile on Home in a colour of its own that is clearly told apart (the mockup had two
  greens: "פיפי + קקי" and tummy time). Settings option 2: a screen of categories, each opening its own page (the owner
  expects parents to come to Settings rarely). Onboarding for new families: F27, later.
  **Owner, 7 Dec:** night has the new look too, only its colours are the night's (it kept the old look: "a bug"); every kind
  one dark circle at night; the three status tiles centred across and down; the nursing, diaper and sleep buttons one size
  (medicines and tummy time may be smaller); "הנקה הבאה" must be seen at a glance (stronger shade, thick ring, filled tag).
  **Owner, 7 Dec:** "🐞 משוב" is a Settings category of its own, above "מתקדם" ("באג, רעיון או שאלה"), opening the feedback
  screen itself, to make feedback easier and used more; the button inside "מתקדם" is gone.
  **The look before F24, to go back if the owner wants (owner, 5 Dec):** see "Going back" in `docs/design/README.md`.
- **F26 Light animations (owner, 5 Dec): to explore**: small, quick motion that makes the soft look feel alive without
  slowing a tap: a button's press (a slight shrink and the circle's colour), the toast sliding in and out, a new entry
  easing into the recent list (and one from the other phone, which glows today), the tummy dots filling, a tab's switch.
  To check first: iOS PWA smoothness on older phones, `prefers-reduced-motion` honoured, nothing delays the log itself or
  the double-tap guard, night kept calm. Then mockups (a short screen recording), the owner's choices, build.
  **Research (6 Dec):** no tracker's motion is described anywhere public (reviews complain of taps and speed; one app's
  review says slow fade-ins made it feel worse). iOS shows `:active` only when the page has a touch listener (WebKit bug
  138816 and later reports; never fixed as far as found), so today's `.big:active` shrink most likely never shows on the
  phones. `prefers-reduced-motion` follows iOS "Reduce Motion" (standalone not confirmed). Only transform and opacity
  (composited, smooth at 60 fps); no height, shadow or filter animation; View Transitions need iOS 18 and are not needed
  (`<main>` already remounts per tab). The toast's box must not move during `TOAST_SHIELD_MS` (a late tap must still land
  on it): it fades out only. Durations: press about 120 ms, toast and row about 200 to 300 ms, tab fade at most 180 ms.
  **Prototype and recording (6 Dec, sent; not committed):** `src/app/motion.css`, all inside `prefers-reduced-motion:
  no-preference`: (1) press: the button shrinks to 0.95 and its circle to 0.9, a passive `touchstart` listener so iOS
  shows it, the circle pops back after the tap (with the existing `flash`); (2) toast rises 12 px and fades in (220 ms),
  fades out in place (180 ms); (3) a new row of the recent list (own or the other phone's) slides 10 px down and fades in
  (300 ms), the other phone's keeps its glow; (4) the tummy dot that just filled pops (500 ms; each dot its own element);
  (5) a tab fades in (180 ms, opacity only). Night: the same motion, no new colour. Open for the owner: which of the five,
  tab fade or not (research: skip it, tabs are used all day), night the same or press and toast only, and whether an
  in-app switch is wanted (recommended: no, the phone's Reduce Motion is enough).
  **Owner, 6 Dec, after the recording:** (a) the press, the toast, a new row in the recent list and the tummy dot: yes;
  (b) also the windows that rise from below (medicines, tummy time, bottle, the forms) need a gentle motion like the toast;
  (c) no tab fade; (d) night the same as day; (e) a switch in Settings to turn the motion off (per phone).
- **F27 Onboarding for a new family (owner, 6 Dec): later, research first**: a short first-run flow that asks only what is
  needed to start (who I am on this phone, the baby's name, sex and date of birth, the parents' names, the feeding kinds
  (nursing / bottles), medicines such as vitamin D, tummy time on or off), instead of opening the app and having to find
  Settings. The owner expects parents to open Settings rarely if ever. Open: which steps are required and which can be
  skipped, what the other parent's phone asks (it joins an existing family), and how it meets the install screen.
  **Research (8 Dec, two researchers, checked against the code):**
  - Today: after a valid `BL1.` code, Install's step 2 "כמעט סיימנו" asks parent 1, parent 2, the baby's name and "מי אני
    במכשיר הזה?", prefilled from the server (`Install.tsx`); the second parent's phone sees the same step already filled.
    Sex, date of birth, feeding kinds and tummy time are asked nowhere at first run and the family message does not mention
    them: a new family gets breast only, tummy time off, boy wording (an unset `babySex` reads as boy) and no age line or
    vitamin D course until it finds Settings. F27 closes this gap by extending step 2, not by a new screen.
  - Vitamin D needs no question: saving the date of birth sets its default course (`withVitaminDYear` in `saveSettings`).
  - Gate: the flow lives inside Install only (shown only while the phone has no stored connection), so the owner's and the
    first family's configured phones can never see it after an update; never a gate on a phone pref (missing on every
    existing phone). "New family" = the server's settings are still defaults (baby name "התינוק", no date of birth); no
    server change. A deliberate "setup done" row would change every server (the owner's too).
  - Other apps: account-first and long (Huckleberry about 13 to 18 screens with a paywall); small newer apps fork at the
    first screen into "a new family" / "join the other parent" with an invite code. NN/g: tutorials add nothing (91% vs 94%
    task success, readers vs skippers): ask only what changes the wording or the first log; no tour.
  - Risks: `install()` in `e2e/helpers.ts` is used by nearly every spec (a required new field breaks them all); `feeding` and
    `tummy` are saved as whole objects (two phones setting up at once: last write wins); the script log line "Settings screen
    on first launch" (`gas.ts`) is stale.
  - Open for the owner: which questions and which are required; one screen or a few short steps; the sex question (no
    preselected value, or a "how do we write about the baby" wording); what the second phone sees; after the flow, Home
    empty or one quiet line.
  **Owner, 8 Dec:** a warmer, quick entry ("ברוכים הבאים", a funnel feel), not tiring for tired new parents; ONE long
  screen after the code; no questions about tummy time or medicines. Feeding: nursing on by default, expressed and formula
  bottles can be turned on with a default amount in ml, and a line that it can be changed in Settings at any time. Under it:
  vitamin D is followed by default because it is recommended in the first year, and in Settings medicines and supplements
  can be changed, removed and added. Under it: tummy time / activity can be turned on in Settings. Required: the parents'
  names, who am I, the baby's name and sex (no preselection); the date of birth is optional. Then straight to Home.
  Mockups sent (prototype on the session branch): open: the vitamin D wording ("משרד הבריאות ממליץ"; vitamin D can only
  be archived, so "להפסיק את המעקב"), a bottle turned on here is measured (Settings keeps "ללא מדידה"), the second phone
  chooses who it is with nothing preselected.
  **Owner, 8 Dec (answers):** the vitamin D wording with "משרד הבריאות ממליץ" and "להפסיק את המעקב": yes; the tone and
  titles ("ברוכים הבאים", "נעים להכיר", "מתחילים", "שלב X מתוך 2"): yes. No amount at first run: a bottle turned on there is
  "ללא מדידה", and a line under it says a default amount is set in Settings ("האכלה"). The sex hint and its error say
  "ער או ערה" (not "ישן או ישנה"). Build only after the owner approves the corrected screens.

### Competitor scan, 9 Dec 2026 (owner asked; three `feature-researcher` agents, key facts re-checked the same day)
Research only; nothing decided or built. Sources mostly store pages and aggregator blogs (thin; no Reddit or Hebrew-forum text read).
- Israel: no established Hebrew tracker found: Lia (iPhone, Apr 2026, under 1,000 downloads) and Trackeron (paid
  $5.99 a month, declares tracking and ads). Huckleberry's help centre says English only (2021 page). The MoH's own app "Tip Up"
  (gov.il/he/service/tip-up, checked 9 Dec) books טיפת חלב visits and shows the vaccination record and growth: do not duplicate.
- Iron: the MoH recommends iron for every baby from 4 months to 18 months (7.5 mg a day, 15 mg from 6 months; the 2021 guide
  on pediatrics.org.il, no newer change found 9 Dec). The app has no iron preset (any medicine can be added by hand); vitamin D
  is the only default course. **Owner, 9 Dec: not built**; each family adds iron as a medicine when its clinic recommends it.
- What paid apps sell: sleep prediction (Huckleberry SweetSpot, Napper), AI chat and AI logging by voice/photo (Huckleberry
  Berry, Feb 2026; Bubii, Robin and other newcomers), widgets / Watch / Live Activities (Baby Daybook and most), caregiver
  roles (Baby Connect, Daybook, Piyo Log), several children, exports and printable reports, hardware data (Nanit, Owlet, Hatch).
- Complaints across them: paywalls on basics, partner sync lag, data lost on a phone change. BabyLog's free two-phone sync,
  double-entry guard, own-usual insights (no norms) and Hebrew (with Siri) answer these; checked in the code: two parents only
  (`parents: [string, string]`), one baby, no export screen; a family's sheet is in the owner's Drive (F28), so "your data is
  yours" holds for the owner only.
- Candidates proposed to the owner (9 Dec), with the owner's answers the same day: iron course (declined); a caregiver handoff
  text (declined: little value with both parents on the app; do not propose again); the family's data in its own Drive (F28,
  way A); a forecast "when will the baby likely tire?" on F12's numbers (explained; it is F12's card B, not built, decide after
  card A shows); another caregiver (F29, research in a new conversation). Not recommended: AI chat, cry analysis, hardware, community, growth (F10).

**Update, 28 Dec 2026 (a second, wider map; store pages read, no app installed):** two lines above are out of date. Baby Daybook has
a Hebrew interface and about 3,000 ratings in the Israeli App Store, and about 15 apps that look Israeli exist, most from 2026 with up
to 35 ratings each. Huckleberry is now in English, Spanish and Portuguese.

### New features, added by the owner on 29 Dec 2026
Added **(owner, 29 Dec 2026)** after the competitor map; nothing is designed or decided beyond the request itself. Each one goes the
usual way: research, a proposal with sketches, the owner's decisions, then build. The notes are Claude's starting points, not decisions.
Each of F37 to F42 stores or sends something new, so its proposal says what changes in "פרטיות ותנאים".
- **F37 Tastings and solids ("טעימות ומוצקים")**: logging first foods. To research: the MoH's guidance on when and how to start, what
  to log (food, amount, a reaction), and where it goes without crowding Home.
- **F38 Fever log ("רישום חום")**: to research: the way of measuring, how it sits with medicines and the visit report, and what the
  app may say about a number (the app gives no medical advice).
- **F39 Reminders ("תזכורות")**: first a feasibility check, apart from F13: iPhone web apps on the Home Screen can get web push from
  iOS 16.4, with the parent's permission and a server that sends (webkit.org/blog/13878). Open: whether Apps Script can sign and send
  it, at what delay and quota, and which reminders are worth it. Local scheduled reminders without a server remain impossible.
- **F40 More than one child ("הגדרת יותר מילד אחד")**: siblings and twins. Today everything assumes one baby (the sheet, the server,
  the insights, Siri, the widget). To research: a sheet per child or a column, switching without a wrong-child entry, what caregivers see.
- **F41 The visit report as a PDF ("ייצוא הדו״ח לביקור רופא כ-PDF")**: beside copying it as text, which stays. Changes the 7 Dec
  decision of F17 (text only). To check: the iPhone's own print and share sheet from an installed web app, Hebrew and RTL in the file.
- **F42 Connect with, or complement, the Tip Up app ("טיפ-אפ")**: growth tables and percentiles, an appointments log. Reopens F10 and
  the declined calendar for this purpose only. Known (gov.il/he/service/tip-up, read 29 Dec): booking, reminders, the vaccination booklet
  and growth data, only for families of Ministry of Health and Jerusalem municipality stations, signing in on every entry; the page
  mentions no export, data sharing or API. So a direct connection looks unlikely (not proven); a complement is the likely direction.
- **F43 Android checks ("בדיקות לשימוש באנדרואיד ברמתך")**: checks at the level Claude can do alone: install, layout, night mode, offline
  queue, the babysitter's link, on an emulated Android browser. An emulation is not a phone: what only a real phone shows is listed for
  the owner. Today no Android code or test exists. Changes F29's "no Android work" for checking; fixes are proposed after the findings.

### Ideas taken from the prominent apps, added by the owner on 29 Dec 2026
Claude proposed these four after a second look at the other apps (babysitters, and what the big ones are known for); **(owner, 29 Dec
2026)** all four enter the backlog. Entering is not a design decision: each starts with a sketch the owner approves. Claude suggested
this order: F44, F45, F46, then F47 before the wider opening.
- **F44 The tiredness range on Home**: "מתי צפויה עייפות?" (F12 card B) also beside "ער כבר" in Home's sleep tile, only while there is an
  estimate. Our counterpart of Huckleberry's SweetSpot, from this baby's own data only, never an age table. The calculation stays as
  it is. It reopens "nothing on Home" of 4 Dec (F12), which holds until the owner approves a sketch. Home stays calm and fits at 560.
- **F45 What the other parent logged since you last looked**: a quiet mark on those rows in Home's recent list, no new screen (Pebbi and
  Tinytend have a view for it). To decide: when a row counts as seen (each phone by itself), and whether caregivers' entries count.
- **F46 One day enlarged**: a tap on a day in Summary's timeline opens it large, a lane for each kind and the times, right to left. A strip and
  not Napper's 24-hour ring: near events crowd on a ring. To decide: whether today also shows the expected ranges.
- **F47 An information page for the babysitter**: a few lines the parents write once (bedtime routine, allergies, phone numbers), shown
  inside the existing link and gone with it. Not the declined caregiver handoff text, which summed up the day. Sensitive data is stored
  and shown to one more person, so "פרטיות ותנאים" changes and the server's part gets a security review.

### Asked for by users, added by the owner on 2 Jan 2027
- **F48 More activities, a bath first ("הרחבת פעילויות, תיעוד אמבטיה")**: **(owner, 2 Jan 2027)** expand the activities function and
  let a parent log a bath, after requests from users. Only the bath was named; everything else here is Claude's proposal, not decided.
  Today: the only activity is tummy time (F21), type `activity`; `activity.ts` was built so another activity is another id, with no new
  type or column. Other apps (their own pages, read 2 Jan): Huckleberry logs bath, tummy time, outdoor and indoor play, story time,
  teeth, skin-to-skin and screen time, by a timer or a plain "did it"; Nara lists tummy time, baths and story time; Baby Daybook tummy
  time, walks and bath time as custom activities.
  Proposed: one tap logs it, no minutes, no goal, nothing said about how often; each activity is turned on alone in Settings, off by
  default. Sketch A (recommended): Home's "זמן בטן" button becomes "פעילויות" once another activity is on, and its window holds them
  above tummy time, which keeps its one tap on the minutes; a family with tummy time alone sees no change. Sketch B: a bath button of
  its own on Home; with pumping on, that row would hold four buttons.
  To decide: A or B; which activities (bath alone, or also "טיול" and "סיפור"). Settings and the History filter say "פעילות" today: one
  word for both, "פעילויות", is a change to existing texts and waits for the owner's yes.
  "פרטיות ותנאים": the list of what is stored (section 4 of `privacyDoc.ts`) names tummy time only, so a bath changes that line.
  For the build: a phone a version behind shows any `activity` as "זמן בטן" (`kindOf`), and a server a version behind refuses the new
  id; decide what a babysitter may log; a drawn icon for each new activity; Summary, the visit report, Siri's sentence and the double
  entry warning each assume `activity` means tummy time.

  **(owner, 2 Jan 2027, evening)**: one button and three new activities (sketch A, with "טיול" and "סיפור"). Tummy time must not look
  different from the others in the window: one uniform look. Each activity gets its own goal in times a day, soft like tummy time's.
  Round 2, proposed by Claude, not decided: four equal tiles (icon in the teal circle, name, "פעם אחת היום", the goal's dots); a tap
  logs, and on tummy time opens its minutes under the tiles (one tap more than today). Settings: a switch and "מטרה ליום" for each, off
  and without a goal by default. Home: the dots of all the goals together, up to 8; above that "N היום". With one activity on, the button
  carries its name and icon (tummy time alone: exactly as today; another alone: a tap logs).
  Special behaviour: **bath** is often not daily (AAP, page of 6 Jul 2025: "Three baths per week during baby's first year may be enough"),
  so its tile says when the last one was ("אתמול", "לפני 3 ימים"), and a goal by the week fits it better than by the day (asked); **walk**
  never touches sleep: a nap in the stroller is logged as sleep; **story** nothing special. The double-entry warning (5 minutes) for all;
  Summary a row for each one on; the visit report stays with tummy time only. Babysitters may log them, like tummy time today.
  Icons: the walk is batch 8's stroller (sheet 1, drawn and not used); bath, story and the activities button are missing (batch 11).

### Not possible or not wanted
- F10 growth (weight, length, head against WHO tables) **(owner, 9 Dec 2026)**: removed from the backlog; open again only inside F42
  (owner, 29 Dec 2026).
- Home-screen / lock-screen widgets, Live Activities, Apple Watch app, haptic feedback, local scheduled reminders: not available to
  iPhone web apps (a real app would open them: F13; push reminders are checked in F39). A read-only widget exists outside the app through Claude's widgets (F33).
- F3 today's counts on Home **(owner, 3 Dec 2026)**: not wanted: none of the four mockups (a line under the tiles, counts
  in the feed tile and on the diaper buttons, on the "+ הוספה בדיעבד" line, a line atop the recent list) adds more than it
  takes from Home; "כמה האכלות היום, לעומת יום רגיל?" in "תובנות" already answers "is it enough today?".
- F2 "since the last diaper / poop" **(owner, 3 Dec 2026)**: not wanted: room on Home is precious and the owner sees no value in it.
- In-app calendar (owner's decision; an appointments log is looked at in F42, owner, 29 Dec 2026), ads, accounts, anything that sends data anywhere except the owner's sheet.
