# F25: the icons the app needs (inventory, 8 Dec 2026)

Every emoji the app shows today (50 to draw), grouped into batches by how often a parent sees them. `id` is the name the drawn icon gets
(its file name and its name in code). An emoji used for two meanings gets two ids where the meanings differ (the sun is
both "woke up" and vitamin D today). The icons are in colour, like the emoji today (owner, 8 Dec: critical). Status: `todo` -> `drawn` (PNG received) -> `in app` (traced, approved, shipped).

Stored data holds no icons except the parents' choices (a medicine's icon, tummy time's icon per phone), which are kept as
the emoji itself: a drawn icon is looked up by that emoji, so the data, the server and an older phone do not change.

## Batch 1: the activities (Home buttons, History, Summary, the toast)
Drawn 9 Dec, the owner's picks in `docs/design/icons/batch1/` (512 px, transparent, cleaned of stray specks):
nursing_left the long-hair one without a bun (sheet 1, cell 1); pee, poop, sleep, bottle, formula from sheet 1; wake and
vitamin_d from sheet 3 (vitamin D: the round sun WITHOUT a "D", owner); medicine, tummy, note from sheet 2.
nursing_right: the mirror of nursing_left (owner, 9 Dec: "a mirror image is great"; the app flips the picture, no own file).
Build (owner, 9 Dec): all together, once batches 2 and 3 are drawn, with the app icon (the phones re-add the app once).
The master sheet for every later batch: `docs/design/icons/master.png` (all 58 drawn icons: batches 1 to 4 and 6, and the families for later).
| id | today | meaning (Hebrew in the app) | where | status |
|---|---|---|---|---|
| nursing_left | 🤱 | הנקה שמאל (owner, 8 Dec: its own icon; likely the mirror of the right one) | Home, History, Summary, toast | drawn |
| nursing_right | 🤱 | הנקה ימין | Home, History, Summary, toast | drawn |
| pee | 💧 | פיפי; also the diapers section | Home, History, Summary, Insights, Week | drawn |
| poop | 💩 | קקי ("פיפי + קקי" = pee and poop side by side in a pill) | Home, History, Summary | drawn |
| sleep | 🌙 | שינה / ישן כבר; also the sleep section, "בלילה", the display settings | everywhere | drawn |
| wake | ☀️ | התעורר / ער כבר; "ביום" in Insights | Home, status card, toast, Insights | drawn |
| bottle | 🍼 | בקבוק חלב שאוב; also the feeding section | Home, History, Summary, Settings | drawn |
| formula | 🍼 | בקבוק תמ״ל (owner, 8 Dec: the bottle with one small difference, not a different icon) | Home, History, Summary | drawn |
| vitamin_d | ☀️ | ויטמין D (a medicine's default icon) | Home, History, medicines | drawn |
| medicine | 💊 | תרופה (generic) | Home, History, Settings | drawn |
| tummy | 🦭 | זמן בטן (the seal: lies on its tummy and lifts its head) | Home, History, Settings | drawn |
| note | 📝 | רישום (a type this version does not know) | History | drawn |

## Batches 2 and 3 (drawn 9 Dec, shown in the app; `docs/design/icons/batch23/`, sheets in `batch23/sheets/`)
The sheets came with a semi-transparent white haze around the icons (alpha up to ~150, the icons ~250): cut after remapping
alpha 200..245 -> 0..255. Future (owner, 9 Dec, not now): gender-neutral parents in `family` and `parents` (and nursing)
if the app is offered more widely.

## Batch 2: navigation, Settings, Insights sections
| id | today | meaning | where | status |
|---|---|---|---|---|
| tab_home | 🏠 | בית | tab bar | drawn |
| tab_history | 📋 | היסטוריה; also "הדו״ח במספרים" | tab bar, visit report | drawn |
| tab_summary | 📊 | סיכום | tab bar | drawn |
| tab_settings | ⚙️ | הגדרות | tab bar | drawn |
| family | 👤 | אני והמשפחה | Settings | drawn |
| bug | 🐞 | משוב / באג | Settings, Feedback | drawn |
| advanced | 🛠️ | מתקדם | Settings | drawn |
| calendar | 📅 | כללי (Insights section); the date field | Insights, forms | drawn |
| idea | 💡 | רעיון; "חסרה לכם שאלה?" | Feedback, Insights | drawn |
| chat | 💬 | אחר (feedback kind) | Feedback | drawn |
| hide | 🙈 | לא להציג יותר | Insights | drawn |

## Batch 3: notes, toasts, the visit report
| id | today | meaning | where | status |
|---|---|---|---|---|
| parents | 👥 | כבר נרשם ע״י (the other parent) | toast | drawn |
| celebrate | 🎉 | the baby's month birthday | Home | drawn |
| siri | 🎙 | logged by Siri | Home list, History | drawn |
| sprout | 🌱 | the baby's age | Summary | drawn |
| question | ❓ | שאלות לביקור | visit report | drawn |
| trash | 🗑️ | מחיקת כל השאלות | visit report | drawn |

## Batch 4: the parents' choices (looked up by the stored emoji)
Tummy time, per phone: 🦭 is `tummy` above; `turtle` 🐢, `frog` 🐸, `caterpillar` 🐛, `bear` 🐻.
A medicine's icon, cheerful (☀️ is `vitamin_d`): `teddy` 🧸 (also the Home button when more than three medicines are
active), `strawberry` 🍓, `orange` 🍊, `blueberries` 🫐, `lemon` 🍋, `blossom` 🌸, `daisy` 🌼, `star` ⭐, `rainbow` 🌈,
`chick` 🐣, `unicorn` 🦄, `balloon` 🎈, `clover` 🍀.
A medicine's icon, standard (💊 is `medicine`): `lotion` 🧴, `spoon` 🥄, `bandage` 🩹, `thermometer` 🌡️.
All drawn 9 Dec (`docs/design/icons/batch4/`, sheets in `batch4/sheets/`; sheet 3 had the white haze again, removed),
shown on Home, the medicines window, the icon picker and the tummy settings. Each medicine choice is told apart at a glance.

