# F29 Another caregiver: the final spec (12 December 2026)

Every decision here is the owner's (`docs/BACKLOG.md` F29, 9, 10 and 12 Dec) unless marked **(proposed)**. The screens and
their wording were approved by the owner on 12 Dec (mockups of "אני והמשפחה", the caregiver's view and the babysitter's
screens; the approved Hebrew is in section 6). Built in two stages, in this order, each shipped on its own.

## 1. Who the app knows

| | Parent | Permanent caregiver | Babysitter | Admin (the owner, on other families' servers) |
|---|---|---|---|---|
| How many | 2 | up to 2 | up to 2 at once | one |
| Joins with | the family code `BL1` (as today), any number of devices | a personal code `BL2`, pasted in the app opened from the home-screen icon | a link opened in the browser, one device | the admin code `BLA` (as today) |
| Key on the device | the shared family key (as today) | its own token, tied to the person | its own token, with an end time | the admin key |
| Name on its entries | the parent chosen in "מי אני" | set by the server from the token | set by the server from the token | none |
| Log, Home | yes | yes | yes, Home as a parent's | no |
| History | all | all | the last 48 hours | no |
| Edit / delete | all | all | only its own entries, up to 6 hours after they were logged | no |
| Summary, insights, "ביקור רופא" | yes | yes | no (tab hidden) | no |
| Family settings (baby's details, parents' names, feeding, activity, medicines list, merge window) | yes | **no** (shown read-only; "האכלה", "פעילות", "תרופות" not in its Settings list) | no | no |
| Its own preferences (night, motion) | yes | yes | yes | no |
| Feedback | send and see the list | send and see the list | send only; marked "<name> (בייביסיטר)" | read and clear (as today) |
| Visit questions | yes | yes | no | no |
| Caregivers: invite, rename, remove | yes | no | no | no |
| Babysitters: invite, revoke | yes | yes | no | no |
| The sheet's link (`sheetUrl`) | yes | no | no | no |
| Siri | yes | later (after F11) | no | no |
| Cut off by | `rotateKey` and every device again (as today) | "הסרה": every device of that person at once | "ביטול הגישה" at once, or 24 hours after the link was created | as today |

**Names (owner, 13 Dec):** the parents choose freely; the same name is the same person, and old entries under it show as that
person ("סבתא" stays "סבתא", a babysitter who comes again keeps her name). Only a parent's name, now or before, is the
parent's alone (and the two parents differ). Built in stage 1 (`personName` in `src/server/core.ts`).

## 2. Codes and links

- **Caregiver code** `BL2.<server url + invite secret>` (same encoding as `BL1`). One code per person; any number of that
  person's devices may use it until **24 hours after it was created**; then "קוד למכשיר נוסף" makes a new one (the old one
  stops at once). "ביטול הקוד" withdraws an unused one. The server keeps only a SHA-256 of the secret.
- **Babysitter link** `<site>/#j=<server url + invite secret>`. Works **once**: the first device to open it gets the token;
  the same browser opening it again just continues (the token is already stored there); another device gets "הקישור כבר
  נפתח בטלפון אחר". Access ends 24 hours after the link was **created**, opened or not; no extension (a new link).
- **Sharing**: "שיתוף" opens the system share sheet with a ready message (the code or link and short instructions, 6.2);
  "העתקה" copies the same message.

## 3. Server

### 3.1 Storage
One script property `PEOPLE` (JSON, read in the existing `getProperties()` snapshot: no extra read on any request; written
under the existing lock):
```
{ v: 1, people: [ { id, name, role: 'carer' | 'sitter', created, ends?,            // ends: sitter only (created + 24 h)
                    invite?: { h, expires, single },                               // h = sha256(secret)
                    devices: [ { h, created } ] } ],                               // h = sha256(token)
  renamed: { "<old name>": "<new name>" } }
```
Script property values hold 9 KB: 4 people with a few devices each is well under 2 KB.

