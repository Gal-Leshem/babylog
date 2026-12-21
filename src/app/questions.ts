import type { Insights, Progress } from '../shared/insights';
import type { MoreAnswers } from '../shared/questions-data';
import type { UsageQuestion } from '../shared/usage';
import { type Feeding, bottleKindsOn } from '../shared/bottle';
import type { BabyWords } from './words';
import { AWAKE, AWAKE_SOURCES } from './sources';
import type { Source } from './sources';
import { AWAKE_DAY_FROM, AWAKE_DAY_TO, AWAKE_FROM_MONTHS, AWAKE_MAX_GAP, AWAKE_MAX_SPREAD, AWAKE_MIN_GAP, AWAKE_MIN_SLEEP, MIN_AWAKE_GAPS, MIN_DAYS } from '../shared/questions-data';

/** Everything the questions are answered from. */
export interface AllData {
  ins: Insights;
  more: MoreAnswers;
}

/**
 * (owner, F16) "תובנות" as questions: each insight is a question with a short answer, grouped by topic. Every question is
 * automatic by default: shown once it has enough data (owner: a question without data stays off until it has some). A parent
 * may turn any question on or off by hand (per phone, `prefs.questions`); one turned on without enough data shows how much is
 * still missing. The words here are neutral (no "ישן" / "ישנה"): anything about the baby comes from words.ts.
 */
export type QuestionId = 'feedsToday' | 'gaps' | 'nextFeed' | 'sides' | 'cluster' | 'night' | 'nightTrend' | 'sleepDay' | 'nightStart' | 'lastPoop' | 'diapersToday' | 'poop' | 'unusual' | 'bottlesToday' | 'bottleSize' | 'bottleShare' | 'nursingLength' | 'awake' | 'tired';
export type Category = 'feed' | 'sleep' | 'diaper' | 'general';
// the usage measurement knows every question by the same id (a question missing there does not compile)
const sameIds: [QuestionId] extends [UsageQuestion] ? ([UsageQuestion] extends [QuestionId] ? true : never) : never = true;
void sameIds;

export const CATEGORIES: { id: Category; icon: string; title: string }[] = [
  { id: 'feed', icon: '🍼', title: 'האכלה' },
  { id: 'sleep', icon: '🌙', title: 'שינה' },
  { id: 'diaper', icon: '💧', title: 'חיתולים' },
  { id: 'general', icon: '📅', title: 'כללי' },
];
/** (owner, F24 stage 2) each section's colour family by day (its heading band, chips and "מה זה אומר?") */
export const CAT_TONE: Record<Category, 'feed' | 'sleep' | 'wet' | 'other'> = { feed: 'feed', sleep: 'sleep', diaper: 'wet', general: 'other' };

export interface Question {
  id: QuestionId;
  cat: Category;
  q: string;
  /** one line under the question in "בחירת שאלות" */
  desc: string;
  /** how much data it has and needs */
  prog: (a: AllData) => Progress;
  /** what is still missing, e.g. "התשובה תופיע אחרי 20 רווחים בין האכלות" */
  wait: (p: Progress) => string;
  /** "איך זה מחושב?" */
  how: (mergeWindowMin: number) => string[];
  /** (owner) the common name of the pattern, shown under the question (Latin, isolated) */
  term?: string;
  /** (owner) what it is and why it is worth knowing, shown before the method (every card has its own "מה זה אומר?"); descriptive only: no norms, numbers from elsewhere or instructions */
  about?: (w: BabyWords, f: Feeding) => { title: string; text: string }[];
  /** (F18) only for families with these kinds of feeding (missing: every family) */
  for?: (f: Feeding) => boolean;
  /** (F18) the question's words when the family uses bottles */
  qBottles?: string;
  /** (owner, F18) never shown by itself: only when a parent turns it on */
  manualOnly?: boolean;
  /** (owner, feedback #5) false when this family's kinds of feeding do not offer it (`allQuestions`): listed, off until turned on */
  fits?: boolean;
  /**
   * (owner, F12) a reason beyond the count why there is no answer yet (the baby's age, numbers not yet stable): while it gives
   * one, the question is not ready, and a card turned on by hand shows the reason
   */
  gate?: (a: AllData) => string | null;
  /** (owner, F12) in "בחירת שאלות" while it waits, instead of "תופיע לבד כשיהיו מספיק נתונים" */
  waitShort?: string;
  /** (owner, F12) public sources with their links, at the end of "מה זה אומר?" */
  sources?: Source[];
}

const soFar = (p: Progress) => `עד עכשיו ${p.have}.`;

