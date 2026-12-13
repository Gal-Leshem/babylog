import { DEFAULT_VITAMIN_D } from '../src/shared/medicines';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACTIVE_FOR_MS, Engine, FULL_REFRESH_MS, TOUCH_CHECK_DELAY_MS, fullRefreshDelay, pollDelay } from '../src/app/engine';
import { memoryStorage } from '../src/app/storage';
import { type Deps, handle } from '../src/server/core';
import { MemoryStore } from '../src/server/memory-store';
import { formatLocal, localDate } from '../src/shared/tz';
import { applyWhenAway, cameFromUpdateReload, markUpdateReload, safeToReload } from '../src/app/update';
import { T, ev } from './helpers';

const KEY = 'secret-key-123';

let clock: number;
let serverClock: number;
let storage: ReturnType<typeof memoryStorage>;
let server: MemoryStore;
let offline: boolean;
let garbage: boolean;
let timers: { fn: () => void; ms: number }[];
let gate: Promise<void> | null;
let answerEarly: boolean; // compute a held list answer BEFORE the gate opens (a real server answers at request time)
let seen: Array<Record<string, any>>;
let n: number;

const deps = (): Deps => ({ store: server, now: () => serverClock, checkKey: (k) => k === KEY, withLock: (f) => f() });

const fetchImpl = (async (_url: string, init: { body: string }) => {
  if (offline) throw new TypeError('Failed to fetch');
  const body = JSON.parse(init.body);
  seen.push(body);
  if (gate && (body.action === 'list' || body.action === 'sync')) {
    if (answerEarly) {
      const early = JSON.stringify(handle(body, deps()));
      await gate;
      return new Response(early, { status: 200 });
    }
    await gate;
  }
  if (garbage) return new Response('<html>Sign in</html>', { status: 200 });
  return new Response(JSON.stringify(handle(body, deps())), { status: 200 });
}) as unknown as typeof fetch;

function makeEngine(key = KEY, store = storage): Engine {
  const e = new Engine({
    storage: store,
    fetchImpl,
    now: () => clock,
    newId: () => `op${++n}`,
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimer: () => undefined,
    random: () => 0,
  });
  e.configure({ url: 'http://127.0.0.1/x', key, me: 'P1' });
  return e;
}

const nowStr = () => formatLocal(clock);
const feed = (id: string, detail = 'left') => ({ action: 'log' as const, id, type: 'feed' as const, detail, start: nowStr(), user: 'P1', source: 'app' as const });
const idle = () => new Promise((r) => setTimeout(r, 15));
/** The ids of the operations the server was sent, in order (inside `sync` batches or as single requests). */
const sentIds = () => seen.flatMap((x) => (x.action === 'sync' ? (x.ops ?? []) : x.action === 'list' || x.action === 'poll' ? [] : [x])).map((o: any) => o.id);
const syncs = () => seen.filter((x) => x.action === 'sync');

beforeEach(() => {
  clock = T('2026-11-14 12:00');
  serverClock = clock;
  storage = memoryStorage();
  server = new MemoryStore();
  offline = false;
  garbage = false;
  timers = [];
  gate = null;
  answerEarly = false;
  seen = [];
  n = 0;
});

describe('optimistic updates and sending', () => {
  it('shows the event at once and delivers it to the server', async () => {
    const e = makeEngine();
    const r = e.dispatch(feed('a'));
    expect(r.ok && r.queued).toBe(true);
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']); // visible before any network answer
    await idle();
    expect(server.all().map((x) => x.id)).toEqual(['a']);
    expect(e.getState().pending).toBe(0);
    expect(e.getState().status).toBe('idle');
  });

  it('(F29 stage 2) follows how many babysitters have access, from a "nothing new" answer too', async () => {
    const e = makeEngine();
    await e.refresh();
    expect(e.getState().sitters).toBe(0);
    const sitter = { id: 's1', name: 'דנה', role: 'sitter' as const, created: serverClock, ends: serverClock + 3_600_000, devices: [] };
    server.setPeople({ v: 1, people: [sitter] }); // a link made on the other phone moves no revision
    await e.pollOnce();
    expect(seen.at(-1)?.rev).toBeTruthy(); // the usual check, answered "nothing new"
    expect(e.getState().sitters).toBe(1);
    server.setPeople({ v: 1, people: [] });
    await e.pollOnce();
    expect(e.getState().sitters).toBe(0);
  });

  it('sends operations in order', async () => {
    const e = makeEngine();
    e.dispatch(feed('a'));
    e.dispatch({ action: 'log', id: 'b', type: 'diaper', detail: 'wet', start: nowStr(), user: 'P1', source: 'app' });
    e.dispatch({ action: 'asleep', id: 'c', user: 'P1', source: 'app', start: nowStr() });
    await idle();
    expect(sentIds()).toEqual(['a', 'b', 'c']);
    expect(server.all()).toHaveLength(3);
  });

  it('rejects invalid input locally without queueing it', () => {
    const e = makeEngine();
    const r = e.dispatch({ ...feed('a'), detail: 'up' });
    expect(r).toMatchObject({ ok: false, error: 'invalid_event' });
    expect(e.getState().pending).toBe(0);
  });

  it('does not queue no-ops such as falling asleep while asleep', async () => {
    const e = makeEngine();
    e.dispatch({ action: 'asleep', id: 's1', user: 'P1', source: 'app', start: nowStr() });
    const second = e.dispatch({ action: 'asleep', id: 's2', user: 'P1', source: 'app', start: nowStr() });
    expect(second).toMatchObject({ ok: true, noop: true, queued: false });
    await idle();
    expect(server.all()).toHaveLength(1);
  });

  it('applies settings changes locally and on the server', async () => {
    const e = makeEngine();
    e.dispatch({ action: 'settings', set: { babyName: 'Baby', mergeWindowMin: 30 } });
    expect(e.getState().settings.babyName).toBe('Baby');
    await idle();
    expect(server.getSettings()).toMatchObject({ babyName: 'Baby', mergeWindowMin: 30 });
  });
});

