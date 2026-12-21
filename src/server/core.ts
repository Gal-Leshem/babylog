import { byTimeAsc, eventTime, lastBottle, lastFeed, live, nextSide, openSleep, vitaminDOnDate, WOKE_PREFIX, wokeDetail } from '../shared/domain';
import type { Change, Since } from './journal';
import { type Actor, type Crypto, type People, type PersonSecret, actorOf, carersFull, inviteOf, inviteUntil, rejoinOf, rowsOf, sitterEnds, sittersFull, usedLinkOf, withDevice, withPerson, withoutOldSitters } from './people';
import { NAME_MAX, SITTER_EDIT_HOURS, SITTER_HISTORY_HOURS, cleanName, currentName, sitterSigned, withRename } from '../shared/people';
import { type ConsentRecord, FEEDBACK_KINDS, FEEDBACK_LOG_MAX, FEEDBACK_TEXT_MAX, type FeedbackItem, type FeedbackKind, VISIT_MAX, VISIT_TEXT_MAX, type VisitQuestion } from '../shared/protocol';
import { type Medicine, VITAMIN_D_ID, normalizeMedicine, withVitaminD, withVitaminDYear } from '../shared/medicines';
import { API_VERSION, type ApiOk, type ApiResponse, type EventPatch, type UsageDayRow, type UsageTotal } from '../shared/protocol';
import { type Voice, voiceFor } from '../shared/speech';
import { QUESTION_STATES, type QuestionStateName, USAGE_LABELS, USAGE_MAX_DAYS, USAGE_QUESTIONS, type UsageDay } from '../shared/usage';
import { addDays, dayStart, formatLocal, isDateString, parseLocal } from '../shared/tz';
import { BOTTLE_MAX_ML, BOTTLE_MIN_ML, type Feeding, parseBottle } from '../shared/bottle';
import { TUMMY_GOAL_MAX, parseActivity } from '../shared/activity';
import { parsePump } from '../shared/pump';
import { WIDGET_CATS, WIDGET_KEYS, WIDGET_MAX, WIDGET_TEXT_MAX, WIDGET_UNTIL_MAX_MS, type WidgetCat, type WidgetLine, isQuestionId, parentIndex } from '../shared/widget';
import {
  type BabyEvent,
  DEFAULT_SETTINGS,
  DIAPER_DETAILS,
  coreOf,
  EVENT_TYPES,
  FEED_DETAILS,
  type Settings,
} from '../shared/types';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const RECENT_ROWS = 500;
const MAX_FUTURE_MIN = 10;

/** Storage behind the API: a Google Sheet in production, memory in tests and in the app's offline cache. */
export interface Store {
  /** The last `n` rows in sheet order (oldest first). */
  recent(n: number): BabyEvent[];
  all(): BabyEvent[];
  /** How many rows there are (cheap: no data is read). */
  count(): number;
  find(id: string): BabyEvent | undefined;
  append(e: BabyEvent): void;
  replace(e: BabyEvent): boolean;
  getSettings(): Settings;
  setSettings(s: Settings): void;
  sheetUrl(): string;
  /** Changes whenever data is written through the API; lets clients poll cheaply. */
  revision(): string;
  /**
   * Moves the revision on by one. `change`: what this revision changed (events in their new state, settings), kept in the
   * journal of recent changes; without it the journal starts over (nobody is told "only this changed" across it).
   */
  bump(change?: Change): void;
  /** What changed after revision `rev` (from the journal of recent changes), or null when that cannot be told. */
  changesSince(rev: string): Since | null;
  /** (owner, F15) Stores the usage counts of one phone (`install`) and parent for whole days; a day already stored is replaced. */
  usageSave(user: string, install: string, version: string, days: readonly UsageDay[], now: string): void;
  /** (owner, family servers) The request counts summed per day over every phone, for these dates (oldest first; a day without rows is zeros). */
  usageTotals(dates: readonly string[]): UsageTotal[];
  /** (owner, F15 option B) The stored usage rows of these dates (with the parent's name and the phone's id: `handle` hides both). */
  usageRows(dates: readonly string[]): UsageStored[];
  /** (owner) Feedback items, oldest first. */
  feedbackAll(): FeedbackItem[];
  /** Stores one item under the next number of a sequence that is never reset (call under the lock). */
  feedbackAdd(item: Omit<FeedbackItem, 'no'>): FeedbackItem;
  /** Removes the items with these ids, or every item when `ids` is missing; the numbering goes on where it was (call under the lock). */
  feedbackClear(ids?: readonly string[]): void;
  /** (F29) The caregivers' keys and codes (hashes only), read with the request's one properties call; written under the lock. */
  people(): People;
  setPeople(p: People): void;
  /** (owner, F17) The questions for the visit, oldest first. */
  visitAll(): VisitQuestion[];
  /** Stores one question (call under the lock). */
  visitAdd(q: VisitQuestion): void;
  /** Removes the questions with these ids (call under the lock). */
  visitDelete(ids: readonly string[]): void;
  /** (owner, 7 Dec) A question's new text and when it was edited; false when no question has this id. */
  visitEdit(id: string, text: string, edited: string): boolean;
  /** (consent) The ids of the agreements stored (a retried send writes nothing; the tab is bounded by their count). */
  consentIds(): string[];
  /** (consent) Appends one agreement to the "הסכמות" tab (call under the lock). */
  consentAdd(c: ConsentRecord): void;
  /** (F33) Replaces one parent's lines in the "Widget" tab (at most `WIDGET_MAX`; fewer leave the rest empty), `at` stamped by the server. */
  widgetSave(parent: number, lines: readonly WidgetLine[], at: string): void;
}

export interface Deps {
  store: Store;
  now(): number;
  checkKey(key: string): boolean;
  withLock<T>(fn: () => T): T;
  /**
   * A family's server (not the owner's): its sheet link is never given out (the sheet lives in the owner's Drive), and its own
   * key may send feedback but not read or clear it.
   */
  familyServer?: boolean;
  /** A family's server: the owner's admin key, which may only read and clear the feedback (never the log). */
  checkAdmin?(key: string): boolean;
  /** (F29) hashing and secrets for the caregivers' keys; without it no caregiver can join or be recognised */
  crypto?: Crypto;
  /** (F29) set by `handle` for a caregiver's request: its name goes on what it writes, and settings and people are a parent's */
  actor?: Actor;
}

/**
 * (F29) What a permanent caregiver may not do: rename people or withdraw a caregiver's code, read the owner's usage numbers,
 * clear feedback. Inviting and removing: babysitters only (checked in `changePeople`, owner 12 Dec).
 */
const CARER_FORBIDDEN = new Set(['peopleCancelCode', 'peopleRename', 'usageTotals', 'usageDays', 'feedbackClear', 'widget']);
/** (F29 stage 2, spec 3.4) All a babysitter may do; `settings` only to read. Feedback: send only. */
const SITTER_ALLOWED = new Set(['ping', 'poll', 'list', 'sync', 'log', 'asleep', 'awake', 'update', 'delete', 'restore', 'settings', 'doseCount', 'usage', 'feedback']);
/** (F29) Actions whose `user` the server sets from a caregiver's key, whatever the phone sent. */
const STAMPED = new Set(['log', 'asleep', 'awake', 'feedback', 'usage', 'visitAdd', 'consent']);

/**
 * (F29) The request with the caregiver's name as `user` in itself and in every operation of a `sync`; a sleep it logs
 * as woken names the caregiver too (`woke:<name>`, security review: no entry may say a parent woke the baby).
 */
function stamped(raw: Obj, name: string, feedbackName = name): Obj {
  const woke = (o: Obj): Obj => (typeof o.detail === 'string' && o.detail.startsWith(WOKE_PREFIX) ? { ...o, detail: WOKE_PREFIX + name } : o);
  const one = (o: unknown): unknown => (isObj(o) && STAMPED.has(str(o.action)) ? woke({ ...o, user: o.action === 'feedback' ? feedbackName : name }) : o);
  const out = one(raw) as Obj;
  return Array.isArray(raw.ops) ? { ...out, ops: raw.ops.map(one) } : out;
}

/** What the owner's admin key may do on a family's server. */
const ADMIN_ACTIONS = new Set(['ping', 'feedbackList', 'feedbackClear', 'usageTotals', 'usageDays']);
/** On a family's server only the owner's admin key may do these (the family's own key gets `send_only`). */
const FEEDBACK_READ = new Set(['feedbackList', 'feedbackClear', 'usageTotals', 'usageDays']);

