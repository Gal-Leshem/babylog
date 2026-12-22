import { type Deps, handle } from '../server/core';
import { MemoryStore } from '../server/memory-store';
import { WOKE_PREFIX, eventTime, live } from '../shared/domain';
import { currentName } from '../shared/people';
import { withVitaminD } from '../shared/medicines';
import type { ApiRequest, ApiResponse } from '../shared/protocol';
import { addDays, dayStart, localDate } from '../shared/tz';
import { type BabyEvent, DEFAULT_SETTINGS, type Settings } from '../shared/types';
import { type Endpoint, type FetchLike, NetworkError, callApi, callWithSecond, sendAway, timedOut, warmConnections } from './api';
import type { Config } from './config';
import { FAMILIES_KEY } from './families';
import type { KV } from './storage';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'auth' | 'error';

export interface Op {
  opId: string;
  req: ApiRequest;
  at: number;
  /** It may already have reached the server (a request or a beacon left with it): from now on it is sent as a retry. */
  sent?: boolean;
}

interface Persisted {
  serverEvents: BabyEvent[];
  settings: Settings;
  queue: Op[];
  lastSync: number | null;
  sheetUrl: string;
  /** (F29 stage 2) how many babysitters have access now, as the last sync answer said (Settings' family line) */
  sitters?: number;
  /** The server data revision the stored copy corresponds to (kept across restarts, so opening the app can be one tiny request). */
  rev?: string | null;
}

/** How long the last exchange with the server took (shown under Settings > advanced). */
export interface SyncTiming {
  totalMs: number;
  /** Time the server reported for itself; null when it did not say. */
  serverMs: number | null;
  /** How many operations travelled in it. */
  ops: number;
  /** The answer carried the list (something had changed). */
  list: boolean;
}

/** Why a sync ran (for the sync log). */
export type SyncWhy = 'open' | 'return' | 'poll' | 'tap' | 'full' | 'retry' | 'online' | 'manual' | 'touch';

/**
 * One line of the sync log (owner: to see why the app is sometimes slow to catch up after opening). Kept on this phone only,
 * the last LOG_MAX; it holds times and sizes, and where in the code a screen failed (`crash`), never data.
 */
export interface SyncLogEntry {
  /** when the request finished (epoch ms) */
  at: number;
  why: SyncWhy;
  /** 'reload' (owner, sync log 8): cut because the page reloaded into a new version of the app, not the network */
  result: 'ok' | 'offline' | 'timeout' | 'error' | 'auth' | 'reload' | 'crash';
  /** the request itself, as the phone saw it */
  totalMs: number;
  /** the part spent in the server's own code (null: unknown) */
  serverMs: number | null;
  /** where the server spent it (ms per kind of work, "<kind>#" = calls) */
  t?: Record<string, number>;
  /** for an open or a return: from that moment until the data was on screen (includes waiting for an earlier request) */
  sinceReturnMs?: number;
  /** the answer carried data (something had changed) */
  list?: boolean;
  /** ...only the changes since our revision, not the whole list */
  delta?: boolean;
  events?: number;
  kb?: number;
  ops?: number;
  /** (owner, 9 Dec) a second request went out because the first had no answer yet: which one answered ('none': neither) */
  second?: 'first' | 'second' | 'none';
  /** (owner bug, 22 Dec) result 'crash': not a request; a part of the screen failed while it was drawn (`Guard.tsx`): which, and the error */
  crash?: string;
}

/**
 * An error as the log keeps it: the part, the error's kind and words up to a colon (what follows may quote data), and the
 * first places in the code, without addresses.
 */
export function crashText(part: string, error: unknown): string {
  const e = error instanceof Error ? error : null;
  const words = (e?.message ?? '').split(':')[0]!.slice(0, 120);
  const places = [...(e?.stack ?? '').matchAll(/([\w.-]+\.(?:js|tsx?)):(\d+):(\d+)/g)].slice(0, 4).map((m) => `${m[1]}:${m[2]}:${m[3]}`);
  return [part, `${e?.name ?? 'Error'} ${words}`.trim(), places.join(' ')].filter(Boolean).join(' | ');
}

export interface EngineState {
  configured: boolean;
  /** What to show: the last known server state with pending operations replayed on top. Deleted events excluded. */
  events: BabyEvent[];
  /** Same, but including soft-deleted rows (for restore flows). */
  allEvents: BabyEvent[];
  settings: Settings;
  pending: number;
  status: SyncStatus;
  /** (owner, 9 Dec) with status 'offline': the last request had no answer in time (the network did not refuse it at once). */
  noAnswer: boolean;
  lastSync: number | null;
  lastError: string | null;
  sheetUrl: string;
  /** (F29 stage 2) babysitters with access now (0 when none, or on a babysitter's own phone) */
  sitters: number;
  timing: SyncTiming | null;
  /** The app was just opened or returned to and its first check is still on its way: what is shown may be a moment old. */
  checking: boolean;
  /** (owner, feedback #19) A regular check is on its way in an app left untouched (the slow pace): the mark says "מתעדכן…". */
  slowCheck: boolean;
  /** Entries that just arrived from the other phone (shown highlighted for a few seconds). */
  arrived: { ids: ReadonlySet<string>; at: number };
}

export type DispatchResult =
  | { ok: true; opId: string; event?: BabyEvent; warning?: string; noop?: boolean; duplicate?: boolean; queued: boolean }
  | { ok: false; error: string; detail?: string };

export interface EngineOptions {
  storage: KV;
  fetchImpl?: FetchLike;
  now?: () => number;
  newId?: () => string;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
  /** Delivers a request with no answer expected, while the app is being left (default: the browser's beacon). */
  beacon?: (ep: Endpoint, req: ApiRequest) => boolean;
  /** 0..1, for spreading retries (default Math.random). */
  random?: () => number;
  /** A clock for measuring durations (not the app's time). */
  stopwatch?: () => number;
  /**
   * Told about every request this phone makes to the server (`writes`: entries it carries), for the usage counts that show how
   * much of the shared daily quota each family uses (owner). Must cost nothing: it only adds to counts in memory.
   */
  onRequest?: (writes: number) => void;
  /** When a second request goes out if the first has had no answer (tests make these short); default SECOND_AFTER_MS. */
  secondAfterMs?: { check: number; write: number };
}

