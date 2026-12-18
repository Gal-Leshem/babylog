import { describe, expect, it } from 'vitest';
import { nextSide } from '../src/shared/domain';
import { parsePump, pumpAmountText, pumpDay, pumpDetail, pumpedSide, pumpOn } from '../src/shared/pump';
import { eventLabel, kindOf, kindVariant, setPumpIcon, KIND_ICON } from '../src/app/labels';
import { iconOf } from '../src/app/icons';
import { QUESTIONS } from '../src/app/questions';
import { babyWords } from '../src/app/words';
import { ev } from './helpers';

// (owner, F30, 15 Dec 2026) pumping with a side: the detail, the next side, the labels and the drawings.

describe('the pump detail', () => {
  it('is the side, and later the ml (5-500); anything else is not a pump', () => {
    expect(parsePump('left')).toEqual({ side: 'left', ml: null, min: null });
    expect(parsePump('both:120')).toEqual({ side: 'both', ml: 120, min: null });
    for (const bad of ['', 'middle', 'left:', 'left:4', 'left:501', 'right:1.5', 'LEFT']) expect(parsePump(bad), bad).toBeNull();
    expect(pumpDetail({ side: 'right', ml: null })).toBe('right');
    expect(pumpDetail({ side: 'right', ml: 90 })).toBe('right:90');
  });

  it('(F32) and the minutes it lasted (1-180), with the ml or alone (the ml left empty)', () => {
    expect(parsePump('left:120:15')).toEqual({ side: 'left', ml: 120, min: 15 });
    expect(parsePump('right::20')).toEqual({ side: 'right', ml: null, min: 20 });
    expect(parsePump('both::180')).toEqual({ side: 'both', ml: null, min: 180 });
    for (const bad of ['left::', 'left::0', 'left::181', 'left:120:', 'left:4:10', 'left:12:3:1', 'left::1.5', ':15']) expect(parsePump(bad), bad).toBeNull();
    // a pump written before F32 stays as it was; the minutes are written only when there are some
    expect(pumpDetail({ side: 'left', ml: 120, min: null })).toBe('left:120');
    expect(pumpDetail({ side: 'left', ml: 120, min: 15 })).toBe('left:120:15');
    expect(pumpDetail({ side: 'left', ml: null, min: 15 })).toBe('left::15');
    for (const d of ['left', 'left:120', 'left:120:15', 'left::15']) expect(pumpDetail(parsePump(d)!), d).toBe(d);
    expect(pumpAmountText({ side: 'left', ml: 120, min: 15 })).toBe('120 מ״ל · 15 דק׳');
    expect(pumpAmountText({ side: 'left', ml: null, min: 15 })).toBe('15 דק׳');
    expect(pumpAmountText({ side: 'left', ml: null, min: null })).toBe('');
    // the next side and the day's count read a pump with minutes as any other
    expect(pumpedSide({ type: 'pump', detail: 'right::20' })).toBe('right');
    expect(pumpDay([ev({ type: 'pump', detail: 'left::20', start: '2026-11-14 08:00' }), ev({ type: 'pump', detail: 'left:90:10', start: '2026-11-14 09:00' })], '2026-11-14')).toEqual({ times: 2, ml: 90, measured: 1 });
  });

  it('is off until the parents turn it on', () => {
    expect(pumpOn({})).toBe(false);
    expect(pumpOn({ feeding: { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 } })).toBe(false);
    expect(pumpOn({ feeding: { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90, pump: true } })).toBe(true);
  });
});