### 3.2 Who is asking
`handle()` resolves the key once into an actor: the family key first (`makeCheckKey`, unchanged: a parent's request costs
nothing extra), then the admin key (family servers, as today), then sha256(key) against `devices`. A sitter past `ends`
answers `access_ended`; a token not found answers `unauthorized` (a removed caregiver's phone then shows "נותק", 5.4).

### 3.3 New actions
- `join { secret, install }` (no key): checks the invite (hash, not expired, not used if single), adds a device token, answers
  `{ token, name, role, ends?, settings }`. Under the lock.
- `people` (parent, carer): the list for the card: name, role, device count, invite expiry, sitter opened / ends.
- `peopleInvite { role, name }` (carer role: parent only; sitter: parent or carer; at most 2 of each; not a parent's name): answers the
  code or link. `peopleNewCode { id }`, `peopleCancelCode { id }`, `peopleRename { id, name }` (parent only),
  `peopleRemove { id }` (carer: parent only; sitter: parent or carer).

### 3.4 Enforced on the server (not only hidden on the screen)
- **Name**: for a caregiver or babysitter, the `user` of `log`, `sync` adds, `asleep`, `awake` (and `woke:<name>`) and
  `feedback` is set from the token, whatever the phone sent. Feedback of a sitter: `"<name> (בייביסיטר)"`.
- **Caregiver**: `settings` with `set` refused (`forbidden`), except what the server itself derives (a course's start);
  `people*` for caregivers refused; `sheetUrl` stripped.
- **Babysitter**: allowed `ping`, `poll`, `list`, `sync`, `log`, `asleep`, `awake`, `update`, `delete`, `settings` (read),
  `doseCount`, `usage`, `feedback`; everything else `forbidden`. `list` and `sync`'s answer hold only events from the last 48
  hours; `update` / `delete` (and their `sync` ops) only on its own entries created less than 6 hours before; a refused op
  is answered per op, so one refusal never blocks the queue.
- **Ended or revoked**: every request answers `access_ended`; entries still waiting on the phone are not saved.

### 3.5 Renames (owner, 12 Dec: the history shows the new name)
**(proposed)** Entries keep the name they were logged with (no rewriting of sheet rows: costly, and every phone would
download them again); `renamed` maps old to new and the phone shows the current name everywhere (history, recent list, double
guard, usage labels, visit report). Applies to parents too: today a parent's rename leaves old rows under the old name
(checked: nothing renames rows). Old app versions show the old name until they update (they update at the next opening).

## 4. Phone

- `Config` gains `role` (`parent` default, `carer`, `sitter`) and `ends` (sitter); `me` is fixed for carer and sitter.
- **Install**: `BL2` in the existing code field joins as a caregiver (no "מי אני"); `#j=` in the address joins as a
  babysitter and shows the welcome screen (6.4).
- **Settings > אני והמשפחה**: the card "מטפלים ובייביסיטר" (6.1; "בני המשפחה" until 14 Dec, owner) for parents and caregivers; for a caregiver the details are
  read-only with the note, "מי אני" shows its own name only. The card shows only when the server answers `people`
  (an older server: no card, as today).
- **Babysitter**: tabs בית, היסטוריה, הגדרות; History "48 השעות האחרונות" (no "לפי יום"), ✎ on its own rows still editable;
  a tap on another's row: "אפשר לערוך רק רישומים שלך, עד 6 שעות אחרי שנרשמו"; Settings "הגישה שלי", "תצוגה והתנהגות",
  "משוב" (send only), "פרטיות ותנאים". No "הוספה למסך הבית" hints. No Siri.
- **Removed caregiver**: a screen "המכשיר נותק" with the code field to join again (wording in 6.3, **to approve**).
- **Ended babysitter**: the "הגישה הסתיימה" screen with the entries that were not saved (6.4).

## 5. Rollout, tests, review

- **Order**: Stage 1 = sections 2-4 for caregivers (people store, `join`, tokens, enforcement, the card, read-only settings,
  renames). Stage 2 = the babysitter (link, limits, its screens). Each stage: server first (pages goes live before prod; the
  card hides until the server answers `people`), API version bump, the families job deploys the family servers.
- **Old phones** keep the family key and work unchanged; nothing changes for a family that adds nobody.
- **Tests**: unit tests of the actor and every row of the table in section 1 (allowed and refused), expiry, single use,
  revoke at once, the 48-hour filter in `list` and `sync`, the 6-hour edit window, renames; `tests/gas-fake.ts` with the
  property size limit; browser tests: invite -> join on a second page -> log under its name -> remove -> the phone shows
  "נותק"; a caregiver cannot save settings; a babysitter's link, its log, an edit window, the end, a refused waiting entry;
  the three heights, day and night.
- **Review**: a security change: `change-reviewer` on the diff, plus a review of section 3 alone (key handling, hashing,
  timing of comparisons, what each role can reach) before the first ship. Quota: one hash per non-parent request.
- **Docs**: the privacy page says "שני ההורים" and must name caregivers and babysitters: new wording to the owner before
  stage 1 ships. Consent at install (on hold for the owner's legal research) is best settled before families use F29.

## 6. Approved wording (owner, 12 Dec)

### 6.1 "בני המשפחה" (parent)
- Intro, as a list: "הורים מתחברים עם קוד המשפחה שקיבלו בהתקנה הראשונה." / "אפשר להוסיף מטפלים קבועים: לכל מטפל יוצרים
  קוד אישי, שבתוקף ל-24 שעות." / "אפשר להזמין בייביסיטר לגישה זמנית ומוגבלת: הוספת רישומים במשך 24 שעות."
- "מטפלים קבועים (עד שניים)": "סבתא · 2 מכשירים מחוברים" [קוד למכשיר נוסף] [שינוי שם] [הסרה]; "סבא · עדיין אין מכשיר
  מחובר · הקוד בתוקף עד מחר ב-14:30" [קוד חדש] [ביטול הקוד].
- "בייביסיטר (עד שניים בו־זמנית)": "<שם הבייביסיטר> · הקישור נפתח · הגישה בתוקף עד מחר ב-10:15" [ביטול הגישה]; "הקישור עוד לא נפתח ·
  בתוקף עד מחר ב-19:40" [העתקת הקישור] [ביטול הגישה]; [הזמנת בייביסיטר].
- Settings list line: "אמא · <שם התינוק> · חודשיים ושבוע · 2 מטפלים · בייביסיטר". Built from `sitters` on every sync answer (no request of its
  own); **(owner, 13 Dec)** when the line is too long, "בייביסיטר" is the part cut.

### 6.2 Windows
- "הוספת מטפל קבוע": "השם (יופיע ליד כל רישום)"; "בלחיצה על 'יצירת קוד' יופיע קוד אישי לסבא. הקוד בתוקף ל-24 שעות,
  ואפשר להשתמש בו בכל המכשירים של סבא." [יצירת קוד] [ביטול].
- "הקוד של סבא מוכן": "בלחיצה על 'שיתוף' נשלחת הודעה עם הקוד והוראות קצרות להתחברות. הקוד בתוקף עד מחר ב-14:30, ואפשר
  להתחבר איתו בכל המכשירים של סבא." [שיתוף] [העתקה] [סגירה]. The message: "הוזמנת להצטרף ליומן של <שם התינוק>. כדי להתחבר:
  פותחים את הקישור, מוסיפים את האפליקציה למסך הבית, פותחים אותה מהאייקון ומדביקים את הקוד הזה: … (בתוקף עד מחר ב-14:30)".
- "להסיר את סבתא?": "שני המכשירים של סבתא יתנותקו מיד." / "הרישומים של סבתא יישארו ביומן." [הסרה] [ביטול].
- "הזמנת בייביסיטר": "השם (יופיע ליד כל רישום)"; "הקישור נפתח בדפדפן, בלי התקנה ובלי קוד, ועובד בטלפון אחד בלבד. הגישה
  בתוקף ל-24 שעות מרגע יצירת הקישור, גם אם עוד לא פתחו אותו. אפשר לבטל אותה בכל שלב." [יצירת קישור] [ביטול].
- "הקישור של <שם הבייביסיטר> מוכן": "בלחיצה על 'שיתוף' נשלחת הודעה עם הקישור והסבר קצר. הקישור נפתח בדפדפן, בלי התקנה, בטלפון אחד
  בלבד. הגישה בתוקף עד מחר ב-10:15." The message: "הוזמנת לתעד את השגרה של <שם התינוק>. הקישור נפתח בדפדפן, בלי התקנה, ובתוקף עד
  מחר ב-10:15: …".

### 6.3 The caregiver's phone
- "מי אני": its name only; "המכשיר הזה מחובר בשם סבתא. רק ההורים יכולים לשנות את השם."
- Details: "את פרטי התינוק ושמות ההורים משנים רק ההורים." (read-only).
- Its row: "2 מכשירים מחוברים, כולל המכשיר הזה"; under the list: "רק ההורים יכולים להוסיף מטפלים, לשנות את שמם או להסיר
  אותם."; both babysitter places taken: "כבר יש שני בייביסיטרים עם גישה. כדי להזמין עוד אחד, צריך קודם לבטל גישה."
- **To approve** (not mocked yet): removed: "המכשיר נותק מהיומן של <שם התינוק>. כדי להתחבר שוב, צריך לבקש מההורים קוד חדש."

### 6.4 The babysitter
- Welcome: "ברוכים הבאים ליומן של <שם התינוק>" / "ההורים של <שם התינוק> הזמינו אותך לתעד את השגרה שלו: שינה, האכלות, החלפות חיתול
  ועוד." (שלו / שלה from `words.ts`) / "כל רישום נשמר בשם <שם הבייביסיטר>, וההורים רואים אותו מיד." / "הגישה בתוקף עד מחר ב-10:15 (עוד
  23 שעות)" / "אין צורך להתקין שום דבר. כדי לחזור לכאן, פותחים שוב את אותו הקישור בטלפון הזה." [התחלה].
- History: "48 השעות האחרונות" / "מאתמול ב-08:15 ועד עכשיו. אפשר לערוך ולמחוק רישומים שלך עד 6 שעות אחרי שנרשמו."
- Settings: "הגישה שלי": "הרישומים שלך נשמרים בשם <שם הבייביסיטר>." / "הגישה בתוקף עד מחר ב-10:15 (עוד 17 שעות). ההורים יכולים
  לבטל אותה בכל שלב."; then "תצוגה והתנהגות", "משוב", "פרטיות ותנאים".
- Feedback (send only): "באג, רעיון או כל דבר אחר. נשלח ליוצר האפליקציה עם השעה, השם והגרסה."
- Ended: "הגישה הסתיימה" / "הגישה ליומן של <שם התינוק> הייתה בתוקף עד היום ב-10:15." / "רישום אחד לא נשלח בזמן ולכן לא נשמר:
  קקי ב-10:22. כדאי לספר עליו להורים." / "כדי לקבל גישה חדשה, צריך לבקש מההורים קישור חדש."
- **(owner, 13 Dec, approved)** The link opened on a second phone: "הקישור כבר נפתח בטלפון אחר. כדי לקבל גישה, צריך לבקש
  מההורים קישור חדש."; a link that ended or was revoked: "הקישור כבר לא בתוקף" / "כדי לקבל גישה, צריך לבקש מההורים קישור
  חדש."; revoked before its end: "ההורים ביטלו את הגישה ליומן של <שם התינוק>."; opening errors with "ניסיון חוזר": "אין חיבור" /
  "אין תגובה מהשרת. בדקו את החיבור לאינטרנט ונסו שוב." and "משהו השתבש" / "השרת לא קיבל את הקישור. נסו שוב בעוד רגע."
- **(owner, 13 Dec, approved)** The revoke window: "לבטל את הגישה של <שם>?" / "הגישה תסתיים מיד, גם אם הקישור כבר נפתח." /
  "הרישומים של <שם> יישארו ביומן." [ביטול הגישה] [חזרה].
- As built (reviews, 13 Dec): the same link opened again on its phone opens the app; a lost answer to opening it may be asked
  again by the same phone only (a random value of the phone's); a new link on an old babysitter's phone starts clean.