const FIRST: Question[] = [
  {
    id: 'gaps',
    cat: 'feed',
    q: 'כל כמה שעות מאכילים?',
    desc: 'הרווח הרגיל בין האכלות, ביום ובלילה',
    prog: (a) => a.ins.progress.feedGaps,
    wait: (p) => `התשובה תופיע אחרי ${p.need} רווחים בין האכלות ב-7 הימים האחרונים. ${soFar(p)}`,
    how: (merge) => [
      `לכל שתי האכלות רצופות ב-7 הימים המלאים האחרונים נמדד הזמן מתחילת האחת לתחילת הבאה. הנקות בהפרש של עד ${merge} דקות הן האכלה אחת, ורווח של יותר מ-6 שעות לא נספר (כנראה האכלה שלא נרשמה).`,
      'המספר הגדול הוא האמצע: חצי מהרווחים קצרים ממנו וחצי ארוכים. ״רוב הרווחים״ הוא החצי האמצעי. לילה: מ-19:00 עד 07:00.',
    ],
    about: () => [
      { title: 'מה זה', text: 'הזמן הרגיל אצלכם מתחילת האכלה אחת לתחילת הבאה: ביום ובלילה, ובפירוט לפי שישה חלקים של היום (כל אחד 4 שעות). ״רוב הרווחים״ הוא הטווח שבו נמצא החצי האמצעי שלהם.' },
      { title: 'למה כדאי לדעת', text: 'הקצב עוזר לתכנן את היום סביבו: מקלחת, יציאה מהבית, אוכל ושינה של ההורים. אצל תינוקות רבים הרווחים מתארכים בהדרגה בשבועות ובחודשים הראשונים, וכאן רואים איך זה נראה אצלכם.' },
    ],
  },
  {
    id: 'night',
    cat: 'sleep',
    q: 'מה הרצף הארוך בלילה?',
    desc: 'השינה הרציפה הארוכה בכל לילה, ומתי היא מתחילה',
    prog: (a) => a.ins.progress.nightSleep,
    wait: (p) => `התשובה תופיע אחרי ${p.need} לילות עם שינה רשומה. ${soFar(p)}`,
    how: () => [
      'בכל לילה (19:00 עד 07:00) נלקחת השינה הרציפה הארוכה ביותר שהתחילה בו. רק שינות שהסתיימו, ורק לילות שהסתיימו, עד 7 לילות.',
      'המספר הגדול הוא האמצע של הלילות האלה. ״רצף ארוך״ הוא 3 שעות ומעלה.',
      'שינה שלא נרשמה, או התעוררות שנשכחה, משנות את התשובה.',
    ],
    about: () => [
      { title: 'מה זה', text: 'השינה הרציפה הארוכה ביותר בכל לילה, מתי היא מתחילה בדרך כלל, וכמה רצפים של 3 שעות ומעלה יש בדרך כלל בלילה.' },
      { title: 'למה כדאי לדעת', text: 'כשיודעים מתי מתחיל בדרך כלל הרצף הארוך, ההורים יכולים לתכנן את השינה שלהם סביבו: ללכת לישון כשהוא מתחיל, ולחלק משמרות לילה בהתאם.' },
    ],
  },
  {
    id: 'poop',
    cat: 'diaper',
    q: 'כמה זמן אחרי האכלה מגיע קקי?',
    desc: 'האם קקי מגיע בדרך כלל זמן קצר אחרי האכלה',
    prog: (a) => a.ins.progress.poopAfterFeed,
    wait: (p) => `התשובה תופיע אחרי ${p.need} פעמים קקי ב-7 הימים האחרונים. ${soFar(p)}`,
    how: () => [
      'לכל קקי (וגם פיפי + קקי) ב-7 הימים המלאים האחרונים נבדק אם הוא היה תוך שעה מתחילת האכלה, וכמה זמן אחריה.',
      'רוב היום ממילא קרוב להאכלה כלשהי, ולכן תשובה מוצגת רק כשזה קורה בבירור יותר ממה שהיה קורה במקרה. אחרת התשובה היא ״אין קשר ברור״.',
    ],
    about: () => [
      { title: 'מה זה', text: 'האם קקי מגיע בדרך כלל זמן קצר אחרי תחילת האכלה, ותוך כמה זמן. נספרים רק חיתולים עם קקי (קקי, או פיפי + קקי).' },
      { title: 'למה כדאי לדעת', text: 'אצל תינוקות רבים בשבועות הראשונים האכילה מעוררת את המעיים (רפלקס גסטרו-קולי, באנגלית \u2068Gastrocolic reflex\u2069), ולכן קקי מגיע לעיתים קרובות בזמן ההאכלה או מיד אחריה. עם הזמן זה נחלש. כשיודעים את זה אצלכם, אפשר לתכנן את החלפת החיתול לסוף ההאכלה.' },
    ],
  },
];


const pad = (h: number) => `${String(h).padStart(2, '0')}:00`;
const days = (p: Progress) => `התשובה תופיע אחרי ${p.need} ימים של רישום. ${soFar(p)}`;
const TODAY_HOW = (what: string, merge: number) => [
  `לכל אחד מ-7 הימים המלאים האחרונים נספרים ${what} עד אותה שעה ביום${merge ? ` (הנקות בהפרש של עד ${merge} דקות הן האכלה אחת)` : ''}. ״יום רגיל״ הוא האמצע של הימים האלה; יום שלא נרשם בו כלום לא נספר.`,
  'יותר או פחות מוצג רק כשההפרש ברור: לפחות 2, ולפחות רבע מהרגיל.',
];

