import { createHash, randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Deps, handle } from '../src/server/core';
import { MemoryStore } from '../src/server/memory-store';
import type { ApiOk, ApiResponse } from '../src/shared/protocol';
import { currentName, withRename } from '../src/shared/people';
import { T } from './helpers';

// (F29 stage 1, owner 12 Dec 2026) permanent caregivers: their own keys, what they may do, renames. Spec: docs/F29_SPEC.md.

const KEY = 'family-key';
let now = T('2026-12-12 12:00');
let store: MemoryStore;
let deps: Deps;
let n = 0;

beforeEach(() => {
  now = T('2026-12-12 12:00');
  store = new MemoryStore();
  store.setSettings({ ...store.getSettings(), parents: ['אמא', 'אבא'], babyName: 'Baby' });
  deps = {
    store,
    now: () => now,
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
const id = () => `id${++n}`;
const invite = (name = 'סבתא') => ok(call({ action: 'peopleInvite', name }));
/** a caregiver's device: invited by a parent, joined with the code; its own key */
const carer = (name = 'סבתא') => {
  const inv = invite(name);
  const j = ok(handle({ action: 'join', secret: inv.code }, deps));
  return { key: j.token!, id: inv.people!.find((p) => p.name === name)!.id, code: inv.code! };
};
const hours = (h: number) => void (now += h * 3_600_000);

describe('joining', () => {
  it('a code gets a device its own key and the person`s name; the family key is unchanged', () => {
    const inv = invite();
    expect(inv.code).toMatch(/^[0-9a-f]{64}$/);
    expect(inv.settings?.carers).toEqual(['סבתא']);
    const j = ok(handle({ action: 'join', secret: inv.code }, deps));
    expect(j).toMatchObject({ name: 'סבתא', role: 'carer' });
    expect(j.token).toMatch(/^[0-9a-f]{64}$/);
    expect(j.token).not.toBe(KEY);
    expect(ok(call({ action: 'ping' }, j.token)).ok).toBe(true);
    expect(ok(call({ action: 'ping' })).ok).toBe(true); // the parents' key still works
  });

  it('only hashes are stored, never the code or the key', () => {
    const c = carer();
    const raw = JSON.stringify(store.people());
    expect(raw).not.toContain(c.code);
    expect(raw).not.toContain(c.key);
  });

  it('one code serves several devices of the person for 24 hours, then stops', () => {
    const inv = invite();
    ok(handle({ action: 'join', secret: inv.code }, deps));
    hours(23);
    ok(handle({ action: 'join', secret: inv.code }, deps));
    expect(ok(call({ action: 'people' })).people![0]!.devices).toBe(2);
    hours(1.01);
    expect(handle({ action: 'join', secret: inv.code }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
  });

  it('a wrong code, a cancelled code and a replaced code are refused', () => {
    expect(handle({ action: 'join', secret: 'nope' }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    const inv = invite();
    const pid = inv.people![0]!.id;
    const fresh = ok(call({ action: 'peopleNewCode', id: pid }));
    expect(handle({ action: 'join', secret: inv.code }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    ok(call({ action: 'peopleCancelCode', id: pid }));
    expect(handle({ action: 'join', secret: fresh.code }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    expect(ok(call({ action: 'people' })).people![0]!.inviteUntil).toBeUndefined();
  });

  it('a server without crypto refuses to join but serves the parents as before', () => {
    delete deps.crypto;
    expect(handle({ action: 'join', secret: 'x' }, deps)).toMatchObject({ ok: false, error: 'server_error' });
    expect(ok(call({ action: 'ping' })).ok).toBe(true);
  });
});

describe('what a caregiver may do', () => {
  it('its entries carry its name, whatever the phone sent (log, sync, awake, feedback)', () => {
    const c = carer();
    ok(call({ action: 'log', id: id(), type: 'diaper', detail: 'wet', start: '2026-12-12 11:00', user: 'אמא', source: 'app' }, c.key));
    ok(call({ action: 'sync', from: '2026-12-11', to: '2026-12-12', ops: [{ action: 'log', id: id(), type: 'diaper', detail: 'poop', start: '2026-12-12 11:10', user: 'אבא', source: 'app' }] }, c.key));
    ok(call({ action: 'asleep', id: 's1', start: '2026-12-12 11:20', user: 'אמא', source: 'app' }));
    ok(call({ action: 'awake', id: id(), end: '2026-12-12 11:50', user: 'אמא', source: 'app' }, c.key));
    ok(call({ action: 'feedback', id: id(), kind: 'idea', text: 'x', user: 'אמא' }, c.key));
    const rows = store.all();
    expect(rows.filter((e) => e.type === 'diaper').map((e) => e.user)).toEqual(['סבתא', 'סבתא']);
    expect(rows.find((e) => e.type === 'sleep')!.detail).toBe('woke:סבתא');
    expect(store.feedbackAll()[0]!.user).toBe('סבתא');
  });

  it('cannot change family settings, alone or inside a sync, nor people', () => {
    const c = carer();
    expect(call({ action: 'settings', set: { babyName: 'X' } }, c.key)).toEqual({ ok: false, error: 'forbidden' });
    const s = ok(call({ action: 'sync', from: '2026-12-11', to: '2026-12-12', ops: [{ action: 'settings', set: { babyName: 'X' } }] }, c.key));
    expect(s.results![0]).toMatchObject({ ok: false, error: 'forbidden' });
    expect(store.getSettings().babyName).toBe('Baby');
    for (const action of ['peopleInvite', 'peopleNewCode', 'peopleCancelCode', 'peopleRename', 'peopleRemove', 'usageTotals', 'usageDays'])
      expect(call({ action, id: c.id, name: 'Y' }, c.key)).toEqual({ ok: false, error: 'forbidden' });
  });

  it('reads the settings and the people list, but never the sheet`s link', () => {
    store.sheetUrl = () => 'https://example.invalid/sheet';
    const c = carer();
    expect(ok(call({ action: 'settings' })).sheetUrl).toBe('https://example.invalid/sheet');
    const r = ok(call({ action: 'settings' }, c.key));
    expect(r.settings?.carers).toEqual(['סבתא']);
    expect(r.sheetUrl).toBeUndefined();
    expect(ok(call({ action: 'people' }, c.key)).people!.map((p) => p.name)).toEqual(['סבתא']);
  });

  it('on a family server: feedback send-only, as the family`s own key', () => {
    deps.familyServer = true;
    const c = carer();
    expect(call({ action: 'feedbackList' }, c.key)).toEqual({ ok: false, error: 'send_only' });
    expect(ok(call({ action: 'feedback', id: id(), kind: 'bug', text: 'x', user: 'a' }, c.key)).sendOnly).toBe(true);
  });

  it('removing the person cuts off every one of its devices at once; its entries stay', () => {
    const inv = invite();
    const a = ok(handle({ action: 'join', secret: inv.code }, deps)).token!;
    const b = ok(handle({ action: 'join', secret: inv.code }, deps)).token!;
    ok(call({ action: 'log', id: 'x1', type: 'diaper', detail: 'wet', start: '2026-12-12 11:00', user: 'z', source: 'app' }, a));
    const r = ok(call({ action: 'peopleRemove', id: inv.people![0]!.id }));
    expect(r.people).toEqual([]);
    expect(r.settings?.carers).toEqual([]);
    expect(call({ action: 'ping' }, a)).toEqual({ ok: false, error: 'unauthorized' });
    expect(call({ action: 'ping' }, b)).toEqual({ ok: false, error: 'unauthorized' });
    expect(store.find('x1')!.user).toBe('סבתא');
  });
});

describe('people: limits and names', () => {
  it('at most two caregivers; a parent`s name is refused, any other name is the parents` choice (owner, 13 Dec)', () => {
    invite('סבתא');
    expect(call({ action: 'peopleInvite', name: 'אמא' })).toMatchObject({ ok: false, error: 'name_taken' });
    expect(call({ action: 'peopleInvite', name: ' ' })).toMatchObject({ ok: false, error: 'bad_request' });
    invite('סבתא'); // the same name twice: fine, its entries are one person's
    expect(call({ action: 'peopleInvite', name: 'דודה' })).toMatchObject({ ok: false, error: 'too_many' });
  });

  it('a parent cannot take a caregiver`s name', () => {
    invite('סבתא');
    expect(call({ action: 'settings', set: { parents: ['סבתא', 'אבא'] } })).toMatchObject({ ok: false, error: 'name_taken' });
  });

  it('a caregiver renamed: its devices log under the new name, old entries show it (renamed map)', () => {
    const c = carer('מטפל/ת 1');
    ok(call({ action: 'log', id: 'old', type: 'diaper', detail: 'wet', start: '2026-12-12 11:00', user: 'z', source: 'app' }, c.key));
    const r = ok(call({ action: 'peopleRename', id: c.id, name: 'סבתא' }));
    expect(r.settings?.carers).toEqual(['סבתא']);
    expect(r.settings?.renamed).toEqual({ 'מטפל/ת 1': 'סבתא' });
    ok(call({ action: 'log', id: 'new', type: 'diaper', detail: 'wet', start: '2026-12-12 11:30', user: 'z', source: 'app' }, c.key));
    expect(store.find('new')!.user).toBe('סבתא');
    expect(currentName(store.find('old')!.user, store.getSettings().renamed)).toBe('סבתא');
    // (owner, 13 Dec) the old name may be given again: it is somebody's current name, and its entries show under it
    const again = ok(call({ action: 'peopleInvite', name: 'מטפל/ת 1' }));
    expect(again.settings?.renamed).toBeUndefined();
    expect(currentName(store.find('old')!.user, store.getSettings().renamed)).toBe('מטפל/ת 1');
  });

  it('a parent renamed is recorded too (owner, 12 Dec: the history shows the new name)', () => {
    const r = ok(call({ action: 'settings', set: { parents: ['אמא', 'אבי'] } }));
    expect(r.settings?.renamed).toEqual({ אבא: 'אבי' });
    // a swap is not a rename
    const s = ok(call({ action: 'settings', set: { parents: ['אבי', 'אמא'] } }));
    expect(s.settings?.renamed).toEqual({ אבא: 'אבי' });
  });

  it('people changes move the revision (the other phones learn the names)', () => {
    const before = store.revision();
    invite();
    expect(store.revision()).not.toBe(before);
  });
});

describe('currentName / withRename', () => {
  it('follows a chain, and a name taken back stops being an old name', () => {
    let r = withRename(undefined, 'a', 'b');
    r = withRename(r, 'b', 'c');
    expect(r).toEqual({ a: 'c', b: 'c' });
    expect(currentName('a', r)).toBe('c');
    r = withRename(r, 'c', 'a');
    expect(currentName('a', r)).toBe('a');
    expect(currentName('b', r)).toBe('a');
    expect(currentName('x', r)).toBe('x');
  });
  it('a cycle written by hand cannot hang', () => {
    expect(currentName('a', { a: 'b', b: 'a' })).toMatch(/^[ab]$/);
  });
});

describe('(F29) the phone: caregiver codes and current names', () => {
  it('a BL2 code carries the server and the secret, and is never read as a family code (or the other way)', async () => {
    const { decodeCarerCode, decodeSetupCode, encodeCarerCode, encodeSetupCode } = await import('../src/app/config');
    const url = 'https://script.google.com/macros/s/ABC/exec';
    const code = encodeCarerCode(url, 's'.repeat(64));
    expect(code.startsWith('BL2.')).toBe(true);
    expect(decodeCarerCode(` ${code}\n`)).toEqual({ url, secret: 's'.repeat(64) });
    expect(decodeSetupCode(code)).toBeNull();
    expect(decodeCarerCode(encodeSetupCode(url, 'k'.repeat(64)))).toBeNull();
    expect(decodeCarerCode('BL2.not-base64!')).toBeNull();
  });
  it('the screens show every entry under its current name, the "woke:" detail too; nothing renamed: the same array', async () => {
    const { withCurrentNames } = await import('../src/app/engine');
    const { WOKE_PREFIX } = await import('../src/shared/domain');
    const ev = (user: string, detail = '') => ({ id: user + detail, type: 'sleep', detail, start: '2026-12-12 10:00', user, source: 'app' }) as never;
    const events = [ev('a'), ev('c'), ev('c', `${WOKE_PREFIX}a`)];
    expect(withCurrentNames(events, undefined)).toBe(events);
    expect(withCurrentNames(events, {})).toBe(events);
    const out = withCurrentNames(events, { a: 'b' }) as unknown as { user: string; detail: string }[];
    expect(out.map((e) => e.user)).toEqual(['b', 'c', 'c']);
    expect(out[2]?.detail).toBe(`${WOKE_PREFIX}b`);
    expect(out[1]).toBe(events[1]); // untouched entries keep their identity
  });
});

describe('(F29) after the security review', () => {
  it('a caregiver cannot log or edit a sleep as woken by a parent: the server names the caregiver', () => {
    const c = carer();
    const start = '2026-12-12 09:00';
    const logged = ok(call({ action: 'log', id: 's1', type: 'sleep', start, end: '2026-12-12 10:00', detail: 'woke:אמא', user: 'אמא', source: 'app' }, c.key));
    expect(logged.event).toMatchObject({ user: 'סבתא', detail: 'woke:סבתא' });
    // a parent's sleep that a parent ended: the caregiver's edit keeps that parent; a new name is refused (its own instead)
    ok(call({ action: 'log', id: 's2', type: 'sleep', start: '2026-12-12 06:00', end: '2026-12-12 07:00', detail: 'woke:אבא', user: 'אבא', source: 'app' }));
    expect(ok(call({ action: 'update', id: 's2', patch: { end: '2026-12-12 07:10', detail: 'woke:אבא' } }, c.key)).event?.detail).toBe('woke:אבא');
    expect(ok(call({ action: 'update', id: 's2', patch: { detail: 'woke:אמא' } }, c.key)).event?.detail).toBe('woke:סבתא');
    // inside a sync too
    const s = ok(call({ action: 'sync', from: '2026-12-11', to: '2026-12-12', ops: [{ action: 'log', id: 's3', type: 'sleep', start: '2026-12-12 04:00', end: '2026-12-12 05:00', detail: 'woke:אבא', user: 'אבא', source: 'app' }] }, c.key));
    expect(s.results?.[0]).toMatchObject({ ok: true });
    expect(store.all().find((e) => e.id === 's3')).toMatchObject({ user: 'סבתא', detail: 'woke:סבתא' });
  });

  it('a caregiver cannot clear the feedback list', () => {
    const c = carer();
    expect(call({ action: 'feedbackClear' }, c.key)).toMatchObject({ ok: false, error: 'forbidden' });
  });

  it('a wrong code is refused without taking the lock; the family key is never hashed', () => {
    let locks = 0;
    let hashes = 0;
    const real = deps.crypto!;
    deps = { ...deps, withLock: (fn) => (locks++, fn()), crypto: { ...real, hash: (s) => (hashes++, real.hash(s)) } };
    invite();
    locks = 0;
    hashes = 0;
    expect(handle({ action: 'join', secret: 'x'.repeat(64) }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    expect(locks).toBe(0);
    ok(call({ action: 'ping' }));
    ok(call({ action: 'sync', from: '2026-12-11', to: '2026-12-12', ops: [{ action: 'log', id: id(), type: 'diaper', detail: 'wet', start: '2026-12-12 11:00', user: 'אמא', source: 'app' }] }));
    expect(hashes).toBe(1); // the join's own
  });

  it('a parent`s name, now or before, is the parent`s alone (owner, 13 Dec); taking one`s own back is fine', () => {
    ok(call({ action: 'settings', set: { parents: ['אמא', 'אבי'] } })); // אבא -> אבי
    expect(store.getSettings().renamed).toEqual({ אבא: 'אבי' });
    expect(call({ action: 'peopleInvite', name: 'אבא' })).toMatchObject({ ok: false, error: 'name_taken' });
    expect(call({ action: 'peopleInvite', name: 'אבי' })).toMatchObject({ ok: false, error: 'name_taken' });
    expect(call({ action: 'settings', set: { parents: ['אבא', 'אבי'] } })).toMatchObject({ ok: false, error: 'name_taken' });
    ok(call({ action: 'settings', set: { parents: ['אמא', 'אבא'] } })); // back to his own name
    expect(store.getSettings().renamed ?? {}).toEqual({ אבי: 'אבא' });
    const c = carer('סבתא');
    ok(call({ action: 'peopleRename', id: c.id, name: 'Grandma' }));
    expect(call({ action: 'settings', set: { parents: ['סבתא', 'אבא'] } })).toMatchObject({ ok: false, error: 'name_taken' });
    ok(call({ action: 'peopleRename', id: c.id, name: 'סבתא' })); // her own former name
  });

  it('a malformed person in PEOPLE (a hand edit) is left out instead of failing every request', async () => {
    const { parsePeople } = await import('../src/server/people');
    const good = { id: 'a', name: 'סבתא', role: 'carer', created: 1, devices: [{ h: 'x', created: 1 }] };
    expect(parsePeople(JSON.stringify({ v: 1, people: [good, { id: 'b', name: 'x', role: 'carer' }, null] })).people).toEqual([good]);
    expect(parsePeople('{nope').people).toEqual([]);
  });

  it('renames are capped (they ride in the cached settings): the oldest go first', async () => {
    const { RENAMED_MAX } = await import('../src/shared/people');
    let r: Record<string, string> = {};
    for (let i = 0; i < RENAMED_MAX + 5; i++) r = withRename(r, `n${i}`, `n${i + 1}`);
    expect(Object.keys(r)).toHaveLength(RENAMED_MAX);
    expect(currentName('n24', r)).toBe('n25');
    expect('n0' in r).toBe(false);
  });
});

describe('(F29 stage 2) the babysitter', () => {
  const sitterInvite = (name = 'דנה', key = KEY) => ok(call({ action: 'peopleInvite', role: 'sitter', name }, key));
  const sitter = (name = 'דנה', key = KEY) => {
    const inv = sitterInvite(name, key);
    const j = ok(handle({ action: 'join', secret: inv.code }, deps));
    return { key: j.token!, id: inv.people!.find((p) => p.name === name && p.role === 'sitter')!.id, code: inv.code!, ends: j.ends };
  };
  const logAs = (key: string, extra: Record<string, unknown> = {}) =>
    call({ action: 'log', id: id(), type: 'diaper', detail: 'wet', start: '2026-12-12 11:50', user: 'אמא', source: 'app', ...extra }, key);

  it('a link works once: the first phone gets 24 hours, another phone is told the link was opened', () => {
    const inv = sitterInvite();
    const j = ok(handle({ action: 'join', secret: inv.code }, deps));
    expect(j).toMatchObject({ name: 'דנה', role: 'sitter', ends: '2026-12-13 12:00' });
    expect(handle({ action: 'join', secret: inv.code }, deps)).toMatchObject({ ok: false, error: 'link_used' });
    expect(handle({ action: 'join', secret: 'z'.repeat(64) }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    const row = ok(call({ action: 'people' })).people!.find((p) => p.role === 'sitter')!;
    expect(row).toMatchObject({ name: 'דנה', devices: 1, ends: '2026-12-13 12:00' });
    expect(row.inviteUntil).toBeUndefined(); // opened: no "בתוקף עד" for the link
  });

  it('access ends 24 hours after the link was made, opened or not; revoking ends it at once', () => {
    const late = sitterInvite('בייביסיטר 1');
    hours(24);
    expect(handle({ action: 'join', secret: late.code }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    const s = sitter();
    expect(ok(call({ action: 'ping' }, s.key)).ok).toBe(true);
    hours(23.99);
    expect(ok(logAs(s.key)).event?.user).toBe('דנה');
    hours(0.02);
    expect(call({ action: 'ping' }, s.key)).toMatchObject({ ok: false, error: 'access_ended' });
    const t = sitter('שירה');
    ok(call({ action: 'peopleRemove', id: t.id }));
    expect(call({ action: 'sync', from: '2026-12-12', to: '2026-12-14', ops: [] }, t.key)).toMatchObject({ ok: false, error: 'access_ended' });
    expect(ok(call({ action: 'people' })).people!.filter((p) => p.role === 'sitter')).toEqual([]); // ended ones are not listed
  });

  it('at most two at once; a caregiver may invite and revoke babysitters, not caregivers', () => {
    const c = carer();
    const s = sitter('דנה', c.key);
    sitterInvite('שירה');
    expect(call({ action: 'peopleInvite', role: 'sitter', name: 'נוי' })).toMatchObject({ ok: false, error: 'too_many' });
    ok(call({ action: 'peopleRemove', id: s.id }, c.key));
    sitterInvite('נוי');
    expect(call({ action: 'peopleInvite', name: 'סבא' }, c.key)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'peopleRemove', id: c.id }, c.key)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'peopleNewCode', id: c.id }, c.key)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'peopleRename', id: c.id, name: 'x' }, c.key)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'peopleInvite', role: 'sitter', name: 'אמא' })).toMatchObject({ ok: false, error: 'name_taken' });
  });

  it('"העתקת הקישור" before it is opened makes a new link with the same end; after, it is refused', () => {
    const inv = sitterInvite();
    const sid = inv.people!.find((p) => p.role === 'sitter')!.id;
    hours(2);
    const again = ok(call({ action: 'peopleNewCode', id: sid }));
    expect(handle({ action: 'join', secret: inv.code }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
    expect(ok(handle({ action: 'join', secret: again.code }, deps)).ends).toBe('2026-12-13 12:00');
    expect(call({ action: 'peopleNewCode', id: sid })).toMatchObject({ ok: false, error: 'link_used' });
  });

  it('may do only its own work: no settings, people, visit questions, usage numbers or feedback list; no sheet link', () => {
    const s = sitter();
    for (const r of [
      { action: 'settings', set: { babyName: 'X' } },
      { action: 'people' },
      { action: 'peopleInvite', role: 'sitter', name: 'x' },
      { action: 'visitList' },
      { action: 'visitAdd', id: id(), text: 'q' },
      { action: 'usageDays' },
      { action: 'status' },
      { action: 'listRange', from: '2026-12-01', to: '2026-12-12' },
    ])
      expect(call(r, s.key), JSON.stringify(r)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'feedbackList' }, s.key)).toMatchObject({ ok: false, error: 'send_only' });
    const read = ok(call({ action: 'settings' }, s.key));
    expect(read.settings?.babyName).toBe('Baby');
    expect(read.sheetUrl).toBeUndefined();
    const sy = ok(call({ action: 'sync', from: '2026-12-11', to: '2026-12-12', ops: [{ action: 'settings', set: { babyName: 'X' } }] }, s.key));
    expect(sy.results?.[0]).toMatchObject({ ok: false, error: 'forbidden' });
  });

  it('its name on what it writes; its feedback is signed as a babysitter`s and send-only', () => {
    const s = sitter();
    expect(ok(logAs(s.key)).event?.user).toBe('דנה');
    const f = ok(call({ action: 'feedback', id: id(), kind: 'bug', text: 'x', user: 'אמא' }, s.key));
    expect(f.item?.user).toBe('דנה (בייביסיטר)');
    expect(f.sendOnly).toBe(true);
  });

  it('(owner, F30) sees no pumps and cannot log one or turn an entry into one', () => {
    ok(call({ action: 'log', id: 'p1', type: 'pump', detail: 'left:90', start: '2026-12-12 11:40', user: 'אמא', source: 'app' }));
    ok(call({ action: 'log', id: 'd1', type: 'diaper', detail: 'wet', start: '2026-12-12 11:45', user: 'אמא', source: 'app' }));
    const s = sitter();
    const ids = (r: ApiOk) => (r.events ?? r.changes ?? []).map((e) => e.id).sort();
    expect(ids(ok(call({ action: 'list', from: '2026-12-01', to: '2026-12-12' }, s.key)))).toEqual(['d1']);
    expect(ids(ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', ops: [] }, s.key)))).toEqual(['d1']);
    expect(logAs(s.key, { type: 'pump', detail: 'right' })).toMatchObject({ ok: false, error: 'forbidden' });
    const mine = ok(logAs(s.key)).event!;
    expect(call({ action: 'update', id: mine.id, patch: { type: 'pump', detail: 'right' } }, s.key)).toMatchObject({ ok: false, error: 'forbidden' });
    const again = ok(call({ action: 'log', id: 'p1', type: 'pump', detail: 'left:90', start: '2026-12-12 11:40', user: 'אמא', source: 'app' }, s.key));
    expect(again.event).toBeUndefined(); // a repeated id does not hand the pump back either
    const rev = ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', ops: [] }, s.key)).rev;
    ok(call({ action: 'log', id: 'p2', type: 'pump', detail: 'both', start: '2026-12-12 11:55', user: 'אמא', source: 'app' }));
    ok(call({ action: 'update', id: 'd1', patch: { note: 'n' } }));
    expect(ids(ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', rev, delta: true, ops: [] }, s.key)))).toEqual(['d1']);
    const op = ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', ops: [{ action: 'log', id: id(), type: 'pump', detail: 'left', start: '2026-12-12 11:58', user: 'דנה', source: 'app' }] }, s.key));
    expect(op.results?.[0]).toMatchObject({ ok: false, error: 'forbidden' });
  });

  it('sees only the last 48 hours (an open sleep however old)', () => {
    ok(call({ action: 'log', id: 'old', type: 'diaper', detail: 'wet', start: '2026-12-10 11:00', user: 'אמא', source: 'app' }));
    ok(call({ action: 'log', id: 'edge', type: 'diaper', detail: 'wet', start: '2026-12-10 12:30', user: 'אמא', source: 'app' }));
    ok(call({ action: 'asleep', id: 'nap', start: '2026-12-09 20:00', user: 'אמא', source: 'app' }));
    const s = sitter();
    const ids = (r: ApiOk) => (r.events ?? r.changes ?? []).map((e) => e.id).sort();
    expect(ids(ok(call({ action: 'list', from: '2026-12-01', to: '2026-12-12' }, s.key)))).toEqual(['edge', 'nap']);
    expect(ids(ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', ops: [] }, s.key)))).toEqual(['edge', 'nap']);
    const rev = ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', ops: [] }, s.key)).rev;
    ok(call({ action: 'update', id: 'old', patch: { note: 'n' } }));
    ok(call({ action: 'update', id: 'edge', patch: { note: 'n' } }));
    expect(ids(ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', rev, delta: true, ops: [] }, s.key)))).toEqual(['edge']);
  });

  it('(security review) a repeated write answers without an entry older than 48 hours, or the words about it', () => {
    ok(call({ action: 'log', id: 'old', type: 'diaper', detail: 'poop', start: '2026-12-09 11:00', user: 'אמא', source: 'app' }));
    const s = sitter();
    const again = ok(call({ action: 'log', id: 'old', type: 'diaper', detail: 'wet', start: '2026-12-12 11:50', user: 'x', source: 'siri' }, s.key));
    expect(again.duplicate).toBe(true);
    expect(again.event).toBeUndefined();
    expect(again.speech).toBeUndefined();
    const sy = ok(call({ action: 'sync', from: '2026-12-12', to: '2026-12-12', ops: [{ action: 'log', id: 'old', type: 'diaper', detail: 'wet', start: '2026-12-12 11:50' }] }, s.key));
    expect(sy.results?.[0]).toMatchObject({ ok: true, duplicate: true });
    expect((sy.results?.[0] as ApiOk).event).toBeUndefined();
    // its own recent entry, sent again, still comes back
    const mine = ok(logAs(s.key)).event!;
    expect(ok(call({ action: 'log', id: mine.id, type: 'diaper', detail: 'wet', start: mine.start }, s.key)).event?.id).toBe(mine.id);
  });

  it('(review) the deletion of an old open sleep reaches its phone', () => {
    ok(call({ action: 'asleep', id: 'nap', start: '2026-12-09 20:00', user: 'אמא', source: 'app' }));
    const s = sitter();
    const rev = ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', ops: [] }, s.key)).rev;
    ok(call({ action: 'delete', id: 'nap' }));
    const d = ok(call({ action: 'sync', from: '2026-12-01', to: '2026-12-12', rev, delta: true, ops: [] }, s.key));
    expect(d.changes?.map((e) => [e.id, !!e.deleted])).toEqual([['nap', true]]);
  });

  it('(review) the same phone may ask again with its own value when the answer was lost; no other phone', () => {
    const inv = sitterInvite();
    const lost = ok(handle({ action: 'join', secret: inv.code, nonce: 'phone-a' }, deps));
    expect(handle({ action: 'join', secret: inv.code, nonce: 'phone-b' }, deps)).toMatchObject({ ok: false, error: 'link_used' });
    expect(handle({ action: 'join', secret: inv.code }, deps)).toMatchObject({ ok: false, error: 'link_used' });
    const again = ok(handle({ action: 'join', secret: inv.code, nonce: 'phone-a' }, deps));
    expect(again.ends).toBe('2026-12-13 12:00');
    expect(call({ action: 'ping' }, lost.token!)).toMatchObject({ ok: false, error: 'unauthorized' }); // the key never received
    expect(ok(call({ action: 'ping' }, again.token!)).ok).toBe(true);
    expect(ok(call({ action: 'people' })).people!.find((p) => p.role === 'sitter')!.devices).toBe(1);
    hours(24);
    expect(handle({ action: 'join', secret: inv.code, nonce: 'phone-a' }, deps)).toMatchObject({ ok: false, error: 'invite_invalid' });
  });

  it('(security review) invite and revoke over and over keeps the people property small', () => {
    const opened = sitter('דנה');
    for (let i = 0; i < 30; i++) {
      const s = i % 2 ? sitter(`ב${i}`) : { id: sitterInvite(`ב${i}`).people!.find((p) => p.name === `ב${i}`)!.id };
      ok(call({ action: 'peopleRemove', id: s.id }));
    }
    const sitters = store.people().people.filter((p) => p.role === 'sitter');
    expect(sitters.length).toBeLessThanOrEqual(5); // the one with access, and at most four ended ones (all opened)
    expect(sitters.every((p) => p.devices.length)).toBe(true);
    expect(ok(call({ action: 'ping' }, opened.key)).ok).toBe(true);
  });

  it('(review) a babysitter keeps its name and its link goes with its access: no rename, no "cancel code"', () => {
    const inv = sitterInvite();
    const sid = inv.people!.find((p) => p.role === 'sitter')!.id;
    expect(call({ action: 'peopleRename', id: sid, name: 'נוי' })).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'peopleCancelCode', id: sid })).toMatchObject({ ok: false, error: 'forbidden' });
  });

  it('(security review) names are cleaned: an invisible mark does not pass for a parent`s name', () => {
    expect(call({ action: 'peopleInvite', role: 'sitter', name: 'אמא\u200f' })).toMatchObject({ ok: false, error: 'name_taken' });
    expect(call({ action: 'peopleInvite', name: '\u200eאמא' })).toMatchObject({ ok: false, error: 'name_taken' });
    const r = sitterInvite('  דנה   כהן ');
    expect(r.people!.some((p) => p.name === 'דנה כהן')).toBe(true);
  });

  it('(spec 6.1) every sync answer of a parent or a caregiver says how many babysitters have access, "nothing new" too', () => {
    const c = carer();
    const sync = (key = KEY, extra = {}) => ok(call({ action: 'sync', from: '2026-12-12', to: '2026-12-12', ops: [], ...extra }, key));
    const rev = sync().rev;
    expect(sync().sitters).toBeUndefined();
    const s = sitter();
    const quiet = sync(KEY, { rev });
    expect(quiet.unchanged).toBe(true);
    expect(quiet.sitters).toBe(1);
    expect(sync(c.key).sitters).toBe(1);
    expect(sync(s.key).sitters).toBeUndefined(); // not on the babysitter's own phone
    expect(ok(call({ action: 'ping' })).sitters).toBeUndefined(); // only `sync`
    ok(call({ action: 'peopleRemove', id: s.id }));
    expect(sync(KEY, { rev }).sitters).toBeUndefined();
  });

  it('(review) its access ends on the whole minute its phone was told', () => {
    now += 30_000; // the link made at 12:00:30
    const s = sitter();
    expect(s.ends).toBe('2026-12-13 12:00');
    now = T('2026-12-13 12:00') - 1;
    expect(ok(call({ action: 'ping' }, s.key)).ok).toBe(true);
    now += 1;
    expect(call({ action: 'ping' }, s.key)).toMatchObject({ ok: false, error: 'access_ended' });
  });

  it('edits and deletes only its own entries, up to 6 hours after logging; a refused op does not block the others', () => {
    const s = sitter();
    const mine = ok(logAs(s.key)).event!.id;
    const parents = ok(logAs(KEY, { user: 'אמא' })).event!.id;
    expect(call({ action: 'update', id: parents, patch: { note: 'x' } }, s.key)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'delete', id: parents }, s.key)).toMatchObject({ ok: false, error: 'forbidden' });
    hours(5.9);
    const sy = ok(call({ action: 'sync', from: '2026-12-12', to: '2026-12-12', ops: [
      { action: 'delete', id: parents },
      { action: 'update', id: mine, patch: { note: 'ok' } },
    ] }, s.key));
    expect(sy.results?.map((r) => r.ok)).toEqual([false, true]);
    hours(0.2);
    expect(call({ action: 'delete', id: mine }, s.key)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(ok(call({ action: 'delete', id: mine })).ok).toBe(true); // a parent may
  });
});