describe('no connection', () => {
  it('keeps working offline, persists the queue and syncs when back', async () => {
    offline = true;
    const e = makeEngine();
    e.dispatch(feed('a'));
    e.dispatch({ action: 'log', id: 'b', type: 'diaper', detail: 'poop', start: nowStr(), user: 'P1', source: 'app' });
    await idle();
    expect(e.getState()).toMatchObject({ status: 'offline', pending: 2 });
    expect(e.getState().events).toHaveLength(2);
    expect(timers).toHaveLength(1); // a retry is scheduled

    // the app is closed and reopened: the queue survives
    const reopened = makeEngine();
    expect(reopened.getState().pending).toBe(2);
    expect(reopened.getState().events.map((x) => x.id).sort()).toEqual(['a', 'b']);

    offline = false;
    await reopened.flush();
    expect(server.all().map((x) => x.id)).toEqual(['a', 'b']);
    expect(reopened.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('backs off between retries and retries on its own', async () => {
    offline = true;
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    expect(timers.map((t) => t.ms)).toEqual([3000]);
    timers.shift()!.fn(); // retry fires, still offline
    await idle();
    expect(timers.at(-1)!.ms).toBe(6000);
    offline = false;
    timers.shift()!.fn();
    await idle();
    expect(server.all()).toHaveLength(1);
    expect(e.getState().pending).toBe(0);
  });

  it('treats a non-API page (e.g. a sign-in page) as a connection problem and keeps the queue', async () => {
    garbage = true;
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    expect(e.getState()).toMatchObject({ status: 'offline', pending: 1 });
    garbage = false;
    await e.flush();
    expect(server.all()).toHaveLength(1);
  });
});

describe('server answers', () => {
  it('stops and reports a wrong key without losing the queue', async () => {
    const e = makeEngine('wrong-key-xxxxxx');
    e.dispatch(feed('a'));
    await idle();
    expect(e.getState()).toMatchObject({ status: 'auth', pending: 1 });
    expect(server.all()).toHaveLength(0);
  });

  it('drops an operation the server refuses for good, and says why', async () => {
    serverClock = clock - 30 * 60_000; // server clock behind: this start looks like the future there
    const e = makeEngine();
    e.dispatch(feed('a'));
    e.dispatch({ action: 'log', id: 'b', type: 'diaper', detail: 'wet', start: formatLocal(clock - 45 * 60_000), user: 'P1', source: 'app' });
    await idle();
    expect(server.all().map((x) => x.id)).toEqual(['b']);
    expect(e.getState().pending).toBe(0);
    expect(e.getState().lastError).toMatch(/invalid_event/);
  });
});

describe('undo', () => {
  it('drops a queued operation so the server never sees it', async () => {
    offline = true;
    const e = makeEngine();
    const r = e.dispatch(feed('a'));
    if (!r.ok) throw new Error('dispatch failed');
    await idle(); // the send attempt failed (offline); the operation waits in the queue
    expect(e.getState().pending).toBe(1);
    e.undo(r.opId, { action: 'delete', id: 'a' });
    expect(e.getState().events).toHaveLength(0);
    expect(e.getState().pending).toBe(0);
    offline = false;
    await e.flush();
    expect(server.all()).toHaveLength(0);
  });

  it('sends the inverse when the operation is already on its way', async () => {
    const e = makeEngine();
    const r = e.dispatch(feed('a')); // the send starts immediately
    if (!r.ok) throw new Error('dispatch failed');
    e.undo(r.opId, { action: 'delete', id: 'a' }); // too late to cancel: the inverse follows it
    expect(e.getState().events).toHaveLength(0);
    await idle();
    expect(server.all()[0]).toMatchObject({ id: 'a', deleted: true });
  });

  it('sends the inverse when the operation already went through', async () => {
    const e = makeEngine();
    const r = e.dispatch(feed('a'));
    if (!r.ok) throw new Error('dispatch failed');
    await idle();
    expect(server.all()).toHaveLength(1);
    e.undo(r.opId, { action: 'delete', id: 'a' });
    expect(e.getState().events).toHaveLength(0);
    await idle();
    expect(server.all()[0]).toMatchObject({ id: 'a', deleted: true });
  });

  it('can restore an event after the delete was sent and the server list no longer returns it', async () => {
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    e.dispatch({ action: 'delete', id: 'a' });
    await idle();
    await e.refresh(); // the server does not list deleted rows, so the local copy forgets it
    expect(e.getState().allEvents.some((x) => x.id === 'a')).toBe(false);
    const r = e.dispatch({ action: 'restore', id: 'a' });
    expect(r).toMatchObject({ ok: true });
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']); // visible at once
    await idle();
    expect(server.all()[0]).toMatchObject({ id: 'a', deleted: false });
    await e.refresh();
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']);
  });

  it('refuses to restore something it never knew', () => {
    const e = makeEngine();
    expect(e.dispatch({ action: 'restore', id: 'ghost' })).toMatchObject({ ok: false, error: 'not_found' });
  });

  it('can restore a deleted event', async () => {
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    e.dispatch({ action: 'delete', id: 'a' });
    expect(e.getState().events).toHaveLength(0);
    e.dispatch({ action: 'restore', id: 'a' });
    expect(e.getState().events).toHaveLength(1);
    await idle();
    expect(server.all()[0]).toMatchObject({ deleted: false });
  });
});

describe('refreshing', () => {
  it("shows the other parent's events and forgets deleted ones", async () => {
    const e = makeEngine();
    server.append(ev({ id: 'x', type: 'feed', detail: 'right', start: '2026-11-14 11:00', user: 'P2' }));
    expect(await e.refresh()).toBe(true);
    expect(e.getState().events.map((x) => x.id)).toEqual(['x']);
    server.replace({ ...server.find('x')!, deleted: true });
    await e.refresh();
    expect(e.getState().events).toHaveLength(0);
  });

  it('notices when the other parent closed an open sleep', async () => {
    const e = makeEngine();
    server.append(ev({ id: 's', type: 'sleep', start: '2026-11-14 10:00' }));
    await e.refresh();
    expect(e.getState().events[0]).toMatchObject({ end: '' });
    server.replace({ ...server.find('s')!, end: '2026-11-14 11:00' });
    await e.refresh();
    expect(e.getState().events[0]).toMatchObject({ end: '2026-11-14 11:00' });
  });

  it('forgets an open sleep that was deleted elsewhere, even if it began before the window', async () => {
    const e = makeEngine();
    server.append(ev({ id: 's', type: 'sleep', start: '2026-10-01 10:00' }));
    await e.refresh();
    expect(e.getState().events).toHaveLength(1);
    server.replace({ ...server.find('s')!, deleted: true });
    await e.refresh();
    expect(e.getState().events).toHaveLength(0);
  });

  it('a refresh takes pending operations along, so they are never overwritten by the list', async () => {
    offline = true;
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    offline = false;
    seen = [];
    expect(await e.refresh()).toBe(true);
    expect(seen.map((x) => x.action)).toEqual(['sync']); // one request: the operation and the list
    expect(server.all().map((x) => x.id)).toEqual(['a']);
    expect(e.getState()).toMatchObject({ pending: 0 });
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']);
  });

  it('a tap made while a list is on its way is never wiped by that (older) list', async () => {
    const e = makeEngine();
    answerEarly = true; // the server answers "empty" at once; the answer arrives only after we release it
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const slow = e.refresh();
    await idle();
    gate = null;
    answerEarly = false;
    e.dispatch(feed('a'));
    await idle();
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']);
    release();
    await slow;
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']); // the empty list arrived: the tap is still shown
    await idle();
    expect(server.all().map((x) => x.id)).toEqual(['a']); // and it was sent right after
    expect(e.getState()).toMatchObject({ pending: 0, status: 'idle' });
    expect(e.getState().events.map((x) => x.id)).toEqual(['a']);
  });

  it('loads older days on demand without dropping newer ones', async () => {
    const e = makeEngine();
    server.append(ev({ id: 'old', type: 'feed', detail: 'left', start: '2026-10-01 08:00' }));
    server.append(ev({ id: 'new', type: 'feed', detail: 'left', start: '2026-11-14 08:00' }));
    await e.refresh();
    expect(e.getState().events.map((x) => x.id)).toEqual(['new']);
    await e.ensureRange('2026-10-01', '2026-10-01');
    expect(e.getState().events.map((x) => x.id).sort()).toEqual(['new', 'old']);
  });

  // (7 Dec, CI) the visit report's older days were reported "not loaded" when the sync that follows the first opening landed while
  // their list was on its way; that overtaking is no failure of the days: they are asked for again
  it('older days asked for while a sync lands are asked for again, not reported as lost', async () => {
    const e = makeEngine();
    server.append(ev({ id: 'old', type: 'feed', detail: 'left', start: '2026-10-01 08:00' }));
    await e.refresh();
    seen = [];
    answerEarly = true;
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const slow = e.ensureRange('2026-10-01', '2026-10-01'); // the first list is in flight, held
    await idle();
    gate = null;
    answerEarly = false;
    server.append(ev({ id: 'late', type: 'feed', detail: 'right', start: '2026-11-14 11:00', user: 'P2' }));
    server.bump();
    await e.pollOnce(); // a sync lands meanwhile and moves the local copy on
    release();
    expect(await slow).toBe(true);
    expect(seen.filter((x) => x.action === 'list'), 'asked a second time').toHaveLength(2);
    expect(e.getState().events.map((x) => x.id).sort()).toEqual(['late', 'old']);
  });

  it('uses a 14-day default window ending today', () => {
    const e = makeEngine();
    expect(e.defaultRange()).toEqual({ from: '2026-11-01', to: localDate(clock) });
  });
});

describe('robustness', () => {
  it('ignores corrupt stored data', () => {
    storage.data.set('bl.state.v1', '{"queue": "oops"');
    const e = makeEngine();
    expect(e.getState().events).toEqual([]);
    storage.data.set('bl.state.v1', JSON.stringify({ queue: 5, serverEvents: 'x' }));
    expect(makeEngine().getState().pending).toBe(0);
  });

  // F7: settings gained a "medicines" list. Phones still hold settings saved by the older app, and an older server sends none.
  it('settings saved by an older version or sent by an older server get vitamin D and no other medicines', async () => {
    storage.data.set('bl.state.v1', JSON.stringify({ serverEvents: [], queue: [], settings: { babyName: 'Baby', mergeWindowMin: 20, parents: ['A', 'B'] } }));
    expect(makeEngine().getState().settings.medicines).toEqual([DEFAULT_VITAMIN_D]);
    const oldServer = ((url: string, init: { body: string }) =>
      fetchImpl(url as never, init as never).then(async (r) => {
        const j = await r.json();
        if (j.settings) delete j.settings.medicines;
        return new Response(JSON.stringify(j));
      })) as unknown as typeof fetch;
    const e = new Engine({ storage: memoryStorage(), fetchImpl: oldServer, now: () => clock, newId: () => `op${++n}` });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    expect(await e.refresh()).toBe(true);
    expect(e.getState().settings.medicines).toEqual([DEFAULT_VITAMIN_D]);
  });

  it('shows the settings handed over at first-run setup before any refresh', () => {
    const e = new Engine({ storage, fetchImpl, now: () => clock });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'A' }, { babyName: 'Baby', mergeWindowMin: 25, parents: ['A', 'B'], medicines: [] });
    expect(e.getState().settings).toEqual({ babyName: 'Baby', mergeWindowMin: 25, parents: ['A', 'B'], medicines: [DEFAULT_VITAMIN_D] });
    expect(new Engine({ storage, fetchImpl, now: () => clock }).getState().settings.parents).toEqual(['A', 'B']); // persisted
  });

  it('forgets everything on reset', async () => {
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    e.reset();
    expect(e.getState()).toMatchObject({ configured: false, pending: 0, events: [] });
    expect(storage.data.size).toBe(0);
  });

  it('notifies subscribers on changes', () => {
    const e = makeEngine();
    let calls = 0;
    const off = e.subscribe(() => calls++);
    e.dispatch(feed('a'));
    expect(calls).toBeGreaterThan(0);
    off();
  });
});

describe('polling for changes made on the other phone', () => {
  /** How many answers carried the list (the heavy kind). */
  let lists = 0;
  const listCalls = () => lists;
  const counting = ((url: string, init: { body: string }) =>
    fetchImpl(url as never, init as never).then(async (r) => {
      const text = await r.text();
      try {
        if (Array.isArray(JSON.parse(text).events)) lists++;
      } catch {
        /* not JSON */
      }
      return new Response(text);
    })) as unknown as typeof fetch;
  const makeCounted = (store = storage) => {
    lists = 0;
    const e = new Engine({ storage: store, fetchImpl: counting, now: () => clock, newId: () => `op${++n}`, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    return e;
  };
  const theirFeed = (id: string) => server.append(ev({ id, type: 'feed', detail: 'right', start: '2026-11-14 11:00', user: 'P2' }));
  const bumped = () => server.bump(); // the real server bumps on every API write; here we write behind its back

  it('fetches the list only when the server revision changed, in the same single request', async () => {
    const e = makeCounted();
    await e.refresh();
    seen = [];
    lists = 0;
    expect(await e.pollOnce()).toBe(false);
    expect(await e.pollOnce()).toBe(false);
    expect([seen.length, listCalls()]).toEqual([2, 0]); // two tiny checks, no list

    theirFeed('x');
    bumped();
    seen = [];
    expect(await e.pollOnce()).toBe(true);
    expect([seen.length, listCalls()]).toEqual([1, 1]); // one round trip brought the news (not a check and then a list)
    expect(e.getState().events.map((v) => v.id)).toEqual(['x']);

    lists = 0;
    expect(await e.pollOnce()).toBe(false); // caught up again
    expect(listCalls()).toBe(0);
  });

  it('a tap is one request and brings no list when nothing else changed', async () => {
    const e = makeCounted();
    await e.refresh();
    seen = [];
    lists = 0;
    e.dispatch(feed('a'));
    await idle();
    expect(seen.map((x) => x.action)).toEqual(['sync']);
    expect(listCalls()).toBe(0);
    expect(e.getState()).toMatchObject({ pending: 0, status: 'idle' });
    expect(await e.pollOnce()).toBe(false); // and the revision we hold already includes our own write
    expect(listCalls()).toBe(0);
  });

  it("a tap brings the other parent's news in the same request", async () => {
    const e = makeCounted();
    await e.refresh();
    theirFeed('x');
    bumped();
    seen = [];
    e.dispatch(feed('a'));
    await idle();
    expect(seen.map((x) => x.action)).toEqual(['sync']);
    expect(e.getState().events.map((v) => v.id).sort()).toEqual(['a', 'x']);
  });

  it('taps made while a request is on its way travel together in the next one', async () => {
    const e = makeEngine();
    await e.refresh();
    seen = [];
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('a'));
    await idle();
    e.dispatch(feed('b', 'right'));
    e.dispatch({ action: 'log', id: 'c', type: 'diaper', detail: 'wet', start: nowStr(), user: 'P1', source: 'app' });
    gate = null;
    release();
    await idle();
    await idle();
    expect(syncs().map((x) => (x.ops ?? []).map((o: any) => o.id))).toEqual([['a'], ['b', 'c']]);
    expect(server.all().map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(e.getState()).toMatchObject({ pending: 0, status: 'idle' });
  });

  it('sends a long queue in batches of 25', async () => {
    offline = true;
    const e = makeEngine();
    for (let i = 0; i < 30; i++) e.dispatch({ action: 'log', id: `d${i}`, type: 'diaper', detail: 'wet', start: nowStr(), user: 'P1', source: 'app' });
    await idle();
    offline = false;
    seen = [];
    await e.flush();
    await idle();
    expect(syncs().map((x) => (x.ops ?? []).length)).toEqual([25, 5]);
    expect(server.all()).toHaveLength(30);
    expect(e.getState().pending).toBe(0);
  });

  it('remembers the revision across restarts: opening the app with nothing new is one tiny request', async () => {
    const first = makeCounted();
    theirFeed('x');
    await first.refresh();
    const reopened = makeCounted(); // same storage: the app was closed and opened again
    seen = [];
    await reopened.resume();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ action: 'sync', rev: server.revision() });
    expect(listCalls()).toBe(0);
    expect(reopened.getState().events.map((v) => v.id)).toEqual(['x']);
  });

  it("keeps the server's version of what it recorded", async () => {
    serverClock = clock + 60_000; // the server stamps its own time
    const e = makeEngine();
    await e.refresh();
    e.dispatch(feed('a'));
    await idle();
    expect(e.getState().events[0]).toMatchObject({ id: 'a', created: formatLocal(serverClock) });
  });

  it('an answer lost after the server applied the operations: sending again writes nothing twice', async () => {
    const e = makeEngine();
    await e.refresh();
    let lose = true;
    const lossy = ((url: string, init: { body: string }) =>
      fetchImpl(url as never, init as never).then((r) => {
        if (lose && JSON.parse(init.body).ops) {
          lose = false;
          throw new TypeError('connection lost');
        }
        return r;
      })) as unknown as typeof fetch;
    const l = new Engine({ storage, fetchImpl: lossy, now: () => clock, newId: () => `op${++n}`, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined });
    offline = true;
    l.dispatch(feed('a'));
    l.dispatch({ action: 'asleep', id: 's', user: 'P1', source: 'app', start: nowStr() });
    await idle();
    offline = false;
    timers.shift()!.fn(); // the retry reaches the server, but its answer is lost on the way back
    await idle();
    expect(l.getState()).toMatchObject({ status: 'offline', pending: 2 });
    expect(server.all()).toHaveLength(2); // the server did record them
    timers.at(-1)!.fn(); // the next retry
    await idle();
    expect(server.all()).toHaveLength(2);
    expect(l.getState()).toMatchObject({ status: 'idle', pending: 0 });
    expect(l.getState().events).toHaveLength(2);
  });

  it('an operation the server failed on stays queued and is sent again', async () => {
    const e = makeEngine();
    await e.refresh();
    const append = server.append.bind(server);
    let fail = true;
    server.append = (x) => {
      if (fail && x.id === 'b') {
        fail = false;
        throw new Error('sheet hiccup');
      }
      append(x);
    };
    e.dispatch(feed('a'));
    e.dispatch(feed('b', 'right'));
    e.dispatch(feed('c'));
    await idle();
    await idle();
    expect(server.all().map((x) => x.id)).toEqual(['a']); // the batch stopped at the failure
    expect(e.getState()).toMatchObject({ status: 'error', pending: 2 });
    expect(e.getState().events).toHaveLength(3); // still shown
    timers.shift()!.fn();
    await idle();
    expect(server.all().map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(e.getState()).toMatchObject({ status: 'idle', pending: 0 });
  });

  it('picks up a change that arrives between the check and the fetch on the next check', async () => {
    const e = makeEngine();
    await e.refresh();
    theirFeed('a');
    bumped();
    await e.pollOnce();
    theirFeed('b'); // lands after we fetched
    bumped();
    expect(await e.pollOnce()).toBe(true);
    expect(e.getState().events.map((v) => v.id).sort()).toEqual(['a', 'b']);
  });

  it('flushes the queue instead of polling when there is something to send', async () => {
    offline = true;
    const e = makeEngine();
    e.dispatch(feed('mine'));
    await idle();
    offline = false;
    seen = [];
    await e.pollOnce();
    expect(sentIds()).toEqual(['mine']);
    expect(seen).toHaveLength(1);
    expect(server.all().map((x) => x.id)).toContain('mine');
  });

  it('clears the offline state as soon as a check succeeds', async () => {
    const e = makeEngine();
    await e.refresh();
    offline = true;
    await e.pollOnce();
    expect(e.getState().status).toBe('offline');
    offline = false;
    await e.pollOnce();
    expect(e.getState().status).toBe('idle');
  });

  it('works against an older server that does not know "sync": single requests, a revision check, then the list', async () => {
    theirFeed('old');
    // a server from before API 0.4.0 answers "unknown_action" to sync
    const oldFetch = ((url: string, init: { body: string }) => {
      const body = JSON.parse(init.body);
      if (body.action === 'sync') {
        seen.push(body);
        return Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'unknown_action', detail: 'sync' })));
      }
      return fetchImpl(url as never, init as never);
    }) as unknown as typeof fetch;
    const legacy = new Engine({ storage: memoryStorage(), fetchImpl: oldFetch, now: () => clock, newId: () => `op${++n}` });
    legacy.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    expect(await legacy.pollOnce()).toBe(true);
    expect(legacy.getState().events.map((v) => v.id)).toEqual(['old']);
    expect(seen.map((x) => x.action)).toEqual(['sync', 'list']);

    seen = [];
    expect(await legacy.pollOnce()).toBe(false); // nothing new: only the small check, and `sync` is not tried again
    expect(seen.map((x) => x.action)).toEqual(['poll']);

    seen = [];
    legacy.dispatch(feed('mine'));
    await idle();
    expect(seen.map((x) => x.action)).toEqual(['log', 'list']);
    expect(server.all().map((x) => x.id).sort()).toEqual(['mine', 'old']);
    expect(legacy.getState()).toMatchObject({ pending: 0, status: 'idle' });
    expect(legacy.getState().events.map((v) => v.id).sort()).toEqual(['mine', 'old']);
  });

  it('stops and reports a wrong key', async () => {
    const e = makeEngine('wrong-key-xxxxxx');
    await e.pollOnce();
    expect(e.getState().status).toBe('auth');
  });

  it('a refresh stuck on a dead connection does not block later ones', async () => {
    const e = makeEngine();
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const stuck = e.refresh(); // never answers (the phone was asleep)
    await idle();
    gate = null;
    expect(await e.refresh()).toBe(false); // still considered running: not started twice
    clock += 31_000; // half a minute later it is declared dead
    theirFeed('fresh');
    expect(await e.refresh()).toBe(true);
    expect(e.getState().events.map((v) => v.id)).toEqual(['fresh']);
    release(); // the old answer finally arrives and is ignored
    expect(await stuck).toBe(false);
    expect(e.getState().events.map((v) => v.id)).toEqual(['fresh']);
  });

  it('a refresh requested while one is running is not lost: it runs right after', async () => {
    const e = makeEngine();
    answerEarly = true;
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const first = e.refresh(); // in flight; the server already answered "nothing yet" and the answer is on its way
    await idle();
    gate = null;
    answerEarly = false;
    theirFeed('late'); // something new appears on the server after that answer was produced
    expect(await e.refresh()).toBe(false); // refused now (already running) ...
    release();
    await first;
    await idle();
    await idle();
    expect(syncs(), 'the remembered request must produce a second request').toHaveLength(2);
    expect(e.getState().events.map((v) => v.id)).toEqual(['late']); // ... but not forgotten: the new event arrives at once
  });

  // (owner's sync log 3) a timer check that fell during a tap's exchange ran right after it, although that answer had just said
  // "nothing else changed": one wasted request per slow exchange. Only the timer's check is dropped; anything else still runs.
  it('a timer check that fell during an exchange that just succeeded is dropped; a tap or another request meanwhile is not', async () => {
    const e = makeEngine();
    await e.pollOnce();
    seen = [];
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('t1')); // a tap: its exchange is on its way
    await idle();
    gate = null;
    void e.timerCheck(); // the 5-second check falls due meanwhile
    release();
    await idle();
    await idle();
    expect(syncs(), 'only the tap: the check would learn nothing its answer did not').toHaveLength(1);

    // a request from somewhere else (the medicines window opening) still runs right after
    seen = [];
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('t2'));
    await idle();
    gate = null;
    void e.timerCheck();
    void e.resume();
    release();
    await idle();
    await idle();
    expect(syncs()).toHaveLength(2);

    // and a tap made meanwhile is sent right after, timer check or not
    seen = [];
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('t3'));
    await idle();
    gate = null;
    void e.timerCheck();
    e.dispatch(feed('t4'));
    release();
    await idle();
    await idle();
    expect(syncs().map((x) => (x.ops ?? []).map((o: { id: string }) => o.id))).toEqual([['t3'], ['t4']]);
  });

  // (owner, performance session) the servers share one daily Google quota: every request is counted, with the entries it carries
  it('tells the usage counts about every request to the server and the entries it carries, beacons included', async () => {
    const told: number[] = [];
    const e = new Engine({ storage, fetchImpl, now: () => clock, newId: () => `op${++n}`, setTimer: () => 0, clearTimer: () => undefined, beacon: () => true, onRequest: (w) => told.push(w) });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    await e.pollOnce(); // a check
    e.dispatch(feed('c1')); // a tap
    await idle();
    await e.ensureRange('2026-10-01', '2026-10-02'); // an older day in History
    await e.ask({ action: 'ping' }); // feedback and the like
    e.sendAway({ action: 'ping' }); // the usage beacon
    expect(told).toEqual([0, 1, 0, 0, 0]);
  });

  // owner: the next opening says "עודכן לאחרונה HH:MM": the time of a check that found nothing new is kept when the app is left
  it('the time of the last check is stored when the app is left, even when that check found nothing new', async () => {
    const e = makeEngine();
    await e.pollOnce(); // the first list: stored
    clock += 600_000;
    await e.pollOnce(); // nothing new: not stored at once
    expect(JSON.parse(storage.data.get('bl.state.v1')!).lastSync).toBe(clock - 600_000);
    e.leave();
    expect(JSON.parse(storage.data.get('bl.state.v1')!).lastSync).toBe(clock);
    expect(makeEngine().getState().lastSync, 'the next opening knows it').toBe(clock);
  });

  it('resume() sends the queue first, otherwise refreshes', async () => {
    const e = makeEngine();
    theirFeed('r');
    await e.resume();
    expect(e.getState().events.map((v) => v.id)).toEqual(['r']);
  });
});

