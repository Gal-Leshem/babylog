import { describe, expect, it } from 'vitest';
import { TUMMY_MINUTES, activityDetail, minutesText, parseActivity, tummyDay, tummyOf } from '../src/shared/activity';
import { ev } from './helpers';

describe('(F21) tummy time', () => {
  it('reads and writes its detail; minutes 0 to 60 of a known activity only', () => {
    expect(parseActivity('tummy:3')).toEqual({ id: 'tummy', minutes: 3 });
    expect(parseActivity('tummy:0')).toEqual({ id: 'tummy', minutes: 0 });
    for (const bad of ['', 'tummy', 'tummy:61', 'tummy:3:1', 'walk:3', 'tummy:x']) expect(parseActivity(bad)).toBeNull();
    for (const m of TUMMY_MINUTES) expect(parseActivity(activityDetail({ id: 'tummy', minutes: m }))).toEqual({ id: 'tummy', minutes: m });
  });
  it('words for the minutes', () => {
    expect([0, 1, 2, 15].map(minutesText)).toEqual(['פחות מדקה', 'דקה', '2 דק׳', '15 דק׳']);
  });
  it('a day: how many times and the minutes together; deleted entries and other days do not count', () => {
    const events = [
      ev({ type: 'activity', detail: 'tummy:2', start: '2026-11-30 07:00' }),
      ev({ type: 'activity', detail: 'tummy:0', start: '2026-11-30 09:00' }),
      ev({ type: 'activity', detail: 'tummy:5', start: '2026-11-30 11:00' }),
      ev({ type: 'activity', detail: 'tummy:5', start: '2026-11-30 12:00', deleted: true }),
      ev({ type: 'activity', detail: 'tummy:3', start: '2026-11-29 23:50' }),
      ev({ type: 'feed', detail: 'left', start: '2026-11-30 10:00' }),
    ];
    expect(tummyDay(events, '2026-11-30')).toEqual({ times: 3, minutes: 7 });
  });
  it('off with no goal until the parents turn it on', () => {
    expect(tummyOf({})).toEqual({ on: false, goal: 0 });
  });
});