/** A family's server never hands out its sheet link (also not inside the answers to a sync's operations). */
function withoutSheetUrl(r: ApiResponse): ApiResponse {
  if (!r.ok) return r;
  const { sheetUrl: _drop, ...rest } = r;
  return rest.results ? { ...rest, results: rest.results.map(withoutSheetUrl) } : rest;
}

class ApiException extends Error {
  constructor(
    readonly code: Exclude<ApiResponse, { ok: true }>['error'],
    readonly detail?: string,
  ) {
    super(code);
  }
}

const fail = (code: ApiException['code'], detail?: string): never => {
  throw new ApiException(code, detail);
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

function reqString(o: Obj, field: string, max: number): string {
  const v = o[field];
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) fail('bad_request', `${field} missing or too long`);
  return (v as string).trim();
}

function optString(o: Obj, field: string, max: number): string {
  const v = o[field];
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max) fail('bad_request', `${field} invalid`);
  return v as string;
}

function checkTime(label: string, s: string, now: number): number {
  const t = parseLocal(s);
  if (Number.isNaN(t)) fail('invalid_event', `${label} is not a valid time`);
  if (t > now + MAX_FUTURE_MIN * MIN) fail('invalid_event', `${label} is in the future`);
  return t;
}

/** Throws if the event is inconsistent. Used for every write. */
export function validateEvent(e: BabyEvent, now: number): void {
  if (!EVENT_TYPES.includes(e.type)) fail('invalid_event', 'unknown type');
  if (e.type === 'feed' && !(FEED_DETAILS as readonly string[]).includes(e.detail)) fail('invalid_event', 'feed needs left or right');
  if (e.type === 'diaper' && !(DIAPER_DETAILS as readonly string[]).includes(e.detail)) fail('invalid_event', 'diaper needs wet, poop or both');
  if (e.type === 'vitamin_d' && e.detail !== '') fail('invalid_event', 'this type has no detail');
  // (owner, feedback #4) a sleep's detail holds only who marked its wake-up, when another parent did
  if (e.type === 'sleep' && e.detail !== '' && !(e.detail.startsWith(WOKE_PREFIX) && e.detail.length > WOKE_PREFIX.length && e.detail.length <= 64 && e.end))
    fail('invalid_event', 'sleep detail is only who woke it');
  if (e.type === 'medicine' && (e.detail === '' || e.detail.length > 64)) fail('invalid_event', 'medicine needs the id of a medicine');
  if (e.type === 'bottle' && !parseBottle(e.detail)) fail('invalid_event', 'bottle needs its kind and amounts');
  if (e.type === 'activity' && !parseActivity(e.detail)) fail('invalid_event', 'activity needs its kind and minutes');
  if (e.type === 'pump' && !parsePump(e.detail)) fail('invalid_event', 'pump needs its side and amount');
  if (e.note.length > 200) fail('invalid_event', 'note too long');
  if (e.user.length === 0 || e.user.length > 20) fail('invalid_event', 'user must be 1-20 characters');

  if (e.type !== 'sleep') {
    if (e.end) fail('invalid_event', 'only sleep has an end');
    if (!e.start) fail('invalid_event', 'start is required');
  }
  if (e.type === 'sleep' && !e.start && !e.end) fail('invalid_event', 'sleep needs a start or an end');
  const s = e.start ? checkTime('start', e.start, now) : NaN;
  const t = e.end ? checkTime('end', e.end, now) : NaN;
  if (e.start && e.end && t < s) fail('invalid_event', 'end is before start');
}

function applyPatch(base: BabyEvent, patch: EventPatch): BabyEvent {
  const next = { ...base };
  if (patch.type !== undefined) next.type = patch.type;
  if (patch.detail !== undefined) next.detail = patch.detail;
  if (patch.start !== undefined) next.start = patch.start;
  if (patch.end !== undefined) next.end = patch.end;
  if (patch.note !== undefined) next.note = patch.note;
  return next;
}

function parsePatch(raw: unknown): EventPatch {
  if (!isObj(raw)) return fail('bad_request', 'patch missing');
  const out: EventPatch = {};
  for (const k of ['type', 'detail', 'start', 'end', 'note'] as const) {
    if (raw[k] === undefined) continue;
    if (typeof raw[k] !== 'string') fail('bad_request', `${k} must be a string`);
    (out as Obj)[k] = raw[k];
  }
  return out;
}

/** A dose must name a medicine that exists (active or archived). */
function checkMedicineKnown(e: BabyEvent, store: Store): void {
  if (e.type !== 'medicine') return;
  if (e.detail === VITAMIN_D_ID) fail('invalid_event', 'vitamin D has its own type');
  if (!store.getSettings().medicines.some((m) => m.id === e.detail)) fail('invalid_event', 'unknown medicine');
}

const MAX_MEDICINES = 30;

/** Settings as clients see them: vitamin D is always in the medicines list (with its defaults until someone edits it). */
function settingsOf(store: Store): Settings {
  const s = store.getSettings();
  return { ...s, medicines: withVitaminD(s.medicines) };
}

type MedicinePatch = { id: string; remove: true } | Omit<Medicine, 'created'>;

function parseMedicines(raw: unknown): MedicinePatch[] {
  if (!Array.isArray(raw) || raw.length > 10) return fail('bad_request', 'medicines must be a list of up to 10 changes');
  return raw.map((x): MedicinePatch => {
    if (isObj(x) && x.remove === true) {
      const id = str(x.id);
      if (!id || id.length > 64) fail('bad_request', 'medicine id missing');
      return { id, remove: true };
    }
    const r = normalizeMedicine(x);
    if (!r.ok) return fail('bad_request', r.error);
    return r.medicine;
  });
}

/** Saves medicines one by one (by id), so two phones editing different medicines never overwrite each other. */
function mergeMedicines(current: readonly Medicine[], changes: readonly MedicinePatch[], store: Store, now: number): Medicine[] {
  let list = current.map((m) => ({ ...m }));
  for (const ch of changes) {
    const i = list.findIndex((m) => m.id === ch.id);
    if ('remove' in ch) {
      if (i < 0) continue;
      if (ch.id === VITAMIN_D_ID) fail('bad_request', 'vitamin D cannot be removed: archive it instead');
      if (live(store.all()).some((e) => e.type === 'medicine' && e.detail === ch.id)) fail('bad_request', 'medicine has doses: archive it instead');
      list = list.filter((m) => m.id !== ch.id);
    } else if (i >= 0) {
      // a phone a version behind sends no course start: the same kind of course keeps the one the server has
      const keepStart = !ch.courseStart && ch.course === list[i]!.course ? { courseStart: list[i]!.courseStart ?? '' } : {};
      list[i] = { ...ch, ...keepStart, created: list[i]!.created || stamp(now) }; // vitamin D gets its time when first saved
    }
    else {
      if (list.length >= MAX_MEDICINES) fail('bad_request', 'too many medicines');
      list.push({ ...ch, created: stamp(now) });
    }
  }
  return list;
}

/** A real calendar day from 2000 on, 'YYYY-MM-DD' (the app does not offer days after today). */
function isBirthDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '2000-01-01') return false;
  const [y, m, d] = v.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** The family's feeding settings: all five fields, at least one kind on, default amounts 5-500 ml. */
function parseFeeding(raw: unknown): Feeding {
  if (!isObj(raw)) return fail('bad_request', 'feeding must be an object');
  for (const k of ['breast', 'expressed', 'formula'] as const) if (typeof raw[k] !== 'boolean') fail('bad_request', `feeding.${k} must be true or false`);
  for (const k of ['expressedMl', 'formulaMl'] as const) {
    const v = raw[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < BOTTLE_MIN_ML || v > BOTTLE_MAX_ML) fail('bad_request', `feeding.${k} must be ${BOTTLE_MIN_ML}-${BOTTLE_MAX_ML}`);
  }
  if (!raw.breast && !raw.expressed && !raw.formula) fail('bad_request', 'feeding needs at least one kind');
  // (F22) whether each bottle kind is measured: optional (a phone a version behind sends none; saveSettings keeps the stored ones)
  for (const k of ['expressedMeasure', 'formulaMeasure', 'pump'] as const) if (raw[k] !== undefined && typeof raw[k] !== 'boolean') fail('bad_request', `feeding.${k} must be true or false`);
  return {
    breast: raw.breast as boolean,
    expressed: raw.expressed as boolean,
    formula: raw.formula as boolean,
    expressedMl: raw.expressedMl as number,
    formulaMl: raw.formulaMl as number,
    ...(typeof raw.expressedMeasure === 'boolean' ? { expressedMeasure: raw.expressedMeasure } : {}),
    ...(typeof raw.formulaMeasure === 'boolean' ? { formulaMeasure: raw.formulaMeasure } : {}),
    // (F30) pumping on or off: optional like the measures (a phone a version behind keeps the stored one)
    ...(typeof raw.pump === 'boolean' ? { pump: raw.pump } : {}),
  };
}