// Phase 2 / 3 of docs/REFACTOR_PLAN.md: the server's duplicate lookup is slow, and a tap followed by locking the phone must still arrive.
// Owner, after reading the sync log: catching up after the other parent wrote brings only what changed (API 0.5.0).
describe('changes since our revision', () => {
  const other = (req: Record<string, unknown>) => handle({ key: KEY, ...req }, deps());
  const theirs = (id: string, extra: Record<string, unknown> = {}) =>
    other({ action: 'log', id, type: 'diaper', detail: 'wet', start: '2026-11-14 11:00', user: 'P2', source: 'app', ...extra });

  it("the other parent's entry arrives as a change (not the whole list), shows, and is marked as news", async () => {
    const e = makeEngine();
    e.dispatch(feed('mine'));
    await idle();
    theirs('t1');
    seen = [];
    expect(await e.pollOnce()).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ action: 'sync', delta: true });
    expect(e.getState().events.map((x) => x.id).sort()).toEqual(['mine', 't1']);
    expect([...e.getState().arrived.ids]).toEqual(['t1']);
    expect(e.syncLog()[0]).toMatchObject({ list: true, delta: true, events: 1 });
    expect(await e.pollOnce()).toBe(false); // and then nothing new
  });

  it('edits, deletes and settings made on the other phone arrive the same way', async () => {
    const e = makeEngine();
    e.dispatch(feed('a'));
    await idle();
    theirs('t1');
    theirs('t2');
    await e.pollOnce();
    other({ action: 'update', id: 'a', patch: { detail: 'right' } });
    other({ action: 'delete', id: 't1' });
    other({ action: 'settings', set: { babyName: 'New' } });
    await e.pollOnce();
    expect(e.syncLog()[0]).toMatchObject({ delta: true, events: 2 });
    const st = e.getState();
    expect(st.events.map((x) => [x.id, x.detail]).sort()).toEqual([['a', 'right'], ['t2', 'wet']]);
    expect(st.settings.babyName).toBe('New');
    // and a restart keeps exactly that
    const again = makeEngine();
    expect(again.getState().events.map((x) => x.id).sort()).toEqual(['a', 't2']);
  });

  it('a tap and the other phone\'s news travel in one request, nothing twice', async () => {
    const e = makeEngine();
    await e.refresh();
    theirs('t1');
    seen = [];
    e.dispatch(feed('a'));
    await idle();
    expect(seen).toHaveLength(1);
    expect(e.getState().events.map((x) => x.id).sort()).toEqual(['a', 't1']);
    expect(e.getState().pending).toBe(0);
    expect(server.all().map((x) => x.id)).toEqual(['t1', 'a']);
  });

  it('a tap that waited behind a running check is called a tap in the sync log (owner: it said "בדיקה")', async () => {
    const e = makeEngine();
    await e.refresh();
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    const running = e.pollOnce();
    await idle();
    e.dispatch(feed('a'));
    open();
    gate = null;
    await running;
    await idle();
    await idle();
    expect(e.syncLog()[0]).toMatchObject({ why: 'tap', ops: 1 });
  });

  it('when the server cannot tell what changed (too far behind), the list comes as before', async () => {
    const e = makeEngine();
    await e.refresh();
    server.append(ev({ id: 'x', type: 'feed', detail: 'right', start: '2026-11-14 11:00', user: 'P2' }));
    server.bump(); // written without saying what changed
    await e.pollOnce();
    expect(e.syncLog()[0]).toMatchObject({ list: true });
    expect(e.syncLog()[0]!.delta).toBeUndefined();
    expect(e.getState().events.map((x) => x.id)).toEqual(['x']);
  });
});