const STATE_KEY = 'bl.state.v1';
const LOG_KEY = 'bl.synclog.v1';
const LOG_MAX = 60;
const CONFIG_KEY = 'bl.config.v1';
const RETRY_MS = [3_000, 6_000, 12_000, 30_000, 60_000];
/**
 * How often an open app asks the server "did anything change?" (one small request that reads no data when nothing did).
 * Faster while the app is in use: right after it is opened or something is logged, the other parent is likely to log too.
 */
export const POLL_ACTIVE_MS = 5_000;
export const POLL_IDLE_MS = 15_000;
export const ACTIVE_FOR_MS = 2 * 60_000;
/**
 * (owner, performance session) An app left open with nobody touching it checks less often: every 30 s after 10 minutes without a
 * touch, every minute after 30 (the servers share one daily Google quota). The next touch checks at once if the last check is
 * older than TOUCH_STALE_MS (`Engine.touched`) and brings back the 15 s pace.
 */
export const UNTOUCHED_SLOW_MS = 10 * 60_000;
export const UNTOUCHED_SLOWER_MS = 30 * 60_000;
export const POLL_UNTOUCHED_MS = 30_000;
export const POLL_LONG_UNTOUCHED_MS = 60_000;
export const TOUCH_STALE_MS = 15_000;
/** `sinceTouchMs`: since the screen was last touched (or the app opened, returned to or used to log something). */
export const pollDelay = (sinceActiveMs: number, sinceTouchMs = 0): number =>
  sinceActiveMs < ACTIVE_FOR_MS ? POLL_ACTIVE_MS : sinceTouchMs < UNTOUCHED_SLOW_MS ? POLL_IDLE_MS : sinceTouchMs < UNTOUCHED_SLOWER_MS ? POLL_UNTOUCHED_MS : POLL_LONG_UNTOUCHED_MS;
/** A touch waits this long before its check, so that a tap that logs something carries the check itself (one request, not two). */
export const TOUCH_CHECK_DELAY_MS = 400;
/** Full refresh even without a reported change: the safety net behind the revision and the journal. */
export const FULL_REFRESH_MS = 5 * 60_000;
/**
 * (owner) In an app left open untouched the full refresh slows down with the checks: every 15 minutes after 10 minutes untouched,
 * every 30 after 30. The next touch brings it back at once when one is due by the usual 5 minutes (`Engine.touched`).
 */
export const FULL_REFRESH_UNTOUCHED_MS = 15 * 60_000;
export const FULL_REFRESH_LONG_UNTOUCHED_MS = 30 * 60_000;
/** `sinceTouchMs` as in `pollDelay`. */
export const fullRefreshDelay = (sinceTouchMs: number): number =>
  sinceTouchMs < UNTOUCHED_SLOW_MS ? FULL_REFRESH_MS : sinceTouchMs < UNTOUCHED_SLOWER_MS ? FULL_REFRESH_UNTOUCHED_MS : FULL_REFRESH_LONG_UNTOUCHED_MS;
/** How often the full-refresh clock is looked at (a look that comes much later than this means timers were frozen). */
const FULL_CHECK_MS = 30_000;
/** A sync that has been running this long is considered dead and no longer blocks new ones. */
const SYNC_STALE_MS = 30_000;
/**
 * Opening the app fires several "I am back" events within a few milliseconds (page shown, focus, visible): one that arrives this
 * soon after a sync started is the same wish, not a new one. Kept short on purpose: anything later is queued, never dropped.
 */
const COALESCE_MS = 400;
/** Operations per request (the server refuses more). */
const MAX_OPS = 25;
/**
 * (owner, 9 Dec 2026) A request with no answer after this long is sent a second time, and the first answer wins. A check (a few
 * hundred bytes, the server 0.0 to 0.1 s) answered within 1.0 to 2.8 s in every log; a request with entries or the full list
 * takes the server up to about 3 s itself.
 */
export const SECOND_AFTER_MS = { check: 4_000, write: 6_000 };
export const HISTORY_DAYS = 14;

const defaultId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * (F29, owner 12 Dec) Entries keep the name they were logged under; the screens show the person's current name (the sheet's
 * rows are not rewritten). Also the name inside a sleep's "woke:" detail.
 */
export function withCurrentNames(events: BabyEvent[], renamed: Settings['renamed']): BabyEvent[] {
  if (!renamed || !Object.keys(renamed).length) return events;
  return events.map((e) => {
    const user = currentName(e.user, renamed);
    const woke = e.type === 'sleep' && e.detail.startsWith(WOKE_PREFIX) ? WOKE_PREFIX + currentName(e.detail.slice(WOKE_PREFIX.length), renamed) : e.detail;
    return user === e.user && woke === e.detail ? e : { ...e, user, detail: woke };
  });
}

function localDeps(store: MemoryStore, now: () => number): Deps {
  return { store, now, checkKey: () => true, withLock: (fn) => fn() };
}

/** Settings saved by an older app version, or sent by an older server, lack newer fields (e.g. `medicines`). */
export function withDefaults(s: Partial<Settings> | null | undefined): Settings {
  if (!s || typeof s !== 'object') return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...s, medicines: withVitaminD(Array.isArray(s.medicines) ? s.medicines : []) };
}

export class Engine {
  private readonly storage: KV;
  private readonly fetchImpl: FetchLike;
  private readonly now: () => number;
  private readonly newId: () => string;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (t: unknown) => void;

  private config: Config | null;
  private p: Persisted;
  private status: SyncStatus = 'idle';
  private lastError: string | null = null;
  private listeners = new Set<() => void>();
  private snapshot: EngineState;

