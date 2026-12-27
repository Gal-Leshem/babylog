# BabyLog glossary: one word for each thing

The copy skill keeps this list (Kinneret Yifrah: terms stay the same everywhere, or a parent thinks they are in the wrong
place; Apple: keep a list of common terms). Words in "Not" that the script knows are in `BANNED_TERMS` (fail) or
`DOUBTFUL_TERMS` (question) in `scripts/copy-lib.ts`. A new term goes here in the task that adds it (`close-task`).
Built 21 Dec 2026 from the words the app used then; the owner's own words win.

## People and places
| Use | Not | Note |
| --- | --- | --- |
| הורה, ההורים | משתמש, משתמשת | the app has parents, carers and a babysitter, never "users" |
| מטפל קבוע | מטפל/ת | full access like a parent; the label rephrases without a slash (sweep) |
| בייביסיטר | שמרטף, בייבי סיטר | access for 48 hours |
| התינוק / התינוקת | התינוק/ת | from `src/app/words.ts` (`baby`), never written in a screen |
| מכשיר | טלפון | (owner, 21 Dec) the app may run on any device; "האייפון" only for an iPhone setting. Rule `term` fails on "טלפון" |
| יומן | | "היומן המשותף" (check usage against "האפליקציה" in the sweep) |
| גיליון | | the Google Sheet |

## Things a parent records
| Use | Not | Note |
| --- | --- | --- |
| רישום | אירוע, פעולה | one row of the log; an unknown type shows as "רישום" |
| הנקה ימין / הנקה שמאל | האכלה מימין | `KIND_LABEL` in `src/app/labels.ts` |
| האכלה | | feeding in general (breast and bottle) |
| פיפי, קקי, פיפי + קקי | חיתול (in the add form) | `KIND_LABEL` only |
| בקבוק חלב שאוב, בקבוק תמ״ל | | |
| שאיבה | | F30 |
| זמן בטן | | |
| תרופה, מנה | | one dose is "מנה"; "המנות הקבועות" (owner, 27 Dec) covers supplements and medicines alike |
| תובנה, תובנות | | Summary's cards; "שאלה" for a question card |
| ווידג׳ט | וידג׳ט, וידג'ט, יישומון | double vav at the start, Hebrew geresh |

## Actions and states
| Use | Not | Note |
| --- | --- | --- |
| סנכרון (noun), "מסנכרן..." (status) | סינכרון, "סנכרן" (masculine imperative) | |
| שמירה, ביטול, סגירה, מחיקה, עריכה, הוספה | שמור, בטל, סגור (imperative) | buttons are verbal nouns |
| אפשר ל..., כדי ל... | יש ל... (prefer), נא, אנא | owner wording stays |
| אפשר לנסות שוב, ואם השגיאה חוזרת, ... | נסו שוב, ואם זה חוזר | (owner, stage 2, 21 Dec) no plural imperative left in errors |
| קוד | מפתח | what a parent pastes or gets; cut off: "המכשיר הזה כבר לא מחובר ליומן" |

## Writing marks
- (owner, 21 Dec) Geresh ׳ and gershayim ״: דק׳, מ״ל, תמ״ל, ג׳. Quotation marks are ״ too: ב״בחירת שאלות״, תחת ״האכלה״.
- Hyphen `-` (ב-7, ל-48 שעות, יום-יום, ב-Drive); a pause ` — ` with spaces; an ellipsis `…`; a list separator ` · `.
- Units: "45 דק׳", "2:50 שעות", "120 מ״ל"; a time of day "בסביבות השעה HH:MM".
- Ranges in words: "בין 2 ל-4", never "2-4".
- (owner, 21 Dec) "הכל" stays as written (not the Academy's "הכול"); the install screen's "הכול" is left as it is.
- Latin inside Hebrew isolated (`\u2068...\u2069` in strings, `<bdi>` in markup).
