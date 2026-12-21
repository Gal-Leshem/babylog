import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMOUNTS, AWAKE, AWAKE_SOURCES, BANDS, CHECKED, OWN_PACE, VITAMIN_D, allQuotes, bandAt } from '../src/app/sources';
import { QUESTIONS } from '../src/app/questions';
import { dateForms, dateOnPage, failures, matchQuote, normalize, pageState, pageText } from '../scripts/sources-lib';

const DATE = /^(\d{1,2}\.)?\d{1,2}\.\d{4}$/;

// (owner, F21 / F21b) public information only from authoritative sources, each with its link, date and the ages it is for
describe('the sources file', () => {
  const all = allQuotes();
  it('every quote has an https link to an authoritative site, a date and an age band', () => {
    expect(all.length).toBeGreaterThanOrEqual(22);
    for (const q of all) {
      expect(q.source.url).toMatch(/^https:\/\/(me\.health\.gov\.il|www\.healthychildren\.org|www\.who\.int|caringforkids\.cps\.ca)\//);
      expect(q.source.date).toMatch(DATE);
      expect(q.source.who.length).toBeGreaterThan(0);
      expect(q.ages.length).toBeGreaterThan(0);
      expect(q.text.length).toBeGreaterThan(0);
    }
    expect(CHECKED).toMatch(/^\d{1,2}\.\d{1,2}\.\d{4}$/);
  });
  it('a translation says so, and carries the English sentences the check looks for', () => {
    for (const q of all) {
      expect(Boolean(q.source.translated)).toBe(!q.source.url.includes('health.gov.il'));
      if (q.source.translated) expect(q.find?.length).toBeGreaterThan(0);
    }
  });
  it('every page the app links is checked: the awake card and the install screen included', () => {
    const urls = new Set(all.map((q) => q.source.url));
    for (const s of [OWN_PACE.source, ...BANDS.map((b) => b.source), ...AMOUNTS.map((a) => a.source), ...AWAKE_SOURCES, VITAMIN_D.source]) expect(urls.has(s.url)).toBe(true);
  });
  it('the bands run in order from birth, each with quotes', () => {
    expect(BANDS[0]!.fromDay).toBe(0);
    for (let i = 1; i < BANDS.length; i++) expect(BANDS[i]!.fromDay).toBeGreaterThan(BANDS[i - 1]!.fromDay);
    for (const b of BANDS) expect(b.quotes.length).toBeGreaterThan(0);
  });
  it('opens at the band of the age; no date of birth: the first; past the last: the last', () => {
    expect([null, 0, 41, 42, 50, 91, 200, 300, 400, 600, 2000].map(bandAt)).toEqual([0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 6]);
  });
  it('the awake card reads word for word as before the quotes moved to the sources file (quotation marks ״, owner 21 Dec)', () => {
    const awake = QUESTIONS.find((q) => q.id === 'awake')!;
    const texts = awake.about!({ baby: 'התינוקת', awake: 'ערה' } as never, {} as never).map((p) => p.text);
    expect(texts[1]).toBe(
      'לפי משרד הבריאות, ״עד גיל 3 חודשים לתינוקות עדיין אין שעון ביולוגי ולכן אין מנוע פנימי שאומר להם מתי יום ומתי לילה״. לפי איגוד רופאי הילדים בקנדה, בשלב כלשהו אחרי גיל 3 חודשים הרגלי השינה נעשים צפויים יותר, ואפשר לצפות לשנ״צים סדירים יותר (בתרגום שלנו). לכן השאלה מוצגת רק מגיל 3 חודשים, נספרות בה רק שינות מאז, והיא מופיעה לבד רק כשהדפוס יציב.',
    );
    expect(texts[2]).toBe(
      'כשיודעים כמה זמן התינוקת ערה בדרך כלל בכל חלק של היום, קל יותר לתכנן יציאה, מקלחת או זמן משחק, וגם ההורה השני יודע למה לצפות. איגוד רופאי הילדים בקנדה כותב שיומן שינה יכול לעזור לזהות את דפוס השינה הקבוע (בתרגום שלנו). המספר הוא רק תיאור: לפי משרד הבריאות, ״סימנים כמו עיניים אדומות או שפשוף העיניים, תנועות גוף ולפעמים גם בכי יכולים לסמן שהתינוק או התינוקת עייפים ובשלים לשינה״.',
    );
    expect(texts[3]).toBe('אם משהו בשינה מדאיג אתכם, אפשר לפנות לרופא או לטיפת חלב. לפי משרד הבריאות, בטיפת חלב יש יועצות שינה.');
    expect(Object.keys(AWAKE)).toHaveLength(5);
  });
});

// (owner, F21b) the check: what counts as the same sentence, a small change (a warning) or a missing one (a failure)
describe('the sources check', () => {
  const page = (body: string) => `<html><head><script>var x = "לעודד התהפכות";</script><style>p{}</style></head><body><nav>תפריט</nav>${body}</body></html>`;
  it('reads the page as text: markup inside a sentence and entities do not break a quote', () => {
    const html = page('<p>For those not yet mobile, this includes <b>at least 30 minutes in prone</b> <b>position </b>(tummy time) spread&#160;throughout the day.</p><p>Gradually increase&nbsp;it as babies show they &quot;enjoy&quot; it.</p>');
    const t = pageText(html);
    expect(matchQuote('this includes at least 30 minutes in prone position (tummy time) spread throughout the day.', t)).toEqual({ state: 'ok' });
    expect(matchQuote('Gradually increase it as babies show they "enjoy" it.', t)).toEqual({ state: 'ok' });
    // a tag closed right before a full stop: as a space it would split "minutes." into "minutes ."
    expect(matchQuote('spend at least 60 minutes. Every day.', pageText(page('<p>Children should spend at least <b>60 minutes</b>. Every day.</p>'))).state).toBe('ok');
    expect(t).not.toContain('var x');
  });
  it('niqqud, quote and dash forms, maqaf, spaces and direction marks are not a change', () => {
    const t = pageText(page('<p>אפשר   להתחיל בפרקי זמן קצרים, אפילו של דקה – שתיים בכל פעם.</p><p>לְעוֹדֵד‏ התהפכות מהבטן לגב ומהגב לבטן.</p><p>ואפשר לצפות לשנ"צים סדירים</p><p>דקה־שתיים</p>'));
    expect(matchQuote('אפשר להתחיל בפרקי זמן קצרים, אפילו של דקה-שתיים בכל פעם.', t).state).toBe('ok');
    expect(matchQuote('לעודד התהפכות מהבטן לגב ומהגב לבטן.', t).state).toBe('ok');
    expect(matchQuote('ואפשר לצפות לשנ״צים סדירים', t).state).toBe('ok');
    expect(normalize('דקה־שתיים')).toBe(normalize('דקה-שתיים'));
  });
  it('a small change of wording is "changed", with the page\'s words for the report', () => {
    const t = pageText(page('<p>כדאי להשכיב את התינוק או התינוקת על הבטן כשהם ערים ובהשגחה של מבוגר.</p>'));
    const m = matchQuote('כדאי להשכיב את התינוק או התינוקת על הבטן כשהם ערים ובהשגחה שלך.', t);
    expect(m.state).toBe('changed');
    expect(m.state !== 'ok' && m.page).toContain('מבוגר');
  });
  it('a sentence that is gone is "missing"', () => {
    const t = pageText(page('<p>משחק בכדור הוא פעילות נהדרת. מתקני חצר מתאימים מגיל שנתיים.</p>'));
    expect(matchQuote('לעודד לעסוק בפעילות פיזית כמו משחק בכדור, מתקני חצר ואופני איזון.', t).state).toBe('missing');
    expect(matchQuote('לעודד התהפכות מהבטן לגב ומהגב לבטן.', pageText(page('<p>שום דבר דומה</p>'))).state).toBe('missing');
  });
  it('finds the page dates as the four sites write them', () => {
    expect(dateOnPage('16.7.2025', 'עודכן 16 יולי 2025')).toBe(true);
    expect(dateOnPage('8.9.2026', 'Last Updated 9/8/2026 Source')).toBe(true);
    expect(dateOnPage('24.4.2019', '24 April 2019 News release')).toBe(true);
    expect(dateOnPage('11.2024', 'Last updated: November 2024')).toBe(true);
    expect(dateOnPage('16.7.2025', 'עודכן 3 ינואר 2027')).toBe(false);
    expect(dateOnPage('5.1.2025', 'עודכן 15 ינואר 2025')).toBe(false);
    expect(dateOnPage('8.9.2026', 'Last Updated 9/8/20261')).toBe(false);
    expect(dateForms('5.1.2025')).toContain('5 ינואר 2025');
  });
  it('tells a bot wall from a broken link', () => {
    const long = 'x '.repeat(2000);
    expect(pageState(200, long)).toBe('ok');
    expect(pageState(403, long)).toBe('blocked');
    expect(pageState(429, '')).toBe('blocked');
    expect(pageState(200, 'Request unsuccessful. Incapsula incident ID: 123')).toBe('blocked');
    expect(pageState(200, '')).toBe('blocked');
    expect(pageState(404, long)).toBe('broken');
    expect(pageState(410, long)).toBe('broken');
    expect(pageState(0, '')).toBe('unreachable');
  });
  it('fails for a missing quote or a broken link, and for a page blocked two runs in a row; a first block is a warning', () => {
    const none = { missing: 0, broken: 0, blockedNow: [], blockedBefore: [] };
    expect(failures(none)).toEqual([]);
    expect(failures({ ...none, missing: 1 })).toHaveLength(1);
    expect(failures({ ...none, broken: 2 })).toHaveLength(1);
    expect(failures({ ...none, blockedNow: ['a'] })).toEqual([]);
    expect(failures({ ...none, blockedNow: ['a'], blockedBefore: ['b'] })).toEqual([]);
    expect(failures({ ...none, blockedNow: ['a'], blockedBefore: ['a'] })).toHaveLength(1);
  });
});

// (owner, F21b) a separate monthly workflow, never part of the push pipeline or a gate for a release
describe('the sources workflow', () => {
  it('runs monthly and by hand, reports to ci-status, and the pipeline never runs it', () => {
    const yml = readFileSync('.github/workflows/sources.yml', 'utf8');
    expect(yml).toMatch(/schedule:\s*\n\s*- cron: '\d+ \d+ \d+ \* \*'/);
    expect(yml).toContain('workflow_dispatch:');
    expect(yml).not.toMatch(/^\s*push:/m);
    expect(yml).toContain('scripts/sources-check.ts --state .ci-status/reports/sources-state.json');
    expect(yml).toContain('bash scripts/report.sh sources');
    expect(readFileSync('.github/workflows/pipeline.yml', 'utf8')).not.toContain('sources-check');
  });
});