  /** Recently deleted events (memory only), so an undo can bring one back after the server stopped listing it. */
  private tombstones = new Map<string, BabyEvent>();
  /** One exchange with the server at a time. */
  private syncing = false;
  private syncStartedAt = -Infinity;
  private syncSeq = 0;
  /** A sync was requested while one was running: run another one as soon as that one ends (never dropped, except a timer check that an exchange which just succeeded already answered). */
  private again: false | 'rev' | 'full' = false;
  /** The remembered request was asked for by something other than the regular timer check (see `sync`). */
  private againKeep = false;
  /** When the whole list last arrived, or the app was last opened or returned to (the safety-net refresh counts from there). */
  private fullAt = 0;
  /** Operations travelling in the running request (they can no longer be dropped by an undo). */
  private inFlight = new Set<string>();
  /** Bumped whenever the stored server copy changes, so a slower answer for an older day can tell it is out of date. */
  private epoch = 0;
  /** The server does not know `sync` (an older deployment): talk to it the old way for this session. */
  private legacy = false;
  private timing: SyncTiming | null = null;
  /** the app was opened or returned to at this moment and its data is not on screen yet (for the sync log) */
  private returnAt: number | null = null;
  private opened = false;
  private log: SyncLogEntry[] = [];
  private checking = false;
  private slowCheck = false;
  private arrived: { ids: ReadonlySet<string>; at: number } = { ids: new Set(), at: 0 };
  private lastBeaconAt = -Infinity;
  private readonly stopwatch: () => number;
  private readonly random: () => number;
  /** When the app was last opened, returned to, or used to log something (drives the polling pace). */
  private lastActive = -Infinity;
  /** When the screen was last touched (owner: an app left open untouched checks less often). */
  private lastTouch = -Infinity;
  private readonly beacon: (ep: Endpoint, req: ApiRequest) => boolean;
  private readonly onRequest: (writes: number) => void;
  private retryTimer: unknown = null;
  private retryStep = 0;
  private readonly secondAfterMs: { check: number; write: number };
  /** the last failure was a request with no answer in time (see `EngineState.noAnswer`) */
  private noAnswer = false;
  /** the running exchange sent a second request */
  private secondSent = false;
  /** the exchange in flight (for `reloading`) */
  private running: { seq: number; why: SyncWhy; t0: number } | null = null;
  /** the exchange `reloading` already logged as cut by the reload: its failure is not logged again (null: none) */
  private reloadCut: number | null = null;

  constructor(opts: EngineOptions) {
    this.storage = opts.storage;
    this.fetchImpl = opts.fetchImpl ?? ((...a) => fetch(...a));
    this.now = opts.now ?? Date.now;
    this.newId = opts.newId ?? defaultId;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
    this.beacon = opts.beacon ?? sendAway;
    this.onRequest = opts.onRequest ?? (() => undefined);
    this.secondAfterMs = opts.secondAfterMs ?? SECOND_AFTER_MS;
    this.random = opts.random ?? Math.random;
    this.stopwatch = opts.stopwatch ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    const savedLog = this.storage.get<SyncLogEntry[]>(LOG_KEY);
    this.log = Array.isArray(savedLog) ? savedLog.slice(-LOG_MAX) : [];
    this.config = this.storage.get<Config>(CONFIG_KEY);
    const saved = this.storage.get<Persisted>(STATE_KEY);
    this.p = {
      serverEvents: Array.isArray(saved?.serverEvents) ? saved!.serverEvents : [],
      settings: withDefaults(saved?.settings),
      queue: Array.isArray(saved?.queue) ? saved!.queue : [],
      lastSync: saved?.lastSync ?? null,
      sheetUrl: saved?.sheetUrl ?? '',
      sitters: typeof saved?.sitters === 'number' ? saved.sitters : 0,
      rev: typeof saved?.rev === 'string' ? saved.rev : null,
    };
    this.savedLastSync = this.p.lastSync;
    this.prune();
    this.snapshot = this.compute();
  }

  /**
   * The stored copy only ever grew (older days fetched for History stayed for good), and all of it is parsed at every start
   * and copied at every change. At start, days from before the usual window are dropped; History fetches an older day again
   * when it is opened. An open sleep is kept whatever its age.
   */
  private prune(): void {
    const lo = dayStart(addDays(this.defaultRange().from, -1));
    const kept = this.p.serverEvents.filter((e) => (e.type === 'sleep' && e.start && !e.end) || !(eventTime(e) < lo));
    if (kept.length !== this.p.serverEvents.length) {
      this.p.serverEvents = kept;
      this.persist();
    }
  }

  // ---------- subscription ----------

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = (): EngineState => this.snapshot;
  getConfig = (): Config | null => this.config;

  /** `data: false` = only the status / timing changed: the events and settings objects are kept (screens can memoize on them). */
  private emit(data = true): void {
    this.snapshot = this.compute(data);
    for (const l of this.listeners) l();
  }

  private persist(): void {
    this.storage.set(STATE_KEY, this.p);
    this.savedLastSync = this.p.lastSync;
  }
  /** The time of the last update as stored (a check that found nothing new is not stored at once: see `leave`). */
  private savedLastSync: number | null = null;

  private compute(data = true): EngineState {
    let view: Pick<EngineState, 'events' | 'allEvents' | 'settings'> = this.snapshot;
    if (data || !view) {
      const store = new MemoryStore(this.p.serverEvents, this.p.settings);
      const deps = localDeps(store, this.now);
      for (const op of this.p.queue) handle({ key: '', ...op.req }, deps);
      const settings = store.getSettings();
      const allEvents = withCurrentNames(store.all(), settings.renamed);
      view = { events: live(allEvents), allEvents, settings };
      // (F29) this device's own name was changed (on another phone, or a caregiver by a parent): follow it. Only the server's
      // renames (reviewer): a rename still queued here may yet be refused, and `me` is kept on the phone
      const renamed = this.p.settings.renamed;
      const me = this.config && renamed ? currentName(this.config.me, renamed) : null;
      if (this.config && me && me !== this.config.me) {
        this.config = { ...this.config, me };
        this.storage.set(CONFIG_KEY, this.config);
      }
    }
    return {
      configured: this.config !== null,
      events: view.events,
      allEvents: view.allEvents,
      settings: view.settings,
      pending: this.p.queue.length,
      status: this.status,
      noAnswer: this.noAnswer,
      lastSync: this.p.lastSync,
      lastError: this.lastError,
      sheetUrl: this.p.sheetUrl,
      sitters: this.p.sitters ?? 0,
      timing: this.timing,
      checking: this.checking,
      slowCheck: this.slowCheck,
      arrived: this.arrived,
    };
  }

