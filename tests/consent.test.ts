import { createHash, randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CONSENT_MAX, type Deps, handle } from '../src/server/core';
import { MemoryStore } from '../src/server/memory-store';
import type { ApiOk, ApiResponse } from '../src/shared/protocol';
import { T } from './helpers';

// (consent, owner 17-20 Dec 2026) each parent and permanent caregiver agrees to "פרטיות ותנאים" on their own phone; the
// server keeps one row per agreement in the sheet's "הסכמות" tab: who, when, which phone, which version, the usage box.

const KEY = 'family-key';
let store: MemoryStore;
let deps: Deps;

beforeEach(() => {
  store = new MemoryStore();
  store.setSettings({ ...store.getSettings(), parents: ['אמא', 'אבא'], babyName: 'Baby' });
  deps = {
    store,
    now: () => T('2026-12-20 21:00'),
    checkKey: (k) => k === KEY,
    withLock: (fn) => fn(),
    crypto: { hash: (s) => createHash('sha256').update(s, 'utf8').digest('hex'), newSecret: () => randomBytes(32).toString('hex') },
  };
});

const call = (req: Record<string, unknown>, key = KEY): ApiResponse => handle({ key, ...req }, deps);
const ok = (r: ApiResponse): ApiOk => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error} ${r.detail ?? ''}`);
  return r;
};
const agree = (extra: Record<string, unknown> = {}, key = KEY) => call({ action: 'consent', id: 'c1', user: 'אמא', install: 'p1', version: 1, usage: true, ...extra }, key);
const join = (role?: 'sitter', name = 'סבתא') => {
  const inv = ok(call({ action: 'peopleInvite', name, ...(role ? { role } : {}) }));
  return ok(handle({ action: 'join', secret: inv.code }, deps)).token!;
};

describe('consent', () => {
  it('a parent: one row with the time, the phone, the version and the usage box; a retried send is not stored twice', () => {
    ok(agree());
    expect(ok(agree())).toMatchObject({ duplicate: true });
    ok(agree({ id: 'c2', user: 'אבא', install: 'p2', usage: false }));
    expect(store.consents).toEqual([
      { id: 'c1', created: '2026-12-20 21:00', user: 'אמא', role: 'parent', install: 'p1', version: 1, usage: true },
      { id: 'c2', created: '2026-12-20 21:00', user: 'אבא', role: 'parent', install: 'p2', version: 1, usage: false },
    ]);
  });

  it('a caregiver is recorded under its own name and as a caregiver, whatever name the phone sent', () => {
    ok(agree({ user: 'אמא' }, join()));
    expect(store.consents[0]).toMatchObject({ user: 'סבתא', role: 'carer' });
  });

  it('a babysitter gets a notice, not this: refused', () => {
    expect(agree({}, join('sitter', 'דנה'))).toMatchObject({ ok: false });
    expect(store.consents).toEqual([]);
  });

  it('the tab is bounded: past the limit a new agreement is refused, a retried one still answers', () => {
    for (let i = 0; i < CONSENT_MAX; i++) store.consentAdd({ id: `x${i}`, created: '2026-12-20 20:00:00', user: 'אמא', role: 'parent', install: 'p1', version: 1, usage: true });
    expect(agree({ id: 'new' })).toMatchObject({ ok: false, error: 'too_many' });
    expect(ok(agree({ id: 'x5' })).duplicate).toBe(true);
    expect(store.consents).toHaveLength(CONSENT_MAX);
  });

  it('checks what it stores', () => {
    for (const bad of [{ version: 0 }, { version: 1.5 }, { version: '1' }, { usage: 'yes' }, { usage: undefined }, { install: '' }, { id: '' }, { id: '=HYPERLINK("x")' }, { install: '+1' }, { id: '-a' }, { install: 'a b' }])
      expect(agree(bad)).toMatchObject({ ok: false, error: 'bad_request' });
    expect(store.consents).toEqual([]);
  });

  it("the owner's admin key on a family's server cannot write one", () => {
    const fam = { ...deps, familyServer: true, checkAdmin: (k: string) => k === 'admin-key-1234' };
    expect(handle({ key: 'admin-key-1234', action: 'consent', id: 'c1', user: 'אמא', install: 'p1', version: 1, usage: true }, fam)).toMatchObject({ ok: false, error: 'unauthorized' });
  });
});