function parseSettings(raw: unknown): Partial<Omit<Settings, 'medicines'>> & { medicines?: MedicinePatch[] } {
  if (!isObj(raw)) return fail('bad_request', 'set must be an object');
  const out: Partial<Omit<Settings, 'medicines'>> & { medicines?: MedicinePatch[] } = {};
  if (raw.medicines !== undefined) out.medicines = parseMedicines(raw.medicines);
  if (raw.babySex !== undefined) {
    if (raw.babySex !== 'boy' && raw.babySex !== 'girl') fail('bad_request', 'babySex must be boy or girl');
    out.babySex = raw.babySex as 'boy' | 'girl';
  }
  if (raw.babyBirth !== undefined) {
    const v = raw.babyBirth;
    if (typeof v !== 'string' || (v !== '' && !isBirthDate(v))) fail('bad_request', 'babyBirth must be YYYY-MM-DD');
    out.babyBirth = v as string;
  }
  if (raw.babyName !== undefined) {
    const v = raw.babyName;
    if (typeof v !== 'string' || v.trim() === '' || v.length > 40) fail('bad_request', 'babyName invalid');
    out.babyName = (v as string).trim();
  }
  if (raw.feeding !== undefined) out.feeding = parseFeeding(raw.feeding);
  if (raw.tummy !== undefined) {
    const v = raw.tummy;
    if (!isObj(v) || typeof v.on !== 'boolean' || typeof v.goal !== 'number' || !Number.isInteger(v.goal) || v.goal < 0 || v.goal > TUMMY_GOAL_MAX)
      fail('bad_request', `tummy must be on and a goal of 0-${TUMMY_GOAL_MAX}`);
    out.tummy = { on: (v as Obj).on as boolean, goal: (v as Obj).goal as number };
  }
  if (raw.mergeWindowMin !== undefined) {
    const v = raw.mergeWindowMin;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 180) fail('bad_request', 'mergeWindowMin must be 0-180');
    out.mergeWindowMin = v as number;
  }
  if (raw.parents !== undefined) {
    const v = raw.parents;
    if (!Array.isArray(v) || v.length !== 2 || v.some((x) => typeof x !== 'string' || x.trim() === '' || x.length > 20)) {
      fail('bad_request', 'parents must be two names of 1-20 characters');
    }
    const p = v as string[];
    out.parents = [p[0]!.trim(), p[1]!.trim()];
  }
  // (F33) each parent's insights for their widget: up to 2 known question ids, no repeats
  for (const k of WIDGET_KEYS) {
    const v = raw[k];
    if (v === undefined) continue;
    if (!Array.isArray(v) || v.length > WIDGET_MAX || !v.every(isQuestionId) || new Set(v).size !== v.length) fail('bad_request', `${k} must be up to ${WIDGET_MAX} question ids`);
    out[k] = [...(v as string[])];
  }
  return out;
}

const stamp = (now: number) => formatLocal(now);

/** One stored usage row as the store reads it back. */
export interface UsageStored {
  date: string;
  user: string;
  install: string;
  version: string;
  counts: Record<string, number>;
  states?: Record<string, string>;
}

/**
 * (owner, F15 option B) The rows without names or phone ids: the parent becomes "הורה 1" / "הורה 2" by the order of the parents in
 * Settings ("הורה" for a name no longer there), the phone a number in order of first appearance. Oldest day first.
 */
export function usageDays(rows: readonly UsageStored[], parents: readonly string[], carers: readonly string[] = [], sitters: readonly string[] = []): UsageDayRow[] {
  const phones = new Map<string, number>();
  return [...rows]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => {
      const phone = phones.get(r.install) ?? phones.set(r.install, phones.size + 1).get(r.install)!;
      const i = parents.indexOf(r.user);
      return {
        date: r.date,
        // (F29) a caregiver: "מטפל/ת 1" / "מטפל/ת 2" (never its name)
        parent: i >= 0 ? `הורה ${i + 1}` : carers.includes(r.user) ? `מטפל/ת ${carers.indexOf(r.user) + 1}` : sitters.includes(r.user) ? 'בייביסיטר' : 'הורה',
        phone,
        version: r.version,
        counts: { ...r.counts },
        ...(r.states && Object.keys(r.states).length ? { states: { ...r.states } } : {}),
      };
    });
}