  /** No answer: refused at once ("אין חיבור") or none in time ("השרת לא עונה"). */
  private setOffline(e: unknown): void {
    const none = timedOut(e);
    if (this.status === 'offline' && this.noAnswer !== none) {
      this.noAnswer = none;
      this.emit(false);
    } else {
      this.noAnswer = none;
      this.setStatus('offline');
    }
  }

  private setStatus(s: SyncStatus): void {
    if (this.status !== s) {
      this.status = s;
      this.emit(false);
    }
  }

  // ---------- configuration ----------

  /** Stores the connection. `settings` (if known, e.g. from first-run setup) are shown until the first refresh. */
  configure(cfg: Config, settings?: Settings): void {
    if (this.config && (this.config.url !== cfg.url || this.config.key !== cfg.key)) this.p.rev = null; // another server: its revisions mean nothing here
    this.config = cfg;
    this.storage.set(CONFIG_KEY, cfg);
    if (settings) {
      this.p.settings = withDefaults(settings);
      this.persist();
    }
    this.status = 'idle';
    this.emit();
  }

  /** (F29 stage 2) Entries still waiting to be sent: a babysitter's "access ended" screen names them (they will not be saved). */
  unsent(): Pick<BabyEvent, 'type' | 'detail' | 'start'>[] {
    return this.p.queue.flatMap((op): Pick<BabyEvent, 'type' | 'detail' | 'start'>[] => {
      const r = op.req as unknown as Record<string, string>;
      if (r.action === 'log') return [{ type: r.type as BabyEvent['type'], detail: r.detail ?? '', start: r.start ?? '' }];
      if (r.action === 'asleep') return [{ type: 'sleep', detail: '', start: r.start ?? '' }];
      return [];
    });
  }

  clearError(): void {
    this.lastError = null;
    this.emit(false);
  }

  setMe(me: string): void {
    if (!this.config) return;
    this.configure({ ...this.config, me });
  }

  /** Forget the connection and all cached data (pending operations are lost). */
  reset(): void {
    this.config = null;
    this.p = { serverEvents: [], settings: DEFAULT_SETTINGS, queue: [], lastSync: null, sheetUrl: '', rev: null };
    this.legacy = false;
    this.storage.remove(CONFIG_KEY);
    this.storage.remove(STATE_KEY);
    this.log = [];
    this.storage.remove(LOG_KEY);
    this.storage.remove(FAMILIES_KEY); // the owner's list of family servers goes with the connection
    this.lastError = null;
    this.status = 'idle';
    this.emit();
  }

  // ---------- operations ----------

  /**
   * Applies an operation locally right away (optimistic) and queues it for the server.
   * Returns the local outcome, which is exactly what the server would answer.
   */
  dispatch(req: ApiRequest): DispatchResult {
    if (req.action === 'restore' && !this.p.serverEvents.some((e) => e.id === req.id)) {
      const tomb = this.tombstones.get(req.id);
      if (tomb) this.p.serverEvents.push({ ...tomb, deleted: true });
      this.snapshot = this.compute();
    }
    const store = new MemoryStore(this.snapshot.allEvents, this.snapshot.settings);
    const r: ApiResponse = handle({ key: '', ...req }, localDeps(store, this.now));
    if (!r.ok) return { ok: false, error: r.error, detail: r.detail };
    if (r.duplicate || r.noop) return { ok: true, opId: '', event: r.event, noop: r.noop, duplicate: r.duplicate, queued: false };
    if (req.action === 'delete' && r.event) {
      this.tombstones.set(req.id, r.event);
      if (this.tombstones.size > 50) this.tombstones.delete(this.tombstones.keys().next().value as string);
    }
    this.lastActive = this.now();
    const op: Op = { opId: this.newId(), req, at: this.now() };
    this.p.queue.push(op);
    this.persist();
    this.emit();
    void this.sync('rev', false, 'tap');
    return { ok: true, opId: op.opId, event: r.event, warning: r.warning, queued: true };
  }

  /**
   * Takes back an operation: if it has not been sent yet it is simply dropped,
   * otherwise the inverse operation is sent.
   */
  undo(opId: string, inverse: ApiRequest): DispatchResult {
    const i = this.p.queue.findIndex((o) => o.opId === opId);
    if (i >= 0 && !this.inFlight.has(opId)) {
      this.p.queue.splice(i, 1);
      this.persist();
      this.emit();
      return { ok: true, opId: '', queued: false };
    }
    return this.dispatch(inverse);
  }

  // ---------- talking to the server ----------

  /**
   * A single request outside the sync (owner's feedback screen): not queued, so the caller says when it failed. Throws
   * `NetworkError` when the server cannot be reached.
   */
  async ask(req: ApiRequest): Promise<ApiResponse> {
    const ep = this.endpoint();
    if (!ep) return { ok: false, error: 'unauthorized' };
    this.onRequest(0);
    return callApi(ep, req, this.fetchImpl);
  }

  /** Hands one request to the browser to deliver on its own (no answer read); false when there is no server or it was not taken. */
  sendAway(req: ApiRequest): boolean {
    const ep = this.endpoint();
    if (!ep) return false;
    this.onRequest(0);
    return this.beacon(ep, req);
  }

  private endpoint(): Endpoint | null {
    return this.config ? { url: this.config.url, key: this.config.key } : null;
  }

  defaultRange(): { from: string; to: string } {
    const today = localDate(this.now());
    return { from: addDays(today, -(HISTORY_DAYS - 1)), to: today };
  }

