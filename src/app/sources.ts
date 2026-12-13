/**
 * (owner, F21 30 Nov, F12 4 Dec, F21b 13 Dec 2026) Every public source the app quotes or leans on, in one file.
 * Rules (owner): authoritative sources only (ministries of health, WHO, AAP, CPS), each with its link and date, quoted as
 * published (a translation says so); only the sources' ways to encourage, never their lists of what a baby "should" do by an
 * age. Every quote was read on its page on CHECKED, by a person; the monthly check (`scripts/sources-check.ts`, workflow
 * `sources.yml`) looks that every quote is still on its page and never changes this date (owner, F21b).
 */

/** The day a person last read every page below and found every quote on it ('D.M.YYYY'). */
export const CHECKED = '13.12.2026';

export interface Source {
  /** who published it, in Hebrew */
  who: string;
  /** the page, in a few words */
  what: string;
  /** the page's own date, 'D.M.YYYY' (or 'M.YYYY' when the page gives only a month) */
  date: string;
  url: string;
  /** a translation by us (the page is in English) */
  translated?: boolean;
}

/** A sentence the app shows that comes from a page. */
export interface Quote {
  /** as the app shows it */
  text: string;
  source: Source;
  /** the sentences to look for on the page when they are not `text` itself: the English original of a translation */
  find?: string[];
}

export interface Band {
  /** the band's first day of age (0 = the day of birth) */
  fromDay: number;
  title: string;
  quotes: string[];
  source: Source;
}

const MOH = 'משרד הבריאות';
const moh = (range: string, what: string, date: string): Source => ({
  who: MOH,
  what,
  date,
  url: `https://me.health.gov.il/parenting/age-menu/${range}/grow-${range}/`,
});

/* ---------- Tummy time and activity (F21): the "מה אומרים המקורות" window ---------- */

/** The Ministry's own line on every age page: shown above the bands (owner: a baby who develops slower must not stand out). */
export const OWN_PACE = { quote: 'כל תינוק ותינוקת שונים זה מזה ומתפתחים בזמנם.', source: moh('0-6-weeks', 'אבני דרך בהתפתחות', '16.7.2025') };

/** The Ministry of Health's "ways to encourage development" that concern movement and play, per age page. */
export const BANDS: Band[] = [
  {
    fromDay: 0,
    title: 'מלידה עד 6 שבועות',
    quotes: ['להשכיב על הבטן בזמן ערות.', 'לחייך אל התינוק או התינוקת, לשחק, לקרב פנים, לשמור על קשר עין.'],
    source: moh('0-6-weeks', 'אבני דרך בהתפתחות: מלידה עד 6 שבועות', '16.7.2025'),
  },
  {
    fromDay: 42,
    title: 'מגיל 6 שבועות עד 3 חודשים',
    quotes: [
      'כדאי להשכיב את התינוק או התינוקת על הבטן כשהם ערים ובהשגחה שלך.',
      'לעודד אותם להביא את הידיים לקו האמצע (הקו מקודקוד הראש ועד כפות הרגליים).',
    ],
    source: moh('6-12-weeks', 'אבני דרך בהתפתחות: מגיל 6 שבועות עד 3 חודשים', '16.7.2025'),
  },
  {
    fromDay: 91,
    title: 'מגיל 3 עד 6 חודשים',
    quotes: ['לשחק עם התינוק או התינוקת במשחקים ובמנחי גוף שונים: על הבטן, על הגב ובחיקך.', 'לעודד התהפכות מהבטן לגב ומהגב לבטן.'],
    source: moh('3-6-months', 'אבני דרך בהתפתחות: מגיל 3 עד 6 חודשים', '11.2.2025'),
  },
  {
    fromDay: 182,
    title: 'מגיל חצי שנה עד 9 חודשים',
    quotes: [
      'כדאי לעודד את הילד או הילדה שלך לשכב ולשחק על הבטן, אפילו שהם כבר יודעים להתגלגל ולהתיישב.',
      'אפשר להניח משחק, חפץ או אפילו את עצמך ליד הילד או הילדה שלך, אך מחוץ להישג ידם וכך לעודד זחילה.',
    ],
    source: moh('6-9-months', 'אבני דרך בהתפתחות: מגיל חצי שנה עד 9 חודשים', '16.7.2025'),
  },
  {
    fromDay: 274,
    title: 'מגיל 9 חודשים עד שנה',
    quotes: ['לעודד אותם להתרומם, לעמוד וללכת (עם תמיכה).', 'לעודד מוטוריקה עדינה על ידי הכנסה והוצאה של חפצים מקופסאות וכלים.'],
    source: moh('9-12-months', 'אבני דרך בהתפתחות: מגיל 9 חודשים עד שנה', '16.7.2025'),
  },
  {
    fromDay: 365,
    title: 'מגיל שנה עד שנה וחצי',
    quotes: ['לעודד אותם להתקדם לעבר חפצים או אנשים כדי לשפר את מיומנות ההליכה.'],
    source: moh('12-18-months', 'אבני דרך בהתפתחות: מגיל שנה עד שנה וחצי', '16.7.2025'),
  },
  {
    fromDay: 548,
    title: 'מגיל שנה וחצי עד שנתיים',
    quotes: ['לעודד לעסוק בפעילות פיזית כמו משחק בכדור, מתקני חצר ואופני איזון.'],
    source: moh('18-24-months', 'אבני דרך בהתפתחות: מגיל שנה וחצי עד שנתיים', '11.2.2025'),
  },
];

/** The band to open at for an age in days (no date of birth: the first). */
export function bandAt(ageDays: number | null): number {
  if (ageDays === null || ageDays < 0) return 0;
  let i = 0;
  while (i + 1 < BANDS.length && ageDays >= BANDS[i + 1]!.fromDay) i++;
  return i;
}