export function handle(raw: unknown, deps: Deps): ApiResponse {
  try {
    if (!isObj(raw)) return { ok: false, error: 'bad_request' };
    const key = str(raw.key);
    const action = str(raw.action);
    if (deps.checkKey(key)) {
      if (deps.familyServer && FEEDBACK_READ.has(action)) return { ok: false, error: 'send_only' };
      const r = action === 'sync' ? withSitters(dispatch(raw, deps), deps) : dispatch(raw, deps);
      if (!deps.familyServer) return r;
      // a send can be answered before the screen learnt from its list that this phone only sends: the answer says so too
      const out = withoutSheetUrl(r);
      return action === 'feedback' && out.ok ? { ...out, sendOnly: true } : out;
    }
    // the owner's admin key on a family's server: the feedback and nothing else
    if (deps.familyServer && deps.checkAdmin?.(key) && ADMIN_ACTIONS.has(action)) return dispatch(raw, deps);
    // (F29) a caregiver's code, exchanged once per device for the device's own key (no key needed)
    if (action === 'join') return join(raw, deps);
    // (F29) a caregiver's device: looked up only when the key is not the family's, so a parent's request costs nothing more
    const actor = key && deps.crypto ? actorOf(deps.store.people(), deps.crypto.hash(key)) : null;
    if (actor?.role === 'sitter') return asSitter(raw, action, actor, deps);
    if (actor) {
      if (deps.familyServer && FEEDBACK_READ.has(action)) return { ok: false, error: 'send_only' };
      if (CARER_FORBIDDEN.has(action) || (action === 'settings' && raw.set !== undefined)) return { ok: false, error: 'forbidden' };
      // the sheet's link is for the parents only (owner, 12 Dec)
      const done = dispatch(stamped(raw, actor.name), { ...deps, actor });
      const out = withoutSheetUrl(action === 'sync' ? withSitters(done, deps) : done);
      return deps.familyServer && action === 'feedback' && out.ok ? { ...out, sendOnly: true } : out;
    }
    return { ok: false, error: 'unauthorized' };
  } catch (e) {
    if (e instanceof ApiException) return { ok: false, error: e.code, ...(e.detail ? { detail: e.detail } : {}) };
    return { ok: false, error: 'server_error', detail: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * (F29 stage 2, spec 6.1) How many babysitters have access now, on every sync answer of a parent or a caregiver (also the
 * "nothing new" one): the people property is already in the request's one properties read, so the Settings line
 * "אני והמשפחה · ... · בייביסיטר" costs no request of its own and follows a link made or revoked on the other phone.
 */
function withSitters(r: ApiResponse, deps: Deps): ApiResponse {
  if (!r.ok) return r;
  const now = deps.now();
  const n = deps.store.people().people.filter((x) => x.role === 'sitter' && (x.ends ?? 0) > now).length;
  return n ? { ...r, sitters: n } : r;
}

/**
 * (F29 stage 2, spec 3.4) A babysitter's request: refused once its access ended or was revoked; only the actions it may do;
 * its name on what it writes (feedback signed "<name> (בייביסיטר)"); entries of the last 48 hours only; no sheet link.
 */
function asSitter(raw: Obj, action: string, actor: Actor, deps: Deps): ApiResponse {
  const now = deps.now();
  if ((actor.ends ?? 0) <= now) return { ok: false, error: 'access_ended' };
  if (FEEDBACK_READ.has(action) && action.startsWith('feedback')) return { ok: false, error: 'send_only' };
  if (!SITTER_ALLOWED.has(action) || (action === 'settings' && raw.set !== undefined)) return { ok: false, error: 'forbidden' };
  const out = sitterView(withoutSheetUrl(dispatch(stamped(raw, actor.name, sitterSigned(actor.name)), { ...deps, actor })), now);
  return action === 'feedback' && out.ok ? { ...out, sendOnly: true } : out;
}

/**
 * (F29 stage 2) The answer without entries older than 48 hours, and (F30) without pumps (an open sleep stays: it is now; review: so does its deletion,
 * or the babysitter's phone would show it asleep for days). (security review) Every entry in the answer goes through it: the
 * lists, and the entry a repeated write answers with (`event`, also inside `results`: an id it was told or the latest sleep
 * could bring back anything), with the spoken text about it.
 */
function sitterView(r: ApiResponse, now: number): ApiResponse {
  if (!r.ok) return r;
  const cutoff = now - SITTER_HISTORY_HOURS * 3_600_000;
  const recent = (e: BabyEvent): boolean => {
    if (e.type === 'pump') return false; // (owner, F30, 15 Dec) a babysitter is not shown pumping at all
    if (e.type === 'sleep' && e.start && !e.end) return true;
    const ts = [e.start, e.end].filter(Boolean).map(parseLocal).filter((t) => !Number.isNaN(t));
    return (ts.length ? Math.max(...ts) : parseLocal(e.created)) >= cutoff;
  };
  const one = (x: ApiResponse): ApiResponse => {
    // what it has just written comes back as written; (F30) a pump never does, in any answer (delete / restore too)
    if (!x.ok || !x.event || (x.event.type !== 'pump' && (!x.duplicate || recent(x.event)))) return x;
    const { event: _old, speech: _said, ...rest } = x;
    return rest as ApiResponse;
  };
  const out = one(r);
  return {
    ...out,
    ...(r.events ? { events: r.events.filter(recent) } : {}),
    ...(r.changes ? { changes: r.changes.filter(recent) } : {}),
    ...(r.results ? { results: r.results.map(one) } : {}),
  };
}

/** (owner, F30, 15 Dec) pumping is the mother's own: a babysitter neither logs a pump nor turns an entry into one. */
function sitterNoPump(e: BabyEvent, deps: Deps): void {
  if (deps.actor?.role === 'sitter' && e.type === 'pump') fail('forbidden', 'pumping is not for a babysitter');
}

/** (F29 stage 2, owner 12 Dec) A babysitter edits or deletes only its own entries, up to 6 hours after they were logged. */
function sitterMayChange(base: BabyEvent, deps: Deps, now: number): void {
  const a = deps.actor;
  if (a?.role !== 'sitter') return;
  const own = currentName(base.user, settingsOf(deps.store).renamed) === a.name;
  const at = parseLocal(base.created);
  if (!own || Number.isNaN(at) || now - at > SITTER_EDIT_HOURS * 3_600_000) fail('forbidden', 'own entries, up to 6 hours');
}

function dispatch(o: Obj, deps: Deps): ApiResponse {
  const { store } = deps;
  const now = deps.now();

  switch (o.action) {
    case 'ping':
      return { ok: true, version: API_VERSION, serverNow: stamp(now), rev: store.revision() };

    case 'poll':
      return { ok: true, rev: store.revision() };

    case 'list': {
      // Read the revision first: a write that lands while we read bumps it, so the next poll still notices.
      const rev = store.revision();
      const from = str(o.from);
      const to = str(o.to);
      if (!isDateString(from) || !isDateString(to) || to < from) return fail('bad_request', 'from/to must be dates');
      return { ...listRange(store, from, to, now), rev };
    }

    case 'sync':
      return sync(o, deps, now);

    case 'status': {
      const recent = store.recent(RECENT_ROWS);
      // (owner, F18) the last feeding of either kind; (F30) the next side from nursing or a one-sided pump
      const nursing = lastFeed(recent);
      const bottle = lastBottle(recent);
      const last = bottle && (!nursing || eventTime(bottle) >= eventTime(nursing)) ? bottle : nursing;
      return { ok: true, speech: voiceOf(o, store).status(last, now, nextSide(recent)) };
    }

    // (owner) "Which side next?" for Siri: the side after the last feed, nothing else
    case 'next':
      return { ok: true, speech: voiceOf(o, store).nextSide(nextSide(store.recent(RECENT_ROWS))) };

    case 'settings': {
      if (o.set === undefined) return { ok: true, settings: settingsOf(store), sheetUrl: store.sheetUrl() };
      return deps.withLock(() => {
        const r = saveSettings(o.set, deps, now);
        store.bump({ events: [], settings: true });
        return r;
      });
    }

    case 'feedback':
      return deps.withLock(() => addFeedback(o, store, now));
    case 'feedbackList':
      return { ok: true, feedback: store.feedbackAll() };
    // (owner, F17) the questions for the visit: not log data, the revision does not move
    case 'visitList':
      return { ok: true, visit: store.visitAll() };
    case 'visitAdd':
      return deps.withLock(() => addVisitQuestion(o, store, now));
    case 'visitDelete': {
      const ids = o.ids;
      if (!Array.isArray(ids) || ids.length === 0 || ids.length > VISIT_MAX || !ids.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 64))
        return fail('bad_request', `ids must be 1-${VISIT_MAX} ids`);
      return deps.withLock(() => {
        store.visitDelete(ids as string[]);
        return { ok: true, visit: store.visitAll() };
      });
    }
    case 'visitEdit':
      return deps.withLock(() => editVisitQuestion(o, store, now));
    // (owner, F15) not log data and nobody waits for it: no lock (each phone writes only its own rows), no revision
    case 'usage':
      return saveUsage(o, store, now);
    // (F33) the widget's insight lines: only the owner's own server has the widget (it reads the owner's sheet); not log data
    // and nobody waits for it: no lock (one write replaces the whole tab), no revision
    case 'widget':
      if (deps.familyServer) return fail('forbidden');
      return saveWidget(o, deps.store, now);
    // (consent, owner 17 Dec) the record that this person agreed on this phone; a babysitter gets a notice, not this
    case 'consent':
      return deps.withLock(() => addConsent(o, store, now, deps.actor ? 'carer' : 'parent'));
    // (owner, 28 Nov 2026) the doses of a long course that are older than what the phone holds; read only
    case 'doseCount': {
      const id = str(o.medicine);
      const from = str(o.from);
      const to = str(o.to);
      if (!id || !isDateString(from) || !isDateString(to) || to < from) return fail('bad_request', 'medicine, from and to (dates) are needed');
      const isDose = (e: BabyEvent) => (id === VITAMIN_D_ID ? e.type === 'vitamin_d' : e.type === 'medicine' && e.detail === id);
      const day = (e: BabyEvent) => e.start.slice(0, 10);
      return { ok: true, count: live(rowsSince(store, dayStart(from))).filter((e) => isDose(e) && day(e) >= from && day(e) <= to).length };
    }
    case 'usageTotals':
    case 'usageDays': {
      const n = o.days === undefined ? (o.action === 'usageDays' ? 14 : 7) : o.days;
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 14) return fail('bad_request', 'days must be 1-14');
      const today = stamp(now).slice(0, 10);
      if (o.action === 'usageTotals') return { ok: true, usageTotals: store.usageTotals(Array.from({ length: n }, (_, i) => addDays(today, i - n + 1))) };
      // the phones send only whole past days: the days end yesterday, so "14 days" holds 14 days of data
      const dates = Array.from({ length: n }, (_, i) => addDays(today, i - n));
      return { ok: true, usageDays: usageDays(store.usageRows(dates), store.getSettings().parents, store.getSettings().carers, store.people().people.filter((x) => x.role === 'sitter').map((x) => x.name)) };
    }
    case 'feedbackClear':
      return deps.withLock(() => {
        const ids = o.ids;
        if (ids !== undefined && (!Array.isArray(ids) || ids.length > 500 || ids.some((x) => typeof x !== 'string'))) fail('bad_request', 'ids must be a list of ids');
        store.feedbackClear(ids as string[] | undefined);
        return { ok: true, feedback: store.feedbackAll() };
      });

    // (F29) permanent caregivers: the list for parents and caregivers, the changes for a parent (`handle` refuses a caregiver)
    case 'people':
      return { ok: true, people: rowsOf(store.people(), now, stamp) };
    case 'peopleInvite':
    case 'peopleNewCode':
    case 'peopleCancelCode':
    case 'peopleRename':
    case 'peopleRemove':
      return deps.withLock(() => changePeople(o, deps, now));

    case 'log':
      return write(deps, () => logEvent(o, deps, now));
    case 'asleep':
      return write(deps, () => asleep(o, deps, now));
    case 'awake':
      return write(deps, () => awake(o, deps, now));
    case 'update':
      return write(deps, () => update(o, deps, now));
    case 'delete':
    case 'restore':
      return write(deps, () => setDeleted(str(o.id), o.action === 'delete', deps, now));
    default:
      return fail('unknown_action', typeof o.action === 'string' ? o.action : undefined);
  }
}

/** Everything a phone shows for a range of days (the open sleep always included), plus settings. */
function listRange(store: Store, from: string, to: string, now: number): ApiOk {
  const lo = dayStart(from);
  const hi = dayStart(addDays(to, 1));
  const all = live(rowsSince(store, lo));
  const open = openSleep(all);
  const events = all.filter((e) => {
    if (e === open) return true;
    const s = e.start ? parseLocal(e.start) : NaN;
    const t = e.end ? parseLocal(e.end) : NaN;
    if (e.type === 'sleep' && e.start) return s < hi && (Number.isNaN(t) ? now : t) > lo;
    const at = Number.isNaN(s) ? t : s;
    return at >= lo && at < hi;
  });
  return { ok: true, events: events.sort(byTimeAsc), settings: settingsOf(store), serverNow: stamp(now), sheetUrl: store.sheetUrl() };
}

const TAIL_ROWS = 1500;
const TAIL_MARGIN = 2 * 24 * 60 * MIN;

/**
 * The rows that can matter for days from `lo` on, without reading the whole sheet (it grows by some 25 rows a day, for good).
 * Rows are appended in the order they are created, and nothing can be logged for a time later than "now", so everything that
 * happened from `lo` on sits after the last row created before `lo`. The tail is enough when its oldest row was created at
 * least two days before `lo` (the margin covers a sleep that began earlier and reaches into the range). Whenever that cannot
 * be shown (an older range, a short sheet, rows not in creation order because someone sorted the sheet) everything is read.
 * Known limit: a sleep left open for longer than the tail reaches back is not reported as open any more.
 */
function rowsSince(store: Store, lo: number): BabyEvent[] {
  if (store.count() <= TAIL_ROWS) return store.all();
  const tail = store.recent(TAIL_ROWS);
  const first = tail[0] ? parseLocal(tail[0].created) : NaN;
  const last = tail.length ? parseLocal(tail[tail.length - 1]!.created) : NaN;
  if (Number.isNaN(first) || Number.isNaN(last) || first > last || first >= lo - TAIL_MARGIN) return store.all();
  return tail;
}

/** The write actions without lock and revision handling (the callers do both). Returns null for anything that is not a write. */
function applyWrite(o: Obj, deps: Deps, now: number): ApiResponse | null {
  switch (o.action) {
    case 'log':
      return logEvent(o, deps, now);
    case 'asleep':
      return asleep(o, deps, now);
    case 'awake':
      return awake(o, deps, now);
    case 'update':
      return update(o, deps, now);
    case 'delete':
    case 'restore':
      return setDeleted(str(o.id), o.action === 'delete', deps, now);
    case 'settings':
      if (o.set !== undefined && deps.actor) fail('forbidden'); // (F29) family settings are the parents'
      return o.set === undefined ? null : saveSettings(o.set, deps, now);
    default:
      return null;
  }
}

function saveSettings(set: unknown, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const { medicines, ...patch } = parseSettings(set);
  const current = settingsOf(store);
  const merged: Settings = { ...current, ...patch, medicines: medicines ? mergeMedicines(current.medicines, medicines, store, now) : current.medicines };
  // (F22) a feeding patch without the measure choices (a phone a version behind) keeps the stored ones
  if (patch.feeding && current.feeding) {
    for (const k of ['expressedMeasure', 'formulaMeasure', 'pump'] as const) if (patch.feeding[k] === undefined && current.feeding[k] !== undefined) merged.feeding = { ...merged.feeding!, [k]: current.feeding[k] };
  }
  if (patch.parents) {
    // (F29) a parent may not take a caregiver's name; a parent renamed shows the new name in the history too (owner, 12 Dec)
    // (reviews) nor a former name (a key of `renamed`) unless it is this parent's own: that would hand the old entries over
    const former = (n: string, i: number) => n in (current.renamed ?? {}) && currentName(n, current.renamed) !== current.parents[i];
    if (patch.parents[0] === patch.parents[1] || patch.parents.some((n, i) => (current.carers ?? []).includes(n) || former(n, i))) fail('name_taken');
    let renamed = current.renamed;
    current.parents.forEach((old, i) => {
      const now = patch.parents![i]!;
      // the default names are placeholders from before the family was set up: no rename to remember
      if (old !== now && !current.parents.includes(now) && !DEFAULT_SETTINGS.parents.includes(old)) renamed = withRename(renamed, old, now);
    });
    if (renamed && Object.keys(renamed).length) merged.renamed = renamed;
  }
  if (merged.babyBirth === '') delete merged.babyBirth; // cleared
  // (owner) vitamin D is for the first year: a new or changed date of birth gives it that course unless the parents chose one
  merged.medicines = withVitaminDYear(merged.medicines, current.babyBirth, merged.babyBirth);
  store.setSettings(merged);
  return { ok: true, settings: merged, sheetUrl: store.sheetUrl() };
}

export const MAX_SYNC_OPS = 25;

/**
 * One round trip for a phone: applies its pending operations (in order, under one lock) and tells it whether anything else
 * changed since the revision it holds. "unchanged" costs no data read at all; otherwise the answer carries the list.
 * A refused operation gets its own error and the rest go on; an unexpected failure stops the batch (the phone sends the rest again).
 */
function sync(o: Obj, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const from = str(o.from);
  const to = str(o.to);
  if (!isDateString(from) || !isDateString(to) || to < from) return fail('bad_request', 'from/to must be dates');
  const ops = o.ops === undefined ? [] : o.ops;
  if (!Array.isArray(ops) || ops.length > MAX_SYNC_OPS) return fail('bad_request', `ops must be a list of up to ${MAX_SYNC_OPS} operations`);
  const clientRev = typeof o.rev === 'string' ? o.rev : null;

  let results: ApiResponse[] | undefined;
  let revBefore: string;
  if (ops.length) {
    const done = deps.withLock(() => {
      const before = store.revision();
      const out: ApiResponse[] = [];
      let changed = false;
      const change: { events: BabyEvent[]; settings: boolean } = { events: [], settings: false };
      for (const raw of ops as unknown[]) {
        let r: ApiResponse;
        try {
          if (!isObj(raw)) fail('bad_request', 'an operation must be an object');
          r = applyWrite(raw as Obj, deps, now) ?? fail('bad_request', 'only write actions can be sent in ops');
        } catch (e) {
          r = e instanceof ApiException ? { ok: false, error: e.code, ...(e.detail ? { detail: e.detail } : {}) } : { ok: false, error: 'server_error', detail: e instanceof Error ? e.message : String(e) };
        }
        if (r.ok) {
          if (!r.duplicate && !r.noop) {
            changed = true;
            if (r.event) change.events = [...change.events.filter((e) => e.id !== r.event!.id), r.event];
            if ((raw as Obj).action === 'settings' || r.settingsChanged) change.settings = true;
          }
          delete r.speech; // only Siri needs sentences
        }
        out.push(r);
        if (!r.ok && r.error === 'server_error') break;
      }
      if (changed) store.bump(change);
      return { out, before };
    });
    results = done.out;
    revBefore = done.before;
  } else revBefore = store.revision();

  // Read the revision before the data (as `list` does): a write landing in between is noticed by the next sync.
  const rev = results ? store.revision() : revBefore;
  const extra = results ? { results } : {};
  if (clientRev !== null && clientRev === revBefore) return { ok: true, rev, serverNow: stamp(now), unchanged: true, ...extra };
  // (API 0.5.0) a phone a little behind gets only what changed since its revision: no sheet read, a tiny answer
  if (clientRev !== null && o.delta === true) {
    const d = store.changesSince(clientRev);
    if (d) return { ok: true, rev: d.rev, serverNow: stamp(now), changes: d.events, ...(d.settings ? { settings: settingsOf(store) } : {}), ...extra };
  }
  return { ...listRange(store, from, to, now), rev, ...extra };
}

/** Runs a write under the lock and bumps the revision only when something actually changed. */
function write(deps: Deps, fn: () => ApiResponse): ApiResponse {
  return deps.withLock(() => {
    const r = fn();
    if (r.ok && !r.duplicate && !r.noop) deps.store.bump({ events: r.event ? [r.event] : [], ...(r.settingsChanged ? { settings: true } : {}) });
    return r;
  });
}

function newEvent(o: Obj, type: BabyEvent['type'], detail: string, start: string, end: string, now: number): BabyEvent {
  const source = o.source;
  if (source !== 'app' && source !== 'siri') fail('bad_request', 'source must be app or siri');
  return {
    id: reqString(o, 'id', 64),
    type,
    detail,
    start,
    end,
    user: reqString(o, 'user', 20),
    source: source as 'app' | 'siri',
    note: optString(o, 'note', 200),
    created: stamp(now),
    edited: '',
    deleted: false,
  };
}

/**
 * Was this request id recorded before? Looking an id up in the whole sheet is slow (measured: 0.3 to 1.1 s), so the recent rows
 * (read anyway) are looked at first. A phone knows when an operation leaves it for the very first time (`fresh: true`): then
 * the recent rows are enough. A retry says when it was queued (`queuedAt`, epoch ms): it cannot have been written before that,
 * so when the recent rows reach back further (a day of margin for the phone's clock) or are the whole sheet, they are enough
 * too (owner's sync log: an opening waited 1.1 s for this search). Anything else (Siri, an older app) gets the full lookup.
 */
function known(o: Obj, id: string, store: Store): BabyEvent | undefined {
  const tail = store.recent(RECENT_ROWS);
  const hit = tail.find((e) => e.id === id);
  if (hit || o.fresh === true) return hit;
  if (store.count() <= RECENT_ROWS) return undefined; // the recent rows are the whole sheet
  const queuedAt = typeof o.queuedAt === 'number' ? o.queuedAt : NaN;
  const oldest = tail[0] ? parseLocal(tail[0].created) : NaN;
  if (!Number.isNaN(queuedAt) && !Number.isNaN(oldest) && oldest < queuedAt - DAY) return undefined;
  return store.find(id);
}

function logEvent(o: Obj, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const id = reqString(o, 'id', 64);
  const existing = known(o, id, store);
  if (existing) return { ok: true, duplicate: true, event: existing, speech: voiceOf(o, store).logged(existing, store.recent(RECENT_ROWS)) };

  const type = o.type as BabyEvent['type'];
  // iOS shortcuts cannot send an empty field reliably, so "-" means "no detail".
  const rawDetail = optString(o, 'detail', 64);
  const e = newEvent(o, type, rawDetail === '-' ? '' : rawDetail, optString(o, 'start', 16), optString(o, 'end', 16), now);
  validateEvent(e, now);
  sitterNoPump(e, deps);
  checkMedicineKnown(e, store);
  const recent = store.recent(RECENT_ROWS);

  if (e.type === 'sleep' && e.start && !e.end && openSleep(recent)) fail('sleep_already_open');

  let warning: string | undefined;
  let speech: string;
  if (e.type === 'vitamin_d') {
    const already = vitaminDOnDate(recent, e.start.slice(0, 10));
    if (already) {
      warning = 'vitamin_d_already_given';
      speech = voiceOf(o, store).vitaminAgain(already);
    } else speech = voiceOf(o, store).logged(e, recent);
  } else speech = voiceOf(o, store).logged(e, [...recent, e]);

  store.append(e);
  // a dose that set its course's start day hands the settings back too: the phone's own answer would otherwise say "nothing new"
  const settingsChanged = rememberCourseStart(e, store);
  return { ok: true, event: e, speech, ...(warning ? { warning } : {}), ...(settingsChanged ? { settingsChanged: true as const, settings: settingsOf(store) } : {}) };
}

/**
 * (owner, 28 Nov 2026) A course of doses or days keeps the day it started, so a course longer than the days a phone holds still
 * counts from its real beginning. The server sets it at the first dose logged while it is empty, from the first live dose of that
 * medicine in the whole sheet (the course of a medicine saved before this was kept began there; a new medicine's first dose is
 * this one). The phone's form sets it itself when the kind of course changes on a medicine that already has doses.
 */
function rememberCourseStart(e: BabyEvent, store: Store): boolean {
  if (e.type !== 'medicine' && e.type !== 'vitamin_d') return false;
  const id = e.type === 'vitamin_d' ? VITAMIN_D_ID : e.detail;
  const s = settingsOf(store);
  const m = s.medicines.find((x) => x.id === id);
  if (!m || m.courseStart || (m.course !== 'doses' && m.course !== 'days')) return false;
  const isDose = (x: BabyEvent) => (id === VITAMIN_D_ID ? x.type === 'vitamin_d' : x.type === 'medicine' && x.detail === id);
  const first = live(store.all())
    .filter((x) => isDose(x) && x.start)
    .map((x) => x.start.slice(0, 10))
    .sort()[0];
  if (!first) return false;
  store.setSettings({ ...s, medicines: s.medicines.map((x) => (x.id === id ? { ...x, courseStart: first } : x)) });
  return true;
}

function asleep(o: Obj, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const id = reqString(o, 'id', 64);
  const existing = known(o, id, store);
  if (existing) return { ok: true, duplicate: true, event: existing, speech: voiceOf(o, store).logged(existing, []) };
  const recent = store.recent(RECENT_ROWS);
  const open = openSleep(recent);
  if (open) return { ok: true, noop: true, event: open, speech: voiceOf(o, store).alreadyAsleep(open) };
  const e = newEvent(o, 'sleep', '', optString(o, 'start', 16), '', now);
  validateEvent(e, now);
  store.append(e);
  return { ok: true, event: e, speech: voiceOf(o, store).logged(e, [e]) };
}

function awake(o: Obj, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const id = reqString(o, 'id', 64);
  // Shortcuts always send "start" (their current time); accept it as the wake-up time when no "end" is given.
  const end = optString(o, 'end', 16) || optString(o, 'start', 16);
  const existing = known(o, id, store);
  if (existing) return { ok: true, duplicate: true, event: existing, speech: voiceOf(o, store).awake(sleepMinutes(existing)) };

  const recent = store.recent(RECENT_ROWS);
  // (owner bug, 14 Dec 2026) The phone names the sleep it closes. A copy of this request (the second request, a retry) that
  // arrives once that sleep is closed is that wake-up, even after "היה לפני" moved it: never a second, start-less wake-up,
  // and never the close of a sleep begun since. Siri and older apps send no name: the checks below as before.
  const sleepId = optString(o, 'sleepId', 64);
  const named = sleepId ? live(recent).find((e) => e.id === sleepId && e.type === 'sleep') : undefined;
  if (named?.end) return { ok: true, duplicate: true, event: named, speech: voiceOf(o, store).awake(sleepMinutes(named)) };
  const open = openSleep(recent);
  if (open) {
    const closed = { ...open, end, detail: wokeDetail(open.user, typeof o.user === 'string' ? o.user.trim().slice(0, 20) : '') };
    validateEvent(closed, now);
    store.replace(closed);
    return { ok: true, event: closed, speech: voiceOf(o, store).awake(sleepMinutes(closed)) };
  }
  // Retry of a request that already closed the latest sleep: nothing to do.
  const latestClosed = live(recent)
    .filter((e) => e.type === 'sleep' && e.end)
    .sort((a, b) => parseLocal(b.end) - parseLocal(a.end))[0];
  if (latestClosed && latestClosed.end === end) {
    return { ok: true, duplicate: true, event: latestClosed, speech: voiceOf(o, store).awake(sleepMinutes(latestClosed)) };
  }
  const e = newEvent(o, 'sleep', '', '', end, now);
  validateEvent(e, now);
  store.append(e);
  return { ok: true, event: e, speech: voiceOf(o, store).awake(null) };
}

function sleepMinutes(e: BabyEvent): number | null {
  if (!e.start || !e.end) return null;
  return (parseLocal(e.end) - parseLocal(e.start)) / MIN;
}

/**
 * (owner) One feedback item: checked, cut to size, stored with the next number. A send that was retried (the same `id`) gets
 * the stored item back and writes nothing. Feedback is not log data: the data revision does not move.
 */
/** (F33) What the server takes for the widget's tab: a parent's name, at most 2 lines of known questions, short plain text, a near "until". */
function saveWidget(o: Obj, store: Store, now: number): ApiResponse {
  // each parent writes only their own rows; the place comes from the names now, so a rename keeps the same rows
  const parent = parentIndex(settingsOf(store).parents, typeof o.user === 'string' ? o.user : undefined);
  if (parent < 0) return fail('bad_request', 'user must be a parent');
  const items = o.items;
  if (!Array.isArray(items) || items.length > WIDGET_MAX) return fail('bad_request', `items must be up to ${WIDGET_MAX} lines`);
  const text = (v: unknown) => typeof v === 'string' && v.trim() !== '' && v.length <= WIDGET_TEXT_MAX && !/[\u0000-\u001f\u007f]/.test(v);
  const out: WidgetLine[] = [];
  for (const x of items) {
    if (!isObj(x) || !isQuestionId(x.id) || out.some((l) => l.id === x.id)) return fail('bad_request', 'a line needs a question id, once');
    if (typeof x.cat !== 'string' || !(WIDGET_CATS as readonly string[]).includes(x.cat)) return fail('bad_request', 'bad cat');
    if (!text(x.q) || !text(x.v)) return fail('bad_request', `q and v must be 1-${WIDGET_TEXT_MAX} characters of text`);
    const until = x.until;
    if (until !== undefined && (typeof until !== 'number' || !Number.isInteger(until) || until < now - DAY || until > now + WIDGET_UNTIL_MAX_MS)) return fail('bad_request', 'until must be a time within a day');
    out.push({ id: x.id, cat: x.cat as WidgetCat, q: (x.q as string).trim(), v: (x.v as string).trim(), ...(until !== undefined ? { until: until as number } : {}) });
  }
  store.widgetSave(parent, out, stamp(now));
  return { ok: true };
}

function saveUsage(o: Obj, store: Store, now: number): ApiResponse {
  const user = reqString(o, 'user', 20);
  const install = reqString(o, 'install', 40);
  const version = typeof o.version === 'string' ? o.version.slice(0, 40) : '';
  const days = o.days;
  if (!Array.isArray(days) || days.length === 0 || days.length > USAGE_MAX_DAYS) return fail('bad_request', `days must be 1-${USAGE_MAX_DAYS} days`);
  const out: UsageDay[] = [];
  for (const d of days) {
    if (!isObj(d) || !isDateString(str(d.date)) || !isObj(d.counts)) return fail('bad_request', 'a day needs a date and counts');
    const counts: Record<string, number> = {};
    for (const [k, v] of Object.entries(d.counts)) {
      // a name this server does not know (an app version that still counts something removed or renamed since) is skipped,
      // so the rest of the day is kept
      if (!(k in USAGE_LABELS)) continue;
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100_000) return fail('bad_request', 'counts must be whole numbers');
      counts[k] = v;
    }
    // (owner) the state of each insight question that day: shown / on / off by hand / waiting for data
    let states: Record<string, QuestionStateName> | undefined;
    if (d.states !== undefined) {
      if (!isObj(d.states)) return fail('bad_request', 'states must be an object');
      states = {};
      for (const [k, v] of Object.entries(d.states)) {
        if (!(k in USAGE_QUESTIONS)) continue; // a question removed since (an older app version): skipped, not refused
        if (typeof v !== 'string' || !(v in QUESTION_STATES)) return fail('bad_request', `bad question state ${k.slice(0, 40)}`);
        states[k] = v as QuestionStateName;
      }
    }
    out.push({ date: str(d.date), counts, ...(states ? { states } : {}) });
  }
  store.usageSave(user, install, version, out, stamp(now));
  return { ok: true };
}