describe('(owner) the next side is the opposite of the side emptied last, by nursing or by a pump from one side', () => {
  const feed = (detail: string, start: string) => ev({ type: 'feed', detail, start });
  const pump = (detail: string, start: string) => ev({ type: 'pump', detail, start });

  it('a pump from one side after nursing moves the next side', () => {
    expect(nextSide([feed('left', '2026-11-14 08:00')])).toBe('right');
    expect(nextSide([feed('left', '2026-11-14 08:00'), pump('right', '2026-11-14 08:30')])).toBe('left');
    expect(nextSide([feed('left', '2026-11-14 08:00'), pump('right:80', '2026-11-14 08:30')])).toBe('left');
  });

  it('"both" changes nothing; a pump alone gives a next side too', () => {
    expect(nextSide([feed('left', '2026-11-14 08:00'), pump('both', '2026-11-14 09:00')])).toBe('right');
    expect(nextSide([pump('left', '2026-11-14 09:00')])).toBe('right');
    expect(nextSide([pump('both', '2026-11-14 09:00')])).toBeNull();
  });

  it('goes by the entries’ time: a pump entered late with an earlier time stays in the past; the same minute: the later entry', () => {
    expect(nextSide([feed('left', '2026-11-14 09:00'), pump('left', '2026-11-14 08:00')])).toBe('right');
    expect(nextSide([feed('left', '2026-11-14 09:00'), pump('left', '2026-11-14 09:00')])).toBe('right');
    expect(nextSide([pump('left', '2026-11-14 09:00'), feed('right', '2026-11-14 09:00')])).toBe('left');
  });

  it('a deleted pump does not count', () => {
    expect(nextSide([feed('left', '2026-11-14 08:00'), ev({ type: 'pump', detail: 'right', start: '2026-11-14 08:30', deleted: true })])).toBe('right');
  });

  it('pumpedSide: one side only', () => {
    expect(pumpedSide({ type: 'pump', detail: 'left:50' })).toBe('left');
    expect(pumpedSide({ type: 'pump', detail: 'both' })).toBeNull();
    expect(pumpedSide({ type: 'feed', detail: 'left' })).toBeNull();
  });
});

describe('pumps in a day', () => {
  it('counts the pumps and sums only the amounts entered', () => {
    const d = [
      ev({ type: 'pump', detail: 'left:100', start: '2026-11-14 08:00' }),
      ev({ type: 'pump', detail: 'both', start: '2026-11-14 12:00' }),
      ev({ type: 'pump', detail: 'right:60', start: '2026-11-14 16:00' }),
      ev({ type: 'pump', detail: 'right:60', start: '2026-11-14 18:00', deleted: true }),
      ev({ type: 'pump', detail: 'left:70', start: '2026-11-13 23:00' }),
    ];
    expect(pumpDay(d, '2026-11-14')).toEqual({ times: 3, ml: 160, measured: 2 });
  });
});

describe('labels and drawings', () => {
  it('names the side and the ml; right is the drawing mirrored, both the drawing and its mirror', () => {
    const r = ev({ type: 'pump', detail: 'right:120', start: '2026-11-14 08:00' });
    expect(kindOf(r)).toBe('pump_right');
    expect(eventLabel(r)).toBe('שאיבה ימין · 120 מ״ל');
    expect(eventLabel(ev({ type: 'pump', detail: 'both', start: '2026-11-14 08:00' }))).toBe('שאיבה משני הצדדים');
    expect(eventLabel(ev({ type: 'pump', detail: 'right:120:15', start: '2026-11-14 08:00' }))).toBe('שאיבה ימין · 120 מ״ל · 15 דק׳');
    expect(eventLabel(ev({ type: 'pump', detail: 'left::15', start: '2026-11-14 08:00' }))).toBe('שאיבה שמאל · 15 דק׳');
    expect(kindVariant('pump_right')).toBe('right');
    expect(kindVariant('pump_both')).toBe('pair');
    expect(iconOf(KIND_ICON.pump_left)!.mirror).toBe(false);
    expect(iconOf(KIND_ICON.pump_left, 'right')!.mirror).toBe(true);
  });

  it('each phone picks one of the three drawings; anything else is drawing a', () => {
    setPumpIcon('🥛');
    expect(iconOf(KIND_ICON.pump_left)!.id).toBe('pump_b');
    expect(KIND_ICON.pump_both).toBe('🥛🥛');
    setPumpIcon('🐸');
    expect(iconOf(KIND_ICON.pump_left)!.id).toBe('pump_a');
    setPumpIcon(undefined);
  });
});

describe('the side-balance card', () => {
  it('(owner) says the next-side rule for pumps only when pumping is on', () => {
    const q = QUESTIONS.find((x) => x.id === 'sides')!;
    const f = { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 };
    const text = (pump: boolean) => q.about!(babyWords(undefined), { ...f, pump }).map((x) => x.text).join(' ');
    expect(text(true)).toContain('שאיבה מצד אחד');
    expect(text(false)).not.toContain('שאיבה');
  });
});
