import type { TummySettings } from './activity';
import type { Feeding } from './bottle';
import type { Medicine } from './medicines';

/**
 * `medicine`: a dose of a medicine defined in Settings (detail = the medicine's id); vitamin D keeps its own type.
 * `bottle`: expressed milk or formula, with its amounts in the detail (`bottle.ts`).
 * `activity`: (F21) tummy time for now, with its minutes in the detail (`activity.ts`).
 * `pump`: (F30) pumping, the side and later the ml in the detail (`pump.ts`).
 */
export type EventType = 'feed' | 'diaper' | 'sleep' | 'vitamin_d' | 'medicine' | 'bottle' | 'activity' | 'pump';
export type Source = 'app' | 'siri';

export const EVENT_TYPES: readonly EventType[] = ['feed', 'diaper', 'sleep', 'vitamin_d', 'medicine', 'bottle', 'activity', 'pump'];
export const FEED_DETAILS = ['left', 'right'] as const;
export const DIAPER_DETAILS = ['wet', 'poop', 'both'] as const;

/** One row of the Events sheet. Times are 'YYYY-MM-DD HH:mm' in Israel time; '' when unset. */
export interface BabyEvent {
  id: string;
  type: EventType;
  detail: string;
  start: string;
  end: string;
  user: string;
  source: Source;
  note: string;
  created: string;
  edited: string;
  deleted: boolean;
  /**
   * What the event was before its last edit (JSON of type, detail, start, end, note), so one edit can be taken back later,
   * from either phone (owner). Empty or missing = never edited. Rows written before this field existed have none.
   */
  prev?: string;
}

/** The parts of an event an edit can change (and that `prev` keeps). */
export interface EventCore {
  type: EventType;
  detail: string;
  start: string;
  end: string;
  note: string;
}

export const coreOf = (e: EventCore): EventCore => ({ type: e.type, detail: e.detail, start: e.start, end: e.end, note: e.note });

/** The version before the last edit, or null (none, or unreadable). */
export function previousOf(e: BabyEvent): EventCore | null {
  if (!e.prev) return null;
  try {
    const p = JSON.parse(e.prev) as Partial<EventCore>;
    if (typeof p !== 'object' || p === null || typeof p.type !== 'string') return null;
    return { type: p.type as EventType, detail: String(p.detail ?? ''), start: String(p.start ?? ''), end: String(p.end ?? ''), note: String(p.note ?? '') };
  } catch {
    return null;
  }
}

/** The baby's sex, for the Hebrew wording only ("ישן" / "ישנה", "התעורר" / "התעוררה"). */
export type BabySex = 'boy' | 'girl';

export interface Settings {
  babyName: string;
  /** (owner) chosen in Settings; the wording follows it. Missing (older sheets) = boy, the wording used before. */
  babySex?: BabySex;
  /** (owner) the baby's date of birth, 'YYYY-MM-DD', set in Settings; missing until the parents set it. */
  babyBirth?: string;
  mergeWindowMin: number;
  /** (owner, F18) the kinds of feeding the family uses and the default amount per bottle kind; missing = breastfeeding only */
  feeding?: Feeding;
  /** (owner, F21) tummy time on or off for the family and its goal in times a day; missing = off (`tummyOf`) */
  tummy?: TummySettings;
  /** The two parents' display names, as chosen in the app (kept only in the private sheet). */
  parents: [string, string];
  /** Medicines besides vitamin D, active and archived (kept in the sheet's "Medicines" tab). */
  medicines: Medicine[];
  /**
   * (F29) The permanent caregivers' names, in the order they were added; missing = none. Set only by the server's `people*`
   * actions (a `settings` save cannot change it); their keys live apart, in the server's script properties.
   */
  carers?: string[];
  /** (F29, owner) old name -> new name, so entries logged under an old name show the current one (`currentName`). */
  renamed?: Record<string, string>;
  /** (F33, owner 21 Dec 2026) the insights in the first parent's iPhone widget: up to 2 question ids; missing = none */
  widgetQs1?: string[];
  /** (F33) the same for the second parent (each parent chooses for their own widget) */
  widgetQs2?: string[];
}

export const DEFAULT_SETTINGS: Settings = {
  babyName: 'התינוק',
  mergeWindowMin: 20,
  parents: ['הורה 1', 'הורה 2'],
  medicines: [],
};

/**
 * (F27, owner) The family on this server was never set up: the baby's name is still the default and neither the date of
 * birth nor the sex is set, nor any other setting a family makes. The first phone then gets the whole first-run screen; a phone joining a family that is set up
 * (every family since F27 has a sex, every older one a name) only says who it is. Read from the server's settings when the
 * code is entered, never from a phone pref: a phone already connected never reaches the install screen.
 */
export const isNewFamily = (s: Pick<Settings, 'babyName' | 'babyBirth' | 'babySex' | 'parents' | 'feeding' | 'tummy'>): boolean =>
  s.babyName === DEFAULT_SETTINGS.babyName &&
  !s.babyBirth &&
  !s.babySex &&
  // the old install screen let a family keep "התינוק": any other trace of a set-up family counts too (a first-run save
  // writes the whole feeding object, and would undo the family's bottles)
  s.parents[0] === DEFAULT_SETTINGS.parents[0] &&
  s.parents[1] === DEFAULT_SETTINGS.parents[1] &&
  s.feeding === undefined &&
  s.tummy === undefined;
