import { parseLocal } from '../shared/tz';
import type { BabyEvent } from '../shared/types';
import { type Kind, kindOf } from './labels';

/**
 * (owner, F1, 4 Dec 2026) A double entry: both parents logged the same thing at night. The other parent's entry of exactly the
 * same kind (פיפי is not קקי, the same nursing side, a bottle of the same kind, tummy time) up to this many minutes apart.
 */
export const DOUBLE_MIN = 5;

/** Kinds that can be doubled by one tap; sleep toggles by state, medicines ask before a dose (`doseWarnings`). */
const KINDS: ReadonlySet<Kind> = new Set<Kind>(['feed_left', 'feed_right', 'wet', 'poop', 'both', 'bottle_expressed', 'bottle_formula', 'tummy']);

/** Logged after (start, then id): both phones order any two entries the same way. */
const after = (a: BabyEvent, b: BabyEvent): boolean => a.start > b.start || (a.start === b.start && a.id > b.id);

/**
 * The other parent's entry that the entry `id` (logged by `me`) doubles, or null. Only the later of the two is warned, so when
 * both parents tapped at once only one phone offers to delete, and one entry always stays.
 */
export function doubleOf(events: readonly BabyEvent[], id: string, me: string): BabyEvent | null {
  const mine = events.find((e) => e.id === id && !e.deleted);
  if (!mine?.start) return null;
  const kind = kindOf(mine);
  if (!KINDS.has(kind)) return null;
  const at = parseLocal(mine.start);
  let found: BabyEvent | null = null;
  for (const e of events) {
    if (e.id === id || e.deleted || !e.start || !e.user || e.user === me || kindOf(e) !== kind) continue;
    if (Math.abs(parseLocal(e.start) - at) > DOUBLE_MIN * 60_000 || !after(mine, e)) continue;
    if (!found || after(e, found)) found = e;
  }
  return found;
}

/** "לפני 2 דק׳" from the other entry's start (minutes only: a start has no seconds). */
export function agoText(start: string, now: number): string {
  const m = Math.floor((now - parseLocal(start)) / 60_000);
  if (m < 1) return 'לפני רגע';
  if (m === 1) return 'לפני דקה';
  return `לפני ${m} דק׳`;
}

/** The toast's line: who logged it and when (a name may be Latin: isolated, or the sentence reorders). */
export const doubleText = (other: BabyEvent, now: number): string => `כבר נרשם ע״י ⁨${other.user}⁩ ${agoText(other.start, now)}`;
/** After "מחיקת הרישום שלי" */
export const keptText = (other: BabyEvent): string => `נמחק · נשאר הרישום של ⁨${other.user}⁩`;
