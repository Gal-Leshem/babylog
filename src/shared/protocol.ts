import type { MedicineChange } from './medicines';
import type { BabyEvent, EventType, Settings, Source } from './types';
import type { WidgetLine } from './widget';
import type { PersonRow, Role } from './people';

export const API_VERSION = '0.9.0';

export interface EventPatch {
  type?: EventType;
  detail?: string;
  start?: string;
  end?: string;
  note?: string;
}

/** The actions that change data; only these may travel inside `sync`. */
export type WriteRequest = Extract<ApiRequest, { action: 'log' | 'asleep' | 'awake' | 'update' | 'delete' | 'restore' | 'settings' }>;

export type ApiRequest =
  | { action: 'ping' }
  /** Cheap check: returns only the data revision, so clients can tell whether anything changed. */
  | { action: 'poll' }
  | {
      action: 'log';
      id: string;
      type: EventType;
      detail: string;
      start: string;
      end?: string;
      user: string;
      source: Source;
      note?: string;
    }
  | { action: 'asleep'; id: string; user: string; source: Source; start: string }
  /** `sleepId` (owner bug, 14 Dec 2026): the sleep the phone closes, so a late copy of this request is known after a move. */
  | { action: 'awake'; id: string; user: string; source: Source; end: string; sleepId?: string }
  | { action: 'update'; id: string; patch: EventPatch }
  | { action: 'delete'; id: string }
  | { action: 'restore'; id: string }
  | { action: 'list'; from: string; to: string }
  /**
   * One round trip (API 0.4.0): applies `ops` in order, then answers `unchanged` when nothing else changed since `rev`
   * (the revision the phone holds), otherwise the list for the range. Without `rev` the list is always returned.
   * An operation marked `fresh` is leaving the phone for the first time, so the server skips the slow "seen this id?" lookup;
   * a retry says when it was queued (`queuedAt`), which usually spares that lookup too.
   */
  /**
   * `delta` (API 0.5.0): the phone can take `changes` instead of the list: when the server's journal of recent changes reaches
   * back to `rev`, the answer carries only the events changed since then (in their new state, deleted ones too, marked).
   */
  | { action: 'sync'; from: string; to: string; rev?: string; ops?: (ApiRequest & { fresh?: true; queuedAt?: number })[]; debug?: true; delta?: true }
  | { action: 'status'; lang?: 'en' | 'he' }
  /** (owner) Siri: which side the next feed is on (a sentence, in `lang`). */
  | { action: 'next'; lang?: 'en' | 'he' }
  /**
   * (owner) Feedback: a bug, an idea or anything else, kept in the sheet's "משוב" tab with a number the server assigns (never
   * reused, also not after clearing). `id` makes a retried send harmless. Sent directly by the app, not through `sync`.
   */
  | { action: 'feedback'; id: string; kind: FeedbackKind; text: string; user: string; version?: string; log?: string }
  /**
   * (owner, F17, 7 Dec 2026) The parents' questions for the next visit: their own tab in the sheet, read when the "לביקור"
   * screen opens (not part of the sync, not log data: the revision does not move). `visitAdd` with an id already stored
   * writes nothing; `visitDelete` removes only these ids (a question the other parent added meanwhile stays).
   */
  | { action: 'visitList' }
  | { action: 'visitAdd'; id: string; user: string; text: string }
  | { action: 'visitDelete'; ids: string[] }
  /** (owner, 7 Dec) a question's new text; who asked and when stay; `not_found` when it was deleted meanwhile */
  | { action: 'visitEdit'; id: string; text: string }
  | { action: 'feedbackList' }
  /**
   * (owner, F15) Usage counts of one phone for whole past days, sent once a day in the background (beacon, no answer read).
   * Not log data: no lock, the revision does not move; a day sent twice replaces its row.
   */
  /**
   * (owner, family servers) The day totals of the phones' request counts for the last `days` days (today included): numbers only.
   * The owner's admin key on a family's server, or the owner's own key on the owner's server; a family's own key gets `send_only`.
   */
  | { action: 'usageTotals'; days?: number }
  /**
   * (owner, 28 Nov 2026) How many live doses of one medicine were given from `from` to `to` (dates, inclusive): a course of doses
   * longer than the days the phone holds adds this to its own count. Read only (no lock, the revision does not move).
   */
  | { action: 'doseCount'; medicine: string; from: string; to: string }
  /**
   * (owner, F15 option B) Every phone's usage counts and question states per day for the last `days` whole days (ending yesterday:
   * the phones send only whole past days), with
   * the parents as "הורה 1" / "הורה 2" (never their names) and the phones as numbers. Same keys as `usageTotals`.
   */
  | { action: 'usageDays'; days?: number }
  /** (consent, owner 17-20 Dec) one person on one phone agreed to "פרטיות ותנאים" of this version; `usage`: the usage counts box */
  | { action: 'consent'; id: string; user: string; install: string; version: number; usage: boolean }
  /**
   * (F33, API 0.9.0) the short answers of the insights a parent marked for their widget, written to that parent's rows of the
   * sheet's "Widget" tab (`user` = the parent's name now): a parent of the owner's own server only; no lock, the revision does
   * not move (not log data)
   */
  | { action: 'widget'; user: string; items: WidgetLine[] }
  | { action: 'usage'; user: string; install: string; version?: string; days: { date: string; counts: Record<string, number>; states?: Record<string, string> }[] }
  /** `ids`: only these items (the ones the owner has seen); without it, all of them. */
  | { action: 'feedbackClear'; ids?: string[] }
  /**
   * (F29, API 0.6.0) Permanent caregivers. `join` needs no key: a caregiver's code (`secret`) gets this device its own key.
   * `people` lists them (parents and caregivers); the rest only a parent may do (a caregiver gets `forbidden`).
   */
  | { action: 'join'; secret: string; nonce?: string }
  | { action: 'people' }
  /** (stage 2, API 0.7.0) `role: 'sitter'` invites a babysitter (a parent or a caregiver); without it, a caregiver */
  | { action: 'peopleInvite'; name: string; role?: 'carer' | 'sitter' }
  | { action: 'peopleNewCode'; id: string }
  | { action: 'peopleCancelCode'; id: string }
  | { action: 'peopleRename'; id: string; name: string }
  | { action: 'peopleRemove'; id: string }
  /** `medicines` saves medicines one by one (by id); a removal is allowed only before any dose was logged. */
  | { action: 'settings'; set?: Partial<Omit<Settings, 'medicines'>> & { medicines?: MedicineChange[] } };