/** (owner, F12) the two awake-time questions wait for the same things: 3 months, enough awake times, a stable pattern */
const awakeGate = (a: AllData): string | null => {
  const g = a.more.awakeGate;
  if (g.from === null) return `השאלה מוצגת רק מגיל ${AWAKE_FROM_MONTHS} חודשים, ולכן היא צריכה את תאריך הלידה (בהגדרות, תחת ״פרטים״).`;
  if (!g.ageOk) return `השאלה מוצגת רק מגיל ${AWAKE_FROM_MONTHS} חודשים, ונספרות בה רק שינות מאותו יום. ${AWAKE_FROM_MONTHS} חודשים: ב-${g.from.split('-').reverse().join('.')}.`;
  if (g.n >= MIN_AWAKE_GAPS && !g.stable)
    return g.days < MIN_DAYS
      ? `יש ${g.n} זמני ערות, אבל רק מ-${g.days} ימים. התשובה תופיע כשיהיו רישומים מ-${MIN_DAYS} ימים לפחות.`
      : 'יש מספיק רישומים, אבל זמני הערות עוד משתנים מאוד מפעם לפעם. התשובה תופיע כשהדפוס יתייצב.';
  return null;
};
const awakeWait = (p: Progress): string => `נספרות רק שינות מגיל ${AWAKE_FROM_MONTHS} חודשים. התשובה תופיע אחרי ${p.need} זמני ערות ביום, מ-${MIN_DAYS} ימים לפחות, כשהדפוס יציב. ${soFar(p)}`;

