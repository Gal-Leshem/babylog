/**
 * (owner, F17 step 2, 7 Dec 2026) The numbers of the "לביקור" report: the family's own counts and medians over whole days,
 * from a chosen date to yesterday (default: the last 7 days). Never a norm, never an age table: what the parents logged.
 * The wording lives in the app (`src/app/visitRows.ts`); this file only counts.
 */
import { tummyDay } from './activity';
import { dailySummary, feedGroups, live } from './domain';
import { feedGaps, NIGHT_FROM_HOUR, NIGHT_TO_HOUR, type Spread, spread } from './insights';
import { type Medicine, dosesOf } from './medicines';
import { sideLengths } from './questions-data';
import { addDays, dayStart, localDate, parseLocal } from './tz';
import type { BabyEvent } from './types';

const MIN = 60_000;
/** (owner) night wake-ups and the longest night stretch need this many nights, as the night card in "תובנות" */
export const VISIT_MIN_NIGHTS = 4;
/** (owner) a gap between two sleeps shorter than this is counted, and also said apart ("מתוכן X קצרות מ-10 דק׳") */
export const SHORT_WAKING_MIN = 10;
/** nursing minutes per side need this many measured sides */
export const VISIT_MIN_SIDES = 8;

export interface VisitNights {
  /** nights with a logged sleep (19:00 to 07:00, ended by now) */
  n: number;
  longest: Spread | null;
  wakings: Spread | null;
  /** all the wake-ups shorter than SHORT_WAKING_MIN in those nights */
  shortWakings: number;
}

export interface VisitMedicine {
  id: string;
  name: string;
  icon: string;
  daily: boolean;
  /** days in the range with at least one dose */
  days: number;
  doses: number;
}

export interface VisitReport {
  from: string;
  to: string;
  /** whole days in the range, and those with at least one entry of any kind (the medians are over these) */
  days: number;
  daysWithEntries: number;
  feeds: Spread | null;
  /** minutes between the starts of feedings (after the merge window) */
  gap: Spread | null;
  /** minutes per nursing side (measured sides only) */
  side: Spread | null;
  /** per day over days with any entry; `days`: the days of the range with a bottle; ml only from measured bottles */
  bottles: { perDay: Spread; days: number; mlPerDay: Spread | null; unmeasured: number } | null;
  /** feedings starting 19:00 to 07:00, per night with any entry in it */
  nightFeeds: { n: number; perNight: Spread | null };
  wet: Spread | null;
  poop: Spread | null;
  /** the last poop among the days the phone holds (the last 14 and any older ones fetched), not only in the range */
  lastPoop: string | null;
  sleep: Spread | null;
  nights: VisitNights;
  medicines: VisitMedicine[];
  /** per day over days with any entry; `days`: the days with tummy time; `minutesOnDays`: the minutes on those days only */
  tummy: { times: Spread; minutes: Spread; days: number; minutesOnDays: Spread | null } | null;
}

const counts = (values: number[]): Spread | null => (values.length ? spread(values, 1) : null);

/**
 * (review, 7 Dec) The earliest day the report reaches: about three months, the longest gap between visits. Without a limit an
 * old date fetched years of entries and counted them day by day on the phone.
 */
export const VISIT_MAX_DAYS = 92;

/**
 * The range of the report: `from` (default 7 days ago) to yesterday; a later `from` is moved back to yesterday, an earlier one
 * than VISIT_MAX_DAYS ago, or than the date of birth (owner, 7 Dec), forward to it (a baby of 4 days: 4 days, not 7).
 */
export function visitRange(nowEpoch: number, from?: string, birth?: string): { from: string; to: string; min: string } {
  const today = localDate(nowEpoch);
  const to = addDays(today, -1);
  let min = addDays(today, -VISIT_MAX_DAYS);
  if (birth && birth > min) min = birth;
  if (min > to) min = to;
  const want = from ?? addDays(today, -7);
  const f = want > to ? to : want < min ? min : want;
  return { from: f, to, min };
}

const daysOf = (from: string, to: string): string[] => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};

