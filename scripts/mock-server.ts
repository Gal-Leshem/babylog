import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { type Deps, handle } from '../src/server/core';
import { MemoryStore } from '../src/server/memory-store';

/** A request that writes: a `sync` with operations, or one of the single write actions. */
const carriesEntries = (p: unknown): boolean => {
  const o = p as { action?: string; ops?: unknown[] } | null;
  return Boolean(o && ((o.action === 'sync' && o.ops?.length) || ['log', 'asleep', 'awake', 'update', 'delete', 'restore'].includes(String(o.action))));
};

/** Local stand-in for the Apps Script server: same core, memory storage. Used by e2e tests and dev. */
export function startMockServer(port = 8787, key = 'test-key', adminKey = 'admin-key') {
  let store = new MemoryStore();
  /** Behave like a family's server (`__control?family=1`): no sheet link, feedback send-only, the admin key reads it. */
  let family = false;
  const deps: Deps = {
    get store() {
      return store;
    },
    now: () => Date.now(),
    checkKey: (k) => k === key,
    withLock: (fn) => fn(),
    get familyServer() {
      return family;
    },
    checkAdmin: (k) => family && k === adminKey,
    // (F29) the caregivers' keys, as on the real server (SHA-256 hashes, random secrets)
    crypto: { hash: (s) => createHash('sha256').update(s, 'utf8').digest('hex'), newSecret: () => randomBytes(32).toString('hex') },
  };
  const calls: unknown[] = [];
  /** What each request was, for tests: the action; a `sync` also says how many operations it carried and whether the list came back. */
  const kinds: string[] = [];
  const baseDelay = Number(process.env.MOCK_DELAY ?? 0);
  let delayMs = baseDelay;
  let opsDelayMs: number | null = null;
  let offline = false;
  /** Behave like a server from before `sync` (API 0.3.0). */
  let old = false;
  /** actions answered unknown_action, as by a server a version behind (`__control?refuse=doseCount`; empty to stop) */
  let refuse: string[] = [];
  /** (owner's log, 9 Dec) the next N `sync` requests are never answered, like the requests stuck for 10 to 20 s on the phone */
  let stall = 0;
  /** the same for the next N `sync` requests that carry entries only (a tap's test: the regular check must not take it) */
  let stallOps = 0;
  // A write that is still on its way (MOCK_DELAY) when a test resets the server must not land in the next test's fresh store.
  let generation = 0;
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') return void res.writeHead(204).end();
    if (req.url?.startsWith('/__control')) {
      const q = new URL(req.url, 'http://x').searchParams;
      if (q.has('offline')) offline = q.get('offline') === '1';
      if (q.has('delay')) delayMs = Number(q.get('delay'));
      // only requests that carry entries are slow (a test of a slow tap must not slow the regular checks too: a check gives up
      // after 10 s, so with 12 s on every request a check that slipped in before the tap ended as "no connection")
      if (q.has('opsDelay')) opsDelayMs = Number(q.get('opsDelay'));
      if (q.has('old')) old = q.get('old') === '1';
      if (q.has('stall')) stall = Number(q.get('stall'));
      if (q.has('stallOps')) stallOps = Number(q.get('stallOps'));
      if (q.has('refuse')) refuse = (q.get('refuse') ?? '').split(',').filter(Boolean);
      if (q.has('family')) family = q.get('family') === '1';
      // (owner, 6 Dec) the owner's real server sends its sheet link, and owner-only buttons go by it: `__control?sheet=1`
      if (q.has('sheet')) {
        const on = q.get('sheet') === '1';
        store.sheetUrl = () => (on ? 'https://example.invalid/sheet' : '');
      }
      if (q.has('forget')) kinds.length = 0;
      if (q.has('reset')) {
        // a real server's revision never starts over: keep it climbing, or a phone could hold the "same" number from before
        store = new MemoryStore([], undefined, Number(store.revision()) + 1000);
        generation++;
        calls.length = 0;
        kinds.length = 0;
        offline = false;
        old = false;
        refuse = [];
        stall = 0;
        stallOps = 0;
        family = false;
        delayMs = baseDelay;
        opsDelayMs = null;
      }
      return void res.writeHead(200).end('ok');
    }
    // (F15) the usage rows the phones sent (tests only)
    if (req.url?.startsWith('/__usage')) {
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(store.usageAll()));
    }
    // (F33) the "Widget" tab as the phones last wrote it (tests only)
    if (req.url?.startsWith('/__widget')) {
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(store.widget));
    }
    if (req.url?.startsWith('/__consents')) {
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(store.consents));
    }
    if (req.url?.startsWith('/__calls')) {
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(kinds));
    }
    if (req.method === 'POST' && req.url?.startsWith('/__seed')) {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        for (const e of JSON.parse(raw) as import('../src/shared/types').BabyEvent[]) store.append(e);
        store.bump(); // like every real write
        res.writeHead(200).end('ok');
      });
      return;
    }
    if (req.method === 'GET') return void res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true,"app":"babylog"}');
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      if (offline) return void req.socket.destroy();
      const gen = generation;
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(body);
      } catch {
        /* handled below */
      }
      const isSync = (parsed as { action?: string } | null)?.action === 'sync';
      if (isSync && (stall > 0 || (stallOps > 0 && carriesEntries(parsed)))) {
        if (stall > 0) stall--;
        else stallOps--;
        kinds.push('stalled'); // held with no answer until the phone gives up on it (or the server closes)
        return;
      }
      setTimeout(() => {
        if (gen !== generation) return void req.socket.destroy(); // sent before a reset: belongs to the previous test
        calls.push(parsed);
        const t0 = Date.now();
        // "old": a server from before `sync` (and so also before feedback)
        const act = String((parsed as { action?: string } | null)?.action ?? '');
        const answer = (old && (act === 'sync' || act.startsWith('feedback'))) || refuse.includes(act) ? { ok: false, error: 'unknown_action', detail: act } : handle(parsed, deps);
        const p = parsed as { action?: string; ops?: unknown[] } | null;
        const a = answer as { unchanged?: boolean; events?: unknown; changes?: unknown };
        kinds.push(p?.action === 'sync' ? `sync${p.ops?.length ? `:${p.ops.length}` : ''}${a.events ? '+list' : ''}${a.changes ? '+changes' : ''}` : (p?.action ?? '?'));
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ...answer, ms: Date.now() - t0 }));
      }, opsDelayMs !== null && carriesEntries(parsed) ? opsDelayMs : delayMs);
    });
  });
  // (7 Dec) longer than any test sits idle between its own calls (Node's default is 5 s): a test whose connection idled 5.5 s
  // behind a toast got "socket hang up" once in CI; `close()` ends open connections itself
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  return {
    get store() {
      return store;
    },
    calls,
    listen: () => new Promise<void>((r) => server.listen(port, '127.0.0.1', r)),
    /** The port actually in use (useful when started with port 0). */
    port: () => (server.address() as { port: number }).port,
    /**
     * Stops it and ends every connection still open. `close()` alone waits for them, and a browser may hold a connection it
     * opened in advance with no request on it yet: a test that closed its own server then hung until its 30 s timeout (seen
     * about once in 130 runs of the family tests, measured: 29 s in close).
     */
    close: () =>
      new Promise<void>((r) => {
        server.close(() => r());
        server.closeAllConnections();
      }),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // MOCK_SERVERS=n starts n independent servers on consecutive ports (one per Playwright worker)
  const first = Number(process.env.PORT ?? 8787);
  const count = Math.max(1, Number(process.env.MOCK_SERVERS ?? 1));
  for (let i = 0; i < count; i++) await startMockServer(first + i).listen();
  console.log(`mock server${count > 1 ? 's' : ''} on ${first}${count > 1 ? `-${first + count - 1}` : ''}, key "test-key"`);
}
