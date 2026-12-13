import type { ApiRequest, ApiResponse } from '../shared/protocol';

/** The request could not be completed or the answer was not an API answer: safe to retry later. */
export class NetworkError extends Error {}

export interface Endpoint {
  url: string;
  key: string;
}

export type FetchLike = typeof fetch;

/**
 * `keepalive`: the request should be finished by the browser even if the app is closed or the phone locked right after
 * (used for requests that carry the parents' entries).
 */
export async function callApi(
  ep: Endpoint,
  req: ApiRequest,
  fetchImpl: FetchLike = fetch,
  timeoutMs = 20_000,
  keepalive = false,
  meta?: { bytes?: number },
  cancel?: AbortSignal,
): Promise<ApiResponse> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const stop = () => ctrl.abort();
  if (cancel) {
    if (cancel.aborted) stop();
    else cancel.addEventListener('abort', stop, { once: true });
  }
  try {
    // text/plain keeps this a "simple" request, which Apps Script answers without a CORS preflight.
    const res = await fetchImpl(ep.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...req, key: ep.key }),
      redirect: 'follow',
      signal: ctrl.signal,
      ...(keepalive ? { keepalive: true } : {}),
    });
    const text = await res.text();
    if (meta) meta.bytes = text.length;
    try {
      const parsed = JSON.parse(text) as ApiResponse;
      if (typeof parsed !== 'object' || parsed === null || typeof parsed.ok !== 'boolean') throw new Error('shape');
      // (F29 stage 2) a babysitter whose access ended: the engine stops as for a key that no longer works; the screen tells
      // the two apart by the role
      if (!parsed.ok && parsed.error === 'access_ended') return { ok: false, error: 'unauthorized', detail: 'access_ended' };
      return parsed;
    } catch {
      throw new NetworkError(`unexpected answer (HTTP ${res.status})`);
    }
  } catch (e) {
    if (e instanceof NetworkError) throw e;
    throw new NetworkError(e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', stop);
  }
}

/** A request given up on because the time ran out (as opposed to one the network refused at once). */
export const timedOut = (e: unknown): boolean => e instanceof Error && /abort/i.test(e.message);

/**
 * (owner, 9 Dec 2026, after a sync log with four requests stuck for 10 to 20 s between answers of 1.5 s) The same request sent
 * a second time when the first has had no answer after `secondAfterMs`: whichever answers first is taken and the other is
 * cancelled. One second request at most; both end at the first one's time limit. Safe because every operation has an id (the
 * server writes it once). A first request that fails at once (no network) fails as before, with no second one.
 * `onSecond` is told when the second request goes out. No second request while the app is hidden (`canSend`): nothing is sent
 * then except by the beacon on leaving (the first one, with entries, is keepalive and finishes by itself).
 */
export async function callWithSecond(
  ep: Endpoint,
  req: ApiRequest,
  fetchImpl: FetchLike,
  timeoutMs: number,
  secondAfterMs: number,
  keepalive: boolean,
  meta: { bytes?: number },
  onSecond: () => void,
  canSend: () => boolean = () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
): Promise<{ res: ApiResponse; second: 'none' | 'first' | 'second' }> {
  const cancels = [new AbortController(), new AbortController()];
  const metas: { bytes?: number }[] = [{}, {}];
  let sent = 1;
  return new Promise((resolve, reject) => {
    let done = false;
    let failed = 0;
    let firstError: unknown = null;
    const fail = (e: unknown) => {
      failed++;
      if (firstError === null || (timedOut(e) && !timedOut(firstError))) firstError = e; // a hang says more than a refusal
      if (failed < sent || done) return;
      done = true;
      clearTimeout(timer);
      reject(firstError);
    };
    const win = (i: number, res: ApiResponse) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cancels[1 - i]!.abort();
      if (metas[i]!.bytes !== undefined) meta.bytes = metas[i]!.bytes;
      resolve({ res, second: sent === 1 ? 'none' : i === 0 ? 'first' : 'second' });
    };
    const start = (i: number, limitMs: number) =>
      callApi(ep, req, fetchImpl, limitMs, keepalive, metas[i], cancels[i]!.signal).then(
        (res) => win(i, res),
        (e) => fail(e),
      );
    const timer = setTimeout(() => {
      if (done || !canSend()) return;
      sent = 2;
      onSecond();
      void start(1, Math.max(1, timeoutMs - secondAfterMs));
    }, secondAfterMs);
    void start(0, timeoutMs);
  });
}

/**
 * Hands a request to the browser to deliver on its own, with no answer expected: for the moment the app is being left.
 * Returns false when the browser cannot or will not take it.
 */
export function sendAway(ep: Endpoint, req: ApiRequest): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return false;
    // text/plain: no preflight, the same shape as an ordinary request
    return navigator.sendBeacon(ep.url, new Blob([JSON.stringify({ ...req, key: ep.key })], { type: 'text/plain;charset=utf-8' }));
  } catch {
    return false;
  }
}

/**
 * (owner, sync log 8, an experiment) Every request is a POST to the script's address, answered by a redirect to another
 * Google host where the answer waits (`redirect: 'follow'`): after a long pause the phone opens that second connection only
 * once the first answer is back. Hinting it at an opening or a return lets the phone open it while the first request runs.
 * Only Google's own address has such a host; any other server (the test mock) gets no hint.
 */
export function redirectHosts(url: string): string[] {
  try {
    return new URL(url).host === 'script.google.com' ? ['https://script.googleusercontent.com'] : [];
  } catch {
    return [];
  }
}

/** the part of `document` used here (the unit tests pass a small stand-in) */
interface WarmLink {
  rel: string;
  href: string;
  crossOrigin: string | null;
  setAttribute(name: string, value: string): void;
}
export interface WarmDoc<L extends WarmLink> {
  head: { appendChild(n: L): unknown };
  createElement(tag: 'link'): L;
  querySelectorAll(sel: string): ArrayLike<{ remove(): void }>;
}

export function warmConnections<L extends WarmLink>(doc: WarmDoc<L>, url: string): number {
  const hosts = redirectHosts(url);
  if (!hosts.length) return 0;
  const old = doc.querySelectorAll('link[data-warm]');
  for (let i = 0; i < old.length; i++) old[i]!.remove();
  for (const href of hosts) {
    const link = doc.createElement('link');
    link.rel = 'preconnect';
    link.href = href;
    link.crossOrigin = 'anonymous'; // the requests carry no cookies: a hint without this opens a connection they cannot use
    link.setAttribute('data-warm', '1');
    doc.head.appendChild(link);
  }
  return hosts.length;
}
