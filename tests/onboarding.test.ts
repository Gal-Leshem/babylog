import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, isNewFamily } from '../src/shared/types';

// (F27, owner) the first-run screen asks everything only for a family never set up; a phone joining one only says who it is
describe('isNewFamily', () => {
  it('a fresh sheet (default settings) is a new family', () => {
    expect(isNewFamily(DEFAULT_SETTINGS)).toBe(true);
  });
  it('a family set up before F27 (its baby has a name) is not', () => {
    expect(isNewFamily({ ...DEFAULT_SETTINGS, babyName: 'Baby' })).toBe(false);
  });
  it('a family set up with F27 (sex required) is not, even if the name was left as the default', () => {
    expect(isNewFamily({ ...DEFAULT_SETTINGS, babySex: 'girl' })).toBe(false);
  });
  it('a date of birth alone also marks the family as set up', () => {
    expect(isNewFamily({ ...DEFAULT_SETTINGS, babyBirth: '2026-10-01' })).toBe(false);
  });
  it('a family set up before F27 that kept the default baby name is not: its parents, feeding or tummy time say so', () => {
    expect(isNewFamily({ ...DEFAULT_SETTINGS, parents: ['A', 'B'] })).toBe(false);
    expect(isNewFamily({ ...DEFAULT_SETTINGS, feeding: { breast: true, expressed: false, formula: true, expressedMl: 60, formulaMl: 90 } })).toBe(false);
    expect(isNewFamily({ ...DEFAULT_SETTINGS, tummy: { on: true, goal: 3 } })).toBe(false);
  });
});
