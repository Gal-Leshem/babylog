import { describe, expect, it } from 'vitest';
import { agree, agreedNow, consentOf, loadConsent, sendConsent, usageAllowed, type ConsentKV } from '../src/app/consent';
import { DOC_VERSION } from '../src/app/privacyDoc';
import type { ApiRequest, ApiResponse } from '../src/shared/protocol';

// (consent, owner 17-20 Dec 2026) the phone's copy of its agreement: asked once, kept, sent until the server took it.
const mem = (): ConsentKV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const A = { url: 'https://a.example/exec', me: 'Parent One' };
let n = 0;
const id = () => `c${++n}`;

describe('phone consent', () => {
  it('nothing saved: not agreed and no usage counts', () => {
    const s = mem();
    expect(agreedNow(A, s)).toBe(false);
    expect(usageAllowed(A, s)).toBe(false);
    expect(agreedNow(null, s)).toBe(false);
  });

  it('round trip: an agreement is read back for the same server, at the current version, with its usage box', () => {
    const s = mem();
    agree(A, false, id, s);
    expect(loadConsent(s)).toMatchObject({ url: A.url, me: A.me, version: DOC_VERSION, usage: false, sent: false });
    expect(agreedNow(A, s)).toBe(true);
    expect(usageAllowed(A, s)).toBe(false);
    agree(A, true, id, s);
    expect(usageAllowed(A, s)).toBe(true);
  });

  it('another server asks again; a renamed person on the same server does not', () => {
    const s = mem();
    agree(A, true, id, s);
    expect(agreedNow({ ...A, url: 'https://b.example/exec' }, s)).toBe(false);
    expect(agreedNow({ ...A, me: 'Renamed' }, s)).toBe(true);
  });

  it('an agreement to an older version asks again', () => {
    const s = mem();
    s.setItem('bl.consent.v1', JSON.stringify({ ...A, version: DOC_VERSION - 1, usage: true, id: 'x', sent: true }));
    expect(agreedNow(A, s)).toBe(false);
    expect(usageAllowed(A, s)).toBe(true); // the old box still counts until the new answer
  });

  it('is sent once with its own id and the current name; a failure is sent again later', async () => {
    const s = mem();
    const c = agree(A, true, id, s);
    const asked: ApiRequest[] = [];
    let ok = false;
    const ask = async (r: ApiRequest): Promise<ApiResponse> => {
      asked.push(r);
      if (!ok) throw new Error('offline');
      return { ok: true } as ApiResponse;
    };
    expect(await sendConsent(A, 'inst1', ask, s)).toBe(false);
    expect(loadConsent(s)!.sent).toBe(false);
    ok = true;
    expect(await sendConsent({ ...A, me: 'Renamed' }, 'inst1', ask, s)).toBe(true);
    expect(asked[1]).toEqual({ action: 'consent', id: c.id, user: 'Renamed', install: 'inst1', version: DOC_VERSION, usage: true });
    expect(loadConsent(s)!.sent).toBe(true);
    expect(await sendConsent(A, 'inst1', ask, s)).toBe(true);
    expect(asked).toHaveLength(2); // not sent again
  });

  it('a change made while sending stays unsent', async () => {
    const s = mem();
    agree(A, true, id, s);
    const ask = async (): Promise<ApiResponse> => {
      agree(A, false, id, s); // the switch turned off while the first answer was on its way
      return { ok: true } as ApiResponse;
    };
    await sendConsent(A, 'i', ask, s);
    expect(loadConsent(s)).toMatchObject({ usage: false, sent: false });
  });

  it('a broken saved value is no agreement', () => {
    const s = mem();
    s.setItem('bl.consent.v1', '{bad');
    expect(consentOf(A, s)).toBeNull();
  });
});

describe('phone consent on a phone that keeps nothing', () => {
  it('an agreement holds while the app stays open, so the window does not come back at once', () => {
    const blocked: ConsentKV = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
    };
    agree(A, true, id, blocked);
    expect(agreedNow(A, blocked)).toBe(true);
  });
});
