import { describe, expect, it } from 'vitest';
import { DEFAULT_VITAMIN_D } from '../src/shared/medicines';
import { addDays } from '../src/shared/tz';
import type { BabyEvent } from '../src/shared/types';
import { visitCopyText, visitSections } from '../src/app/visitRows';
import { SHORT_WAKING_MIN, nightFeedsOf, nightsIn, visitRange, visitReport } from '../src/shared/visit-report';
import { T, ev } from './helpers';

// (owner, F17 step 2, 7 Dec 2026) the numbers of the "לביקור" report: whole days from a chosen date to yesterday, the family's
// own counts and medians only
const NOW = T('2026-12-08 12:00'); // the range by default: 1 to 7 December
const day = (k: number) => addDays('2026-12-01', k); // k = 0..6
const sleep = (start: string, end: string): BabyEvent => ev({ type: 'sleep', start, end });
const opts = { mergeWindowMin: 20, medicines: [DEFAULT_VITAMIN_D], tummyOn: false };

describe('the range', () => {
  it('is the last 7 whole days by default; a chosen date runs to yesterday; a date after yesterday becomes yesterday', () => {
    const min = '2026-09-07'; // 92 days before the 8th
    expect(visitRange(NOW)).toEqual({ from: '2026-12-01', to: '2026-12-07', min });
    expect(visitRange(NOW, '2026-11-20')).toEqual({ from: '2026-11-20', to: '2026-12-07', min });
    expect(visitRange(NOW, '2026-12-08')).toEqual({ from: '2026-12-07', to: '2026-12-07', min });
    // (review) a date years back would fetch and count years of entries: it stops at about three months
    expect(visitRange(NOW, '2020-01-01')).toEqual({ from: min, to: '2026-12-07', min });
    // (owner, 7 Dec) never before the date of birth: a baby born on the 4th has a report of 4 days, and nothing earlier to pick
    expect(visitRange(NOW, undefined, '2026-12-04')).toEqual({ from: '2026-12-04', to: '2026-12-07', min: '2026-12-04' });
    expect(visitRange(NOW, '2026-11-20', '2026-12-04').from).toBe('2026-12-04');
    expect(visitRange(NOW, undefined, '2026-08-01')).toEqual({ from: '2026-12-01', to: '2026-12-07', min }); // older than 92 days
    expect(visitRange(NOW, undefined, '2026-12-08')).toMatchObject({ from: '2026-12-07', to: '2026-12-07' }); // born today
  });
});