function addFeedback(o: Obj, store: Store, now: number): ApiResponse {
  const id = reqString(o, 'id', 64);
  const kind = o.kind as FeedbackKind;
  if (!FEEDBACK_KINDS.includes(kind)) return fail('bad_request', 'kind must be bug, idea or other');
  const text = typeof o.text === 'string' ? o.text.trim() : '';
  if (!text) return fail('bad_request', 'text missing');
  if (text.length > FEEDBACK_TEXT_MAX) return fail('bad_request', `text longer than ${FEEDBACK_TEXT_MAX}`);
  const user = reqString(o, 'user', 40); // (F29) a babysitter's is "<name> (בייביסיטר)"
  const seen = store.feedbackAll().find((f) => f.id === id);
  if (seen) return { ok: true, duplicate: true, item: seen };
  const version = typeof o.version === 'string' ? o.version.slice(0, 40) : '';
  const log = typeof o.log === 'string' ? o.log.slice(0, FEEDBACK_LOG_MAX) : '';
  return { ok: true, item: store.feedbackAdd({ id, created: stamp(now), user, kind, text, version, log }) };
}

/** (consent) Stores one agreement: who (stamped for a caregiver), the phone, the page's version and the usage box. */
/** (consent, review) The "הסכמות" tab's bound: a phone records one agreement, and one more per change of the usage switch. */
export const CONSENT_MAX = 2000;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

