/**
 * (owner, F21, 30 Nov 2026) What public sources say about tummy time and activity, shown in the "מה אומרים המקורות" window.
 * Rules (owner): authoritative sources only (ministries of health, WHO, AAP), each with its link and date, quoted as published
 * (a translation says so); only the sources' ways to encourage, never their lists of what a baby "should" do by an age; the
 * window opens at the baby's age band and any band can be browsed. Nothing else in the app depends on the age.
 * Every quote was read on its page on CHECKED; keeping them current is F21b in docs/BACKLOG.md.
 */

export const CHECKED = '30.11.2026';

export interface Source {
  /** who published it, in Hebrew */
  who: string;
  /** the page, in a few words */
  what: string;
  /** the page's own date, 'D.M.YYYY' */
  date: string;
  url: string;
  /** a translation by us (the page is in English) */
  translated?: boolean;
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
export const AMOUNTS: { quote: string; source: Source }[] = [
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
  },
];