const MORE: Question[] = [
  {
    id: 'feedsToday',
    cat: 'feed',
    q: 'כמה האכלות היום, לעומת יום רגיל?',
    desc: 'היום עד עכשיו, מול יום רגיל עד אותה שעה',
    prog: (a) => a.more.progress.feedsToday,
    wait: days,
    how: (merge) => TODAY_HOW('ההאכלות', merge),
    about: () => [
      { title: 'מה זה', text: 'כמה האכלות היו מתחילת היום ועד עכשיו, לצד מה שרגיל אצלכם עד אותה שעה ביום, ובכמה האכלות נגמר בדרך כלל יום שלם.' },
      { title: 'למה כדאי לדעת', text: 'מבט אחד מראה אם היום דומה לימים הרגילים אצלכם, וכך קל יותר לשים לב כשמשהו משתנה, למשל ימים שבהם יש יותר רעב, או ימים של שינה ארוכה יותר. מספר ההאכלות הוא גם אחד הדברים שהצוות בטיפת חלב ורופא הילדים שואלים עליהם.' },
    ],
  },
  {
    id: 'nextFeed',
    cat: 'feed',
    q: 'מתי ההנקה הבאה צפויה?',
    qBottles: 'מתי ההאכלה הבאה צפויה?',
    desc: 'הערכה לפי הקצב שלכם, לא המלצה',
    prog: (a) => a.more.progress.nextFeed,
    wait: (p) => `ההערכה תופיע אחרי ${p.need} רווחים בין האכלות ב-7 הימים האחרונים. ${soFar(p)}`,
    how: () => [
      'לשעת הצד האחרון של ההאכלה האחרונה (כמה צדדים ברצף הם האכלה אחת) מוסיפים את הזמן הרגיל אצלכם מסוף האכלה ועד ההאכלה הבאה, באותו חלק של היום, מתוך 7 הימים המלאים האחרונים.',
      'זו הערכה לפי הקצב שהיה עד עכשיו, לא המלצה מתי להאכיל.',
    ],
    about: (w, f) => [
      { title: 'מה זה', text: `הערכה מתי סביר ש${w.baby} ${w.hungryAgain}: שעת הצד האחרון של ההאכלה האחרונה, ועוד הזמן הרגיל אצלכם מסוף האכלה ועד הבאה, באותו חלק של היום. בכל חלק של היום (בוקר, צהריים, ערב וכן הלאה) הקצב יכול להיות שונה, ולכן כל חלק נמדד בנפרד.` },
      {
        title: 'למה כדאי לדעת',
        text:
          'לתכנן את השעה הקרובה: מקלחת, ארוחה, יציאה מהבית או מי מההורים יהיה זמין. את ההבדלים בין חלקי היום רואים ב״כל כמה שעות מאכילים?״. זו הערכה בלבד: תינוקות אוכלים לפי רעב, לא לפי שעון.' +
          // (owner, 27 Nov 2026) for a family that nurses: a gap longer than usual can lead to engorgement; worded softly, not advice
          (f.breast ? ' ולמי שמניקה: רווח ארוך מהרגיל בין הנקות עשוי לגרום לתחושת גודש. כשעבר יותר זמן מהרגיל אצלכם, אפשר לשקול להציע הנקה או לשאוב, ובכל שאלה להתייעץ עם יועצת הנקה או טיפת חלב.' : ''),
      },
    ],
  },
  {
    id: 'sides',
    cat: 'feed',
    for: (f) => f.breast,
    q: 'יש איזון בין ימין לשמאל?',
    desc: 'כמה מההנקות היו בכל צד',
    prog: (a) => a.more.progress.sides,
    wait: (p) => `התשובה תופיע אחרי ${p.need} הנקות ב-7 הימים האחרונים. ${soFar(p)}`,
    how: () => ['כל לחיצה על ״הנקה ימין״ או ״הנקה שמאל״ ב-7 הימים המלאים האחרונים נספרת לצד שלה. ״כמעט שווה״: הפרש של עד 10 אחוזים מחצי.'],
    about: (_w, f) => [
      { title: 'מה זה', text: 'כמה מההנקות ב-7 הימים האחרונים היו בכל צד, לפי הכפתורים ״הנקה ימין״ ו״הנקה שמאל״.' },
      // (owner, F30) the rule of the next side, said in the app where the side balance is explained
      ...(f.pump ? [{ title: 'ושאיבה?', text: 'שאיבה מצד אחד נחשבת כצד שהתרוקן אחרון, ולכן ״הנקה הבאה״ עוברת לצד השני. שאיבה משני הצדדים לא משנה את הצד הבא. השאיבות לא נספרות באיזון שבכרטיס הזה.' }] : []),
      { title: 'למה כדאי לדעת', text: 'כשעייפים קשה לזכור באיזה צד הייתה ההנקה האחרונה, וקל לחזור שוב ושוב לאותו צד בלי לשים לב. הכרטיס מראה את האיזון בין צדדי ההנקה השבוע, ובמסך הבית התגית ״הנקה הבאה״ מציעה את הצד הבא. הקפדה על הנקה מאוזנת בין הצדדים יכולה לסייע בביסוס ובשימור אספקת החלב, בהפחתת גודש ודלקות, ובשמירה על נוחות ועל איזון בין השדיים.' },
      { title: 'אם משהו מדאיג', text: 'אם יש קושי, כאב או העדפה חזקה של צד אחד, יועצת הנקה או טיפת חלב יכולות לעזור.' },
    ],
  },
  {
    // (owner, F20, 30 Nov) nursing length without a timer: from the press on one side to the press on the other
    id: 'nursingLength',
    cat: 'feed',
    for: (f) => f.breast,
    q: 'כמה זמן נמשכת כל הנקה?',
    desc: 'האורך הרגיל של הנקה בצד אחד, לפי המעבר בין הצדדים',
    prog: (a) => a.more.progress.nursingLength,
    wait: (p) => `התשובה תופיע אחרי ${p.need} מעברים בין צדדים ב-7 הימים האחרונים. ${soFar(p)}`,
    how: () => [
      'נספרים רק מעברים בין צדדים: לחיצה על צד אחד, ואחריה לחיצה על הצד השני בלי שום רישום ביניהן (חיתול, שינה, בקבוק, תרופה), ב-7 הימים המלאים האחרונים.',
      'המעבר נספר רק אם עברו בין 2 ל-20 דקות. מעבר מהיר יותר הוא כנראה לחיצה בטעות. מעבר אחרי יותר מ-20 דקות הוא הפסקה ארוכה מדי לחישוב הזה, והוא לא נספר כאן (ספירת ההאכלות לא משתנה).',
      'כל צד נמדד עד הלחיצה על הצד הבא (ימין, שמאל ושוב ימין: נמדדים הימין הראשון והשמאל). הצד האחרון בכל האכלה לא נמדד, כי אין אחריו לחיצה שמסמנת את סופו.',
      'הזמן כולל גם את מה שקורה בין הצדדים (גרעפס, החלפת תנוחה), ולכן זו הערכה. היא נכונה כשלוחצים על הצד בתחילתו.',
      'מוצג האמצע (החציון) של המדידות; ״רוב ההנקות״ הוא החצי האמצעי שלהן. שינוי מוצג רק כשהאמצע של 3 הימים האחרונים שונה ב-2 דקות או יותר מהימים שלפניהם.',
    ],
    about: () => [
      { title: 'מה זה', text: 'כמה זמן נמשכת בדרך כלל הנקה בצד אחד. האפליקציה לא מפעילה טיימר: היא מחשבת את הזמן מהלחיצה על צד אחד ועד הלחיצה על הצד השני.' },
      {
        title: 'למה כדאי לדעת',
        text: 'בטיפת חלב או אצל יועצת הנקה שואלים לפעמים כמה זמן נמשכת הנקה. כאן יש תשובה בלי טיימר, לפי הרישומים שלכם בלבד. אורך ההנקה שונה מתינוק לתינוק ומהנקה להנקה, ומשתנה עם הגיל; הוא לא מראה כמה חלב נאכל.',
      },
      { title: 'אם משהו מדאיג', text: 'אם יש קושי, כאב או שאלה על ההנקה, יועצת הנקה או טיפת חלב יכולות לעזור.' },
    ],
  },
  {
    id: 'cluster',
    cat: 'feed',
    for: (f) => f.breast,
    q: 'יש התקבצות הנקות?',
    term: 'Cluster feeding',
    desc: 'שעות של הנקות צפופות, באילו ימים ובאיזו שעה',
    prog: (a) => a.more.progress.cluster,
    wait: days,
    how: (merge) => [
      `בכל אחד מ-7 הימים המלאים האחרונים מחפשים רצף של לפחות 3 האכלות שכל אחת מתחילה עד שעה ורבע אחרי הקודמת (הנקות בהפרש של עד ${merge} דקות הן האכלה אחת).`,
      'מוצג בכמה ימים היה רצף כזה, והשעות שבהן הוא בדרך כלל מתחיל ונגמר.',
    ],
    about: (w) => [
      {
        // the English name is isolated (U+2068 / U+2069), or the parenthesis after it flips in right-to-left text
        title: 'מה זה',
        text: `התקבצות הנקות (נקראת גם הנקת צבר, ובאנגלית \u2068Cluster feeding\u2069) היא פרק של כמה שעות שבו ${w.baby} רוצה לינוק שוב ושוב, בהפרשים קצרים, במקום בקצב הרגיל. אצל תינוקות רבים זה קורה בעיקר בשעות הערב, ובחלק מהימים יותר מבאחרים. לעיתים קרובות היא מקושרת לקפיצות גדילה, במיוחד כשהיא נמשכת כמה שעות.`,
      },
      {
        title: 'למה כדאי לדעת',
        text: 'הכרטיס עוזר לראות אם מדובר בדפוס שחוזר אצלכם, ולא בשינוי פתאומי. כשיודעים באילו שעות זה קורה בדרך כלל, אפשר להתכונן: לפנות את השעות האלה, להכין מראש מים ומשהו לאכול ליד מקום ההנקה, ולחלק משימות עם ההורה השני (ארוחת ערב, אמבטיה, סידורים).',
      },
      { title: 'אם משהו מדאיג', text: 'אם משהו בדפוס ההנקות מדאיג אתכם, אפשר לפנות ליועצת הנקה, לרופא או לטיפת חלב.' },
    ],
  },
  {
    id: 'bottlesToday',
    cat: 'feed',
    for: (f) => bottleKindsOn(f).length > 0,
    q: 'כמה בקבוקים היום, לעומת יום רגיל?',
    desc: 'בקבוקים ומ״ל שנאכלו היום עד עכשיו, מול יום רגיל',
    prog: (a) => a.more.progress.bottlesToday,
    wait: (p) => `התשובה תופיע אחרי ${p.need} ימים עם בקבוקים. ${soFar(p)}`,
    how: () => [
      'לכל אחד מ-7 הימים המלאים האחרונים שהיו בהם בקבוקים נספרים הבקבוקים, והמ״ל שנאכלו מהם (מה שהוכן פחות מה שנשאר), עד אותה שעה ביום. ״יום רגיל״ הוא האמצע של הימים האלה.',
      'יותר או פחות מוצג רק כשההפרש ברור: לפחות רבע מהרגיל (ובמ״ל לפחות 30).',
    ],
    about: () => [
      { title: 'מה זה', text: 'כמה בקבוקים היו היום עד עכשיו, וכמה מ״ל נאכלו מהם, לצד מה שרגיל אצלכם עד אותה שעה ביום.' },
      { title: 'למה כדאי לדעת', text: 'מבט אחד מראה אם היום דומה לימים הרגילים אצלכם, ועוזר לתכנן כמה בקבוקים להכין. ההשוואה היא רק לימים שלכם, לא לכמות מומלצת: הכמות המתאימה נקבעת עם הרופא או טיפת חלב.' },
    ],
  },
  {
    id: 'bottleSize',
    cat: 'feed',
    for: (f) => bottleKindsOn(f).length > 0,
    q: 'כמה אוכלים מבקבוק?',
    desc: 'הכמות הרגילה בבקבוק, יום אחרי יום',
    prog: (a) => a.more.progress.bottleSize,
    wait: (p) => `התשובה תופיע אחרי ${p.need} ימים עם בקבוקים. ${soFar(p)}`,
    how: () => [
      'לכל סוג בקבוק בנפרד (חלב שאוב, תמ״ל): לכל יום מ-7 הימים המלאים האחרונים שהיו בו בקבוקים מהסוג נלקחת הכמות האמצעית שנאכלה מבקבוק (מה שהוכן פחות מה שנשאר), מעוגלת ל-5 מ״ל. העמודות הן הימים של סוג שהכמות שלו השתנתה (אם יש כזה), אחרת של הסוג שיש ממנו הכי הרבה בקבוקים; הישן ביותר מימין.',
      '״גדלה״ או ״קטנה״ כשהאמצע של 3 הימים האחרונים שונה ב-10 מ״ל לפחות מהימים שלפניהם.',
    ],
    about: () => [
      { title: 'מה זה', text: 'כמה נאכל בדרך כלל מבקבוק אחד, וכמה זה השתנה בימים האחרונים.' },
      { title: 'למה כדאי לדעת', text: 'עוזר להחליט כמה להכין בכל בקבוק, ולעדכן את כמות ברירת המחדל בהגדרות כשהיא כבר לא מתאימה. אצל תינוקות רבים הכמות גדלה בהדרגה עם הזמן.' },
    ],
  },
  {
    id: 'bottleShare',
    cat: 'feed',
    // (owner) sensitive (not every mother can nurse): only with nursing and bottles both on, and only when turned on by hand
    for: (f) => f.breast && bottleKindsOn(f).length > 0,
    manualOnly: true,
    q: 'כמה מההאכלות עם בקבוק?',
    desc: 'החלק של ההאכלות שהיה בהן בקבוק, ב-7 ימים',
    prog: (a) => a.more.progress.bottleShare,
    wait: (p) => `התשובה תופיע אחרי ${p.need} האכלות ב-7 הימים האחרונים. ${soFar(p)}`,
    how: (merge) => [`כל האכלה ב-7 הימים המלאים האחרונים נבדקת: האם היה בה בקבוק. הנקה ובקבוק בהפרש של עד ${merge} דקות הם האכלה אחת.`],
    about: () => [
      { title: 'מה זה', text: 'כמה מההאכלות בשבוע האחרון היה בהן בקבוק (לבד, או אחרי הנקה).' },
      { title: 'למה כדאי לדעת', text: 'כשמשלבים הנקה ובקבוקים, קל לאבד את התמונה הכללית. הכרטיס מראה אותה במספר אחד, בלי לשפוט: כל דרך האכלה שמתאימה לכם היא בסדר.' },
    ],
  },
  {
    id: 'nightTrend',
    cat: 'sleep',
    q: 'הרצף הארוך בלילה מתארך?',
    desc: 'הרצף הארוך בכל לילה, והאם הוא משתנה',
    prog: (a) => a.more.progress.nightTrend,
    wait: (p) => `התשובה תופיע אחרי ${p.need} לילות עם שינה רשומה. ${soFar(p)}`,
    how: () => [
      'בכל לילה (19:00 עד 07:00) נלקחת השינה הרציפה הארוכה ביותר. העמודות הן הלילות האחרונים, הישן ביותר מימין.',
      '״כן״ כשהאמצע של 3 הלילות האחרונים ארוך לפחות ב-20 דקות מהאמצע של הלילות שלפניהם; ״מתקצר״ כשהוא קצר ב-20 דקות לפחות.',
    ],
    about: () => [
      { title: 'מה זה', text: 'האם הרצף הארוך בלילה מתארך, מתקצר או נשאר דומה, לפי הלילות האחרונים. כל עמודה היא לילה אחד.' },
      { title: 'למה כדאי לדעת', text: 'אצל רוב התינוקות רצף השינה בלילה מתארך בהדרגה בחודשים הראשונים, בקצב שונה מאוד מתינוק לתינוק, ולפעמים יש תקופות קצרות שבהן הוא מתקצר. המגמה עוזרת להבין את התקופה הנוכחית ולתכנן את הלילות, במקום להסיק מלילה אחד.' },
    ],
  },
  {
    id: 'sleepDay',
    cat: 'sleep',
    q: 'כמה שעות שינה ביממה?',
    desc: 'סך השינה ביום, ואיך היה אתמול',
    prog: (a) => a.more.progress.sleepDay,
    wait: days,
    how: () => [
      'סך כל השינה שנרשמה בכל יום (חצות עד חצות) ב-7 הימים המלאים האחרונים; רק ימים שנרשמה בהם שינה.',
      'שינה שלא נרשמה מקטינה את הסך. אתמול ״יותר״ או ״פחות״ רק בהפרש של שעה לפחות.',
    ],
    about: () => [
      { title: 'מה זה', text: 'סך כל השינה שנרשמה ביממה (חצות עד חצות): כמה בדרך כלל אצלכם, הטווח של רוב הימים, וכמה היה אתמול.' },
      { title: 'למה כדאי לדעת', text: 'התמונה של יממה שלמה, מעבר ללילה אחד, עוזרת לראות ימים שונים מהרגיל. המספר תלוי ברישום: שינה שלא נרשמה, או התעוררות שנשכחה, משנות אותו.' },
    ],
  },
  {
    // (owner, F12, 4 Dec 2026) from 3 months only, from the family's own sleeps since then, once the numbers are stable
    id: 'awake',
    cat: 'sleep',
    q: 'כמה זמן ערות בין שינה לשינה?',
    term: 'Wake windows',
    desc: 'זמן הערות הרגיל ביום, מהתעוררות ועד השינה הבאה',
    waitShort: `תופיע לבד מגיל ${AWAKE_FROM_MONTHS} חודשים, כשיהיו מספיק נתונים והדפוס יציב`,
    prog: (a) => a.more.progress.awake,
    gate: awakeGate,
    wait: awakeWait,
    how: () => [
      `נמדד הזמן מסוף שינה אחת ועד תחילת השינה הבאה, ב-7 הימים המלאים האחרונים, ורק מהיום שבו מלאו ${AWAKE_FROM_MONTHS} חודשים (שינה שהתחילה לפני אותו יום לא נספרת).`,
      `רק ביום, לפי שעת ההתעוררות: מ-${pad(AWAKE_DAY_FROM)} עד ${pad(AWAKE_DAY_TO)}, בשלושה חלקים של 4 שעות. התעוררויות בלילה לא נספרות.`,
      'זמן הערות הראשון של הבוקר, אחרי שנת הלילה (שינה של שעתיים ומעלה שהתחילה בלילה והסתיימה בין 05:00 ל-10:00), מוצג בנפרד.',
      `לא נספרים: ערות של פחות מ-${AWAKE_MIN_GAP} דקות (התעוררות באמצע שינה), של יותר מ-${AWAKE_MAX_GAP / 60} שעות (כנראה שינה שלא נרשמה), וזמנים לפני או אחרי שינה של פחות מ-${AWAKE_MIN_SLEEP} דקות (נמנום קצר הוא לא גבול ברור).`,
      `השאלה מופיעה לבד רק כשהדפוס יציב: לפחות ${MIN_AWAKE_GAPS} זמני ערות מ-${MIN_DAYS} ימים לפחות, והחצי האמצעי שלהם לא רחב מ-${Math.round(AWAKE_MAX_SPREAD * 100)}% מהאמצע.`,
      'מוצג האמצע (החציון) של הזמנים; ״רוב הפעמים״ הוא החצי האמצעי שלהם.',
    ],
    about: (w) => [
      {
        title: 'מה זה',
        text: `כמה זמן ${w.baby} ${w.awake} בדרך כלל בין שינה לשינה ביום, מההתעוררות ועד השינה הבאה, לפי הרישומים שלכם בלבד. זה תיאור של הימים שלכם, לא לוח זמנים ולא המלצה. אף גוף רשמי לא מפרסם זמני ערות לפי גיל, והטבלאות שמופיעות ברשת שונות מאוד זו מזו, ולכן אין כאן השוואה לטבלה.`,
      },
      {
        title: `למה רק מגיל ${AWAKE_FROM_MONTHS} חודשים`,
        text: `לפי משרד הבריאות, ״${AWAKE.noClock.text}״. לפי איגוד רופאי הילדים בקנדה, ${AWAKE.predictable.text} (בתרגום שלנו). לכן השאלה מוצגת רק מגיל ${AWAKE_FROM_MONTHS} חודשים, נספרות בה רק שינות מאז, והיא מופיעה לבד רק כשהדפוס יציב.`,
      },
      {
        title: 'למה כדאי לדעת',
        text: `כשיודעים כמה זמן ${w.baby} ${w.awake} בדרך כלל בכל חלק של היום, קל יותר לתכנן יציאה, מקלחת או זמן משחק, וגם ההורה השני יודע למה לצפות. איגוד רופאי הילדים בקנדה כותב ש${AWAKE.diary.text} (בתרגום שלנו). המספר הוא רק תיאור: לפי משרד הבריאות, ״${AWAKE.tired.text}״.`,
      },
      { title: 'אם משהו מדאיג', text: `אם משהו בשינה מדאיג אתכם, אפשר לפנות לרופא או לטיפת חלב. לפי משרד הבריאות, ${AWAKE.consultants.text}.` },
    ],
    sources: AWAKE_SOURCES,
  },
  {
    // (owner, F12 card B, 21 Dec 2026) an estimate from the last wake-up and this family's own awake times; same gate as `awake`
    id: 'tired',
    cat: 'sleep',
    q: 'מתי צפויה עייפות?',
    desc: 'הערכה לפי ההתעוררות האחרונה וזמן הערות הרגיל אצלכם',
    waitShort: `תופיע לבד מגיל ${AWAKE_FROM_MONTHS} חודשים, כשיהיו מספיק נתונים והדפוס יציב`,
    prog: (a) => a.more.progress.awake,
    gate: awakeGate,
    wait: awakeWait,
    how: () => [
      'לשעת ההתעוררות האחרונה מתווסף זמן הערות הרגיל אצלכם באותו חלק של היום, מתוך השאלה ״כמה זמן ערות בין שינה לשינה?״. אחרי שנת הלילה מתווסף זמן הערות הראשון של הבוקר.',
      'הטווח הוא החצי האמצעי של זמני הערות שלכם. בערך בחצי מהפעמים השינה מתחילה לפניו או אחריו.',
      'כשאין מספיק נתונים לאותו חלק של היום, או כשהם משתנים מאוד מפעם לפעם, ההערכה היא לפי כל שעות היום.',
      `אין הערכה אחרי התעוררות בלילה (מ-${pad(AWAKE_DAY_TO)} ועד הבוקר), אחרי שינה של פחות מ-${AWAKE_MIN_SLEEP} דקות, או כשעברו יותר מ-${AWAKE_MAX_GAP / 60} שעות מההתעוררות האחרונה שנרשמה.`,
    ],
    about: (w) => [
      {
        title: 'מה זה',
        text: `הזמן שבו ${w.baby} ${w.tiredSoon}, בהערכה לפי ההתעוררות האחרונה וזמן הערות הרגיל אצלכם בלבד. אין כאן השוואה לטבלה של זמני ערות לפי גיל. האפליקציה יודעת מתי נרשמה שינה, לא מתי התחילו סימני העייפות, ולכן הם יכולים להופיע עוד לפני הטווח.`,
      },
      {
        title: `למה רק מגיל ${AWAKE_FROM_MONTHS} חודשים`,
        text: `לפי משרד הבריאות, ״${AWAKE.noClock.text}״. לפי איגוד רופאי הילדים בקנדה, ${AWAKE.predictable.text} (בתרגום שלנו).`,
      },
      {
        title: 'למה כדאי לדעת',
        text: `כשיודעים מתי בערך צפויה עייפות, קל יותר לתכנן יציאה, או להתחיל בזמן להתכונן לשינה. ההערכה לא מחליפה את הסימנים: לפי משרד הבריאות, ״${AWAKE.tired.text}״.`,
      },
      { title: 'אם משהו מדאיג', text: `אם משהו בשינה מדאיג אתכם, אפשר לפנות לרופא או לטיפת חלב. לפי משרד הבריאות, ${AWAKE.consultants.text}.` },
    ],
    sources: AWAKE_SOURCES,
  },
  {
    id: 'nightStart',
    cat: 'sleep',
    q: 'מתי מתחילה שנת הלילה?',
    desc: 'השעה שבה מתחילה בדרך כלל השינה הארוכה של הערב',
    prog: (a) => a.more.progress.nightStart,
    wait: (p) => `התשובה תופיע אחרי ${p.need} לילות עם שינה רשומה. ${soFar(p)}`,
    how: () => ['בכל ערב נלקחת השינה הראשונה של שעתיים ומעלה שמתחילה בין 18:00 ל-02:00, ב-7 הלילות האחרונים שהסתיימו.'],
    about: () => [
      { title: 'מה זה', text: 'השעה שבה מתחילה בדרך כלל השינה הארוכה הראשונה של הערב (שעתיים ומעלה, בין 18:00 ל-02:00).' },
      { title: 'למה כדאי לדעת', text: 'כשיודעים את השעה הזו, אפשר לבנות סביבה שגרת ערב קבועה (אמבטיה, האכלה, אור עמום), ולתכנן מי מההורים הולך לישון ראשון.' },
    ],
  },
  {
    id: 'lastPoop',
    cat: 'diaper',
    q: 'מתי היה הקקי האחרון?',
    desc: 'והזמן הרגיל אצלכם בין קקי לקקי',
    prog: (a) => a.more.progress.lastPoop,
    wait: (p) => `התשובה תופיע אחרי ${p.need} פעמים קקי ב-7 הימים האחרונים. ${soFar(p)}`,
    how: () => [
      'הזמן מהקקי האחרון שנרשם (כולל פיפי + קקי), והרווחים בין קקי לקקי ב-7 הימים האחרונים והיום.',
      '״יותר מהרגיל אצלכם״: עבר יותר זמן מרוב הרווחים שנרשמו אצלכם. זו השוואה לרישום שלכם בלבד, לא הערכה רפואית.',
    ],
    about: () => [
      { title: 'מה זה', text: 'כמה זמן עבר מהקקי האחרון שנרשם, לצד הרווחים הרגילים אצלכם בין קקי לקקי.' },
      { title: 'למה כדאי לדעת', text: 'קשה לזכור מתי היה הקקי האחרון, במיוחד כששני ההורים מתחלפים. התדירות שונה מאוד בין תינוקות ומשתנה עם הזמן, ולכן ההשוואה כאן היא רק לרישום שלכם. זה גם דבר שהצוות שואל עליו לעיתים קרובות.' },
      { title: 'אם משהו מדאיג', text: 'אם משהו בקקי, במראה שלו או בתדירות שלו מדאיג אתכם, אפשר לפנות לרופא או לטיפת חלב.' },
    ],
  },
  {
    id: 'diapersToday',
    cat: 'diaper',
    q: 'כמה פיפי וקקי היום?',
    desc: 'היום עד עכשיו, מול יום רגיל עד אותה שעה',
    prog: (a) => a.more.progress.diapersToday,
    wait: days,
    how: () => [...TODAY_HOW('הפיפי והקקי', 0), 'פיפי + קקי נספר גם כפיפי וגם כקקי.'],
    about: () => [
      { title: 'מה זה', text: 'כמה חיתולים עם פיפי ועם קקי נרשמו היום עד עכשיו, לצד מה שרגיל אצלכם עד אותה שעה ביום.' },
      { title: 'למה כדאי לדעת', text: 'מספר החיתולים הרטובים והמלוכלכים הוא אחד הדברים שהצוות בטיפת חלב ורופא הילדים שואלים עליהם הכי הרבה בשבועות הראשונים. כאן אפשר לענות במבט אחד, ולראות אם היום שונה מהימים הרגילים אצלכם.' },
    ],
  },
  {
    id: 'unusual',
    cat: 'general',
    q: 'היום חריג לעומת הרגיל?',
    desc: 'האכלות, פיפי, קקי והלילה האחרון, מול הרגיל אצלכם',
    prog: (a) => a.more.progress.unusual,
    wait: days,
    how: () => [
      'היום עד עכשיו מול יום רגיל אצלכם עד אותה שעה (האכלות, פיפי, קקי), והרצף הארוך בלילה האחרון מול הלילות שלפניו.',
      'רק הבדלים ברורים מוצגים.',
    ],
    about: () => [
      { title: 'מה זה', text: 'סיכום של מה ששונה בבירור היום (או בלילה האחרון) מהרגיל אצלכם: האכלות, פיפי, קקי והרצף הארוך בלילה.' },
      { title: 'למה כדאי לדעת', text: 'במקום לעבור על כל הכרטיסים, מבט אחד מראה אם יש משהו ששווה תשומת לב, או לשאול עליו בביקור הבא. ״שונה מהרגיל״ כאן הוא רק לעומת הימים שלכם, לא לעומת נורמה.' },
    ],
  },
];