function addConsent(o: Obj, store: Store, now: number, role: ConsentRecord['role']): ApiResponse {
  const id = reqString(o, 'id', 64);
  const user = reqString(o, 'user', 20);
  const install = reqString(o, 'install', 40);
  // (review) ids the phone makes (a UUID, the install's own) only: nothing a sheet could take as a formula
  if (!SAFE_ID.test(id) || !SAFE_ID.test(install)) return fail('bad_request', 'id and install: letters, digits and - only');
  const version = o.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1 || version > 999) return fail('bad_request', 'version must be 1-999');
  if (typeof o.usage !== 'boolean') return fail('bad_request', 'usage must be true or false');
  const ids = store.consentIds();
  if (ids.includes(id)) return { ok: true, duplicate: true };
  if (ids.length >= CONSENT_MAX) return fail('too_many', `at most ${CONSENT_MAX} agreements`);
  store.consentAdd({ id, created: stamp(now), user, role, install, version, usage: o.usage });
  return { ok: true };
}

/** (owner, F17) One question for the visit: checked, stored once (a retried send with the same id writes nothing). */
function addVisitQuestion(o: Obj, store: Store, now: number): ApiResponse {
  const id = reqString(o, 'id', 64);
  const user = reqString(o, 'user', 20);
  const text = visitText(o);
  if (typeof text !== 'string') return text;
  const all = store.visitAll();
  if (all.some((q) => q.id === id)) return { ok: true, duplicate: true, visit: all };
  if (all.length >= VISIT_MAX) return fail('too_many', `at most ${VISIT_MAX} questions`);
  store.visitAdd({ id, created: stamp(now), user, text });
  return { ok: true, visit: store.visitAll() };
}

