/**
 * Bottles (F18, owner): expressed milk and formula. A bottle is an event of type `bottle` whose detail holds the kind and the
 * amounts: `formula:120` (120 ml given, all of it eaten) or `formula:120:30` (30 ml left in the bottle). Keeping the amounts in
 * the detail means nothing else changes: the sheet, the sync protocol, edits and "take back the edit" (`prev`) carry them as
 * they carry any detail. (owner, F22) A bottle without a measured amount is the kind alone: `formula` (no ml): with nursing
 * beside the bottles there is no real daily amount to measure.
 */
import type { Settings } from './types';

export type BottleKind = 'expressed' | 'formula';
export const BOTTLE_KINDS: readonly BottleKind[] = ['expressed', 'formula'];

/** Amounts in ml: a bottle is 5 to 500 ml; the leftover is 0 up to what was given. */
export const BOTTLE_MIN_ML = 5;
export const BOTTLE_MAX_ML = 500;
/** One tap of − / + in the window, the toast and the form. */
export const BOTTLE_STEP_ML = 10;

export interface Bottle {
  kind: BottleKind;
  /** ml given (prepared); null = not measured (F22) */
  given: number | null;
  /** ml left in the bottle (0 when not measured) */
  left: number;
}

const isInt = (s: string | undefined) => s !== undefined && /^\d{1,3}$/.test(s);

/** The bottle in an event's detail, or null when the detail is not a valid bottle. */
export function parseBottle(detail: string): Bottle | null {
  const [kind, given, left, ...rest] = detail.split(':');
  if (!BOTTLE_KINDS.includes(kind as BottleKind)) return null;
  if (given === undefined) return { kind: kind as BottleKind, given: null, left: 0 }; // (F22) not measured
  if (rest.length || !isInt(given) || (left !== undefined && !isInt(left))) return null;
  const g = Number(given);
  const l = left === undefined ? 0 : Number(left);
  if (g < BOTTLE_MIN_ML || g > BOTTLE_MAX_ML || l > g) return null;
  return { kind: kind as BottleKind, given: g, left: l };
}

/** The detail for a bottle (the leftover only when there is one; the kind alone when not measured). */
export const bottleDetail = (b: Bottle): string => (b.given === null ? b.kind : `${b.kind}:${b.given}${b.left ? `:${b.left}` : ''}`);

/** ml eaten; null when the bottle was not measured (F22): ml totals and questions take only measured bottles */
export const eaten = (b: Bottle): number | null => (b.given === null ? null : b.given - b.left);

export const clampGiven = (ml: number): number => Math.min(BOTTLE_MAX_ML, Math.max(BOTTLE_MIN_ML, Math.round(ml)));

// ---------- the family's feeding settings ----------

/** Which kinds of feeding the family uses, and the amount each new bottle starts from (shared by both phones). */
export interface Feeding {
  breast: boolean;
  expressed: boolean;
  formula: boolean;
  expressedMl: number;
  formulaMl: number;
  /**
   * (owner, F22) Whether a new bottle of the kind starts with an amount (the default above) or as "ללא מדידה". Missing = the
   * choice was never made: a kind already on keeps measuring (no silent change); Settings writes false when it turns a kind on.
   */
  expressedMeasure?: boolean;
  formulaMeasure?: boolean;
  /** (owner, F30) the "שאיבה" button on Home; missing = off (`pumpOn`) */
  pump?: boolean;
}

/** Families set up before bottles: breastfeeding only (nothing changes for them). */
export const DEFAULT_FEEDING: Feeding = { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 };

export const feedingOf = (s: Pick<Settings, 'feeding'>): Feeding => ({ ...DEFAULT_FEEDING, ...(s.feeding ?? {}) });

/** The bottle kinds turned on, in the order shown. */
export const bottleKindsOn = (f: Feeding): BottleKind[] => BOTTLE_KINDS.filter((k) => f[k]);

export const defaultMl = (f: Feeding, kind: BottleKind): number => (kind === 'formula' ? f.formulaMl : f.expressedMl);

export const measureKey = (kind: BottleKind): 'formulaMeasure' | 'expressedMeasure' => (kind === 'formula' ? 'formulaMeasure' : 'expressedMeasure');
/** (owner, F22) A new bottle of this kind starts with its default amount (true) or "ללא מדידה" (false). */
export const measures = (f: Feeding, kind: BottleKind): boolean => f[measureKey(kind)] !== false;
/** The given amount a new bottle of this kind starts from: its default, or null for "ללא מדידה". */
export const startMl = (f: Feeding, kind: BottleKind): number | null => (measures(f, kind) ? defaultMl(f, kind) : null);