## The app icon (home-screen icon, owner 8 Dec: yes)
Today a pale crescent moon with two dots on navy (`public/icon-*.png`, `apple-touch-icon.png`). The owner picks a
concept; the image chat draws it (STYLE-PROMPT section 7); we make 180, 192, 512 and the maskable 512 from it
(`npx tsx scripts/make-icons.ts`). Status: drawn (owner, 9 Dec: concept a, the sleepy moon cradling a swaddled baby, without the nightcap, after four
rounds); source `docs/design/icons/appicon/appicon-1024.png`; public/ icons made; not shipped yet.

## Ready for later (drawn 9 Dec, not in the app; `docs/design/icons/later/`, sheet in `later/sheets/`)
Gender-neutral families (owner, 9 Dec: for when the app is offered more widely), siblings of `family` 👤 and `parents` 👥
with the same baby, pose and size, so one can replace the other: `family_mm`, `family_ww`, `family_nn` (two dads, two moms,
two parents of no stated gender, with the baby), `parents_mm`, `parents_ww`, `parents_nn`. In the master sheet marked
"(later)". `scripts/icons-build.ts` builds only the `batch*` folders: moving one into the app is a new feature (a choice in
Settings), with its id added to `EMOJI_ICON` or chosen by that setting.

## Not drawn (typographic signs that follow the text's font and colour)
✓ (given / done), ✕, ✎, ↗ ↘ (trends), ← (Install), ● (tummy dots), ‹ (chevrons).

