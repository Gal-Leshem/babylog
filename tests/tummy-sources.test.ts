import { describe, expect, it } from 'vitest';
import { AMOUNTS, BANDS, CHECKED, OWN_PACE, bandAt } from '../src/app/tummy-sources';

// (owner, F21) public information only from authoritative sources, each with its link and date (F21b keeps them current)
describe('tummy time sources', () => {
  const all = [OWN_PACE.source, ...BANDS.map((b) => b.source), ...AMOUNTS.map((a) => a.source)];
  it('every source has an https link to an authoritative site and a date', () => {
    for (const s of all) {
      expect(s.url).toMatch(/^https:\/\/(me\.health\.gov\.il|www\.healthychildren\.org|www\.who\.int)\//);
      expect(s.date).toMatch(/^\d{1,2}\.\d{1,2}\.\d{4}$/);
      expect(s.who.length).toBeGreaterThan(0);
    }
    expect(CHECKED).toMatch(/^\d{1,2}\.\d{1,2}\.\d{4}$/);
  });
  it('a translation says so: every English page is marked as translated', () => {
    for (const s of all) expect(Boolean(s.translated)).toBe(!s.url.includes('health.gov.il'));
  });
  it('the bands run in order from birth, each with quotes', () => {
    expect(BANDS[0]!.fromDay).toBe(0);
    for (let i = 1; i < BANDS.length; i++) expect(BANDS[i]!.fromDay).toBeGreaterThan(BANDS[i - 1]!.fromDay);
    for (const b of BANDS) expect(b.quotes.length).toBeGreaterThan(0);
  });
  it('opens at the band of the age; no date of birth: the first; past the last: the last', () => {
    expect([null, 0, 41, 42, 50, 91, 200, 300, 400, 600, 2000].map(bandAt)).toEqual([0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 6]);
  });
});
