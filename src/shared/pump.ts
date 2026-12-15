/**
 * (owner, F30, 15 Dec 2026) Pumping with a side. A pump is an event of type `pump` whose detail is the side, `left`, `right`
 * or `both`, and, once a parent adds it, the amount in ml: `left:120` (the total of both sides for `both:...`). A pump is
 * logged at its start, so the amount comes later (the "+ מ״ל" on its row, or the edit form). No timers and no targets, ever:
 * the app records that a pump happened and keeps the sides even; it never suggests an amount (owner: no number that could read
 * as a norm).
 */
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML } from './bottle';
import type { BabyEvent, Settings } from './types';

export type PumpSide = 'left' | 'right' | 'both';
export const PUMP_SIDES: readonly PumpSide[] = ['left', 'right', 'both'];

export interface Pump {
  side: PumpSide;
  /** ml pumped (both sides together for `both`); null until a parent adds it */
  ml: number | null;
}

/** The pump in an event's detail, or null when the detail is not a valid pump. */
export function parsePump(detail: string): Pump | null {
  const m = /^(left|right|both)(?::(\d{1,3}))?$/.exec(detail);
  if (!m) return null;
  if (m[2] === undefined) return { side: m[1] as PumpSide, ml: null };
  const ml = Number(m[2]);
  return ml >= BOTTLE_MIN_ML && ml <= BOTTLE_MAX_ML ? { side: m[1] as PumpSide, ml } : null;
}

export const pumpDetail = (p: Pump): string => (p.ml === null ? p.side : `${p.side}:${p.ml}`);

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