export function visitReport(
  events: readonly BabyEvent[],
  nowEpoch: number,
  opts: { from?: string; birth?: string; mergeWindowMin: number; medicines: readonly Medicine[]; tummyOn: boolean },
): VisitReport {
  const { from, to } = visitRange(nowEpoch, opts.from, opts.birth);
  const all = daysOf(from, to);
  const evs = live(events);
  const lo = dayStart(from);
  const hi = dayStart(addDays(to, 1));
  const at = (e: BabyEvent) => (e.start ? parseLocal(e.start) : NaN);
  const logged = new Set(evs.filter((e) => at(e) >= lo && at(e) < hi).map((e) => e.start.slice(0, 10)));
  const days = all.filter((d) => logged.has(d));
  const sums = days.map((d) => dailySummary(evs, d, nowEpoch, opts.mergeWindowMin));

  const sides = sideLengths(evs, lo, hi).map((s) => s.min);
  const anyBottle = sums.some((s) => s.feeds.bottles > 0);
  const measuredDays = sums.filter((s) => s.feeds.bottles > s.feeds.bottlesUnmeasured).map((s) => s.feeds.bottleMl);

  const poops = evs.filter((e) => e.type === 'diaper' && (e.detail === 'poop' || e.detail === 'both') && e.start && at(e) <= nowEpoch);
  const lastPoop = poops.length ? poops.reduce((a, b) => (a.start > b.start ? a : b)).start : null;

  // (7 Dec, the screenshots) a kind with nothing logged in the whole range is "אין רישום", not "בדרך כלל 0" (a family that
  // logs only diapers); within a kind a zero day stays (no poop on a day when diapers were logged is worth saying)
  const anyFeed = sums.some((s) => s.feeds.count > 0);
  const anyDiaper = sums.some((s) => s.diapers.wet + s.diapers.poop + s.diapers.both > 0);
  const anySleep = sums.some((s) => s.sleep.totalMin > 0);

  const tummy = days.map((d) => tummyDay(evs, d));
  const anyTummy = tummy.some((t) => t.times > 0);

  return {
    from,
    to,
    days: all.length,
    daysWithEntries: days.length,
    feeds: anyFeed ? counts(sums.map((s) => s.feeds.count)) : null,
    gap: (() => {
      const g = feedGaps(evs, lo, hi, opts.mergeWindowMin).all;
      return g.length ? spread(g, 5) : null;
    })(),
    side: sides.length >= VISIT_MIN_SIDES ? spread(sides, 1) : null,
    bottles: anyBottle
      ? {
          perDay: spread(sums.map((s) => s.feeds.bottles), 1),
          days: sums.filter((s) => s.feeds.bottles > 0).length,
          mlPerDay: measuredDays.length ? spread(measuredDays, 5) : null,
          unmeasured: sums.reduce((n, s) => n + s.feeds.bottlesUnmeasured, 0),
        }
      : null,
    nightFeeds: nightFeedsOf(evs, from, to, nowEpoch, opts.mergeWindowMin),
    // (owner) "פיפי + קקי" is one pee AND one poop
    wet: anyDiaper ? counts(sums.map((s) => s.diapers.wet + s.diapers.both)) : null,
    poop: anyDiaper ? counts(sums.map((s) => s.diapers.poop + s.diapers.both)) : null,
    lastPoop,
    sleep: anySleep ? spread(sums.map((s) => s.sleep.totalMin), 10) : null,
    nights: nightsIn(evs, from, to, nowEpoch),
    medicines: medicinesIn(evs, opts.medicines, all),
    tummy:
      opts.tummyOn || anyTummy
        ? {
            times: spread(tummy.map((t) => t.times), 1),
            minutes: spread(tummy.map((t) => t.minutes), 1),
            days: tummy.filter((t) => t.times > 0).length,
            minutesOnDays: anyTummy ? spread(tummy.filter((t) => t.times > 0).map((t) => t.minutes), 1) : null,
          }
        : null,
  };
}

