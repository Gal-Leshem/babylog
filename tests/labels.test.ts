import { describe, expect, it } from 'vitest';
import { KINDS, KIND_ICON, KIND_LABEL, errorText, rejectedText, eventLabel, kindOf, mlWithUnmeasured, toneOf, toggleFilter, inFilter } from '../src/app/labels';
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

// (owner, F24) by day each kind has its own colour family; both nursing sides one, every medicine one
describe('tones', () => {
  it('each kind maps to its colour family', () => {
    expect(toneOf(kindOf(ev('feed', 'left')))).toBe('feed');
    expect(toneOf(kindOf(ev('feed', 'right')))).toBe('feed');
    expect(toneOf(kindOf(ev('bottle', 'formula:120')))).toBe('bottle');
    expect(toneOf(kindOf(ev('bottle', 'expressed')))).toBe('bottle');
    expect(toneOf(kindOf(ev('diaper', 'wet')))).toBe('wet');
    expect(toneOf(kindOf(ev('diaper', 'poop')))).toBe('poop');
    expect(toneOf(kindOf(ev('diaper', 'both')))).toBe('both');
    expect(toneOf(kindOf(ev('sleep')))).toBe('sleep');
    expect(toneOf(kindOf(ev('vitamin_d')))).toBe('meds');
    expect(toneOf(kindOf(ev('medicine', 'm1')))).toBe('meds');
    expect(toneOf(kindOf(ev('activity', 'tummy:5')))).toBe('tummy');
    expect(toneOf(kindOf(ev('something_new')))).toBe('other');
  });
});

// (owner, F24, 6 Dec) history filters: toggles, several kinds together
describe('history filters', () => {
  it('none on is everything; "הכל" turns every kind off; the last kind turned off is "הכל" again', () => {
    expect(toggleFilter([], 'feed')).toEqual(['feed']);
    expect(toggleFilter(['feed'], 'sleep')).toEqual(['feed', 'sleep']);
    expect(toggleFilter(['feed', 'sleep'], 'feed')).toEqual(['sleep']);
    expect(toggleFilter(['sleep'], 'sleep')).toEqual([]);
    expect(toggleFilter(['feed', 'sleep'], 'all')).toEqual([]);
  });
  it('an entry shows when any kind that is on holds it', () => {
    expect(inFilter([], ev('diaper', 'wet'))).toBe(true);
    expect(inFilter(['feed', 'sleep'], ev('sleep'))).toBe(true);
    expect(inFilter(['feed', 'sleep'], ev('bottle', 'formula'))).toBe(true);
    expect(inFilter(['feed', 'sleep'], ev('diaper', 'wet'))).toBe(false);
    expect(inFilter(['vitamin_d'], ev('medicine', 'm1'))).toBe(true);
  });
});

describe('errorText (copy review, stage 2)', () => {
  it('an unknown refusal does not repeat "לא נשמר" after the toast\'s own "לא נשמר:"', () => {
    const toast = `לא נשמר: ${errorText('something_new')}`;
    expect(toast).toBe('לא נשמר: השרת לא קיבל את הבקשה');
    expect(toast.match(/לא נשמר/g)).toHaveLength(1);
  });
  it('a known refusal and a known detail keep their own text', () => {
    expect(errorText('not_found')).toBe('הרישום לא נמצא, אולי נמחק במכשיר השני');
    expect(errorText('invalid_event', 'note too long')).toBe('ההערה ארוכה מדי');
  });
});

describe('rejectedText (the banner of a refused change)', () => {
  it('says the reason in Hebrew, never the server\'s code', () => {
    expect(rejectedText('invalid_event: start is in the future')).toBe('שינוי אחד לא נשמר: השעה בעתיד.');
    expect(rejectedText('invalid_event')).toBe('שינוי אחד לא נשמר: משהו ברישום לא תקין. אפשר לפתוח אותו ולבדוק.');
    expect(rejectedText('weird_thing: x')).not.toMatch(/[a-z_]{3,}/);
  });
});
