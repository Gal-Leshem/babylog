import { describe, expect, it } from 'vitest';
import { awakeTimes, monthsAfter, moreAnswers } from '../src/shared/questions-data';
import { addDays } from '../src/shared/tz';
import type { BabyEvent } from '../src/shared/types';
import { questionState, QUESTIONS } from '../src/app/questions';
import { insights } from '../src/shared/insights';
import { ev, T } from './helpers';

// (owner, F12, 4 Dec 2026) awake time between sleeps: from 3 months only, the family's own sleeps since then, once stable.
const NOW = T('2026-11-15 14:00'); // the window is Nov 8 .. Nov 14
const sleep = (start: string, end: string): BabyEvent => ev({ type: 'sleep', start, end });

/**
 * A regular day: the night until 06:30, naps 08:00-09:30, 11:30-13:00, 15:15-16:00, the night from 20:00. Awake: the first of
 * the morning 90 min, the morning 120, midday 135, the afternoon 240.
 */
function day(d: string): BabyEvent[] {
  return [
    sleep(`${addDays(d, -1)} 20:00`, `${d} 06:30`),
    sleep(`${d} 08:00`, `${d} 09:30`),
    sleep(`${d} 11:30`, `${d} 13:00`),
    sleep(`${d} 15:15`, `${d} 16:00`),
  ];
}
const week = (from = '2026-11-08', n = 7) => Array.from({ length: n }, (_, i) => day(addDays(from, i))).flat().concat([sleep(`${addDays(from, n - 1)} 20:00`, `${addDays(from, n)} 06:30`)]);
const BORN_LONG_AGO = '2026-08-01'; // 3 months on Nov 1

describe('monthsAfter', () => {
  it('is the same day k months later, or the last day of a shorter month', () => {
    expect(monthsAfter('2026-08-01', 3)).toBe('2026-11-01');
    expect(monthsAfter('2026-08-31', 3)).toBe('2026-11-30');
    expect(monthsAfter('2026-11-30', 3)).toBe('2027-02-28');
    expect(monthsAfter('2027-11-29', 3)).toBe('2028-02-29');
  });
});