describe('the report', () => {
  it('counts per day only over days with an entry; "פיפי + קקי" is one pee and one poop; medians and the middle half', () => {
    const events: BabyEvent[] = [];
    // 5 of 7 days logged; diapers per day: wet 4,5,6,7,8 (one of them "both"), poop 1,1,2,2,3
    [4, 5, 6, 7, 8].forEach((w, k) => {
      for (let i = 0; i < w - 1; i++) events.push(ev({ type: 'diaper', detail: 'wet', start: `${day(k)} 0${i}:10` }));
      events.push(ev({ type: 'diaper', detail: 'both', start: `${day(k)} 10:00` }));
      for (let i = 0; i < [1, 1, 2, 2, 3][k]! - 1; i++) events.push(ev({ type: 'diaper', detail: 'poop', start: `${day(k)} 1${i + 1}:00` }));
    });
    events.push(ev({ type: 'diaper', detail: 'wet', start: '2026-12-08 09:00' })); // today: outside the range
    const r = visitReport(events, NOW, opts);
    expect([r.days, r.daysWithEntries]).toEqual([7, 5]);
    expect(r.wet).toMatchObject({ median: 6, low: 5, high: 7 });
    expect(r.poop).toMatchObject({ median: 2, low: 1, high: 2 });
    expect(r.lastPoop).toBe(`${day(4)} 12:00`);
  });

  it('feeds after the merge window, the gaps between them, and night feeds per night with any entry', () => {
    const events: BabyEvent[] = [];
    for (let k = 0; k < 7; k++) {
      for (const h of ['01', '04', '07', '10', '13', '16', '19', '22']) events.push(ev({ type: 'feed', detail: 'left', start: `${day(k)} ${h}:00` }));
      events.push(ev({ type: 'feed', detail: 'right', start: `${day(k)} 10:10` })); // the same feeding (merge window 20)
    }
    const r = visitReport(events, NOW, opts);
    expect(r.feeds).toMatchObject({ median: 8, low: 8, high: 8 });
    expect(r.gap!.median).toBe(180);
    // night d: d 19:00 to d+1 07:00 -> 19, 22, 01, 04 = 4 feedings; the night of the 7th ends this morning
    expect(r.nightFeeds).toMatchObject({ n: 7, perNight: { median: 4 } });
    // a night with nothing logged at all is not a night with no feedings
    const some = events.filter((e) => !(e.start >= `${day(2)} 19:00` && e.start < `${day(3)} 07:00`));
    expect(nightFeedsOf(some, '2026-12-01', '2026-12-07', NOW, 20).n).toBe(6);
  });

  it('bottles: per day; ml only from measured ones; the unmeasured counted; no bottle row when none was given', () => {
    const b = (k: number, detail: string) => ev({ type: 'bottle', detail, start: `${day(k)} 12:00` });
    const r = visitReport([b(0, 'formula:120'), b(1, 'formula:90'), b(1, 'formula'), b(2, 'formula')], NOW, opts);
    expect(r.bottles).toMatchObject({ perDay: { median: 1 }, unmeasured: 2 });
    expect(r.bottles!.mlPerDay!.n).toBe(2); // the 1st and 2nd (the 3rd had only an unmeasured bottle)
    expect(visitReport([ev({ type: 'diaper', detail: 'wet', start: `${day(0)} 08:00` })], NOW, opts).bottles).toBeNull();
  });

  // (7 Dec, the screenshots) bottles on 2 of 7 logged days read "בקבוקים ביום: בדרך כלל 0": said as days with a bottle instead
  it('bottles on only some days are said as "ב-2 מתוך 7 ימים", not as a usual 0 a day', () => {
    const events = [0, 1, 2, 3, 4, 5, 6].map((k) => ev({ type: 'diaper', detail: 'wet', start: `${day(k)} 08:00` }));
    events.push(ev({ type: 'bottle', detail: 'formula:90', start: `${day(2)} 16:00` }), ev({ type: 'bottle', detail: 'formula', start: `${day(5)} 16:00` }));
    const r = visitReport(events, NOW, opts);
    expect(r.bottles).toMatchObject({ days: 2, perDay: { median: 0 } });
    const row = visitSections(r, '2026-12-08', { nursing: true })[0]!.rows.find((x) => x.id === 'bottles')!;
    expect([row.label, row.value, row.sub]).toEqual(['בקבוקים', 'ב-2 מתוך 7 ימים', 'בדרך כלל 90 מ״ל ביום עם בקבוק · ועוד 1 ללא מדידה בתקופה']);
    // a bottle every day: per day, as before
    const daily = visitReport([0, 1, 2, 3, 4, 5, 6].map((k) => ev({ type: 'bottle', detail: 'formula:120', start: `${day(k)} 16:00` })), NOW, opts);
    expect(visitSections(daily, '2026-12-08', { nursing: true })[0]!.rows.find((x) => x.id === 'bottles')).toMatchObject({ label: 'בקבוקים ביום', value: 'בדרך כלל 1' });
  });

  // (owner, 8 Dec) tummy time on 2 of 7 days read "בדרך כלל 0 פעמים": said as days, with the usual minutes on those days
  it('tummy time on only some days is said as "ב-2 מתוך 7 ימים" with its minutes; every day as before; none at all is missing', () => {
    const meds = (r: ReturnType<typeof visitReport>) => visitSections(r, '2026-12-08', { nursing: true }).find((s) => s.tone === 'meds')!.rows.find((x) => x.id === 'tummy')!;
    const events = [0, 1, 2, 3, 4, 5, 6].map((k) => ev({ type: 'diaper', detail: 'wet', start: `${day(k)} 08:00` }));
    events.push(ev({ type: 'activity', detail: 'tummy:5', start: `${day(2)} 11:00` }), ev({ type: 'activity', detail: 'tummy:3', start: `${day(2)} 15:00` }));
    events.push(ev({ type: 'activity', detail: 'tummy:10', start: `${day(5)} 11:00` }));
    const some = meds(visitReport(events, NOW, { ...opts, tummyOn: true }));
    expect([some.label, some.value, some.sub]).toEqual(['זמן בטן', 'ב-2 מתוך 7 ימים', 'בדרך כלל 9 דק׳ ביום עם זמן בטן']);
    const every = meds(visitReport([0, 1, 2, 3, 4, 5, 6].map((k) => ev({ type: 'activity', detail: 'tummy:5', start: `${day(k)} 11:00` })), NOW, { ...opts, tummyOn: true }));
    expect([every.value, every.sub]).toEqual(['בדרך כלל פעם אחת', '5 דק׳ ביום']);
    const none = meds(visitReport(events.slice(0, 7), NOW, { ...opts, tummyOn: true }));
    expect(none).toMatchObject({ value: 'אין רישום', waiting: true });
  });

  // (7 Dec, the screenshots) a family logging only diapers saw "שינה ביממה: בדרך כלל 0 דק׳"
  it('a kind with nothing logged in the range is missing, not a usual 0; a day of no poop among logged diapers stays a 0', () => {
    const r = visitReport([0, 1, 2, 3].map((k) => ev({ type: 'diaper', detail: 'wet', start: `${day(k)} 08:00` })), NOW, opts);
    expect([r.feeds, r.sleep]).toEqual([null, null]);
    expect(r.wet).toMatchObject({ median: 1 });
    expect(r.poop).toMatchObject({ median: 0 });
    const f = visitReport([ev({ type: 'feed', detail: 'left', start: `${day(0)} 08:00` })], NOW, opts);
    expect([f.wet, f.poop, f.sleep]).toEqual([null, null, null]);
    expect(f.feeds).toMatchObject({ median: 1 });
  });

  it('a baby born 4 days ago: the report counts the days since birth only', () => {
    const r = visitReport([ev({ type: 'diaper', detail: 'wet', start: `${day(5)} 08:00` })], NOW, { ...opts, birth: '2026-12-04' });
    expect([r.from, r.days, r.daysWithEntries]).toEqual(['2026-12-04', 4, 1]);
  });

  it('vitamin D: on how many days it was given; a medicine archived and not given in the range is left out', () => {
    const d = (k: number) => ev({ type: 'vitamin_d', start: `${day(k)} 09:00` });
    const old = { ...DEFAULT_VITAMIN_D, id: 'old', name: 'ישן', status: 'archived' as const };
    const r = visitReport([d(0), d(1), d(1), d(3)], NOW, { ...opts, medicines: [DEFAULT_VITAMIN_D, old] });
    expect(r.medicines).toEqual([expect.objectContaining({ id: 'vitamin_d', days: 3, doses: 4, daily: true })]);
  });
});