  /**
   * The one exchange with the server: sends whatever is waiting and learns whether anything else changed.
   * 'rev' sends the revision we hold (the usual case: the answer is tiny when nothing changed); 'full' always fetches the list.
   * `soft` marks an "I am back" event, which is dropped when a sync has only just started.
   * Returns true when new data arrived or operations were delivered.
   */
  private async sync(mode: 'rev' | 'full', soft = false, why: SyncWhy = 'poll', timer = false): Promise<boolean> {
    const ep = this.endpoint();
    if (!ep) return false;
    const age = this.now() - this.syncStartedAt;
    if (soft && age >= 0 && age < COALESCE_MS && (this.syncing || this.status === 'idle')) return false; // the same return to the app, already served
    if (this.syncing && age < SYNC_STALE_MS) {
      if (this.again !== 'full') this.again = mode; // remembered: it may postdate what the running one will learn
      if (!timer) this.againKeep = true; // asked for by something other than the regular timer: never dropped
      return false;
    }
    this.syncing = true;
    this.syncStartedAt = this.now();
    const seq = ++this.syncSeq;
    if (soft && !this.checking) {
      this.checking = true; // the screens say "updating" until this first check after a return is back
      this.emit(false);
    } else if (!soft && !this.slowCheck && this.nextCheckIn() > POLL_IDLE_MS) {
      this.slowCheck = true; // (owner, feedback #19) "עדכני לשעה" turns into "מתעדכן…" while this check runs
      this.emit(false);
    }
    if (this.retryTimer) {
      this.clearTimer(this.retryTimer);
      this.retryTimer = null;
    }
    let got = false;
    const t0 = this.stopwatch();
    this.running = { seq, why, t0 };
    try {
      got = this.legacy ? await this.legacyExchange(ep, mode, seq) : await this.exchange(ep, mode, seq, why);
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e;
      if (seq !== this.reloadCut) this.note({ at: this.now(), why, result: timedOut(e) ? 'timeout' : 'offline', totalMs: Math.round(this.stopwatch() - t0), serverMs: null, ...(this.secondSent ? { second: 'none' as const } : {}) });
      if (seq === this.syncSeq) {
        this.inFlight.clear();
        this.setOffline(e);
        if (this.p.queue.length) this.scheduleRetry();
      }
    } finally {
      if (this.running?.seq === seq) this.running = null;
      if (seq === this.syncSeq) {
        this.syncing = false;
        this.inFlight.clear();
        if (this.checking || this.slowCheck) {
          this.checking = false;
          this.slowCheck = false;
          this.emit(false);
        }
        // A remembered request, a second batch, or taps made meanwhile. Not after a failure: the retry timer and the next check take over.
        let next = this.status === 'idle' || this.status === 'syncing' ? this.again || (this.p.queue.length ? 'rev' : false) : false;
        // (owner's sync log 3) only the timer's check fell meanwhile, and this exchange has just succeeded: its answer is as fresh
        // as that check would be, and the next check is seconds away. Dropped (one request less after every slow exchange).
        if (next === 'rev' && !this.againKeep && !this.p.queue.length && this.status === 'idle') next = false;
        this.again = false;
        this.againKeep = false;
        // (owner's sync log) taps that waited behind a running exchange are labelled as taps, not as checks
        if (next) void this.sync(next, false, this.returnAt !== null ? 'return' : this.p.queue.length ? 'tap' : 'poll');
      }
    }
    return got;
  }

  private async exchange(ep: Endpoint, mode: 'rev' | 'full', seq: number, why: SyncWhy = 'poll'): Promise<boolean> {
    const batch = this.p.queue.slice(0, MAX_OPS);
    for (const op of batch) this.inFlight.add(op.opId);
    if (batch.length) this.setStatus('syncing');
    const range = this.defaultRange();
    // with the revision we hold, the server may answer with only what changed since (API 0.5.0; older servers ignore `delta`)
    const rev = mode === 'rev' && this.p.rev ? { rev: this.p.rev, delta: true as const } : {};
    const t0 = this.stopwatch();
    // a check with nothing to send gives up sooner: the next one is seconds away
    const ops = this.wireOps(batch);
    // a request that carries entries is marked keepalive: the browser should finish it even if the phone is locked right after
    const meta: { bytes?: number } = {};
    this.onRequest(ops.length);
    const heavy = batch.length > 0 || mode === 'full';
    this.secondSent = false;
    const { res, second } = await callWithSecond(
      ep,
      { action: 'sync', ...range, ...rev, ...(ops.length ? { ops } : {}), debug: true },
      this.fetchImpl,
      heavy ? 20_000 : 10_000,
      heavy ? this.secondAfterMs.write : this.secondAfterMs.check,
      batch.length > 0,
      meta,
      () => {
        this.secondSent = true;
        this.onRequest(ops.length); // counted like the first (usage counts against the shared quota)
      },
    );
    if (seq !== this.syncSeq) return false; // declared dead meanwhile: a newer sync owns the state (anything sent is sent again; ids make that safe)
    if (!res.ok) {
      if (res.error === 'unknown_action') {
        this.legacy = true; // an older server: remembered for this session
        this.inFlight.clear();
        return this.legacyExchange(ep, mode, seq);
      }
      this.note({ at: this.now(), why, result: res.error === 'unauthorized' ? 'auth' : 'error', totalMs: Math.round(this.stopwatch() - t0), serverMs: null, ...(second !== 'none' ? { second } : {}) });
      if (res.error === 'unauthorized') this.setStatus('auth');
      else {
        this.setStatus('error');
        if (this.p.queue.length) this.scheduleRetry();
      }
      return false;
    }
    const sinceReturnMs = this.returnAt !== null ? Math.max(0, Math.round(this.now() - this.returnAt)) : undefined;
    this.returnAt = null;
    this.note({
      at: this.now(),
      why,
      result: 'ok',
      totalMs: Math.round(this.stopwatch() - t0),
      serverMs: typeof res.ms === 'number' ? res.ms : null,
      ...(res.t ? { t: res.t } : {}),
      ...(sinceReturnMs !== undefined ? { sinceReturnMs } : {}),
      list: !res.unchanged,
      ...(res.changes ? { delta: true, events: res.changes.length } : res.events ? { events: res.events.length } : {}),
      ...(meta.bytes !== undefined ? { kb: Math.round(meta.bytes / 102.4) / 10 } : {}),
      ops: batch.length,
      ...(second !== 'none' ? { second } : {}),
    });
    this.timing = { totalMs: Math.round(this.stopwatch() - t0), serverMs: typeof res.ms === 'number' ? res.ms : null, ops: batch.length, list: !res.unchanged };

    // our operations, one answer each
    let failed = false;
    const results = res.results ?? [];
    batch.forEach((op, i) => {
      const r = results[i];
      if (!r || (!r.ok && r.error === 'server_error')) {
        failed = true; // not done: stays queued and is sent again
        return;
      }
      if (r.ok) {
        if (r.event) this.putServerEvent(r.event);
        if (r.settings) this.p.settings = withDefaults(r.settings);
      } else this.lastError = `${r.error}${r.detail ? `: ${r.detail}` : ''}`; // refused for good (invalid, not found, ...): drop it and say so
      const at = this.p.queue.findIndex((q) => q.opId === op.opId);
      if (at >= 0) this.p.queue.splice(at, 1);
    });

    // everything else that changed on the server
    if (res.changes) {
      // only what changed since our revision (deleted entries come marked and drop out of the view like our own deletes)
      this.noteArrivals(res.changes);
      for (const e of res.changes) this.putServerEvent(e);
      if (res.settings) this.p.settings = withDefaults(res.settings);
    } else if (!res.unchanged) {
      this.fullAt = this.now();
      this.merge(range, res.events ?? []);
      if (res.settings) this.p.settings = withDefaults(res.settings);
      if (res.sheetUrl) this.p.sheetUrl = res.sheetUrl;
    }
    const changed = !res.unchanged || batch.length > 0 || res.rev !== this.p.rev;
    // (F29 stage 2) carried by every answer, "nothing new" too: a link made or revoked moves no revision
    const sittersMoved = (res.sitters ?? 0) !== (this.p.sitters ?? 0);
    this.p.sitters = res.sitters ?? 0;
    if (res.rev !== undefined) this.p.rev = res.rev;
    this.p.lastSync = this.now();
    this.retryStep = failed ? this.retryStep : 0;
    this.status = failed ? 'error' : 'idle';
    if (changed) {
      this.epoch++;
      this.persist(); // a check that found nothing new writes nothing (it runs every few seconds)
    } else if (sittersMoved) this.persist();
    this.emit(changed);
    if (failed) this.scheduleRetry();
    return !res.unchanged || batch.length > 0;
  }

