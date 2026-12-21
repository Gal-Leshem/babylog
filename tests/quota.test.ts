import { describe, expect, it } from 'vitest';
import { DAILY_PROPS_QUOTA, lastCounted, propsEstimate, quotaCheck } from '../src/shared/quota';

describe('the shared daily quota (owner, family servers)', () => {
  it('estimates property calls from the counted requests, operations and phones', () => {
    expect(propsEstimate({ requests: 500, ops: 40, phones: 2 })).toBe(500 + 80);
  });
  it('warns above 75% of the quota, and names a family far above the others (only with three servers or more)', () => {
    expect(quotaCheck([{ label: 'שלנו', calls: 1500 }, { label: 'א', calls: 1200 }])).toEqual({ total: 2700, share: 2700 / DAILY_PROPS_QUOTA, over: false, heavy: [] });
    expect(quotaCheck([{ label: 'שלנו', calls: 30_000 }, { label: 'א', calls: 8_000 }]).over).toBe(true);
    expect(quotaCheck([{ label: 'שלנו', calls: 1500 }, { label: 'א', calls: 1200 }, { label: 'ב', calls: 9000 }]).heavy).toEqual(['ב']);
    expect(quotaCheck([{ label: 'א', calls: 100 }, { label: 'ב', calls: 9000 }]).heavy).toEqual([]); // two servers: no median to speak of
    expect(quotaCheck([{ label: 'א', calls: null }, { label: 'ב', calls: 1000 }]).total).toBe(1000); // a server that did not answer
  });
  it('takes the last whole day with counts, never today: after midnight yesterday may not have been sent yet (owner)', () => {
    const d = (date: string, requests: number, phones = requests ? 1 : 0) => ({ date, requests, ops: 0, phones });
    const [mon, tue, wed] = [d('2026-12-20', 500, 2), d('2026-12-21', 300), d('2026-12-22', 9)];
    expect(lastCounted([mon, tue, wed])).toEqual({ day: tue, yesterday: true });
    expect(lastCounted([mon, d('2026-12-21', 0), wed])).toEqual({ day: mon, yesterday: false });
    expect(lastCounted([d('2026-12-20', 0), d('2026-12-21', 0), wed])).toBeNull(); // only today: still counting
    expect(lastCounted([])).toBeNull();
  });
});