describe('first attempts, retries and leaving the app', () => {
  let beacons: Array<Record<string, any>>;
  let ticks: number;
  const make = (beaconOk = true) => {
    beacons = [];
    ticks = 0;
    const e = new Engine({
      storage,
      fetchImpl,
      now: () => clock,
      newId: () => `op${++n}`,
      setTimer: (fn, ms) => timers.push({ fn, ms }),
      clearTimer: () => undefined,
      stopwatch: () => (ticks += 5_000), // every look at the stopwatch is 5 s later
      beacon: (_ep, req) => {
        beacons.push(req as Record<string, any>);
        if (beaconOk) handle({ key: KEY, ...req }, deps()); // the browser delivers it; nobody reads the answer
        return beaconOk;
      },
    });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    return e;
  };
  const wire = () => syncs().flatMap((x) => x.ops ?? []);

  it('an operation says "fresh" only the first time it leaves the phone', async () => {
    const e = make();
    await e.refresh();
    garbage = true; // the request goes out, the answer is unusable
    e.dispatch(feed('a'));
    await idle();
    garbage = false;
    timers.at(-1)!.fn();
    await idle();
    expect(wire().map((o: any) => [o.id, o.fresh])).toEqual([['a', true], ['a', undefined]]);
    // (owner's sync log) the retry says when it was queued, so the server can usually spare the whole-sheet search
    expect(wire().map((o: any) => o.queuedAt)).toEqual([undefined, T('2026-11-14 12:00')]);
    expect(server.all()).toHaveLength(1);
  });

  it('the "already sent" mark survives a restart (the app was killed while the request was on its way)', async () => {
    const e = make();
    await e.refresh();
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('a')); // on its way; the app is killed now
    await idle();
    const reopened = make(); // same storage
    gate = null;
    seen = [];
    await reopened.resume();
    expect(wire().map((o: any) => [o.id, o.fresh])).toEqual([['a', undefined]]);
    release();
    await idle();
    expect(server.all()).toHaveLength(1);
  });

  it('leaving the app with undelivered entries hands them to the browser; coming back writes nothing twice', async () => {
    const e = make();
    await e.refresh();
    offline = true;
    e.dispatch(feed('a'));
    e.dispatch({ action: 'asleep', id: 's', user: 'P1', source: 'app', start: nowStr() });
    await idle();
    offline = false; // the connection is back, but the phone is being locked before the retry
    expect(e.leave()).toBe(2);
    expect(beacons).toHaveLength(1);
    expect(beacons[0]).toMatchObject({ action: 'sync', rev: '0' }); // with the revision we hold: the server answers small
    expect(beacons[0]!.ops.map((o: any) => o.id)).toEqual(['a', 's']);
    expect(server.all().map((x) => x.id)).toEqual(['a', 's']); // delivered without the app
    expect(e.getState().pending).toBe(2); // nobody read an answer: still queued here

    seen = [];
    await e.resume(); // back in the app
    expect(wire().every((o: any) => o.fresh === undefined)).toBe(true);
    expect(server.all()).toHaveLength(2);
    expect(e.getState()).toMatchObject({ pending: 0, status: 'idle' });
    expect(e.getState().events).toHaveLength(2);
  });

  it('does not use the beacon for entries a request is already carrying, or when nothing waits', async () => {
    const e = make();
    await e.refresh();
    expect(e.leave()).toBe(0);
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('a')); // in flight (a keepalive request: the browser finishes it by itself)
    await idle();
    expect(e.leave()).toBe(0);
    expect(beacons).toHaveLength(0);
    gate = null;
    release();
    await idle();
    expect(server.all()).toHaveLength(1);
  });

  it('"hidden" and "page closing" together send one beacon; a refused beacon changes nothing', async () => {
    let now = 0;
    beacons = [];
    const e = new Engine({ storage, fetchImpl, now: () => clock, newId: () => `op${++n}`, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined, stopwatch: () => now, beacon: (_ep, req) => (beacons.push(req as never), false) });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    offline = true;
    e.dispatch(feed('a'));
    await idle();
    now = 10_000;
    expect(e.leave()).toBe(0); // the browser refused it
    expect(e.leave()).toBe(0);
    expect(beacons).toHaveLength(1);
    now = 20_000;
    e.leave();
    expect(beacons).toHaveLength(2);
    offline = false;
    await e.flush();
    expect(server.all()).toHaveLength(1);
    expect(e.getState().pending).toBe(0);
  });

  it('requests that carry entries ask the browser to finish them even if the app is closed (keepalive)', async () => {
    const flags: Array<[boolean, boolean]> = [];
    const spy = ((url: string, init: { body: string; keepalive?: boolean }) => {
      flags.push([Boolean(JSON.parse(init.body).ops), init.keepalive === true]);
      return fetchImpl(url as never, init as never);
    }) as unknown as typeof fetch;
    const e = new Engine({ storage, fetchImpl: spy, now: () => clock, newId: () => `op${++n}` });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    await e.refresh();
    e.dispatch(feed('a'));
    await idle();
    expect(flags).toEqual([[false, false], [true, true]]);
  });
});

