import { createHash, randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { type Deps, handle } from '../src/server/core';
import { MemoryStore } from '../src/server/memory-store';
import type { ApiOk, ApiRequest, ApiResponse } from '../src/shared/protocol';
import { WIDGET_TEXT_MAX, widgetIds } from '../src/shared/widget';
import { DEFAULT_SETTINGS, type BabyEvent, type Settings } from '../src/shared/types';
import { allQuestions } from '../src/app/questions';
import { feedingOf } from '../src/shared/bottle';
import { insights } from '../src/shared/insights';
import { moreAnswers } from '../src/shared/questions-data';
import { widgetLine, widgetSig } from '../src/app/widgetLines';
import { WIDGET_KEY, WIDGET_REFRESH_MS, linesNow, widgetDue, widgetTick } from '../src/app/widgetSync';
import type { KV } from '../src/app/storage';
import { formatLocal } from '../src/shared/tz';
import { T, ev } from './helpers';

// (F33, owner 21 Dec 2026) insights in each parent's iPhone widget: the marks (per parent, in Settings), what the server takes
// for the "Widget" tab, the short lines, and when a phone writes them.

const KEY = 'family-key';
let now = T('2026-12-21 12:00');
let store: MemoryStore;
let deps: Deps;

beforeEach(() => {
  now = T('2026-12-21 12:00');
  store = new MemoryStore();
  store.setSettings({ ...store.getSettings(), parents: ['Parent One', 'Parent Two'] });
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
const line = (p: Record<string, unknown> = {}) => ({ id: 'nextFeed', cat: 'feed', q: 'ההאכלה הבאה צפויה', v: 'בסביבות 13:40', until: now + 2 * 3_600_000, ...p });

describe('the marks: Settings.widgetQs1 / widgetQs2, one per parent', () => {
  it('up to 2 known question ids for each parent; more, unknown or repeated ones are refused', () => {
    expect(ok(call({ action: 'settings', set: { widgetQs1: ['nextFeed', 'night'] } })).settings?.widgetQs1).toEqual(['nextFeed', 'night']);
    expect(ok(call({ action: 'settings' })).settings?.widgetQs1).toEqual(['nextFeed', 'night']);
    for (const k of ['widgetQs1', 'widgetQs2'])
      for (const bad of [['nextFeed', 'night', 'gaps'], ['nope'], ['gaps', 'gaps'], 'gaps', [1], ['__proto__'], ['toString']])
        expect(call({ action: 'settings', set: { [k]: bad } })).toMatchObject({ ok: false, error: 'bad_request' });
    expect(ok(call({ action: 'settings', set: { widgetQs1: [] } })).settings?.widgetQs1).toEqual([]);
  });

  it('one parent`s marks leave the other`s as they are (each phone sends only its own key)', () => {
    ok(call({ action: 'settings', set: { widgetQs1: ['nextFeed'] } }));
    ok(call({ action: 'settings', set: { widgetQs2: ['night', 'gaps'] } }));
    ok(call({ action: 'settings', set: { widgetQs1: ['poop'] } }));
    const s = ok(call({ action: 'settings' })).settings!;
    expect([s.widgetQs1, s.widgetQs2]).toEqual([['poop'], ['night', 'gaps']]);
  });

  it('a caregiver cannot change them (no settings writes at all)', () => {
    const inv = ok(call({ action: 'peopleInvite', name: 'Carer' }));
    const j = ok(handle({ action: 'join', secret: inv.code }, deps));
    expect(call({ action: 'settings', set: { widgetQs1: ['gaps'] } }, j.token!)).toMatchObject({ ok: false, error: 'forbidden' });
  });

  it('widgetIds keeps known ids only, once each, at most 2 (what the server reads back from a hand-edited cell)', () => {
    expect(widgetIds(['gaps', 'x', 'gaps', 'night', 'poop'])).toEqual(['gaps', 'night']);
    expect(widgetIds('gaps')).toEqual([]);
    expect(widgetIds(['constructor', 'hasOwnProperty'])).toEqual([]);
  });
});

describe('the widget action: what the server takes from a phone', () => {
  it('a parent writes up to 2 lines into their own rows; the server stamps the time; no revision move', () => {
    const rev = store.revision();
    ok(call({ action: 'widget', user: 'Parent One', items: [line(), line({ id: 'night', cat: 'sleep', q: 'הרצף הארוך בלילה', v: 'בדרך כלל 3:05, מ-23:30', until: undefined })] }));
    expect(store.widget[0]?.at).toBe(formatLocal(now));
    expect(store.widget[0]?.lines.map((l) => l.id)).toEqual(['nextFeed', 'night']);
    expect(store.widget[0]?.lines[1]).not.toHaveProperty('until');
    expect(store.revision()).toBe(rev);
    ok(call({ action: 'widget', user: 'Parent Two', items: [line({ id: 'gaps', q: 'רווח רגיל בין האכלות', v: '2:30 שעות' })] }));
    expect(store.widget[1]?.lines.map((l) => l.id)).toEqual(['gaps']);
    expect(store.widget[0]?.lines.map((l) => l.id)).toEqual(['nextFeed', 'night']); // the other parent's rows stay
    ok(call({ action: 'widget', user: 'Parent One', items: [] }));
    expect(store.widget[0]?.lines).toEqual([]);
    expect(store.widget[1]?.lines).toHaveLength(1);
  });

  it('the rows follow the parent`s name now: not a parent`s name, or none, is refused; a rename keeps the place', () => {
    for (const user of [undefined, '', 'Someone', 12, 'parent one'])
      expect(call({ action: 'widget', user, items: [line()] })).toMatchObject({ ok: false, error: 'bad_request' });
    expect(store.widget).toEqual([null, null]);
    ok(call({ action: 'settings', set: { parents: ['Parent One', 'New Name'] } }));
    ok(call({ action: 'widget', user: 'New Name', items: [line()] }));
    expect(store.widget[1]?.lines).toHaveLength(1);
    expect(call({ action: 'widget', user: 'Parent Two', items: [line()] })).toMatchObject({ ok: false, error: 'bad_request' });
  });

  it('refuses anything else: 3 lines, unknown or repeated ids, a bad topic, long or empty or control text, a far time, extra shapes', () => {
    const bad: unknown[] = [
      [line(), line({ id: 'night' }), line({ id: 'gaps' })],
      [line({ id: 'nope' })],
      [line({ id: '__proto__' })],
      [line(), line()],
      [line({ cat: 'x' })],
      [line({ q: '' })],
      [line({ v: '   ' })],
      [line({ v: 'x'.repeat(WIDGET_TEXT_MAX + 1) })],
      [line({ q: 'a\nb' })],
      [line({ v: 12 })],
      [line({ until: now + 25 * 3_600_000 })],
      [line({ until: 1.5 })],
      [line({ until: '2026-12-21' })],
      ['x'],
      'x',
      undefined,
    ];
    for (const items of bad) expect(call({ action: 'widget', user: 'Parent One', items }), JSON.stringify(items)).toMatchObject({ ok: false, error: 'bad_request' });
    expect(store.widget).toEqual([null, null]);
  });

  it('a formula-looking text is stored as text (the sheet escapes it), never refused by its first letter alone', () => {
    ok(call({ action: 'widget', user: 'Parent One', items: [line({ v: '=1+1' })] }));
    expect(store.widget[0]?.lines[0]?.v).toBe('=1+1');
  });

  it('only a parent of the owner`s server: a caregiver, a babysitter, a wrong key and a family`s server are refused', () => {
    const inv = ok(call({ action: 'peopleInvite', name: 'Carer' }));
    const carer = ok(handle({ action: 'join', secret: inv.code }, deps)).token!;
    expect(call({ action: 'widget', items: [line()] }, carer)).toMatchObject({ ok: false, error: 'forbidden' });
    const sInv = ok(call({ action: 'peopleInvite', role: 'sitter', name: 'Sitter' }));
    const sitter = ok(handle({ action: 'join', secret: sInv.code }, deps)).token!;
    expect(call({ action: 'widget', items: [line()] }, sitter)).toMatchObject({ ok: false, error: 'forbidden' });
    expect(call({ action: 'widget', items: [line()] }, 'wrong')).toMatchObject({ ok: false, error: 'unauthorized' });
    deps = { ...deps, familyServer: true };
    expect(call({ action: 'widget', user: 'Parent One', items: [line()] })).toMatchObject({ ok: false, error: 'forbidden' });
    expect(store.widget).toEqual([null, null]);
  });
});

// a family that nurses every ~2:30 for 9 days, so the feed questions have their data
function nursing(days: number, end: number): BabyEvent[] {
  const out: BabyEvent[] = [];
  for (let t = end - days * 86_400_000; t < end - 30 * 60_000; t += 150 * 60_000) {
    out.push(ev({ type: 'feed', detail: out.length % 2 ? 'left' : 'right', start: formatLocal(t) }));
  }
  return out;
}

describe('the short lines', () => {
  const settings = (s: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...s });
  const data = (events: BabyEvent[], s: Settings) => {
    const f = feedingOf(s);
    return { ins: insights(events, now, s.mergeWindowMin), more: moreAnswers(events, now, s.mergeWindowMin, { nursing: f.breast, birth: s.babyBirth }) };
  };

  it('the next feed: a clock time, valid until an hour after it; the gaps: no "until"', () => {
    const events = nursing(9, now);
    const s = settings();
    const qs = allQuestions(feedingOf(s));
    const next = widgetLine(qs.find((q) => q.id === 'nextFeed')!, data(events, s), now)!;
    expect(next).toMatchObject({ id: 'nextFeed', cat: 'feed', q: 'ההנקה הבאה צפויה' });
    expect(next.v).toMatch(/^בסביבות \d\d:\d\d$/);
    expect(next.until).toBeGreaterThan(now);
    const gaps = widgetLine(qs.find((q) => q.id === 'gaps')!, data(events, s), now)!;
    expect(gaps.q).toBe('רווח רגיל בין האכלות');
    expect(gaps.until).toBeUndefined();
    // (owner, 21 Dec, copy review) a length always carries its unit: "4:10" alone reads as a time of day
    expect(gaps.v).toMatch(/^ביום \S+ (שעות|דק׳) · בלילה \S+ (שעות|דק׳)$/);
  });

  it('every question gives a line within the server`s limits, or none', () => {
    const events = nursing(9, now);
    const s = settings();
    const a = data(events, s);
    for (const q of allQuestions(feedingOf(s))) {
      const l = widgetLine(q, a, now);
      if (!l) continue;
      expect(l.q.length, q.id).toBeLessThanOrEqual(WIDGET_TEXT_MAX);
      expect(l.v.length, q.id).toBeLessThanOrEqual(WIDGET_TEXT_MAX);
      expect(l.v.trim(), q.id).not.toBe('');
      if (l.until !== undefined) expect(l.until - now, q.id).toBeLessThanOrEqual(24 * 3_600_000);
    }
  });

  it('a question without enough data gives no line; the marks keep their order', () => {
    const s = settings({ widgetQs1: ['night', 'nextFeed'], widgetQs2: ['gaps'] });
    expect(linesNow([], s, now, 0)).toEqual([]);
    expect(linesNow(nursing(9, now), s, now, 0).map((l) => l.id)).toEqual(['nextFeed']); // no sleep logged: no night line
    expect(linesNow(nursing(9, now), s, now, 1).map((l) => l.id)).toEqual(['gaps']); // the other parent's own marks
  });
});

describe('when a phone writes', () => {
  const mem = (): KV & { m: Map<string, unknown> } => {
    const m = new Map<string, unknown>();
    return { m, get: <T>(k: string) => (m.has(k) ? (m.get(k) as T) : null), set: (k, v) => void m.set(k, v), remove: (k) => void m.delete(k) };
  };

  it('first time, on other words, and every hour while a line runs out; not when only the clock moved', () => {
    const l = [line()] as never;
    expect(widgetDue(l, null, 'u', now)).toBe(true);
    expect(widgetDue([], null, 'u', now)).toBe(false); // never wrote, nothing to say: no request
    expect(widgetDue([], { url: 'u', sig: widgetSig(l), t: now, until: true }, 'u', now)).toBe(true); // unmarked: clear the tab
    const sent = { url: 'u', sig: widgetSig(l), t: now, until: true };
    expect(widgetDue(l, sent, 'u', now + 5 * 60_000)).toBe(false);
    expect(widgetDue([line({ v: 'בסביבות 14:00' })] as never, sent, 'u', now)).toBe(true);
    expect(widgetDue(l, sent, 'other', now)).toBe(true);
    expect(widgetDue(l, { ...sent, parent: 0 }, 'u', now, 1)).toBe(true); // another parent on this phone: their own rows
    expect(widgetDue(l, sent, 'u', now + WIDGET_REFRESH_MS)).toBe(true);
    const stable = [line({ until: undefined })] as never;
    expect(widgetDue(stable, { ...sent, sig: widgetSig(stable) }, 'u', now + 5 * WIDGET_REFRESH_MS)).toBe(false);
  });

  it('writes the marked lines through the server, remembers them, and writes nothing more while they stay the same', async () => {
    const kv = mem();
    const asked: ApiRequest[] = [];
    const s = { ...store.getSettings(), widgetQs2: ['nextFeed'] };
    const d = {
      url: () => 'u',
      me: () => 'Parent Two' as string | undefined,
      state: () => ({ events: nursing(9, now), settings: s }),
      ask: async (req: ApiRequest) => (asked.push(req), call(req as never)),
      now: () => now,
      store: kv,
    };
    expect(await widgetTick(d, { on: false })).toBe(true);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ action: 'widget', user: 'Parent Two' });
    expect(store.widget[1]?.lines.map((l) => l.id)).toEqual(['nextFeed']);
    expect(store.widget[0]).toBeNull();
    expect(kv.m.get(WIDGET_KEY)).toMatchObject({ url: 'u', parent: 1 });
    expect(await widgetTick(d, { on: false })).toBe(false);
    expect(asked).toHaveLength(1);
    // a phone that may not write (no sheet link): nothing at all
    expect(await widgetTick({ ...d, url: () => null, store: mem() }, { on: false })).toBe(false);
    expect(asked).toHaveLength(1);
    // a phone whose name is not a parent's now (a rename not reached yet): nothing
    expect(await widgetTick({ ...d, me: () => 'Someone', store: mem() }, { on: false })).toBe(false);
    expect(asked).toHaveLength(1);
  });

  it('no network: tried again at the next check; refused (a server a version behind): not again for an hour', async () => {
    const kv = mem();
    let asked = 0;
    const s = { ...store.getSettings(), widgetQs1: ['nextFeed'] };
    const base = { url: () => 'u', me: () => 'Parent One', state: () => ({ events: nursing(9, now), settings: s }), now: () => now, store: kv };
    const busy = { on: false };
    expect(await widgetTick({ ...base, ask: async () => { asked++; throw new Error('offline'); } }, busy)).toBe(false);
    expect(await widgetTick({ ...base, ask: async () => { asked++; throw new Error('offline'); } }, busy)).toBe(false);
    expect(asked).toBe(2);
    const old = { ...base, ask: async () => (asked++, { ok: false, error: 'unknown_action' }) as ApiResponse };
    expect(await widgetTick(old, busy)).toBe(false);
    expect(await widgetTick(old, busy)).toBe(false);
    expect(asked).toBe(3);
    expect(kv.m.has(WIDGET_KEY)).toBe(false);
    now += WIDGET_REFRESH_MS;
    expect(await widgetTick(old, busy)).toBe(false);
    expect(asked).toBe(4);
  });
});
