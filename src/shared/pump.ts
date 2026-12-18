/**
 * (owner, F30, 15 Dec 2026) Pumping with a side. A pump is an event of type `pump` whose detail is the side, `left`, `right`
 * or `both`, and, once a parent adds it, the amount in ml: `left:120` (the total of both sides for `both:...`). A pump is
 * logged at its start, so the amount comes later (the "+ פרטים" on its row, or the edit form), and (F32) how many minutes it
 * lasted, typed the same way: `left:120:15`, `left::15` with the minutes alone. No timers and no targets, ever:
 * the app records that a pump happened and keeps the sides even; it never suggests an amount (owner: no number that could read
 * as a norm).
 */
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML } from './bottle';
import type { BabyEvent, Settings } from './types';

export type PumpSide = 'left' | 'right' | 'both';
export const PUMP_SIDES: readonly PumpSide[] = ['left', 'right', 'both'];

/** (F32, owner, feedback #22, 17 Dec 2026) how long a pump lasted, in whole minutes, typed by a parent (never a timer) */
export const PUMP_MIN_MINUTES = 1;
export const PUMP_MAX_MINUTES = 180;

export interface Pump {
  side: PumpSide;
  /** ml pumped (both sides together for `both`); null until a parent adds it */
  ml: number | null;
  /** (F32) minutes it lasted; null until a parent adds it. Optional in the type: a pump written before F32 has none. */
  min?: number | null;
}

/**
 * The pump in an event's detail, or null when the detail is not a valid pump. The detail is `side[:ml[:min]]`, the ml empty
 * when only the minutes are known: `left`, `left:120`, `left:120:15`, `left::15`.
 */
export function parsePump(detail: string): Pump | null {
  const m = /^(left|right|both)(?::(\d{1,3})?(?::(\d{1,3}))?)?$/.exec(detail);
  if (!m) return null;
  if (detail.endsWith(':')) return null; // `left:`, `left::`, `left:90:`
  const ml = m[2] === undefined ? null : Number(m[2]);
  const min = m[3] === undefined ? null : Number(m[3]);
  if (ml !== null && !(ml >= BOTTLE_MIN_ML && ml <= BOTTLE_MAX_ML)) return null;
  if (min !== null && !(min >= PUMP_MIN_MINUTES && min <= PUMP_MAX_MINUTES)) return null;
  return { side: m[1] as PumpSide, ml, min };
}

export function pumpDetail(p: Pump): string {
  const min = p.min ?? null;
  if (min !== null) return `${p.side}:${p.ml ?? ''}:${min}`;
  return p.ml === null ? p.side : `${p.side}:${p.ml}`;
}

/** (F32) a pump's amount and length as the rows say them: "120 מ״ל · 15 דק׳", either alone, or '' */
export function pumpAmountText(p: Pump): string {
  return [p.ml !== null ? `${p.ml} מ״ל` : '', p.min ? `${p.min} דק׳` : ''].filter(Boolean).join(' · ');
}

/** (owner) Pumping is off until the parents turn it on (Settings > האכלה): a family that does not pump sees nothing new. */
export const pumpOn = (s: Pick<Settings, 'feeding'>): boolean => s.feeding?.pump === true;

/** (owner, 15 Dec) The three drawings a phone may pick for pumping (Settings), stored as their emoji keys; a by default. */
export const PUMP_ICONS = ['🫙', '🥛', '🫗'] as const;
export const DEFAULT_PUMP_ICON = PUMP_ICONS[0];

/** The side a pump emptied, for the next side: one side only ("both" empties both and changes nothing). */
export function pumpedSide(e: Pick<BabyEvent, 'type' | 'detail'>): 'left' | 'right' | null {
  if (e.type !== 'pump') return null;
  const p = parsePump(e.detail);
  return p && p.side !== 'both' ? p.side : null;
}

/** Pumps on a day ('YYYY-MM-DD'): how many, and the ml of those that have an amount. */
export function pumpDay(events: readonly BabyEvent[], day: string): { times: number; ml: number; measured: number } {
  let times = 0;
  let ml = 0;
  let measured = 0;
  for (const e of events) {
    if (e.deleted || e.type !== 'pump' || !e.start.startsWith(day)) continue;
    const p = parsePump(e.detail);
    if (!p) continue;
    times++;
    if (p.ml !== null) {
      ml += p.ml;
      measured++;
    }
  }
  return { times, ml, measured };
}