describe('pace', () => {
  it('checks every 5 s for two minutes after the app was opened or used, then every 15 s', () => {
    expect(pollDelay(0)).toBe(5_000);
    expect(pollDelay(ACTIVE_FOR_MS - 1)).toBe(5_000);
    expect(pollDelay(ACTIVE_FOR_MS)).toBe(15_000);
    expect(pollDelay(Infinity)).toBe(15_000); // never used yet
  });

  // owner (performance session): an app left open with nobody touching it must not use up the shared daily quota
  it('an app left open untouched checks every 30 s after 10 minutes and every minute after 30; a touch brings back 15 s', () => {
    const min = 60_000;
    expect(pollDelay(Infinity, 10 * min - 1)).toBe(15_000);
    expect(pollDelay(Infinity, 10 * min)).toBe(30_000);
    expect(pollDelay(Infinity, 30 * min - 1)).toBe(30_000);
    expect(pollDelay(Infinity, 30 * min)).toBe(60_000);
    expect(pollDelay(0, 60 * min), 'right after opening or logging: 5 s whatever came before').toBe(5_000);
    const e = makeEngine();
    clock += 45 * min; // opened long ago, never touched since
    expect(e.nextCheckIn()).toBe(60_000);
    e.touched();
    expect(e.nextCheckIn()).toBe(15_000);
  });

  it('a touch after a quiet while checks at once (shown as "updating"); a fresh check, or a tap that logs, needs no extra request', async () => {
    const e = makeEngine();
    await e.pollOnce();
    seen = [];
    timers.length = 0;
    clock += 5_000; // checked 5 s ago: nothing to do
    e.touched();
    expect(timers).toHaveLength(0);

    clock += 60_000; // a minute without a check (slow pace)
    e.touched();
    expect(timers.map((t) => t.ms)).toEqual([TOUCH_CHECK_DELAY_MS]);
    const states: boolean[] = [];
    const off = e.subscribe(() => states.push(e.getState().checking));
    timers.shift()!.fn();
    await idle();
    off();
    expect(syncs()).toHaveLength(1);
    expect(states[0], 'the mark says "מתעדכן…" while it runs').toBe(true);
    expect(e.syncLog()[0]!.why).toBe('touch');

    // the touch was the start of a tap that logs something: the tap's own exchange carries the check, even while it is still
    // on its way (slow network) when the touch's moment comes
    seen = [];
    clock += 60_000;
    e.touched();
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('tap'));
    await idle();
    gate = null;
    clock += 2_000; // (and the touch's timer may fire late: iOS delays timers)
    timers.find((t) => t.ms === TOUCH_CHECK_DELAY_MS)!.fn();
    release();
    await idle();
    await idle();
    expect(syncs()).toHaveLength(1);
  });

  // owner (27 Nov 2026): the safety-net full list slows down with the checks in an app left untouched; a touch brings it back
  it('the full list comes every 5 minutes, every 15 after 10 minutes untouched and every 30 after 30', async () => {
    const min = 60_000;
    expect(fullRefreshDelay(0)).toBe(5 * min);
    expect(fullRefreshDelay(10 * min - 1)).toBe(5 * min);
    expect(fullRefreshDelay(10 * min)).toBe(15 * min);
    expect(fullRefreshDelay(30 * min - 1)).toBe(15 * min);
    expect(fullRefreshDelay(30 * min)).toBe(30 * min);
    const e = makeEngine();
    e.touched(); // (start() marks the opening as activity)
    await e.returned(); // opened: a full list is due 5 minutes later
    clock += 4 * min;
    expect(e.fullDue()).toBe(false);
    clock += 1 * min;
    expect(e.fullDue(), 'still in the usual pace: 5 minutes').toBe(true);
    const e2 = makeEngine();
    e2.touched();
    await e2.returned();
    clock += 12 * min;
    expect(e2.fullDue(), '12 minutes untouched: every 15').toBe(false);
    clock += 3 * min;
    expect(e2.fullDue()).toBe(true);
  });

  it('a touch when a full list is overdue by the usual 5 minutes makes the full list now; right after one, nothing', async () => {
    const min = 60_000;
    const e = makeEngine();
    e.touched();
    await e.returned();
    await e.pollOnce();
    clock += 12 * min; // untouched: the full list slowed down to every 15 minutes, so it has not come yet
    expect(e.fullDue()).toBe(false);
    seen = [];
    timers.length = 0;
    e.touched();
    expect(timers.map((t) => t.ms)).toEqual([TOUCH_CHECK_DELAY_MS]);
    timers.shift()!.fn();
    await idle();
    expect(syncs()).toHaveLength(1);
    expect(syncs()[0]!.rev, 'the whole list, not a check against our revision').toBeUndefined();
    expect(e.syncLog()[0]!.why).toBe('touch');
    expect(e.syncLog()[0]!.list).toBe(true);

    seen = [];
    clock += 5_000;
    e.touched(); // a fresh full list and a fresh check: nothing to do
    expect(timers).toHaveLength(0);
    clock += FULL_REFRESH_MS - 5_000;
    expect(e.fullDue(), 'after a touch the usual 5 minutes again').toBe(true);
    expect(syncs()).toHaveLength(0);
  });

  it('after a long untouched while, a touch that logs something is still one request (the full list follows from the interval)', async () => {
    const min = 60_000;
    const e = makeEngine();
    e.touched();
    await e.returned();
    e.fullLook(); // start()
    for (let i = 0; i < 24; i++) {
      clock += 30_000; // the interval looks every 30 s: 12 minutes untouched (a full list came at 5)
      e.fullLook();
      await idle();
    }
    seen = [];
    timers.length = 0;
    e.touched();
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    e.dispatch(feed('tap'));
    await idle();
    gate = null;
    clock += 2_000;
    timers.find((t) => t.ms === TOUCH_CHECK_DELAY_MS)!.fn();
    release();
    await idle();
    await idle();
    expect(syncs(), 'the tap carries the check').toHaveLength(1);
    clock += 30_000;
    e.fullLook();
    await idle();
    expect(syncs(), 'then the full list, by the usual 5 minutes after the touch').toHaveLength(2);
    expect(syncs()[1]!.rev).toBeUndefined();
  });

  it('in normal use a touch never runs the full list (no "updating" for it); the interval brings it unseen', async () => {
    const e = makeEngine();
    e.touched();
    await e.returned();
    e.fullLook(); // start()
    for (let i = 0; i < 9; i++) {
      clock += 30_000; // used all along, the interval looking every 30 s: 4.5 minutes
      e.touched();
      e.fullLook();
      await idle();
    }
    clock += 25_000;
    e.fullLook(); // 4:55, not due yet
    await idle();
    clock += 20_000; // 5:15: due, the interval looks again only at 5:25
    await e.pollOnce(); // a fresh check
    seen = [];
    timers.length = 0;
    e.touched(); // due by 5 minutes, but the full list never slowed down
    expect(timers.filter((t) => t.ms === TOUCH_CHECK_DELAY_MS)).toHaveLength(0);
    clock += 10_000;
    const states: boolean[] = [];
    const off = e.subscribe(() => states.push(e.getState().checking));
    e.fullLook();
    await idle();
    off();
    expect(syncs()).toHaveLength(1);
    expect(syncs()[0]!.rev).toBeUndefined();
    expect(states.includes(true), 'the interval\'s full list shows nothing').toBe(false);
  });

  it('the interval looks every 30 s: the full list after 5 minutes in use, not before 15 untouched; a late look counts as a return', async () => {
    const min = 60_000;
    const e = makeEngine();
    e.touched();
    await e.returned();
    const looks = async (n: number) => {
      for (let i = 0; i < n; i++) {
        clock += 30_000;
        e.fullLook();
        await idle();
      }
    };
    e.fullLook(); // start() looks first at once
    seen = [];
    await looks(10); // 5 minutes
    expect(syncs().filter((x) => x.rev === undefined), 'one full list at 5 minutes').toHaveLength(1);
    seen = [];
    await looks(14); // to 12 minutes untouched: the next is due 15 minutes after the last (at 20)
    expect(syncs().filter((x) => x.rev === undefined), 'none while untouched under 15 minutes').toHaveLength(0);
    await looks(16); // to 20 minutes
    expect(syncs().filter((x) => x.rev === undefined)).toHaveLength(1);
    seen = [];
    clock += 40 * min; // timers frozen (hidden): the next look is late
    e.fullLook();
    await idle();
    expect(syncs(), 'a late look is a return, not a second download').toHaveLength(0);
  });

  it('spreads retries by up to a fifth, so two phones do not come back in step', async () => {
    offline = true;
    const e = new Engine({ storage, fetchImpl, now: () => clock, newId: () => `op${++n}`, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined, random: () => 0.5 });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    e.dispatch(feed('a'));
    await idle();
    expect(timers.map((t) => t.ms)).toEqual([3300]);
  });
});