const ORDER: QuestionId[] = ['feedsToday', 'nextFeed', 'gaps', 'bottlesToday', 'bottleSize', 'bottleShare', 'sides', 'nursingLength', 'cluster', 'tired', 'night', 'nightTrend', 'sleepDay', 'nightStart', 'awake', 'lastPoop', 'diapersToday', 'poop', 'unusual'];
/** Every question, in the order they are shown inside their topic. */
export const QUESTIONS: Question[] = ORDER.map((id) => [...FIRST, ...MORE].find((q) => q.id === id)!);

/** Closes every "מה זה אומר?" that has no case-specific line of its own. */
export const IF_WORRIED = { title: 'אם משהו מדאיג', text: 'אם משהו מדאיג אתכם, אפשר לפנות לרופא או לטיפת חלב.' };

/** (owner) Shown under the questions and in every "איך זה מחושב?". */
export const NOT_MEDICAL =
  'כל ההשוואות הן רק מול מה שנרשם אצלכם עד עכשיו, לא מול נורמות או ערכים רפואיים. זו לא המלצה ולא ייעוץ רפואי: בכל שאלה או דאגה כדאי לפנות לרופא או לטיפת חלב.';

/** Whether the question has enough data, and whether it is shown (by hand, or automatically once ready, unless by hand only). */
export function questionState(q: Question, a: AllData, choice: 'on' | 'off' | undefined): { ready: boolean; shown: boolean } {
  const p = q.prog(a);
  const ready = p.have >= p.need && !q.gate?.(a);
  return { ready, shown: choice === 'on' || (choice === undefined && ready && !q.manualOnly && q.fits !== false) };
}

/**
 * Every question, in this family's words ("ההאכלה הבאה" once there are bottles). (owner, feedback #5) All of them are listed in
 * "בחירת שאלות" for every family; one its kinds of feeding do not offer (F18) has `fits: false`: off until a parent turns it on.
 */
export function allQuestions(f: Feeding): Question[] {
  const bottles = bottleKindsOn(f).length > 0;
  return QUESTIONS.map((q) => ({ ...(bottles && q.qBottles ? { ...q, q: q.qBottles } : q), fits: !q.for || q.for(f) }));
}