export type FeedbackKind = 'bug' | 'idea' | 'other';

/** (owner, family servers) One day of a server's load as its phones counted it: requests, operations sent, and how many phones counted. */
export interface UsageTotal {
  date: string;
  requests: number;
  ops: number;
  phones: number;
}
/** (owner, F15 option B) One phone's day as `usageDays` hands it out: no names, no phone ids. */
export interface UsageDayRow {
  date: string;
  /** "הורה 1" / "הורה 2" by the order of the parents in Settings; "הורה" for a name no longer in Settings */
  parent: string;
  /** 1, 2, ...: the phones of this server in the order they first appear */
  phone: number;
  version: string;
  /** counter name (`USAGE_LABELS`) -> how many times */
  counts: Record<string, number>;
  /** question id (`USAGE_QUESTIONS`) -> state name (`QUESTION_STATES`) */
  states?: Record<string, string>;
}
export const FEEDBACK_KINDS: readonly FeedbackKind[] = ['bug', 'idea', 'other'];
/** Longest feedback text, and longest attached sync log (characters). */
export const FEEDBACK_TEXT_MAX = 2000;
export const FEEDBACK_LOG_MAX = 4000;
/** (owner, F17) One question for the visit; at most this many letters, and this many questions at a time. */
export const VISIT_TEXT_MAX = 300;
export const VISIT_MAX = 50;
export interface VisitQuestion {
  id: string;
  created: string;
  user: string;
  text: string;
  /** (owner, 7 Dec) when its text was last edited (local time); shown as "· נערכה" */
  edited?: string;
}

/** (consent) One agreement as stored in the sheet's "הסכמות" tab: who, on which phone, which version of the page. */
export interface ConsentRecord {
  id: string;
  created: string;
  user: string;
  role: 'parent' | 'carer';
  install: string;
  version: number;
  usage: boolean;
}

