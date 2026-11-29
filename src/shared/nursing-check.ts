/**
 * (owner, F20, 29 Nov) TEMPORARY feasibility check for "nursing length without a timer": can the time from one side's press to
 * the next side's press stand for how long the first side lasted? Computed on the phone over the loaded days; it returns only
 * aggregate numbers (counts, minutes), no dates, times of day or timeline, so the text is safe to paste into a chat.
 * Remove it (with its Settings button and tests) once the owner has decided F20.
 */
import { live } from './domain';
import { localDate, localHour, parseLocal } from './tz';
import { isNightHour, quantile } from './insights';
import type { BabyEvent } from './types';

const MIN = 60_000;
/** Bucket upper edges, exclusive, in whole minutes (times are minute-precise): 0-1, 2-4, 5-9, 10-14, 15-20, 21-29, ... */
export const CHECK_EDGES = [2, 5, 10, 15, 21, 30, 40, 60, 90] as const;
export const CHECK_CAPS = [20, 30, 40] as const;
/** A side switched within this many minutes is taken as a mistaken or corrected press. */
export const CHECK_MIN_GAP = 2;

export interface CapStats {
  cap: number;
  n: number;
  days: number;
  median: number | null;
  low: number | null;
  high: number | null;
  day: { n: number; median: number | null };
  night: { n: number; median: number | null };
  firstHalf: { n: number; median: number | null };
  secondHalf: { n: number; median: number | null };
}

export interface NursingCheck {
  days: number;
  presses: number;
  bottles: number;
  feedings: number;
  single: number;
  multi: number;
  withThird: number;
  /** consecutive opposite-side nursing presses with no other entry between, by gap bucket */
  pairs: number[];
  /** every gap between consecutive feeding presses (nursing or bottle, any entries between), by gap bucket */
  allGaps: number[];
  caps: CapStats[];
}

const bucketOf = (gap: number): number => {
  const i = CHECK_EDGES.findIndex((e) => gap < e);
  return i === -1 ? CHECK_EDGES.length : i;
};

const med = (v: number[]): number | null => (v.length ? Math.round(quantile([...v].sort((a, b) => a - b), 0.5)) : null);
const q = (v: number[], p: number): number | null => (v.length ? Math.round(quantile([...v].sort((a, b) => a - b), p)) : null);

interface Moment {
  t: number;
  /** a nursing press (its side), a bottle, or any other entry */
  kind: 'left' | 'right' | 'bottle' | 'other';
}

