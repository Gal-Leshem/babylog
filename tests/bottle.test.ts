import { describe, expect, it } from 'vitest';
import { bottleDetail, eaten, feedingOf, measures, parseBottle, startMl } from '../src/shared/bottle';

describe('bottle detail (F18)', () => {
  it('reads and writes the kind and the amounts', () => {
    expect(parseBottle('formula:90')).toEqual({ kind: 'formula', given: 90, left: 0 });
    expect(parseBottle('expressed:120:30')).toEqual({ kind: 'expressed', given: 120, left: 30 });
    expect(bottleDetail({ kind: 'formula', given: 90, left: 0 })).toBe('formula:90');
    expect(bottleDetail({ kind: 'expressed', given: 120, left: 30 })).toBe('expressed:120:30');
    expect(eaten({ kind: 'expressed', given: 120, left: 30 })).toBe(90);
    // 'formula' alone was refused before F22; the owner made it a bottle without a measured amount (see the test below)
    for (const bad of ['', 'formula:', 'formulaX', 'formula:4', 'formula:501', 'formula:90:91', 'cow:90', 'formula:090x', 'formula:90:-1']) expect(parseBottle(bad)).toBeNull();
  });
  it('(owner, F22) a bottle without a measured amount is the kind alone; it eats no ml', () => {
    expect(parseBottle('formula')).toEqual({ kind: 'formula', given: null, left: 0 });
    expect(parseBottle('expressed')).toEqual({ kind: 'expressed', given: null, left: 0 });
    expect(bottleDetail({ kind: 'formula', given: null, left: 0 })).toBe('formula');
    expect(eaten({ kind: 'formula', given: null, left: 0 })).toBeNull();
  });
  it('(owner, F22) a kind measures unless set to "ללא מדידה": a kind already on keeps measuring (no silent change)', () => {
    const f = feedingOf({ feeding: { breast: true, expressed: true, formula: true, expressedMl: 60, formulaMl: 120 } });
    expect([measures(f, 'formula'), startMl(f, 'formula')]).toEqual([true, 120]);
    const g = { ...f, formulaMeasure: false, expressedMeasure: true };
    expect([measures(g, 'formula'), startMl(g, 'formula')]).toEqual([false, null]);
    expect([measures(g, 'expressed'), startMl(g, 'expressed')]).toEqual([true, 60]);
  });
  it('families without feeding settings breastfeed only', () => {
    expect(feedingOf({})).toMatchObject({ breast: true, expressed: false, formula: false });
    expect(feedingOf({ feeding: { breast: false, expressed: false, formula: true, expressedMl: 60, formulaMl: 150 } }).formulaMl).toBe(150);
  });
});