/** One feedback item as stored: `no` is the server's number (#N), `created` local time "YYYY-MM-DD HH:mm". */
export interface FeedbackItem {
  no: number;
  id: string;
  created: string;
  user: string;
  kind: FeedbackKind;
  text: string;
  version: string;
  log: string;
}

/** What goes over the wire: the request plus the shared secret. */
export type WireRequest = ApiRequest & { key: string };

export type ErrorCode =
  | 'unauthorized'
  | 'bad_request'
  | 'unknown_action'
  | 'invalid_event'
  | 'not_found'
  | 'sleep_already_open'
  /** A family's server: its own key may send feedback but not read or clear it (only the owner, with the admin key, does). */
  | 'send_only'
  /** (owner, F17) the list of questions for the visit is full */
  | 'too_many'
  /** (F29) this device's person may not do that (a caregiver changing family settings or people) */
  | 'forbidden'
  /** (F29) the caregiver's code is unknown or no longer works */
  | 'invite_invalid'
  /** (F29) the name is a parent's (now or before) */
  | 'name_taken'
  /** (F29 stage 2) a babysitter's access ended (24 hours) or was revoked */
  | 'access_ended'
  /** (F29 stage 2) a babysitter's link was already opened on a phone (it works once) */
  | 'link_used'
  | 'server_error';

export interface ApiError {
  ok: false;
  error: ErrorCode;
  detail?: string;
}

export interface ApiOk {
  ok: true;
  /** Sentence for Siri to say (English). */
  speech?: string;
  /** The request id had already been recorded; nothing was written again. */
  duplicate?: boolean;
  /** Nothing needed to change (e.g. asleep while already asleep). */
  noop?: boolean;
  warning?: string;
  event?: BabyEvent;
  events?: BabyEvent[];
  settings?: Settings;
  serverNow?: string;
  /** Data revision: changes whenever an event or a setting is written through the API. */
  rev?: string;
  sheetUrl?: string;
  /** (F29 stage 2) on a parent's or a caregiver's `sync`: how many babysitters have access now (missing = none) */
  sitters?: number;
  version?: string;
  /** `sync`: one answer per operation sent, in order (shorter when the batch stopped on a server error). */
  results?: ApiResponse[];
  /** `feedback`: the item as stored (with its number); `feedbackList` / `feedbackClear`: all items, oldest first. */
  item?: FeedbackItem;
  /** `feedback` on a family's server: this phone may only send (it may answer before the list's `send_only` arrives). */
  sendOnly?: true;
  feedback?: FeedbackItem[];
  /** `visitList` / `visitAdd` / `visitDelete` / `visitEdit`: the questions for the visit, oldest first. */
  visit?: VisitQuestion[];
  /** `usageTotals`: one entry per day, oldest first. */
  usageTotals?: UsageTotal[];
  /** `doseCount`: the number of doses. */
  /** A dose that also changed the settings (it set a course's start day): the other phones are told the settings changed. */
  settingsChanged?: true;
  count?: number;
  /** (F29) `people*`: the caregivers as the screen shows them */
  people?: PersonRow[];
  /** (F29) `peopleInvite` / `peopleNewCode`: the new code's secret (the phone builds the `BL2.` code with its own address) */
  code?: string;
  /** (F29) `join`: this device's own key, the name it logs under and its role */
  token?: string;
  name?: string;
  role?: Role;
  /** (stage 2) `join` of a babysitter: when its access ends ('YYYY-MM-DD HH:mm', local) */
  ends?: string;
  /** `usageDays`: one entry per phone and day, oldest first. */
  usageDays?: UsageDayRow[];
  /** `sync`: nothing changed on the server since the revision the phone sent (apart from its own operations). */
  unchanged?: true;
  /**
   * `sync` with `delta`: instead of the list, the events changed since the phone's revision (deleted ones marked `deleted`),
   * and `settings` only when they changed. Anything else the phone holds stays as it is.
   */
  changes?: BabyEvent[];
  /** Time the server spent on the request, in milliseconds (the real server only). */
  ms?: number;
  /** With `debug: true` in the request: where the server spent its time (milliseconds and calls per kind of work). */
  t?: Record<string, number>;
}

export type ApiResponse = ApiOk | ApiError;
