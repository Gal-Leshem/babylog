import { describe, expect, it } from 'vitest';
import { NetworkError, callWithSecond, redirectHosts, timedOut, warmConnections } from '../src/app/api';

// (owner, 9 Dec 2026) a sync log showed four requests stuck for 10 to 20 s while every request around them answered in 1.5 s:
// a request with no answer after a few seconds goes out a second time, and the first answer is taken.

const ep = { url: 'http://127.0.0.1/x', key: 'k' };
const answer = (rev: string) => new Response(JSON.stringify({ ok: true, rev }), { status: 200 });

/** A fake network: each call gets the behaviour at its index ('hang' answers never, but stops when cancelled). */
function net(plan: Array<{ after: number; then: 'answer' | 'refuse' } | 'hang'>) {
  const calls: { aborted: boolean }[] = [];
  const fetchImpl = ((_url: string, init: { signal: AbortSignal }) => {
    const i = calls.length;
    const call = { aborted: false };
    calls.push(call);
    const step = plan[i] ?? 'hang';
    return new Promise<Response>((resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        call.aborted = true;
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      });
      if (step === 'hang') return;
      setTimeout(() => (step.then === 'answer' ? resolve(answer(`r${i}`)) : reject(new TypeError('Load failed'))), step.after);
    });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const run = (fetchImpl: typeof fetch, timeoutMs = 400, secondAfterMs = 60, visible = true) => {
  let seconds = 0;
  const meta: { bytes?: number } = {};
  const p = callWithSecond(ep, { action: 'sync' } as never, fetchImpl, timeoutMs, secondAfterMs, false, meta, () => seconds++, () => visible);
  return { p, seconds: () => seconds, meta };
};

describe('a second request when the first has no answer', () => {
  it('a stuck first request: the second answers, the first is cancelled', async () => {
    const { calls, fetchImpl } = net(['hang', { after: 10, then: 'answer' }]);
    const r = run(fetchImpl);
    const got = await r.p;
    expect(got.second).toBe('second');
    expect(got.res).toMatchObject({ ok: true, rev: 'r1' });
    expect(r.seconds()).toBe(1);
    expect(calls).toEqual([{ aborted: true }, { aborted: false }]);
    expect(r.meta.bytes).toBeGreaterThan(0);
  });

  it('a first request that answers in time: no second one', async () => {
    const { calls, fetchImpl } = net([{ after: 10, then: 'answer' }]);
    const r = run(fetchImpl);
    expect((await r.p).second).toBe('none');
    await new Promise((res) => setTimeout(res, 120)); // past the moment a second one would have gone
    expect(calls).toHaveLength(1);
    expect(r.seconds()).toBe(0);
  });

  it('refused at once (no network): fails as before, with no second request', async () => {
    const { calls, fetchImpl } = net([{ after: 5, then: 'refuse' }]);
    const r = run(fetchImpl);
    const e = await r.p.catch((x: unknown) => x);
    expect(e).toBeInstanceOf(NetworkError);
    expect(timedOut(e)).toBe(false);
    await new Promise((res) => setTimeout(res, 120));
    expect(calls).toHaveLength(1);
  });

  it('both stuck: one failure, a timeout, at the first request time limit', async () => {
    const { calls, fetchImpl } = net(['hang', 'hang']);
    const t0 = Date.now();
    const e = await run(fetchImpl, 300, 60).p.catch((x: unknown) => x);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(280);
    expect(Date.now() - t0).toBeLessThan(450); // not 300 + 300: the second ends with the first
    expect(timedOut(e)).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it('the first answers after the second went out: the first wins and the second is cancelled', async () => {
    const { calls, fetchImpl } = net([{ after: 90, then: 'answer' }, 'hang']);
    const got = await run(fetchImpl).p;
    expect(got).toMatchObject({ second: 'first', res: { rev: 'r0' } });
    expect(calls[1]!.aborted).toBe(true);
  });

  it('the second refused while the first is still on its way: the first answer is still taken', async () => {
    const { fetchImpl } = net([{ after: 120, then: 'answer' }, { after: 5, then: 'refuse' }]);
    expect(await run(fetchImpl).p).toMatchObject({ second: 'first' });
  });

  it('no second request while the app is hidden (only the beacon sends then); the first runs to its limit', async () => {
    const { calls, fetchImpl } = net(['hang', { after: 10, then: 'answer' }]);
    const r = run(fetchImpl, 200, 60, false);
    const e = await r.p.catch((x: unknown) => x);
    expect(timedOut(e)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(r.seconds()).toBe(0);
  });
});

// (owner, sync log 8, an experiment) Google answers every request with a redirect to another host: the phone is told to open
// that connection at an opening or a return, while the first request runs.
describe('warming the connection to the redirect host', () => {
  type FakeLink = { rel: string; href: string; crossOrigin: string | null; attrs: Record<string, string>; setAttribute(k: string, v: string): void; remove(): void };
  /** a stand-in for `document`: the links in <head> */
  function fakeDoc() {
    const head: FakeLink[] = [];
    return {
      head: { appendChild: (l: FakeLink) => head.push(l) },
      createElement: (): FakeLink => {
        const l: FakeLink = { rel: '', href: '', crossOrigin: null, attrs: {}, setAttribute: (k, v) => void (l.attrs[k] = v), remove: () => void head.splice(head.indexOf(l), 1) };
        return l;
      },
      querySelectorAll: () => head.filter((l) => l.attrs['data-warm']),
      links: head,
    };
  }

  it('names Google\'s redirect host for a script address, nothing for any other server', () => {
    expect(redirectHosts('https://script.google.com/macros/s/abc/exec')).toEqual(['https://script.googleusercontent.com']);
    expect(redirectHosts('http://127.0.0.1:8787/x')).toEqual([]);
    expect(redirectHosts('not a url')).toEqual([]);
  });

  it('adds one anonymous preconnect hint, replaced (not piled up) at every opening or return', () => {
    const doc = fakeDoc();
    expect(warmConnections(doc, 'https://script.google.com/macros/s/abc/exec')).toBe(1);
    warmConnections(doc, 'https://script.google.com/macros/s/abc/exec');
    expect(doc.links).toHaveLength(1);
    expect(doc.links[0]).toMatchObject({ rel: 'preconnect', href: 'https://script.googleusercontent.com', crossOrigin: 'anonymous' });
    const other = fakeDoc();
    expect(warmConnections(other, 'http://127.0.0.1:8787/x')).toBe(0);
    expect(other.links).toHaveLength(0);
  });
});