export function nursingCheck(events: readonly BabyEvent[], mergeWindowMin: number): NursingCheck {
  const moments: Moment[] = [];
  for (const e of live(events)) {
    if (e.type === 'feed' && (e.detail === 'left' || e.detail === 'right') && e.start) moments.push({ t: parseLocal(e.start), kind: e.detail });
    else if (e.type === 'bottle' && e.start) moments.push({ t: parseLocal(e.start), kind: 'bottle' });
    else {
      // any other entry, and both moments of a sleep (falling asleep and waking up are each a tap between two presses)
      if (e.start) moments.push({ t: parseLocal(e.start), kind: 'other' });
      if (e.end && e.end !== e.start) moments.push({ t: parseLocal(e.end), kind: 'other' });
    }
  }
  moments.sort((a, b) => a.t - b.t);

  const nursing = moments.filter((m) => m.kind === 'left' || m.kind === 'right');
  const feedingMoments = moments.filter((m) => m.kind !== 'other');
  const dayList = [...new Set(nursing.map((m) => localDate(m.t)))].sort();

  // feedings, as the app groups them (press to press within the merge window), only those with nursing in them
  let feedings = 0;
  let single = 0;
  let multi = 0;
  let withThird = 0;
  for (let i = 0; i < feedingMoments.length; ) {
    let j = i + 1;
    while (j < feedingMoments.length && feedingMoments[j]!.t - feedingMoments[j - 1]!.t <= mergeWindowMin * MIN) j++;
    const group = feedingMoments.slice(i, j);
    const nursed = group.filter((m) => m.kind !== 'bottle').length;
    if (nursed > 0) {
      feedings++;
      if (group.length === 1) single++;
      else multi++;
      if (nursed >= 3) withThird++;
    }
    i = j;
  }

  const allGaps = new Array<number>(CHECK_EDGES.length + 1).fill(0);
  for (let i = 1; i < feedingMoments.length; i++) allGaps[bucketOf((feedingMoments[i]!.t - feedingMoments[i - 1]!.t) / MIN)]!++;

  // pairs: a nursing press directly followed (no entry of any kind between) by a press on the other side
  const pairs = new Array<number>(CHECK_EDGES.length + 1).fill(0);
  const measured: { gap: number; t: number }[] = [];
  for (let i = 1; i < moments.length; i++) {
    const a = moments[i - 1]!;
    const b = moments[i]!;
    if ((a.kind !== 'left' && a.kind !== 'right') || (b.kind !== 'left' && b.kind !== 'right') || a.kind === b.kind) continue;
    const gap = (b.t - a.t) / MIN;
    pairs[bucketOf(gap)]!++;
    measured.push({ gap, t: a.t });
  }

  const half = Math.ceil(dayList.length / 2);
  const firstDays = new Set(dayList.slice(0, half));
  const caps = CHECK_CAPS.map((cap): CapStats => {
    const inCap = measured.filter((m) => m.gap >= CHECK_MIN_GAP && m.gap <= cap);
    const gaps = inCap.map((m) => m.gap);
    const day = inCap.filter((m) => !isNightHour(localHour(m.t))).map((m) => m.gap);
    const night = inCap.filter((m) => isNightHour(localHour(m.t))).map((m) => m.gap);
    const first = inCap.filter((m) => firstDays.has(localDate(m.t))).map((m) => m.gap);
    const second = inCap.filter((m) => !firstDays.has(localDate(m.t))).map((m) => m.gap);
    return {
      cap,
      n: gaps.length,
      days: new Set(inCap.map((m) => localDate(m.t))).size,
      median: med(gaps),
      low: q(gaps, 0.25),
      high: q(gaps, 0.75),
      day: { n: day.length, median: med(day) },
      night: { n: night.length, median: med(night) },
      firstHalf: { n: first.length, median: med(first) },
      secondHalf: { n: second.length, median: med(second) },
    };
  });

  return {
    days: dayList.length,
    presses: nursing.length,
    bottles: feedingMoments.length - nursing.length,
    feedings,
    single,
    multi,
    withThird,
    pairs,
    allGaps,
    caps,
  };
}

/** Bucket names in words (the app's rule: ranges in words, never "a–b"). */
export function bucketLabels(): string[] {
  const out: string[] = [];
  let from = 0;
  for (const e of CHECK_EDGES) {
    out.push(`${from} עד ${e - 1}`);
    from = e;
  }
  out.push(`${from} ומעלה`);
  return out;
}

const m = (v: number | null) => (v === null ? '-' : String(v));

/** The check as lines of text: shown on the screen and copied as is. Numbers only. */
export function nursingCheckLines(c: NursingCheck): string[] {
  const labels = bucketLabels();
  const hist = (counts: number[]) => counts.map((n, i) => `  ${labels[i]} דק׳: ${n}`);
  // (owner) how many switches look like a side longer than 20 minutes; an hour or more is a new feeding on the other side
  const over20 = c.pairs.slice(CHECK_EDGES.indexOf(21) + 1, CHECK_EDGES.indexOf(60) + 1).reduce((a, b) => a + b, 0);
  const lines = [
    'בדיקת אורך הנקה (F20)',
    `ימים עם הנקה: ${c.days} · לחיצות הנקה: ${c.presses} · בקבוקים: ${c.bottles}`,
    `האכלות עם הנקה: ${c.feedings} · לחיצה אחת: ${c.single} · שתיים או יותר: ${c.multi} · שלוש הנקות או יותר: ${c.withThird}`,
    `מעבר לצד השני בלי רישום באמצע: ${c.pairs.reduce((a, b) => a + b, 0)} · מהם 21 עד 59 דק׳: ${over20}`,
    ...hist(c.pairs),
    'כל הרווחים בין לחיצות האכלה (גם עם רישומים באמצע):',
    ...hist(c.allGaps),
  ];
  for (const s of c.caps) {
    lines.push(
      `עד ${s.cap} דק׳ (מ-${CHECK_MIN_GAP}): ${s.n} מדידות ב-${s.days} ימים · חציון ${m(s.median)} · אמצע ${m(s.low)} עד ${m(s.high)}`,
      `  יום ${s.day.n} (חציון ${m(s.day.median)}) · לילה ${s.night.n} (חציון ${m(s.night.median)})`,
      `  חצי ראשון ${s.firstHalf.n} (חציון ${m(s.firstHalf.median)}) · חצי שני ${s.secondHalf.n} (חציון ${m(s.secondHalf.median)})`,
    );
  }
  return lines;
}