/**
 * (owner, 7 Dec) A question's new text: who asked and when stay, `edited` says it changed. The same text again (a retry whose
 * answer was lost) writes nothing; a question deleted meanwhile is `not_found`.
 */
function editVisitQuestion(o: Obj, store: Store, now: number): ApiResponse {
  const id = reqString(o, 'id', 64);
  const text = visitText(o);
  if (typeof text !== 'string') return text;
  const q = store.visitAll().find((x) => x.id === id);
  if (!q) return fail('not_found', 'the question was deleted');
  if (q.text !== text) store.visitEdit(id, text, stamp(now));
  return { ok: true, visit: store.visitAll() };
}

/** A question's text, spaces collapsed, or the refusal. */
function visitText(o: Obj): string | ApiResponse {
  const text = typeof o.text === 'string' ? o.text.trim().replace(/\s+/g, ' ') : '';
  if (!text) return fail('bad_request', 'text missing');
  if (text.length > VISIT_TEXT_MAX) return fail('bad_request', `text longer than ${VISIT_TEXT_MAX}`);
  return text;
}

/** The sentences for Siri in the language the request asks for (owner: Hebrew for one phone). */
const voiceOf = (o: Obj, store: Store): Voice => voiceFor(o.lang, () => settingsOf(store).babySex);

/**
 * An event that is about to be changed. Usually it is recent (owner's sync log: "היה לפני" moves the entry just logged), and the
 * recent rows are one fast read; searching the whole sheet for the id took 0.3 to 0.8 s, so that comes only when they lack it.
 */
const lookUp = (store: Store, id: string): BabyEvent | undefined => store.recent(RECENT_ROWS).find((e) => e.id === id) ?? store.find(id);

function update(o: Obj, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const id = reqString(o, 'id', 64);
  const base = lookUp(store, id);
  if (!base) return fail('not_found');
  sitterMayChange(base, deps, now);
  // the version before this edit is kept with the event (one step back), so it can be restored later (owner)
  const next = { ...applyPatch(base, parsePatch(o.patch)), edited: stamp(now), prev: JSON.stringify(coreOf(base)) };
  if (next.type === 'sleep' && !next.end) next.detail = ''; // a sleep open again has no wake-up, so nobody woke it
  if (deps.actor && next.type === 'sleep' && next.detail.startsWith(WOKE_PREFIX)) next.detail = wokeByActor(next.detail, base, deps.actor.name, store);
  validateEvent(next, now);
  sitterNoPump(next, deps);
  if (next.type === 'medicine' && next.detail !== base.detail) checkMedicineKnown(next, store);
  if (next.type === 'sleep' && next.start && !next.end && !base.deleted) {
    const other = openSleep(store.recent(RECENT_ROWS).filter((e) => e.id !== id));
    if (other) fail('sleep_already_open');
  }
  store.replace(next);
  return { ok: true, event: next };
}

