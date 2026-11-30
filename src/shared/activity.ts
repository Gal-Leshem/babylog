/**
 * (owner, F21, 30 Nov 2026) Activities. For now one: tummy time ("זמן בטן"), logged after the fact by about how many minutes it
 * lasted (no timer). Stored as type `activity` with the detail `<activity id>:<minutes>`, e.g. `tummy:3`; 0 = under a minute.
 * Other activities later are another id in the same type (no new type, no new column).
 * The goal is only what the parents set (times a day); the app never compares the baby with a norm.
 */
import { live } from './domain';
import type { BabyEvent, Settings } from './types';

export const ACTIVITY_IDS = ['tummy'] as const;
export type ActivityId = (typeof ACTIVITY_IDS)[number];
export const ACTIVITY_MAX_MIN = 60;

/** The family's tummy time settings (shared by both phones): the feature on or off, and a goal in times a day (0 = none). */
export interface TummySettings {
  on: boolean;
  goal: number;
}
export const TUMMY_GOAL_MAX = 12;
/** Off until the parents turn it on (owner: a family that does not use it sees nothing new). */
export const tummyOf = (s: Pick<Settings, 'tummy'>): TummySettings => s.tummy ?? { on: false, goal: 0 };

/** (owner) the minutes offered: under a minute (a short try counts), the Ministry's 1-2 at first, 3-5 a session (AAP), then longer. */
export const TUMMY_MINUTES = [0, 1, 2, 3, 5, 10, 15] as const;
/** (owner) goals offered in Settings, in times a day; 0 = no goal */
export const TUMMY_GOALS = [0, 3, 4, 5, 6, 7, 8] as const;
/** (owner) icons each phone may pick for tummy time; the seal (lies on its tummy and lifts its head) by default */
export const TUMMY_ICONS = ['🦭', '🐢', '🐸', '🐛', '🐻'] as const;
export const DEFAULT_TUMMY_ICON = '🦭';

export interface Activity {
  id: ActivityId;
  minutes: number;
}

export function parseActivity(detail: string): Activity | null {
  const m = /^([a-z]+):(\d{1,2})$/.exec(detail);
  if (!m || !(ACTIVITY_IDS as readonly string[]).includes(m[1]!)) return null;
  const minutes = Number(m[2]);
  return minutes <= ACTIVITY_MAX_MIN ? { id: m[1] as ActivityId, minutes } : null;
}
export const activityDetail = (a: Activity): string => `${a.id}:${a.minutes}`;

/** "פחות מדקה", "דקה", "3 דק׳" */
export const minutesText = (m: number): string => (m === 0 ? 'פחות מדקה' : m === 1 ? 'דקה' : `${m} דק׳`);

/** Tummy time on a day ('YYYY-MM-DD'): how many times and the minutes together (an entry under a minute adds none). */
export function tummyDay(events: readonly BabyEvent[], day: string): { times: number; minutes: number } {
  let times = 0;
  let minutes = 0;
  for (const e of live(events)) {
    if (e.type !== 'activity' || !e.start.startsWith(day)) continue;
    const a = parseActivity(e.detail);
    if (a?.id !== 'tummy') continue;
    times++;
    minutes += a.minutes;
  }
  return { times, minutes };
}