## Added by later features (an emoji stands in until the icon is drawn)
A new emoji in the app's code fails `tests/icons.test.ts` until it is drawn (in `EMOJI_ICON`, `src/app/icons.ts`) or listed
here; the screen shows it through `Emo` either way, so the drawing replaces it by itself once it is added.
| id | today | meaning | where | status |
|---|---|---|---|---|
| supplements | 💊 (the capsule stands in) | "תוספים ותרופות", the category (owner, 13 Dec: supplements, not illness; a dropper; brief in `STYLE-PROMPT.md` batch 7) | Settings row, Summary and visit report heading, install's vitamin D section (`Emo` variant `supplements`) | in app |
| carers | 👶 (`welcome`, the swaddled baby, without the file) | "מטפלים ובייביסיטר", the caregivers' heading (owner, 14 Dec: replaces "בני המשפחה" and the parents' picture; brief in `STYLE-PROMPT.md` batch 8) | Settings > אני והמשפחה (`Emo` variant `carers`) | in app |
| pump | 🫙 / 🥛 / 🫗 (keys for the drawings a, b, c; each phone picks one in Settings, default a) | "שאיבה", left / right (mirrored) / both (the two side by side) (owner, 15 Dec; brief in `STYLE-PROMPT.md` batch 9) | Home bottom row, the pumping window, recent list, History, Summary, toast, Settings icon chips | done (batch 9, `pump_a/b/c`) |
| privacy_purpose, privacy_where, privacy_who, privacy_maker, privacy_rights, privacy_medical | (prototype: 📝 ☁️ 👥 📊 🗑️ 🌡️, all reused, to be replaced) | the six cards of "פרטיות ותנאים" (owner, 20 Dec: no reused icons; brief in `STYLE-PROMPT.md` batch 10) | the privacy summary screen | drawn (batch 10, 20 Dec; privacy_medical redrawn the same day as a head mirror, owner: the stethoscope did not read at 24 px) |
| privacy | 📋 (prototype, reused) | "פרטיות ותנאים", the consent heading and Settings row (batch 10) | first-run screen, Settings | drawn (batch 10, 20 Dec) |
| bath | 🛁 (not in the code yet) | "אמבטיה" (F48, proposed 2 Jan 2027; brief in `STYLE-PROMPT.md` batch 11) | the activities window, recent list, History, Summary, toast | todo |
| story | 📖 (not in the code yet) | "סיפור" (F48, batch 11) | as bath | todo |
| activities | 🧩 (not in the code yet) | "פעילויות", the button for all of them (F48, batch 11) | Home, Settings | todo |
| walk | (not in the code yet) | "טיול" (F48): the stroller of batch 8, `batch8/sheets/sheet-1.png`, drawn and not used | as bath | drawn, to cut |

Batch 8, drawn 14 Dec (`docs/design/icons/batch8/`, sheets in `sheets/`): sheet 1 offered a stroller, a changing bag and a
grown-up's hand holding a baby's; measured in the heading at its real size (about 22 px), the hand blurred into one shape
and the bag's bottle and pacifier became dots. The owner chose the bag, redrawn simpler (sheet 2): b2, without the front
pocket, the bottle and the pacifier larger (`carers.png`, 470 px wide in the 512 cell). Kept in `batch8/alt/`: `carers_b1`
(with the pocket). Cut from the sheet here, not uploaded by the image chat (owner, 14 Dec).
Batch 7, drawn 13 Dec (`docs/design/icons/batch7/`, sheets in `sheets/`): sheet 1 (a bottle with a dropper out at an angle)
was not clear at 24 px; the owner had it redrawn compact (sheet 2: the dropper upright as the bottle's cap) and chose the
one **with a small drop** beside it (`supplements.png`, 470 px tall in the 512 cell). Kept in `batch7/alt/` (not built:
`icons-build.ts` reads only a batch folder's own PNGs): `supplements_compact_plain` (no drop), `supplements_diagonal`
(sheet 1's heart), `supplements_leaf`, `supplements_dropper`. `medicine` (the capsule) stays a parent's choice for one medicine.
Batch 6, drawn 9 Dec (`docs/design/icons/batch6/`): 👶 `welcome` (F27's welcome circle), 👋 `hello`
(the joining parent's greeting), ℹ️ `info` (Insights: "מה זה אומר?", "איך זה מחושב?", the not-medical note; missed by the
first inventory).