function setDeleted(id: string, deleted: boolean, deps: Deps, now: number): ApiResponse {
  if (!id) return fail('bad_request', 'id missing');
  const base = lookUp(deps.store, id);
  if (!base) return fail('not_found');
  sitterMayChange(base, deps, now);
  if (base.deleted === deleted) return { ok: true, noop: true, event: base };
  const next = { ...base, deleted, edited: stamp(now) };
  deps.store.replace(next);
  return { ok: true, event: next };
}

/**
 * (F29, security review) A caregiver's edit of a sleep keeps who woke it (the phone sends the name it shows, maybe a newer
 * one) or names the caregiver itself; it never names someone else.
 */
function wokeByActor(detail: string, base: BabyEvent, me: string, store: Store): string {
  const who = detail.slice(WOKE_PREFIX.length);
  const renamed = settingsOf(store).renamed;
  const was = base.type === 'sleep' && base.detail.startsWith(WOKE_PREFIX) ? base.detail.slice(WOKE_PREFIX.length) : null;
  return who === me || (was !== null && currentName(who, renamed) === currentName(was, renamed)) ? detail : WOKE_PREFIX + me;
}

/**
 * (F29) A name for a caregiver: 1-20 letters, and not a parent's (now or before). (owner, 13 Dec) Any other name is the
 * parents' choice, even one that someone has or had: the same name is the same person, and the old entries under it show
 * as that person ("סבתא" stays "סבתא", a babysitter who comes again keeps her name).
 */
function personName(o: Obj, store: Store): string {
  const name = typeof o.name === 'string' ? cleanName(o.name) : '';
  if (!name || name.length > NAME_MAX) fail('bad_request', `name must be 1-${NAME_MAX} characters`);
  const s = settingsOf(store);
  if (s.parents.includes(currentName(name, s.renamed))) fail('name_taken');
  return name;
}

/** (F29) A name given to someone now is nobody's old name any more: its entries show under it again. */
function withoutOldName(renamed: Settings['renamed'], name: string): Pick<Settings, 'renamed'> {
  const { [name]: _gone, ...rest } = renamed ?? {};
  return Object.keys(rest).length ? { renamed: rest } : {};
}

/** (F29) A parent adds a caregiver, gives it a new code, withdraws a code, renames or removes it. Under the lock. */
function changePeople(o: Obj, deps: Deps, now: number): ApiResponse {
  const { store } = deps;
  const crypto = deps.crypto ?? fail('server_error', 'no crypto');
  let people = store.people();
  const settings = settingsOf(store);
  let next: Settings | null = null;
  let code: string | undefined;
  const person = () => people.people.find((x) => x.id === str(o.id)) ?? fail('not_found');
  // (owner, 12 Dec) a caregiver may invite and revoke babysitters, nothing else here
  const parentOnly = () => deps.actor && fail('forbidden');
  const notSitter = (p: PersonSecret) => (p.role === 'sitter' ? fail('forbidden') : p);
  switch (o.action) {
    case 'peopleInvite': {
      const name = personName(o, store);
      if (o.role === 'sitter') {
        if (sittersFull(people, now)) fail('too_many');
        code = crypto.newSecret();
        const id = crypto.newSecret().slice(0, 12);
        const ends = sitterEnds(now);
        people = withoutOldSitters({ v: 1, people: [...people.people, { id, name, role: 'sitter', created: now, ends, invite: { h: crypto.hash(code), until: ends }, devices: [] }] }, now);
        if (settings.renamed && name in settings.renamed) {
          const { renamed: _old, ...plain } = settings;
          next = { ...plain, ...withoutOldName(settings.renamed, name) };
        }
        break;
      }
      parentOnly();
      if (carersFull(people)) fail('too_many');
      code = crypto.newSecret();
      const id = crypto.newSecret().slice(0, 12);
      people = { v: 1, people: [...people.people, { id, name, role: 'carer', created: now, invite: { h: crypto.hash(code), until: inviteUntil(now) }, devices: [] }] };
      const { renamed: _old, ...plain } = settings;
      next = { ...plain, carers: [...(settings.carers ?? []), name], ...withoutOldName(settings.renamed, name) };
      break;
    }
    case 'peopleNewCode': {
      const p = person();
      code = crypto.newSecret();
      if (p.role === 'sitter') {
        // "העתקת הקישור" before it was opened: a new link (the old stops), the same end; once opened, no other phone
        if (p.devices.length || p.invite?.used || (p.ends ?? 0) <= now) fail('link_used');
        people = withPerson(people, p.id, (x) => ({ ...x, invite: { h: crypto.hash(code!), until: x.ends! } }));
        break;
      }
      parentOnly();
      people = withPerson(people, p.id, (x) => ({ ...x, invite: { h: crypto.hash(code!), until: inviteUntil(now) } }));
      break;
    }
    case 'peopleCancelCode':
      // (review) a babysitter's link is withdrawn with its access ("ביטול הגישה"); a babysitter keeps the name it came with
      people = withPerson(people, notSitter(person()).id, ({ invite: _gone, ...x }) => x);
      break;
    case 'peopleRename': {
      const p = notSitter(person());
      const name = personName(o, store);
      people = withPerson(people, p.id, (x) => ({ ...x, name }));
      const renamed = withRename(settings.renamed, p.name, name);
      next = { ...settings, carers: (settings.carers ?? []).map((n) => (n === p.name ? name : n)), ...(Object.keys(renamed).length ? { renamed } : {}) };
      break;
    }
    case 'peopleRemove': {
      const p = person();
      if (p.role === 'sitter') {
        // "ביטול הגישה": kept as ended (until a week later), so its phone is told the access ended rather than "unknown";
        // (security review) a link never opened has no phone to tell: gone at once, so the property cannot fill up
        people = p.devices.length ? withPerson(people, p.id, ({ invite: _gone, ...x }) => ({ ...x, ends: Math.min(x.ends ?? now, now) })) : withPerson(people, p.id, () => null);
        people = withoutOldSitters(people, now);
        break;
      }
      parentOnly();
      people = withPerson(people, p.id, () => null);
      next = { ...settings, carers: (settings.carers ?? []).filter((n) => n !== p.name) };
      break;
    }
  }
  store.setPeople(people);
  if (next) {
    store.setSettings(next);
    store.bump({ events: [], settings: true });
  }
  return { ok: true, people: rowsOf(people, now, stamp), ...(code ? { code } : {}), ...(next ? { settings: next } : {}) };
}

/** (F29) A caregiver's device joins with its person's code: it gets a key of its own (the code keeps working until it ends). */
function join(o: Obj, deps: Deps): ApiResponse {
  const crypto = deps.crypto ?? fail('server_error', 'no crypto');
  const secret = str(o.secret);
  if (!secret || secret.length > 200) fail('bad_request', 'secret missing');
  // (security review) anyone can send `join`: a wrong code is refused from the request's own read, without the lock the
  // parents' writes wait for; a right one is checked again under it
  const h = crypto.hash(secret);
  // a babysitter's link opened before (on another phone): said so, not "wrong link"
  const refuse = (p: People, now: number) => fail(usedLinkOf(p, h, now) ? 'link_used' : 'invite_invalid');
  // (review) a babysitter's phone sends a random value of its own with the link: if the answer was lost on the way, the same
  // phone (and only it) may ask again and gets a new key in place of the one it never received
  const nonce = str(o.nonce);
  const n = nonce && nonce.length <= 100 ? crypto.hash(nonce) : '';
  const found = (p: People, now: number) => inviteOf(p, h, now) ?? rejoinOf(p, h, n, now);
  if (!found(deps.store.people(), deps.now())) refuse(deps.store.people(), deps.now());
  return deps.withLock(() => {
    const { store } = deps;
    const now = deps.now();
    const people = store.people();
    const p = found(people, now) ?? refuse(people, now);
    const token = crypto.newSecret();
    const d = crypto.hash(token);
    const again = p.invite?.used ? p.invite.d : undefined;
    let next = again ? withPerson(people, p.id, (x) => ({ ...x, devices: x.devices.filter((v) => v.h !== again) })) : people;
    next = withDevice(next, p.id, d, now);
    // (stage 2) a babysitter's link works once
    if (p.role === 'sitter') next = withPerson(next, p.id, (x) => ({ ...x, invite: { ...x.invite!, used: true, ...(n ? { n } : {}), d } }));
    store.setPeople(next);
    return { ok: true, token, name: p.name, role: p.role, ...(p.ends !== undefined ? { ends: stamp(p.ends) } : {}), settings: settingsOf(store) };
  });
}
