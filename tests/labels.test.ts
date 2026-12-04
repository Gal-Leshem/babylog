import { describe, expect, it } from 'vitest';
import { KINDS, KIND_ICON, KIND_LABEL, eventLabel, kindOf, mlWithUnmeasured } from '../src/app/labels';
import { EVENT_TYPES, type BabyEvent, type EventType } from '../src/shared/types';

const ev = (type: string, detail = ''): BabyEvent =>
  ({ id: 'x', type: type as EventType, detail, start: '2026-11-30 10:00', end: '', user: 'A', source: 'app', note: '', created: '', edited: '', deleted: false }) as BabyEvent;

describe('kinds', () => {
  // (F21) a phone a version behind showed any unknown type as vitamin D
  it('an unknown type is a neutral entry, never vitamin D, and is not offered as a choice', () => {
    expect(kindOf(ev('something_new'))).toBe('other');
    expect(eventLabel(ev('something_new'))).toBe('רישום');
    expect(KIND_ICON.other).not.toBe(KIND_ICON.vitamin_d);
    expect(KINDS).not.toContain('other');
  });
  it('every known type has its own kind, never the neutral one', () => {
    for (const t of EVENT_TYPES) expect(kindOf(ev(t, t === 'feed' ? 'left' : t === 'diaper' ? 'wet' : t === 'bottle' ? 'formula:120:0' : ''))).not.toBe('other');
    expect(kindOf(ev('vitamin_d'))).toBe('vitamin_d');
    expect(KIND_LABEL[kindOf(ev('medicine', 'm1'))]).toBe('תרופה');
  });

  it('(owner, F22) a bottle without an amount is named without ml; a day with some says so beside the ml', () => {
    expect(eventLabel(ev('bottle', 'formula'))).toBe('בקבוק תמ״ל');
    expect(eventLabel(ev('bottle', 'formula:120:30'))).toBe('בקבוק תמ״ל · 90 מ״ל');
    expect(mlWithUnmeasured(180, 0, 3)).toBe('180');
    expect(mlWithUnmeasured(180, 2, 5)).toBe('180 (ועוד 2 ללא מדידה)');
    expect(mlWithUnmeasured(180, 1, 3)).toBe('180 (ועוד בקבוק ללא מדידה)');
    expect(mlWithUnmeasured(0, 3, 3)).toBe('ללא מדידה');
  });
});