// Phase 4 of docs/REFACTOR_PLAN.md
describe('client housekeeping', () => {
  it('a check that finds nothing new, or a status change, hands the screens the very same events and settings objects', async () => {
    const e = makeEngine();
    server.append(ev({ id: 'x', type: 'feed', detail: 'right', start: '2026-11-14 11:00', user: 'P2' }));
    await e.refresh();
    const before = e.getState();
    let notified = 0;
    e.subscribe(() => notified++);
    await e.pollOnce(); // nothing new
    offline = true;
    await e.pollOnce(); // status: offline
    offline = false;
    await e.pollOnce(); // status: idle again
    expect(notified).toBeGreaterThan(0);
    expect(e.getState().events).toBe(before.events);
    expect(e.getState().allEvents).toBe(before.allEvents);
    expect(e.getState().settings).toBe(before.settings);
    e.dispatch(feed('a'));
    expect(e.getState().events).not.toBe(before.events); // real changes still give new objects
    expect(e.getState().events.map((x) => x.id).sort()).toEqual(['a', 'x']);
  });

  it('at start, days from before the usual window are dropped from the stored copy (History fetches them again); an open sleep stays', async () => {
    const first = makeEngine();
    server.append(ev({ id: 'old', type: 'feed', detail: 'left', start: '2026-10-01 08:00' }));
    server.append(ev({ id: 'edge', type: 'feed', detail: 'left', start: '2026-10-31 08:00' })); // the day before the window: Summary compares with it
    server.append(ev({ id: 'new', type: 'feed', detail: 'left', start: '2026-11-14 08:00' }));
    server.append(ev({ id: 'open', type: 'sleep', start: '2026-09-01 10:00' }));
    await first.refresh();
    await first.ensureRange('2026-10-01', '2026-10-31');
    expect(first.getState().events.map((x) => x.id).sort()).toEqual(['edge', 'new', 'old', 'open']);
    const reopened = makeEngine(); // the app is opened again
    expect(reopened.getState().events.map((x) => x.id).sort()).toEqual(['edge', 'new', 'open']);
    expect(JSON.parse(storage.data.get('bl.state.v1')!).serverEvents.map((x: { id: string }) => x.id).sort()).toEqual(['edge', 'new', 'open']);
    await reopened.ensureRange('2026-10-01', '2026-10-01');
    expect(reopened.getState().events.map((x) => x.id)).toContain('old');
  });

  it('a new app version reloads the page only when nothing can be lost', () => {
    expect(safeToReload({ visible: false, formOpen: true, typing: true })).toBe(true); // in the background
    expect(safeToReload({ visible: true, formOpen: false, typing: false })).toBe(true);
    expect(safeToReload({ visible: true, formOpen: true, typing: false })).toBe(false);
    expect(safeToReload({ visible: true, formOpen: false, typing: true })).toBe(false);
  });

  // owner's sync log 3: a new version reloaded the page on screen and aborted the return's check (about 2 s each time)
  it('a new version is applied when the app is next hidden or returned to, once, never while it stays on screen', () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    let applied = 0;
    applyWhenAway(doc, () => applied++);
    expect(applied, 'on screen: waits').toBe(0);
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(applied).toBe(1);
    doc.visibilityState = 'visible'; // the reload did not run while hidden (frozen): the return does not apply it twice
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(applied).toBe(1);
    // the hiding was never seen by the page (frozen before the event): the next return applies it
    const frozen = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    let later = 0;
    applyWhenAway(frozen, () => later++);
    frozen.dispatchEvent(new Event('visibilitychange'));
    expect(later).toBe(1);
    // already hidden: at once
    let now = 0;
    applyWhenAway(Object.assign(new EventTarget(), { visibilityState: 'hidden' as DocumentVisibilityState }), () => now++);
    expect(now).toBe(1);
  });

  it('the start after an update reload is recognised once (usage counts it as a return)', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    expect(cameFromUpdateReload(store)).toBe(false);
    markUpdateReload(store);
    expect(cameFromUpdateReload(store)).toBe(true);
    expect(cameFromUpdateReload(store)).toBe(false);
    expect(cameFromUpdateReload(null)).toBe(false);
  });
});