/** "כמה זמן?": the only amounts the sources give are for tummy time. */
export const AMOUNTS: { quote: string; source: Source; find?: string[] }[] = [
  { quote: 'אפשר להתחיל בפרקי זמן קצרים, אפילו של דקה-שתיים בכל פעם.', source: moh('0-6-weeks', 'אבני דרך בהתפתחות: מלידה עד 6 שבועות', '16.7.2025') },
  {
    quote: 'לשחק עם התינוק כשהוא ער ועל הבטן 2 עד 3 פעמים ביום לזמן קצר (3 עד 5 דקות), להאריך בהדרגה ככל שהוא נהנה, ולהגיע ל-15 עד 30 דקות ביום עד גיל 7 שבועות.',
    source: {
      who: 'האקדמיה האמריקאית לרפואת ילדים',
      what: 'healthychildren.org',
      date: '8.9.2026',
      url: 'https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/Back-to-Sleep-Tummy-to-Play.aspx',
      translated: true,
    },
    find: [
      'Play and interact with your baby while they are awake and on their tummy 2 to 3 times each day for a short time (3 to 5 minutes).',
      'Gradually increase the amount of tummy time as babies show they enjoy it.',
      'Work up to 15 to 30 minutes each day by 7 weeks.',
    ],
  },
  {
    quote: 'לתינוקות שעוד לא זזים ממקום למקום: לפחות 30 דקות ביום בשכיבה על הבטן, מפוזרות לאורך היום, בזמן ערות.',
    source: {
      who: 'ארגון הבריאות העולמי',
      what: 'who.int',
      date: '24.4.2019',
      url: 'https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more',
      translated: true,
    },
    find: ['For those not yet mobile, this includes at least 30 minutes in prone position (tummy time) spread throughout the day while awake.'],
  },
];

/* ---------- Awake time (F12): the "מה זה אומר?" of "כמה זמן ערות בין שינה לשינה?" ---------- */

export const MOH_SLEEP: Source = {
  who: MOH,
  what: 'הרגלי שינה והיגיינת שינה',
  date: '30.6.2026',
  url: 'https://me.health.gov.il/parenting/raising-children/early-childhood-care/sleep/sleeping-habits/',
};

export const CPS_SLEEP: Source = {
  who: 'איגוד רופאי הילדים בקנדה',
  what: 'שינה בריאה לתינוק ולילד',
  date: '11.2024',
  url: 'https://caringforkids.cps.ca/handouts/healthy-living/healthy_sleep_for_your_baby_and_child',
  translated: true,
};

/** The links under the card's explanation. */
export const AWAKE_SOURCES: Source[] = [MOH_SLEEP, CPS_SLEEP];

/** What the card's explanation takes from the two pages (worded into its sentences in `questions.ts`). */
export const AWAKE = {
  noClock: { text: 'עד גיל 3 חודשים לתינוקות עדיין אין שעון ביולוגי ולכן אין מנוע פנימי שאומר להם מתי יום ומתי לילה', source: MOH_SLEEP },
  predictable: {
    text: 'בשלב כלשהו אחרי גיל 3 חודשים הרגלי השינה נעשים צפויים יותר, ואפשר לצפות לשנ״צים סדירים יותר',
    source: CPS_SLEEP,
    find: ["Sometime after 3 months, your baby's sleep habits will become more predictable and you can expect a more regular nap schedule."],
  },
  diary: {
    text: 'יומן שינה יכול לעזור לזהות את דפוס השינה הקבוע',
    source: CPS_SLEEP,
    find: ['A sleep diary might help you to recognize their regular sleeping pattern.'],
  },
  tired: {
    text: 'סימנים כמו עיניים אדומות או שפשוף העיניים, תנועות גוף ולפעמים גם בכי יכולים לסמן שהתינוק או התינוקת עייפים ובשלים לשינה',
    source: MOH_SLEEP,
  },
  consultants: { text: 'בטיפת חלב יש יועצות שינה', source: MOH_SLEEP },
} satisfies Record<string, Quote>;

/* ---------- Vitamin D (F27 onboarding, F21b): the first-run screen's line ---------- */

export const MOH_VITAMIN_D: Source = {
  who: MOH,
  what: 'ויטמין D לתינוקות',
  date: '5.1.2025',
  url: 'https://me.health.gov.il/parenting/raising-children/early-childhood-care/vitamin-d-for-babies/',
};

/** The install screen says it in its own words; the page's sentence is what the check looks for. */
export const VITAMIN_D: Quote = {
  text: 'משרד הבריאות ממליץ על ויטמין D לתינוקות בשנה הראשונה',
  source: MOH_VITAMIN_D,
  find: ['ההמלצה היא לתת תוסף יומי של ויטמין D מלידה ועד גיל שנה.'],
};

/* ---------- Everything, for the check and the tests ---------- */

/** Every quote with the ages it is shown for ('כללי' = every age). */
export function allQuotes(): (Quote & { ages: string })[] {
  const general = 'כללי';
  return [
    { text: OWN_PACE.quote, source: OWN_PACE.source, ages: general },
    ...BANDS.flatMap((b) => b.quotes.map((text) => ({ text, source: b.source, ages: b.title }))),
    ...AMOUNTS.map((a) => ({ text: a.quote, source: a.source, find: a.find, ages: general })),
    ...Object.values(AWAKE).map((q: Quote) => ({ ...q, ages: 'מגיל 3 חודשים' })),
    { ...VITAMIN_D, ages: 'מלידה עד שנה' },
  ];
}