/** Night d: d 19:00 to d+1 07:00, for every day of the range whose night has ended by now. */
function nightWindows(from: string, to: string, nowEpoch: number): { a: number; b: number }[] {
  const out: { a: number; b: number }[] = [];
  for (const d of daysOf(from, to)) {
    const a = dayStart(d) + NIGHT_FROM_HOUR * 60 * MIN;
    const b = dayStart(addDays(d, 1)) + NIGHT_TO_HOUR * 60 * MIN;
    if (b <= nowEpoch) out.push({ a, b });
  }
  return out;
}

/**
 * (owner, 7 Dec 2026) Night wake-ups: in each night with a logged sleep, a wake-up counts when another sleep is logged after it
 * before 07:00 (the morning's last wake-up does not; a sleep from before 19:00 does). Every gap counts; those shorter than
 * SHORT_WAKING_MIN are also counted apart. Overlapping sleeps are one stretch (the running latest end).
 * The longest stretch: the longest sleep that starts in the night, as in "תובנות".
 */
export function nightsIn(events: readonly BabyEvent[], from: string, to: string, nowEpoch: number): VisitNights {
  const sleeps = live(events)
    .filter((e) => e.type === 'sleep' && e.start && e.end)
    .map((e) => ({ s: parseLocal(e.start), e: parseLocal(e.end) }))
    .filter((x) => x.e > x.s)
    .sort((x, y) => x.s - y.s);
  const longest: number[] = [];
  const wakings: number[] = [];
  let shortWakings = 0;
  for (const { a, b } of nightWindows(from, to, nowEpoch)) {
    const inNight = sleeps.filter((x) => x.s < b && x.e > a);
    if (!inNight.length) continue;
    let n = 0;
    let end = inNight[0]!.e;
    for (const x of inNight.slice(1)) {
      if (x.s > end && end >= a && end < b && x.s < b) {
        n++;
        if ((x.s - end) / MIN < SHORT_WAKING_MIN) shortWakings++;
      }
      end = Math.max(end, x.e);
    }
    wakings.push(n);
    const starting = inNight.filter((x) => x.s >= a).map((x) => (x.e - x.s) / MIN);
    if (starting.length) longest.push(Math.max(...starting));
  }
  const enough = wakings.length >= VISIT_MIN_NIGHTS;
  return {
    n: wakings.length,
    longest: enough && longest.length ? spread(longest, 10) : null,
    wakings: enough ? spread(wakings, 1) : null,
    shortWakings: enough ? shortWakings : 0,
  };
}

/** (owner, 7 Dec 2026) Feedings (after the merge window) that start 19:00 to 07:00, per night with any entry in it. */
export function nightFeedsOf(events: readonly BabyEvent[], from: string, to: string, nowEpoch: number, mergeWindowMin: number): { n: number; perNight: Spread | null } {
  const evs = live(events);
  const starts = feedGroups(evs, mergeWindowMin).map((g) => g.start);
  const moments = evs.flatMap((e) => [e.start, e.end].filter((t): t is string => !!t).map(parseLocal));
  const per: number[] = [];
  for (const { a, b } of nightWindows(from, to, nowEpoch)) {
    if (!moments.some((t) => t >= a && t < b)) continue;
    per.push(starts.filter((t) => t >= a && t < b).length);
  }
  return { n: per.length, perNight: per.length >= VISIT_MIN_NIGHTS ? spread(per, 1) : null };
}

/** Every medicine given in the range or still active: on how many days it was given, and how many doses. */
function medicinesIn(events: readonly BabyEvent[], medicines: readonly Medicine[], days: string[]): VisitMedicine[] {
  const out: VisitMedicine[] = [];
  for (const m of medicines) {
    const inRange = new Set(days);
    const doses = dosesOf(m, events).filter((e) => inRange.has(e.start.slice(0, 10)));
    if (m.status !== 'active' && doses.length === 0) continue;
    out.push({ id: m.id, name: m.name, icon: m.icon, daily: m.schedule === 'daily', days: new Set(doses.map((e) => e.start.slice(0, 10))).size, doses: doses.length });
  }
  return out;
}