// Phase 5 of docs/REFACTOR_PLAN.md (the parts the owner chose)
describe('what the screens are told', () => {
  const theirs = (id: string, start = '2026-11-14 11:00') => {
    server.append(ev({ id, type: 'feed', detail: 'right', start, user: 'P2' }));
    server.bump();
  };

  it("marks entries that just arrived from the other phone, and only those", async () => {
    const e = makeEngine();
    theirs('first');
    await e.refresh(); // the very first load: nothing is "news"
    expect([...e.getState().arrived.ids]).toEqual([]);

    theirs('x');
    server.append(ev({ id: 'me-elsewhere', type: 'diaper', detail: 'wet', start: '2026-11-14 11:30', user: 'P1' })); // my own, e.g. through Siri
    server.append(ev({ id: 'old', type: 'feed', detail: 'left', start: '2026-11-10 08:00', user: 'P2' })); // added late for an old day
    server.bump();
    clock += 60_000;
    await e.pollOnce();
    expect([...e.getState().arrived.ids]).toEqual(['x']);
    expect(e.getState().arrived.at).toBe(clock);

    e.dispatch(feed('mine'));
    await idle();
    await e.refresh();
    expect([...e.getState().arrived.ids]).toEqual(['x']); // my own tap coming back in a list is not news
  });

  it('an older day loaded for History is not news', async () => {
    const e = makeEngine();
    await e.refresh();
    theirs('long-ago', '2026-10-01 08:00');
    await e.ensureRange('2026-10-01', '2026-10-01');
    expect(e.getState().events.map((x) => x.id)).toEqual(['long-ago']);
    expect([...e.getState().arrived.ids]).toEqual([]);
  });

  it('says "checking" from the moment the app is returned to until that first check is back; ordinary checks do not', async () => {
    const e = makeEngine();
    await e.refresh();
    clock += 10_000; // later: the app is returned to
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    const back = e.returned();
    await idle();
    expect(e.getState().checking).toBe(true);
    gate = null;
    release();
    await back;
    expect(e.getState().checking).toBe(false);

    clock += 10_000;
    gate = new Promise<void>((r) => (release = r));
    const poll = e.pollOnce();
    await idle();
    expect(e.getState().checking).toBe(false);
    gate = null;
    release();
    await poll;

    offline = true; // and it never stays on after a failure
    clock += 10_000;
    await e.returned();
    expect(e.getState()).toMatchObject({ checking: false, status: 'offline' });
  });

  // (owner, feedback #19, 8 Dec) an app left open shows "עדכני לשעה HH:MM" and, while one of its slow regular checks runs, "מתעדכן…"
  it('says "slowCheck" while a regular check runs in an app left untouched; not at the usual pace, and never after a failure', async () => {
    const e = makeEngine();
    await e.refresh();
    e.touched(); // in use
    clock += 10_000; // at the usual pace: an ordinary check is not shown
    expect(e.nextCheckIn()).toBe(15_000);
    let release!: () => void;
    gate = new Promise<void>((r) => (release = r));
    let poll = e.pollOnce();
    await idle();
    expect(e.getState().slowCheck).toBe(false);
    gate = null;
    release();
    await poll;

    clock += 11 * 60_000; // untouched for eleven minutes: checks every 30 s
    expect(e.nextCheckIn()).toBe(30_000);
    gate = new Promise<void>((r) => (release = r));
    poll = e.pollOnce();
    await idle();
    expect(e.getState()).toMatchObject({ slowCheck: true, checking: false });
    gate = null;
    release();
    await poll;
    expect(e.getState().slowCheck).toBe(false);

    offline = true;
    clock += 30_000;
    await e.pollOnce();
    expect(e.getState()).toMatchObject({ slowCheck: false, status: 'offline' });
  });
});