describe('awake time between sleeps (F12)', () => {
  it('a regular week after 3 months: the first window, each part, the whole day, and stable', () => {
    const a = awakeTimes(week(), NOW, BORN_LONG_AGO);
    expect(a.ageOk).toBe(true);
    expect(a.first?.median).toBe(90);
    expect(a.parts.map((p) => p.usual?.median)).toEqual([120, 135, 240]);
    expect(a.parts.map((p) => [p.from, p.to])).toEqual([[7, 11], [11, 15], [15, 19]]);
    expect(a.n).toBe(28);
    expect(a.days).toBe(7);
    expect(a.stable).toBe(true);
    expect(moreAnswers(week(), NOW, 20, { birth: BORN_LONG_AGO }).awake).not.toBeNull();
  });

  it('nothing before 3 months, however much is logged; the day of 3 months is given', () => {
    const r = moreAnswers(week(), NOW, 20, { birth: '2026-08-20' });
    expect(r.awake).toBeNull();
    expect(r.awakeGate).toMatchObject({ ageOk: false, from: '2026-11-20', n: 0 });
  });

  it('nothing without a date of birth', () => {
    const r = moreAnswers(week(), NOW, 20, {});
    expect(r.awake).toBeNull();
    expect(r.awakeGate.from).toBeNull();
  });

  it('only sleeps from the day of 3 months count', () => {
    // 3 months on Nov 12: the 12th, 13th and 14th count (4 a day), the days before do not, nor the first window of the
    // 12th: its night began on the 11th
    const a = awakeTimes(week(), NOW, '2026-08-12');
    expect(a.ageOk).toBe(true);
    expect(a.n).toBe(11);
    expect(a.days).toBe(3);
    expect(moreAnswers(week(), NOW, 20, { birth: '2026-08-12' }).progress.awake).toEqual({ have: 11, need: 20 });
  });

  it('enough gaps, all alike, on too few days is not stable', () => {
    // an hour awake between hour-long naps from 07:00 to 19:00: 6 gaps a day, 24 on 4 days, the middle half 0 wide
    const evs: BabyEvent[] = [];
    for (let i = 0; i < 4; i++) {
      const d = addDays('2026-11-11', i);
      for (const h of [7, 9, 11, 13, 15, 17, 19]) evs.push(sleep(`${d} ${String(h).padStart(2, '0')}:00`, `${d} ${String(h + 1).padStart(2, '0')}:00`));
    }
    const a = awakeTimes(evs, NOW, BORN_LONG_AGO);
    expect(a.n).toBe(24);
    expect(a.all).toMatchObject({ low: 60, high: 60 });
    expect(a.days).toBe(4);
    expect(a.stable).toBe(false);
  });

  it('awake times that differ a lot from time to time are not stable', () => {
    const evs: BabyEvent[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays('2026-11-08', i);
      // awake 20 min and 4:30 hours in turn
      evs.push(sleep(`${d} 07:00`, `${d} 08:00`), sleep(`${d} 08:20`, `${d} 09:00`), sleep(`${d} 13:30`, `${d} 14:00`), sleep(`${d} 14:20`, `${d} 15:00`));
    }
    const a = awakeTimes(evs, NOW, BORN_LONG_AGO);
    expect(a.n).toBeGreaterThanOrEqual(20);
    expect(a.stable).toBe(false);
    expect(moreAnswers(evs, NOW, 20, { birth: BORN_LONG_AGO }).awake).toBeNull();
  });

  it('night wakings, very short or very long gaps, short dozes and overlaps are not counted', () => {
    const d = '2026-11-10';
    const count = (evs: BabyEvent[]) => awakeTimes(evs, NOW, BORN_LONG_AGO).n;
    expect(count([sleep(`${d} 20:00`, `${d} 23:00`), sleep(`${d} 23:30`, `${addDays(d, 1)} 03:00`)])).toBe(0); // a night waking
    expect(count([sleep(`${d} 09:00`, `${d} 10:00`), sleep(`${d} 10:10`, `${d} 11:00`)])).toBe(0); // 10 minutes
    expect(count([sleep(`${d} 08:00`, `${d} 08:30`), sleep(`${d} 15:00`, `${d} 16:00`)])).toBe(0); // 6:30 hours: a missed sleep
    expect(count([sleep(`${d} 09:00`, `${d} 10:00`), sleep(`${d} 11:00`, `${d} 11:10`), sleep(`${d} 12:30`, `${d} 13:30`)])).toBe(0); // a 10-minute doze
    expect(count([sleep(`${d} 09:00`, `${d} 10:30`), sleep(`${d} 10:00`, `${d} 11:00`)])).toBe(0); // overlapping
    // a sleep inside a longer one: no wake-up between it and the next sleep that still falls inside the long one
    expect(count([sleep(`${d} 09:00`, `${d} 13:00`), sleep(`${d} 09:30`, `${d} 10:00`), sleep(`${d} 11:00`, `${d} 12:00`)])).toBe(0);
    expect(count([sleep(`${d} 09:00`, `${d} 10:00`), sleep(`${d} 11:00`, `${d} 12:00`)])).toBe(1); // a plain hour awake counts
  });

  it('the first window of the morning only after a night of 2 hours or more that ends 05:00 to 10:00', () => {
    const d = '2026-11-10';
    const a = (evs: BabyEvent[]) => awakeTimes(evs, NOW, BORN_LONG_AGO);
    // a night sleep of 3 hours ending 07:30: the first window
    expect(a([sleep(`${d} 04:30`, `${d} 07:30`), sleep(`${d} 09:00`, `${d} 10:00`)]).first).toBeNull(); // one gap only: below the minimum
    expect(a([sleep(`${d} 04:30`, `${d} 07:30`), sleep(`${d} 09:00`, `${d} 10:00`)]).parts[0]!.n).toBe(0);
    // a sleep of 1:30 that began at night and ended 07:30 is no night: the gap is a morning one
    const short = a([sleep(`${d} 06:00`, `${d} 07:30`), sleep(`${d} 09:00`, `${d} 10:00`)]);
    expect(short.parts[0]!.n).toBe(1);
    expect(short.n).toBe(1);
    // a night that ends at 10:15 is no first window either: the gap is a morning one
    const late = a([sleep(`${addDays(d, -1)} 22:00`, `${d} 10:15`), sleep(`${d} 12:00`, `${d} 13:00`)]);
    expect(late.parts[0]!.n).toBe(1);
  });

  it('the question is not ready while the gate gives a reason, even with enough gaps', () => {
    const q = QUESTIONS.find((x) => x.id === 'awake')!;
    const data = (birth?: string) => ({ ins: insights(week(), NOW, 20), more: moreAnswers(week(), NOW, 20, { birth }) });
    expect(questionState(q, data(BORN_LONG_AGO), undefined)).toEqual({ ready: true, shown: true });
    expect(q.gate!(data(BORN_LONG_AGO))).toBeNull();
    // not 3 months yet: 28 gaps would be enough, but none count and the reason is the age
    expect(questionState(q, data('2026-08-20'), undefined)).toEqual({ ready: false, shown: false });
    expect(q.gate!(data('2026-08-20'))).toContain('20.11.2026');
    expect(q.gate!(data(undefined))).toContain('תאריך הלידה');
    // turned on by hand it is shown, waiting
    expect(questionState(q, data('2026-08-20'), 'on')).toEqual({ ready: false, shown: true });
    // enough gaps but not stable: the count alone would make it ready, the gate does not
    const wide: BabyEvent[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays('2026-11-08', i);
      wide.push(sleep(`${d} 07:00`, `${d} 08:00`), sleep(`${d} 08:20`, `${d} 09:00`), sleep(`${d} 13:30`, `${d} 14:00`), sleep(`${d} 14:20`, `${d} 15:00`));
    }
    const w = { ins: insights(wide, NOW, 20), more: moreAnswers(wide, NOW, 20, { birth: BORN_LONG_AGO }) };
    expect(w.more.progress.awake.have).toBeGreaterThanOrEqual(w.more.progress.awake.need);
    expect(questionState(q, w, undefined)).toEqual({ ready: false, shown: false });
    expect(q.gate!(w)).toContain('הדפוס יתייצב');
  });
});
