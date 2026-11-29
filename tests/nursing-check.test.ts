import { describe, expect, it } from 'vitest';
import { bucketLabels, nursingCheck, nursingCheckLines } from '../src/shared/nursing-check';
import type { BabyEvent } from '../src/shared/types';
import { ev } from './helpers';

// The check is a pure function of the events (no "now"), so fixed dates are safe here.
const L = (start: string) => ev({ type: 'feed', detail: 'left', start });
const R = (start: string) => ev({ type: 'feed', detail: 'right', start });

describe('nursingCheck (F20 feasibility, temporary)', () => {
  it('measures a switch to the other side with nothing between, and leaves out switches with an entry between', () => {
    const events: BabyEvent[] = [
      L('2026-11-10 10:00'),
      R('2026-11-10 10:12'), // measured: 12
      L('2026-11-10 13:00'),
      ev({ type: 'diaper', detail: 'pee', start: '2026-11-10 13:05' }),
      R('2026-11-10 13:10'), // a diaper between: not a pair
      L('2026-11-10 16:00'),
      L('2026-11-10 16:08'), // same side: not a pair
    ];
    const c = nursingCheck(events, 20);
    // the right side of one feeding and the left of the next (hours later) is a switch too: it lands in "90 and up"
    expect(c.pairs.slice(0, -1).reduce((a, b) => a + b, 0)).toBe(1);
    expect(c.pairs[3]).toBe(1); // "10 to 14"
    expect(c.pairs.at(-1)).toBe(2);
    expect(c.caps[0]).toMatchObject({ cap: 20, n: 1, days: 1, median: 12 });
    expect(c).toMatchObject({ days: 1, presses: 6, feedings: 3, single: 0, multi: 3, withThird: 0 });
  });

  it('a wake-up between two presses is an entry between (both moments of a sleep count)', () => {
    const events = [
      L('2026-11-10 10:00'),
      ev({ type: 'sleep', start: '2026-11-10 08:00', end: '2026-11-10 10:05' }),
      R('2026-11-10 10:15'),
    ];
    expect(nursingCheck(events, 20).caps[2]!.n).toBe(0);
  });

  it('counts switches over 20 minutes (owner: to see whether sides that long happen at all) and keeps them out of the 20 cap', () => {
    const events = [L('2026-11-10 10:00'), R('2026-11-10 10:25'), L('2026-11-10 14:00'), R('2026-11-10 14:45'), L('2026-11-10 18:00'), R('2026-11-10 18:01')];
    const c = nursingCheck(events, 20);
    const labels = bucketLabels();
    expect(c.pairs[labels.indexOf('21 עד 29')]).toBe(1);
    expect(c.pairs[labels.indexOf('40 עד 59')]).toBe(1);
    expect(c.pairs[labels.indexOf('0 עד 1')]).toBe(1); // a quick switch
    expect(c.caps.map((s) => s.n)).toEqual([0, 1, 1]); // 1 minute is under the minimum; 25 within 30; 45 over 40
    expect(nursingCheckLines(c).join('\n')).toContain('מהם 21 עד 59 דק׳: 2');
  });

  it('splits day and night, and the first and second half of the days', () => {
    const events = [
      L('2026-11-10 10:00'), R('2026-11-10 10:10'), // day, first half
      L('2026-11-10 23:00'), R('2026-11-10 23:06'), // night, first half
      L('2026-11-11 10:00'), R('2026-11-11 10:14'), // day, second half
    ];
    const s = nursingCheck(events, 20).caps[0]!;
    expect(s.day).toEqual({ n: 2, median: 12 });
    expect(s.night).toEqual({ n: 1, median: 6 });
    expect(s.firstHalf).toEqual({ n: 2, median: 8 });
    expect(s.secondHalf).toEqual({ n: 1, median: 14 });
  });

  it('a bottle is a feeding press but never part of a pair, and deleted rows are ignored', () => {
    const events = [
      L('2026-11-10 10:00'),
      ev({ type: 'bottle', detail: 'formula:120:0', start: '2026-11-10 10:10' }),
      R('2026-11-10 10:20'),
      { ...R('2026-11-10 10:05'), deleted: true },
    ];
    const c = nursingCheck(events, 20);
    expect(c.pairs.reduce((a, b) => a + b, 0)).toBe(0);
    expect(c).toMatchObject({ presses: 2, bottles: 1, feedings: 1, multi: 1 });
    expect(c.allGaps[bucketLabels().indexOf('10 עד 14')]).toBe(2);
  });

  it('the copied text holds no dates or times of day', () => {
    const text = nursingCheckLines(nursingCheck([L('2026-11-10 10:00'), R('2026-11-10 10:12')], 20)).join('\n');
    expect(text).not.toMatch(/2026|\d{1,2}:\d{2}/);
  });
});