// Owner: the sync log, to see why catching up after opening is sometimes slow.
describe('the sync log', () => {
  it('records each exchange: why, how long, the server part, whether the list came, and the time since opening', async () => {
    const e = makeEngine();
    await e.returned(); // the opening
    server.append(ev({ id: 'x', type: 'feed', detail: 'right', start: '2026-11-14 11:00', user: 'P2' }));
    server.bump();
    await e.pollOnce();
    e.dispatch(feed('a'));
    await idle();
    const log = e.syncLog(); // newest first
    expect(log.map((x) => x.why)).toEqual(['tap', 'poll', 'open']);
    expect(log.every((x) => x.result === 'ok' && x.totalMs >= 0)).toBe(true);
    expect(log[2]).toMatchObject({ why: 'open', list: true }); // first contact: no revision yet
    expect(log[2]!.sinceReturnMs).toBeGreaterThanOrEqual(0);
    expect(log[1]).toMatchObject({ list: true, events: 1 });
    expect(log[1]!.kb).toBeGreaterThan(0);
    expect(log[0]).toMatchObject({ ops: 1, list: false });
    expect(seen.filter((x) => x.action === 'sync').every((x) => x.debug === true)).toBe(true); // asks the server where its time went
  });

  it('a return after the first is a "return"; failures are logged too; kept across restarts, cleared on disconnect', async () => {
    const e = makeEngine();
    await e.returned();
    clock += 60_000;
    offline = true;
    await e.returned();
    expect(e.syncLog()[0]).toMatchObject({ why: 'return', result: 'offline' });
    expect(makeEngine().syncLog()).toHaveLength(2); // the same phone, the app opened again
    e.reset();
    expect(makeEngine().syncLog()).toHaveLength(0);
  });

  // (owner, sync log 8) a request cut by the page reloading into a new version said "אין חיבור", a network problem that was not one
  it('a request cut by the reload into a new version is logged once, as cut by it, not as no connection', async () => {
    const e = makeEngine();
    await e.returned();
    const before = e.syncLog().length;
    let cut!: (err: Error) => void;
    gate = new Promise<void>((_, rej) => (cut = rej));
    clock += 6_000;
    const running = e.pollOnce();
    await idle(); // the check is on its way
    e.reloading(); // the new version is about to reload the page
    cut(new TypeError('Load failed')); // the reload cuts the request
    await running;
    gate = null;
    const log = e.syncLog();
    expect(log).toHaveLength(before + 1);
    expect(log[0]).toMatchObject({ why: 'poll', result: 'reload', serverMs: null });
    expect(log[0]!.totalMs).toBeGreaterThanOrEqual(0);
  });

  it('a reload with no request on its way logs nothing', async () => {
    const e = makeEngine();
    await e.returned();
    const before = e.syncLog().length;
    e.reloading();
    expect(e.syncLog()).toHaveLength(before);
    // (reviewer) should the reload not happen, a later failure is still logged as usual
    clock += 60_000;
    offline = true;
    await e.pollOnce();
    expect(e.syncLog()[0]).toMatchObject({ why: 'poll', result: 'offline' });
  });

  it('keeps only the last 60', async () => {
    const e = makeEngine();
    for (let i = 0; i < 70; i++) await e.pollOnce();
    expect(e.syncLog()).toHaveLength(60);
  });
});

// (owner, 9 Dec 2026) a sync log showed four requests stuck for 10 to 20 s while those around them answered in 1.5 s ("אין חיבור"
// with a working network): a request with no answer after a few seconds goes out a second time and the first answer is taken.
describe('a second request when the first is stuck', () => {
  /** The first `sync` waits until `release()`, then reaches the server like a late request; the rest answer at once. */
  function stuckFirst() {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let syncCount = 0;
    const f = (async (url: string, init: { body: string; signal?: AbortSignal }) => {
      const body = JSON.parse(init.body);
      if (body.action === 'sync' && ++syncCount === 1) {
        await held; // the phone has given up on it meanwhile; the server still gets it, late
        seen.push(body);
        handle(body, deps());
        throw new DOMException('The operation was aborted.', 'AbortError');
      }
      return fetchImpl(url as never, init as never);
    }) as unknown as typeof fetch;
    return { f, release };
  }

  it('a stuck tap: the second request delivers the entry, the late first one writes nothing twice; the log says which answered', async () => {
    const { f, release } = stuckFirst();
    let requests = 0;
    let writes = 0;
    const e = new Engine({
      storage,
      fetchImpl: f,
      now: () => clock,
      newId: () => `op${++n}`,
      setTimer: (fn, ms) => timers.push({ fn, ms }),
      clearTimer: () => undefined,
      secondAfterMs: { check: 30, write: 30 },
      onRequest: (w) => (requests++, (writes += w)),
    });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    e.dispatch(feed('a'));
    await expect.poll(() => e.getState().pending, { timeout: 2_000 }).toBe(0);
    expect(server.all().map((x) => x.id)).toEqual(['a']);
    expect(e.getState().status).toBe('idle');
    expect(e.syncLog().at(-1)).toMatchObject({ why: 'tap', result: 'ok', ops: 1, second: 'second' });
    expect([requests, writes]).toEqual([2, 2]); // both counted against the shared quota
    release();
    await idle();
    expect(server.all().map((x) => x.id)).toEqual(['a']); // the first one arrived late: the same id, written once
  });

  it('a check that answers in time sends one request and logs no second', async () => {
    const e = new Engine({ storage, fetchImpl, now: () => clock, newId: () => `op${++n}`, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined, secondAfterMs: { check: 200, write: 200 } });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    await e.pollOnce();
    await new Promise((r) => setTimeout(r, 250));
    expect(syncs()).toHaveLength(1);
    expect(e.syncLog().at(-1)!.second).toBeUndefined();
  });

  it('the sync mark can tell a request with no answer in time from a network that refused at once', async () => {
    let mode: 'timeout' | 'refuse' = 'timeout';
    const failing = (async () => {
      throw mode === 'timeout' ? new DOMException('The operation was aborted.', 'AbortError') : new TypeError('Load failed');
    }) as unknown as typeof fetch;
    const e = new Engine({ storage, fetchImpl: failing, now: () => clock, newId: () => `op${++n}`, setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined });
    e.configure({ url: 'http://127.0.0.1/x', key: KEY, me: 'P1' });
    await e.pollOnce();
    expect(e.getState()).toMatchObject({ status: 'offline', noAnswer: true });
    expect(e.syncLog().at(-1)!.result).toBe('timeout');
    let emitted = 0;
    e.subscribe(() => emitted++);
    mode = 'refuse';
    await e.pollOnce();
    expect(e.getState()).toMatchObject({ status: 'offline', noAnswer: false }); // still offline, but now refused: the words change
    expect(emitted).toBeGreaterThan(0);
  });
});