  /**
   * The operations as they travel. One that leaves for the first time says so (`fresh`: the server then skips its slow
   * duplicate lookup) and is marked as sent BEFORE the request goes, so whatever happens next it is a retry from now on.
   */
  private wireOps(batch: Op[]): (ApiRequest & { fresh?: true; queuedAt?: number })[] {
    // a retry says when it was queued: the server then usually finds or rules it out in the recent rows, without a search
    const out = batch.map((o) => (o.sent ? { ...o.req, queuedAt: o.at } : { ...o.req, fresh: true as const }));
    if (batch.some((o) => !o.sent)) {
      for (const o of batch) o.sent = true;
      this.persist();
    }
    return out;
  }

  /**
   * The app is being left (hidden, closed, phone locked) with entries not yet delivered and no request carrying them:
   * hand them to the browser to deliver on its own. No answer is read; they stay queued and the next sync sends them again as
   * retries, which the server recognises by their ids. Returns how many were handed over.
   */
  leave(): number {
    // (owner) the next opening says when the data was last updated: a check that found nothing new is not stored at once
    // (they come every few seconds), so its time is stored when the app is left
    if (this.p.lastSync !== this.savedLastSync) this.persist();
    const ep = this.endpoint();
    if (!ep || this.legacy) return 0;
    const batch = this.p.queue.filter((o) => !this.inFlight.has(o.opId)).slice(0, MAX_OPS);
    if (!batch.length) return 0;
    if (this.stopwatch() - this.lastBeaconAt < 2_000) return 0; // "hidden" and "page closing" arrive together: once is enough
    this.lastBeaconAt = this.stopwatch();
    const ops = this.wireOps(batch);
    this.onRequest(ops.length);
    const ok = this.beacon(ep, { action: 'sync', ...this.defaultRange(), ...(this.p.rev ? { rev: this.p.rev } : {}), ops });
    return ok ? batch.length : 0;
  }

  /**
   * Which of the fetched entries are news from the other phone: not in our copy before, not something we sent ourselves, and
   * recent (an older day loaded for History is not news). Nothing is marked on the very first load.
   */
  private noteArrivals(fetched: BabyEvent[]): void {
    if (this.p.lastSync === null) return;
    const had = new Set(this.p.serverEvents.map((e) => e.id));
    const mine = new Set(this.p.queue.map((o) => ('id' in o.req ? o.req.id : '')));
    const since = this.now() - 24 * 3600_000;
    const ids = fetched.filter((e) => !had.has(e.id) && !mine.has(e.id) && currentName(e.user, this.p.settings.renamed) !== this.config?.me && eventTime(e) >= since).map((e) => e.id);
    if (ids.length) this.arrived = { ids: new Set(ids), at: this.now() };
  }

  private putServerEvent(e: BabyEvent): void {
    const i = this.p.serverEvents.findIndex((x) => x.id === e.id);
    if (i >= 0) this.p.serverEvents[i] = e;
    else this.p.serverEvents.push(e);
  }