describe('night wake-ups (owner, 7 Dec 2026)', () => {
  // a bare time belongs to night k: from noon on, that evening; before noon, the next morning
  const at = (k: number, t: string) => (t.length > 5 ? t : `${t < '12:00' ? day(k + 1) : day(k)} ${t}`);
  const night = (k: number, sleeps: [string, string][]) => sleeps.map(([a, b]) => sleep(at(k, a), at(k, b)));

  it('a wake-up counts when another sleep follows before 07:00; the morning one does not; a sleep from before 19:00 does', () => {
    const events = [
      // night 0: asleep 18:30 (before 19:00), up 23:00, asleep 23:30 -> 03:00, 03:05 -> 06:40 (short), up for the day 06:40
      sleep(`${day(0)} 18:30`, `${day(0)} 23:00`),
      ...night(0, [
        [`${day(0)} 23:30`, '03:00'],
        ['03:05', '06:40'],
      ]),
      // night 1: one long stretch
      ...night(1, [[`${day(1)} 20:00`, '06:00']]),
      // night 2: up at 05:30, a nap at 06:30 (still the night)
      ...night(2, [
        [`${day(2)} 20:00`, '05:30'],
        ['06:30', '08:00'],
      ]),
      // night 3: two wake-ups
      ...night(3, [
        [`${day(3)} 19:30`, '00:00'],
        ['00:40', '03:00'],
        ['03:30', '07:30'],
      ]),
    ];
    const r = nightsIn(events, '2026-12-01', '2026-12-07', NOW);
    expect(r.n).toBe(4);
    expect(r.wakings).toMatchObject({ median: 2, low: 1, high: 2 }); // 2, 0, 1, 2
    expect(r.shortWakings).toBe(1); // 03:00 -> 03:05
    expect(SHORT_WAKING_MIN).toBe(10);
    // the longest sleep starting in each night: 215, 600, 570, 270 -> median 420
    expect(r.longest!.median).toBe(420);
  });

  it('overlapping sleeps make one stretch; nights with no sleep logged do not count; fewer than 4 nights show nothing', () => {
    const events = [
      ...night(0, [[`${day(0)} 20:00`, '06:00']]),
      sleep(`${day(0)} 21:00`, `${day(0)} 22:00`), // inside the long one: no wake-up
      ...night(1, [[`${day(1)} 20:00`, '06:00']]),
      ...night(2, [[`${day(2)} 20:00`, '06:00']]),
    ];
    const r = nightsIn(events, '2026-12-01', '2026-12-07', NOW);
    expect(r.n).toBe(3);
    expect([r.wakings, r.longest, r.shortWakings]).toEqual([null, null, 0]);
    const four = nightsIn([...events, ...night(3, [[`${day(3)} 20:00`, '06:00']])], '2026-12-01', '2026-12-07', NOW);
    expect(four.wakings).toMatchObject({ median: 0, high: 0 });
    expect(four.longest!.median).toBe(600);
  });
});

