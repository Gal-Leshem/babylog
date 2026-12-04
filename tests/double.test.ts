import { describe, expect, it } from 'vitest';
import { DOUBLE_MIN, agoText, doubleOf, doubleText, keptText } from '../src/app/double';
import { parseLocal } from '../src/shared/tz';
import { ev } from './helpers';

// (owner, F1, 4 Dec 2026) both parents logged the same thing: exactly the same kind, the other parent only, 5 minutes
const mine = (p: Partial<Parameters<typeof ev>[0]> = {}) => ev({ id: 'm', type: 'diaper', detail: 'wet', start: '2026-12-04 03:12', user: 'Me', ...p });
const other = (p: Partial<Parameters<typeof ev>[0]> = {}) => ev({ id: 'o', type: 'diaper', detail: 'wet', start: '2026-12-04 03:10', user: 'Other', ...p });

describe('doubleOf', () => {
  it('the other parent logged exactly the same kind a little before: that entry', () => {
    expect(doubleOf([other(), mine()], 'm', 'Me')?.id).toBe('o');
  });

  it('exactly the same kind only (owner): פיפי is not קקי nor פיפי + קקי; the other nursing side is a switch', () => {
    expect(doubleOf([other({ detail: 'poop' }), mine()], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ detail: 'both' }), mine()], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ type: 'feed', detail: 'right' }), mine({ type: 'feed', detail: 'left' })], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ type: 'feed', detail: 'left' }), mine({ type: 'feed', detail: 'left' })], 'm', 'Me')?.id).toBe('o');
    expect(doubleOf([other({ type: 'bottle', detail: 'formula:120:0' }), mine({ type: 'bottle', detail: 'expressed:90:0' })], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ type: 'bottle', detail: 'formula:120:0' }), mine({ type: 'bottle', detail: 'formula:90:0' })], 'm', 'Me')?.id).toBe('o');
    expect(doubleOf([other({ type: 'activity', detail: 'tummy:3' }), mine({ type: 'activity', detail: 'tummy:2' })], 'm', 'Me')?.id).toBe('o');
  });

  it("the other parent only (owner): this parent's own entry before is not a double", () => {
    expect(doubleOf([other({ user: 'Me' }), mine()], 'm', 'Me')).toBeNull();
  });

  it(`up to ${DOUBLE_MIN} minutes apart (owner), not more`, () => {
    expect(doubleOf([other({ start: '2026-12-04 03:07' }), mine()], 'm', 'Me')?.id).toBe('o');
    expect(doubleOf([other({ start: '2026-12-04 03:06' }), mine()], 'm', 'Me')).toBeNull();
  });

  it('only the later of the two is warned, so the two phones never both delete (same minute: by id)', () => {
    expect(doubleOf([other({ start: '2026-12-04 03:13' }), mine()], 'm', 'Me')).toBeNull();
    const a = mine({ id: 'a', start: '2026-12-04 03:12' });
    const b = other({ id: 'b', start: '2026-12-04 03:12' });
    expect(doubleOf([a, b], 'b', 'Other')?.id).toBe('a');
    expect(doubleOf([a, b], 'a', 'Me')).toBeNull();
  });

  it('deleted entries, sleep and medicines are never doubles; nor an entry not (or no longer) on the phone', () => {
    expect(doubleOf([other({ deleted: true }), mine()], 'm', 'Me')).toBeNull();
    expect(doubleOf([other(), mine({ deleted: true })], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ type: 'medicine', detail: 'x' }), mine({ type: 'medicine', detail: 'x' })], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ type: 'vitamin_d', detail: '' }), mine({ type: 'vitamin_d', detail: '' })], 'm', 'Me')).toBeNull();
    expect(doubleOf([other({ type: 'sleep', detail: '' }), mine({ type: 'sleep', detail: '' })], 'm', 'Me')).toBeNull();
    expect(doubleOf([other()], 'm', 'Me')).toBeNull();
  });
});

describe('wording', () => {
  const at = (s: string, secs = 0) => parseLocal(s) + secs * 1000;
  it('how long ago, in minutes', () => {
    expect(agoText('2026-12-04 03:10', at('2026-12-04 03:10', 40))).toBe('לפני רגע');
    expect(agoText('2026-12-04 03:10', at('2026-12-04 03:11', 5))).toBe('לפני דקה');
    expect(agoText('2026-12-04 03:10', at('2026-12-04 03:12', 30))).toBe('לפני 2 דק׳');
  });
  it('the name is isolated (a Latin name must not reorder the sentence)', () => {
    expect(doubleText(other(), at('2026-12-04 03:12'))).toBe('כבר נרשם ע״י ⁨Other⁩ לפני 2 דק׳');
    expect(keptText(other())).toBe('נמחק · נשאר הרישום של ⁨Other⁩');
  });
});