  /** The same exchange against a server from before `sync`: one request per operation, a revision check, then the list. */
  private async legacyExchange(ep: Endpoint, mode: 'rev' | 'full', seq: number): Promise<boolean> {
    let sent = 0;
    if (this.p.queue.length) this.setStatus('syncing');
    while (this.p.queue.length) {
      const op = this.p.queue[0]!;
      this.inFlight.add(op.opId);
      this.onRequest(1);
      const res = await callApi(ep, op.req, this.fetchImpl);
      if (seq !== this.syncSeq) return false;
      this.inFlight.delete(op.opId);
      if (!res.ok && (res.error === 'unauthorized' || res.error === 'server_error')) {
        this.setStatus(res.error === 'unauthorized' ? 'auth' : 'error');
        if (res.error === 'server_error') this.scheduleRetry();
        return sent > 0;
      }
      if (res.ok) {
        const store = new MemoryStore(this.p.serverEvents, this.p.settings);
        handle({ key: '', ...op.req }, localDeps(store, this.now));
        this.p.serverEvents = store.all();
        this.p.settings = store.getSettings();
      } else this.lastError = `${res.error}${res.detail ? `: ${res.detail}` : ''}`;
      const at = this.p.queue.findIndex((q) => q.opId === op.opId);
      if (at >= 0) this.p.queue.splice(at, 1);
      this.epoch++;
      this.retryStep = 0;
      sent++;
      this.persist();
      this.emit();
    }
    if (mode === 'rev' && sent === 0 && this.p.rev) {
      this.onRequest(0);
      const poll = await callApi(ep, { action: 'poll' }, this.fetchImpl, 8_000);
      if (seq !== this.syncSeq) return false;
      if (!poll.ok && poll.error === 'unauthorized') {
        this.setStatus('auth');
        return false;
      }
      if (poll.ok && poll.rev !== undefined && poll.rev === this.p.rev) {
        this.setStatus('idle');
        return false;
      }
    }
    const range = this.defaultRange();
    const queued = this.p.queue.length;
    this.onRequest(0);
    const res = await callApi(ep, { action: 'list', from: range.from, to: range.to }, this.fetchImpl);
    if (seq !== this.syncSeq) return false;
    if (!res.ok) {
      this.setStatus(res.error === 'unauthorized' ? 'auth' : 'error');
      return sent > 0;
    }
    if (this.p.queue.length !== queued) return sent > 0; // taps made meanwhile are sent first; the list follows them
    this.merge(range, res.events ?? []);
    if (res.settings) this.p.settings = withDefaults(res.settings);
    if (res.sheetUrl) this.p.sheetUrl = res.sheetUrl;
    this.p.rev = res.rev ?? null;
    this.epoch++;
    this.p.lastSync = this.now();
    this.status = 'idle';
    this.persist();
    this.emit();
    return true;
  }

  private scheduleRetry(): void {
    if (this.retryTimer) return;
    // up to a fifth longer, at random: two phones that lost the connection together do not come back in step
    const ms = Math.round(RETRY_MS[Math.min(this.retryStep, RETRY_MS.length - 1)]! * (1 + this.random() * 0.2));
    this.retryStep++;
    this.retryTimer = this.setTimer(() => {
      this.retryTimer = null;
      void this.sync('rev', false, 'retry');
    }, ms);
  }

  /** Sends whatever is waiting (and learns what changed, in the same request). */
  async flush(): Promise<void> {
    if (this.p.queue.length) await this.sync('rev');
  }

  /**
   * Without a range: fetches the list from the server whatever revision we hold (pending operations travel along).
   * With a range (an older day in History or Summary): fetches those days and merges them into the local copy.
   */
  async refresh(range?: { from: string; to: string }): Promise<boolean> {
    if (!range) return this.sync('full', false, 'manual');
    return (await this.fetchRange(range)) === 'ok';
  }

  /** One `list` of older days: 'overtaken' when a sync (or another merge) moved the local copy while it was in flight. */
  private async fetchRange(range: { from: string; to: string }): Promise<'ok' | 'failed' | 'overtaken'> {
    const ep = this.endpoint();
    if (!ep) return 'failed';
    const startEpoch = this.epoch;
    try {
      this.onRequest(0);
      const res = await callApi(ep, { action: 'list', from: range.from, to: range.to }, this.fetchImpl);
      if (!res.ok) {
        this.setStatus(res.error === 'unauthorized' ? 'auth' : 'error');
        return 'failed';
      }
      if (startEpoch !== this.epoch) return 'overtaken'; // the local copy moved on meanwhile: that answer may be older than it
      this.merge(range, res.events ?? []);
      this.epoch++;
      this.persist();
      this.emit();
      return 'ok';
    } catch (e) {
      if (!(e instanceof NetworkError)) throw e;
      this.setOffline(e);
      return 'failed';
    }
  }

