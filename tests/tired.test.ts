import { describe, expect, it } from 'vitest';
import { type Awake, type MoreAnswers, moreAnswers } from '../src/shared/questions-data';
import { insights } from '../src/shared/insights';
import { addDays, formatLocal, localDate } from '../src/shared/tz';
import type { BabyEvent } from '../src/shared/types';
import { QUESTIONS, questionState } from '../src/app/questions';
import { widgetLine } from '../src/app/widgetLines';
import { ev, T } from './helpers';

// (owner, F12 card B, 21 Dec 2026) "מתי צפויה עייפות?": the last wake-up plus this family's own usual awake time, as a range.
const D = '2026-11-15'; // the window is Nov 8 .. Nov 14
const BORN = '2026-08-01'; // 3 months on Nov 1
const sleep = (start: string, end: string): BabyEvent => ev({ type: 'sleep', start, end });
const at = (d: string, min: number) => `${d} ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Seven days; awake after the night 80 to 110, in the morning 105 to 135, midday 120 to 150, the afternoon 180 to 210 minutes. */
function week(jitter = 5): BabyEvent[] {
  const out: BabyEvent[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays('2026-11-08', i);
    const j = i * jitter;
    const n1 = 390 + 80 + j; // up at 06:30
    const n2 = n1 + 60 + 105 + j;
    const n3 = n2 + 60 + 120 + j;
    out.push(sleep(`${addDays(d, -1)} 20:30`, `${d} 06:30`), sleep(at(d, n1), at(d, n1 + 60)), sleep(at(d, n2), at(d, n2 + 60)), sleep(at(d, n3), at(d, n3 + 45)));
    out.push(sleep(at(d, n3 + 45 + 180 + j), at(d, Math.min(1439, n3 + 45 + 180 + j + 30))));
  }
  return out;
}
const answers = (extra: BabyEvent[], now: string, birth: string | undefined = BORN): MoreAnswers => moreAnswers([...week(), ...extra], T(now), 20, { birth });
const NIGHT = sleep('2026-11-14 20:30', `${D} 06:30`);
const clock = (t: number) => formatLocal(t).slice(11, 16);
const range = (m: MoreAnswers) => {
  const t = m.tired!;
  if (t.state !== 'range') throw new Error(t.state);
  return { from: clock(t.from), to: clock(t.to), basis: t.basis, woke: clock(t.wokeAt) };
};

describe('when the baby will likely be tired (F12 card B)', () => {
  it('after the night: the first awake time of the morning, its middle half', () => {
    const m = answers([NIGHT], `${D} 07:00`);
    expect(m.awakeGate.first).toMatchObject({ low: 90, high: 105 });
    expect(range(m)).toEqual({ from: '08:00', to: '08:15', basis: 'first', woke: '06:30' });
  });

  it('after a nap: the usual of the part of the day of that wake-up, not of the clock now', () => {
    const m = answers([NIGHT, sleep(`${D} 09:00`, `${D} 10:30`)], `${D} 11:20`);
    const p = m.awakeGate.parts[0]!.usual!;
    expect(range(m)).toEqual({ from: clock(T(`${D} 10:30`) + p.low * 60_000), to: clock(T(`${D} 10:30`) + p.high * 60_000), basis: 0, woke: '10:30' });
    expect(p).not.toMatchObject({ low: m.awakeGate.parts[1]!.usual!.low });
  });

  it('a part with too few awake times of its own takes the whole day`s', () => {
    // 3 days without the first nap: under 5 awake times remain in the morning part
    const evs = week().filter((e) => !(e.start.slice(0, 10) >= '2026-11-12' && e.start.slice(11) >= '07:00' && e.start.slice(11) < '09:00'));
    const more = moreAnswers([...evs, NIGHT, sleep(`${D} 09:00`, `${D} 10:30`)], T(`${D} 11:00`), 20, { birth: BORN });
    expect(more.awakeGate.parts[0]!.usual).toBeNull();
    expect(range(more).basis).toBe('all');
    expect(more.tired).toMatchObject({ usual: { median: more.awakeGate.all!.median } });
  });

  it('asleep now, a night waking, a doze, no wake-up for 6 hours: no estimate, and why', () => {
    const state = (extra: BabyEvent[], now: string) => answers(extra, now).tired?.state;
    expect(state([NIGHT, ev({ type: 'sleep', start: `${D} 09:00`, end: '' })], `${D} 09:30`)).toBe('asleep');
    expect(state([sleep('2026-11-14 20:30', `${D} 02:00`)], `${D} 02:10`)).toBe('night');
    expect(state([NIGHT, sleep(`${D} 18:00`, `${D} 19:10`)], `${D} 19:20`)).toBe('night');
    expect(state([NIGHT, sleep(`${D} 09:00`, `${D} 09:15`)], `${D} 09:20`)).toBe('doze');
    expect(state([NIGHT], `${D} 12:31`)).toBe('none');
    expect(state([NIGHT], `${D} 12:29`)).toBe('range');
  });

  it('a sleep inside a longer one is not the last wake-up', () => {
    expect(range(answers([NIGHT, sleep(`${D} 09:00`, `${D} 10:30`), sleep(`${D} 09:20`, `${D} 09:50`)], `${D} 10:40`)).woke).toBe('10:30');
  });

  it('the same gate as the awake time: nothing before 3 months, without a birth date, or while not stable', () => {
    expect(answers([NIGHT], `${D} 07:00`, '2026-08-20').tired).toBeNull();
    expect(moreAnswers([...week(), NIGHT], T(`${D} 07:00`), 20, {}).tired).toBeNull();
    expect(moreAnswers([...week().slice(0, 12), NIGHT], T(`${D} 07:00`), 20, { birth: BORN }).tired).toBeNull();
    const q = QUESTIONS.find((x) => x.id === 'tired')!;
    const st = (birth: string) => {
      const evs = [...week(), NIGHT];
      const now = T(`${D} 07:00`);
      return questionState(q, { ins: insights(evs, now, 20), more: moreAnswers(evs, now, 20, { birth }) }, undefined);
    };
    expect(st(BORN)).toEqual({ ready: true, shown: true });
    expect(st('2026-08-20')).toEqual({ ready: false, shown: false });
  });

  it('the widget line: the range until it ends, then nothing', () => {
    const q = QUESTIONS.find((x) => x.id === 'tired')!;
    const lineAt = (hm: string) => {
      const now = T(`${D} ${hm}`);
      const evs = [...week(), NIGHT];
      return widgetLine(q, { ins: insights(evs, now, 20), more: moreAnswers(evs, now, 20, { birth: BORN }) }, now);
    };
    expect(lineAt('07:00')).toEqual({ id: 'tired', cat: 'sleep', q: 'עייפות צפויה', v: 'בין 08:00 ל-08:15', until: T(`${D} 08:15`) });
    expect(lineAt('08:20')).toBeNull();
  });
});

// a wide part on its own is not used even when the day as a whole is stable
it('a part whose own times differ a lot takes the whole day`s', async () => {
  const { tiredNext } = await import('../src/shared/questions-data');
  const s = (low: number, median: number, high: number) => ({ low, median, high, n: 9 });
  const a: Awake = { from: BORN, ageOk: true, first: null, parts: [{ from: 7, to: 11, usual: s(40, 100, 160), n: 9 }], all: s(90, 100, 120), n: 30, days: 7, stable: true };
  const now = T(`${D} 10:00`);
  expect(tiredNext([sleep(`${D} 08:00`, `${D} 09:30`)], now, a)).toMatchObject({ state: 'range', basis: 'all', from: T(`${D} 11:00`), to: T(`${D} 11:30`) });
  expect(localDate(now)).toBe(D);
});