// (owner, F17 step 3, 7 Dec 2026) one copy button: the report and the questions as plain text, as in the mockup
describe('the copied text', () => {
  // (feedback #18) beside the nursing length, how it is worked out and that it is not exact; in the copy too
  it('the nursing length says it is an estimate from the time between the presses', () => {
    const events = [0, 1, 2, 3, 4, 5, 6].flatMap((k) => [
      ev({ type: 'feed', detail: 'left', start: `${day(k)} 10:00` }),
      ev({ type: 'feed', detail: 'right', start: `${day(k)} 10:${k % 2 ? '08' : '12'}` }),
      ev({ type: 'feed', detail: 'left', start: `${day(k)} 15:00` }),
      ev({ type: 'feed', detail: 'right', start: `${day(k)} 15:${k % 2 ? '08' : '12'}` }),
    ]);
    const report = visitReport(events, NOW, opts);
    const sections = visitSections(report, '2026-12-08', { nursing: true });
    const row = sections[0]!.rows.find((x) => x.id === 'side')!;
    expect(row).toMatchObject({ value: 'כ-12 דק׳ בכל צד', sub: 'בין 8 ל-12 דק׳ · לפי הזמן בין הלחיצות, הערכה בלבד' });
    expect(visitCopyText({ title: 'לקראת הביקור', report, sections, questions: [] })).toContain('• הנקה: כ-12 דק׳ בכל צד (בין 8 ל-12 דק׳ · לפי הזמן בין הלחיצות, הערכה בלבד)');
    // (review) every side the same length: no range, the note alone
    const same = visitReport(events.map((e) => (e.detail === 'right' ? { ...e, start: `${e.start!.slice(0, 14)}10` } : e)), NOW, opts);
    expect(visitSections(same, '2026-12-08', { nursing: true })[0]!.rows.find((x) => x.id === 'side')).toMatchObject({ value: 'כ-10 דק׳ בכל צד', sub: 'לפי הזמן בין הלחיצות, הערכה בלבד' });
  });
  it('a title, the range with its basis, the questions, a section per card with its rows; rows still waiting are left out', () => {
    const events = [0, 1, 2, 3, 4, 5, 6].flatMap((k) => [
      ev({ type: 'diaper', detail: 'wet', start: `${day(k)} 08:00` }),
      ev({ type: 'diaper', detail: 'both', start: `${day(k)} 12:00` }),
    ]);
    const report = visitReport(events, NOW, opts);
    const sections = visitSections(report, '2026-12-08', { nursing: true });
    const text = visitCopyText({ title: 'לקראת הביקור · התינוק בן חודשיים', report, sections, questions: ['עד מתי ויטמין D?', 'פריחה על הלחי'] });
    expect(text.split('\n')).toEqual([
      'לקראת הביקור · התינוק בן חודשיים',
      'מ-1 עד 7 בדצמבר 2026 (יש רישום ב-7 מתוך 7 ימים)',
      '',
      '❓ שאלות',
      '\u200F• עד מתי ויטמין D?', // (review) an RLM first: a question in Latin letters stays right-to-left when pasted
      '\u200F• פריחה על הלחי',
      '',
      '💧 חיתולים',
      '• פיפי ביום: בדרך כלל 2',
      '• קקי ביום: בדרך כלל 1',
      '• הקקי האחרון: אתמול בסביבות השעה 12:00',
      '',
      '💊 תרופות ותוספים',
      '• ויטמין D: ניתן ב-0 מתוך 7 ימים',
      '',
      'נרשם ע״י ההורים. ״בדרך כלל״ הוא האמצע של הימים, ״בין״ הוא חצי הימים האמצעיים.',
    ]);
    // no questions: no questions section
    expect(visitCopyText({ title: 'לקראת הביקור', report, sections, questions: [] })).not.toContain('❓');
  });
});