  /**
   * Fetches older days into the local copy; false when they could not be fetched (offline or refused). A sync landing while the
   * list is in flight is no failure of the days: that list is asked for again (a few times at most) instead of reported as lost.
   */
  async ensureRange(from: string, to: string): Promise<boolean> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await this.fetchRange({ from, to });
      if (r !== 'overtaken') return r === 'ok';
    }
    return false;
  }

  private merge(range: { from: string; to: string }, fetched: BabyEvent[]): void {
    this.noteArrivals(fetched);
    const lo = dayStart(range.from);
    const hi = dayStart(addDays(range.to, 1));
    const ids = new Set(fetched.map((e) => e.id));
    const kept = this.p.serverEvents.filter((e) => {
      if (ids.has(e.id)) return false;
      if (e.type === 'sleep' && e.start && !e.end) return false; // an open sleep not returned any more was closed or deleted
      const t = eventTime(e);
      return !(t >= lo && t < hi);
    });
    this.p.serverEvents = [...kept, ...fetched];
  }

  /**
   * The cheap check: one small request that says "nothing changed" or brings what did (and delivers anything waiting).
   * Returns true when new data was fetched or operations were delivered.
   */
  async pollOnce(): Promise<boolean> {
    return this.sync('rev');
  }

  /** How long until the next regular check (see `pollDelay`). */
  nextCheckIn(): number {
    const now = this.now();
    return pollDelay(now - this.lastActive, now - Math.max(this.lastActive, this.lastTouch));
  }

  /** When the safety-net clock was last looked at (`fullLook`). */
  private lastLook = -Infinity;

  /**
   * The safety net, looked at every FULL_CHECK_MS by `start()`: the whole list when `fullDue`. (owner's sync log) iOS freezes timers
   * while the app is hidden and fires them on return, which fetched the whole list a second time right after the return's own
   * check: a look that comes far later than planned counts as a return instead.
   */
  fullLook(visible = true): void {
    const now = this.now();
    const late = now - this.lastLook > FULL_CHECK_MS * 2;
    this.lastLook = now;
    if (late) this.fullAt = Math.max(this.fullAt, now);
    else if (visible && this.config && this.fullDue(now)) {
      this.fullAt = now;
      void this.sync('full', false, 'full');
    }
  }

  /** Whether the safety-net full list is due: FULL_REFRESH_MS after the last one, slower in an app left untouched. */
  fullDue(now = this.now()): boolean {
    return now - this.fullAt >= fullRefreshDelay(now - Math.max(this.lastActive, this.lastTouch));
  }

  /**
   * (owner, performance session) The screen was touched: the slow pace of an untouched app ends, and if the last check is older
   * than TOUCH_STALE_MS one is made now, shown like the check on opening ("מתעדכן…"). It waits a moment first: a touch that logs
   * something starts its own exchange, which carries the check (one request, not two).
   * (owner) When the full list had slowed down because nobody touched the screen and is due by the usual FULL_REFRESH_MS, the
   * touch's check is that full list: someone is looking, so the data is made whole now. In normal use the interval brings it as
   * before (unseen), so a touch never shows "מתעדכן…" for it.
   */
  touched(): void {
    const at = this.now();
    const wasSlow = this.nextCheckIn() > POLL_IDLE_MS;
    const fullSlowed = fullRefreshDelay(at - Math.max(this.lastActive, this.lastTouch)) > FULL_REFRESH_MS;
    this.lastTouch = at;
    if (wasSlow) this.emit(false); // the screens drop "עדכני לשעה" at once
    if (!this.config) return;
    const fullOverdue = () => fullSlowed && this.now() - this.fullAt >= FULL_REFRESH_MS;
    if (!fullOverdue() && at - (this.p.lastSync ?? -Infinity) < TOUCH_STALE_MS) return;
    this.setTimer(() => {
      if (this.syncStartedAt >= at) return; // something else asked the server meanwhile (a tap): that answer is as fresh
      if (fullOverdue()) {
        this.fullAt = this.now();
        void this.sync('full', true, 'touch');
        return;
      }
      if (this.now() - (this.p.lastSync ?? -Infinity) < TOUCH_STALE_MS) return;
      void this.sync('rev', true, 'touch');
    }, TOUCH_CHECK_DELAY_MS);
  }

  /** The open app's regular check (every few seconds, `pollDelay`). */
  async timerCheck(): Promise<boolean> {
    return this.sync('rev', false, 'poll', true);
  }

  /** Used on every return to the app: the same cheap exchange. */
  async resume(): Promise<void> {
    await this.sync('rev');
  }

  /**
   * The app was opened or returned to. Several events announce one return within a few milliseconds; they count as one.
   * Until this check is back the state says `checking`.
   */
  async returned(): Promise<void> {
    // the first return of this page load is the opening of the app
    const why: SyncWhy = this.opened ? 'return' : 'open';
    this.opened = true;
    // (owner's sync log) a return is checked right now; the safety-net full list is due only after the app has been open a while
    this.fullAt = Math.max(this.fullAt, this.now());
    if (this.returnAt === null) this.returnAt = this.now();
    await this.sync('rev', true, why);
  }

  /**
   * (owner, sync log 8) The page is about to reload into a new version of the app. The reload cuts a request in flight,
   * which the log called "אין חיבור" (a network problem that was not one): it is logged now, before the page goes, as cut
   * by the new version, and the failure that follows is not logged again.
   */
  reloading(): void {
    const r = this.running;
    if (!r) return;
    this.reloadCut = r.seq; // only this exchange: should the reload not happen, later failures are logged as usual
    this.note({ at: this.now(), why: r.why, result: 'reload', totalMs: Math.round(this.stopwatch() - r.t0), serverMs: null });
  }

  /** (owner bug, 22 Dec) A part of the screen failed while it was drawn and was built again: kept in the sync log, to find the cause. */
  noteCrash(part: string, error: unknown): void {
    this.note({ at: this.now(), why: 'poll', result: 'crash', totalMs: 0, serverMs: null, crash: crashText(part, error) });
  }

  /** The sync log, newest first (owner: Settings > advanced > "יומן סנכרון"). */
  syncLog(): SyncLogEntry[] {
    return [...this.log].reverse();
  }

  clearSyncLog(): void {
    this.log = [];
    this.storage.remove(LOG_KEY);
  }

  private note(e: SyncLogEntry): void {
    this.log.push(e);
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
    this.storage.set(LOG_KEY, this.log);
  }

  /**
   * Keeps the app current while it is open and visible: a cheap check every few seconds (`pollDelay`), a full refresh every
   * FULL_REFRESH_MS (slower while untouched, `fullRefreshDelay`), and an immediate check whenever the app comes back to the foreground or the network returns
   * (the several events one return fires count as one). Nothing runs while the app is hidden. Returns a stop function.
   */
  start(): () => void {
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    const resume = () => {
      if (!visible()) return;
      this.lastActive = this.now();
      const ep = this.endpoint();
      if (ep && typeof document !== 'undefined') warmConnections<HTMLLinkElement>(document, ep.url); // (sync log 8) the redirect's host, in parallel
      void this.returned();
    };
    const leaving = () => {
      if (!visible()) this.leave();
    };
    const closing = () => void this.leave();
    const online = () => {
      if (visible()) void this.sync('rev', false, 'online'); // never coalesced: the running request may be the one that just failed
    };
    let poll: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (visible() && this.config) void this.timerCheck();
      poll = setTimeout(tick, this.nextCheckIn());
    };
    poll = setTimeout(tick, POLL_ACTIVE_MS);
    // (owner) a touch ends the slow pace of an untouched app: check now if the last one is old, and plan the next at the usual pace
    const touch = () => {
      if (!visible()) return;
      const slow = this.nextCheckIn() > POLL_IDLE_MS;
      this.touched();
      if (slow) {
        clearTimeout(poll);
        poll = setTimeout(tick, this.nextCheckIn());
      }
    };
    document.addEventListener('pointerdown', touch, { capture: true, passive: true });
    // The safety net: the whole list after FULL_REFRESH_MS of the app being open since the last list, opening or return.
    // (owner's sync log) iOS freezes timers while the app is hidden and fires them on return, which fetched the whole list a
    // second time right after the return's own check: a look that comes far later than planned counts as a return instead.
    this.lastLook = this.now();
    const full = setInterval(() => this.fullLook(visible()), FULL_CHECK_MS);
    window.addEventListener('online', online);
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    document.addEventListener('visibilitychange', leaving);
    window.addEventListener('pagehide', closing);
    resume();
    return () => {
      clearTimeout(poll);
      clearInterval(full);
      window.removeEventListener('online', online);
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
      document.removeEventListener('visibilitychange', leaving);
      window.removeEventListener('pagehide', closing);
      document.removeEventListener('pointerdown', touch, { capture: true });
    };
  }
}
