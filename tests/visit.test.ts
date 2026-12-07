import { beforeEach, describe, expect, it } from 'vitest';
import { type Deps, handle } from '../src/server/core';
import { MemoryStore } from '../src/server/memory-store';
import { type ApiOk, type ApiResponse, VISIT_MAX, VISIT_TEXT_MAX } from '../src/shared/protocol';
import { T } from './helpers';

const KEY = 'test-key';
const ADMIN = 'admin-key';
let store: MemoryStore;
let deps: Deps;
let locks = 0;

beforeEach(() => {
  store = new MemoryStore();
  locks = 0;
  deps = { store, now: () => T('2026-12-07 12:00'), checkKey: (k) => k === KEY, withLock: (fn) => (locks++, fn()) };
});

const call = (req: Record<string, unknown>, key = KEY): ApiResponse => handle({ key, ...req }, deps);
const ok = (r: ApiResponse): ApiOk => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error} ${r.detail ?? ''}`);
  return r;
};
const add = (id: string, text = 'עד מתי ויטמין D?', user = 'Parent 1') => call({ action: 'visitAdd', id, user, text });

// (owner, F17, 7 Dec 2026) the parents' questions for the next visit: both phones add, each deletes one or all
describe('questions for the visit', () => {
  it('adds under the lock, oldest first, with who and when; a retried add is stored once; the revision does not move', () => {
    const rev = store.revision();
    expect(ok(add('q1')).visit).toEqual([{ id: 'q1', created: '2026-12-07 12:00', user: 'Parent 1', text: 'עד מתי ויטמין D?' }]);
    ok(add('q2', '  פריחה   על הלחי  ', 'Parent 2'));
    const again = ok(add('q1', 'something else'));
    expect(again.duplicate).toBe(true);
    expect(ok(call({ action: 'visitList' })).visit!.map((q) => [q.id, q.user, q.text])).toEqual([
      ['q1', 'Parent 1', 'עד מתי ויטמין D?'],
      ['q2', 'Parent 2', 'פריחה על הלחי'],
    ]);
    expect(locks).toBe(3);
    expect(store.revision()).toBe(rev);
  });

  it('deletes only the ids sent: one question, or all those the phone saw (one added meanwhile stays)', () => {
    add('q1');
    add('q2');
    add('q3');
    expect(ok(call({ action: 'visitDelete', ids: ['q2'] })).visit!.map((q) => q.id)).toEqual(['q1', 'q3']);
    add('q4'); // the other parent, while this phone showed q1 and q3
    expect(ok(call({ action: 'visitDelete', ids: ['q1', 'q3'] })).visit!.map((q) => q.id)).toEqual(['q4']);
    expect(ok(call({ action: 'visitDelete', ids: ['gone'] })).visit!.map((q) => q.id)).toEqual(['q4']); // already deleted: fine
  });

  it('refuses an empty or too long text, bad ids, and more than the maximum', () => {
    expect(add('q1', '   ')).toMatchObject({ ok: false, error: 'bad_request' });
    expect(add('q1', 'א'.repeat(VISIT_TEXT_MAX + 1))).toMatchObject({ ok: false, error: 'bad_request' });
    expect(ok(add('q1', 'א'.repeat(VISIT_TEXT_MAX))).visit).toHaveLength(1);
    expect(call({ action: 'visitDelete', ids: [] })).toMatchObject({ ok: false, error: 'bad_request' });
    expect(call({ action: 'visitDelete', ids: 'q1' })).toMatchObject({ ok: false, error: 'bad_request' });
    for (let i = 2; i <= VISIT_MAX; i++) ok(add(`q${i}`));
    expect(add('one-more')).toMatchObject({ ok: false, error: 'too_many' });
  });

  // (owner, 7 Dec) editing a question: the ✎ beside ✕
  it('edits a question under the lock: who asked and when stay, "edited" says when; the same text again writes nothing', () => {
    add('q1');
    add('q2', 'שנייה', 'Parent 2');
    deps = { ...deps, now: () => T('2026-12-08 09:30') };
    const before = locks;
    const r = ok(call({ action: 'visitEdit', id: 'q2', text: '  שנייה,   עם תוספת ' }));
    expect(r.visit).toEqual([
      { id: 'q1', created: '2026-12-07 12:00', user: 'Parent 1', text: 'עד מתי ויטמין D?' },
      { id: 'q2', created: '2026-12-07 12:00', user: 'Parent 2', text: 'שנייה, עם תוספת', edited: '2026-12-08 09:30' },
    ]);
    expect(locks).toBe(before + 1);
    // a retry whose answer was lost: nothing changes, not even when
    deps = { ...deps, now: () => T('2026-12-08 10:00') };
    expect(ok(call({ action: 'visitEdit', id: 'q2', text: 'שנייה, עם תוספת' })).visit![1]!.edited).toBe('2026-12-08 09:30');
  });

  it('an edit of a question deleted meanwhile is not_found; an empty or too long text is refused and changes nothing', () => {
    add('q1');
    ok(call({ action: 'visitDelete', ids: ['q1'] }));
    expect(call({ action: 'visitEdit', id: 'q1', text: 'חדש' })).toMatchObject({ ok: false, error: 'not_found' });
    expect(ok(call({ action: 'visitList' })).visit).toEqual([]);
    add('q2');
    expect(call({ action: 'visitEdit', id: 'q2', text: '  ' })).toMatchObject({ ok: false, error: 'bad_request' });
    expect(call({ action: 'visitEdit', id: 'q2', text: 'א'.repeat(VISIT_TEXT_MAX + 1) })).toMatchObject({ ok: false, error: 'bad_request' });
    expect(ok(call({ action: 'visitList' })).visit![0]).toEqual({ id: 'q2', created: '2026-12-07 12:00', user: 'Parent 1', text: 'עד מתי ויטמין D?' });
  });

  it("is the family's own: a family's server answers its own key, and the owner's admin key gets nothing", () => {
    deps = { ...deps, familyServer: true, checkAdmin: (k) => k === ADMIN };
    expect(ok(add('q1')).visit).toHaveLength(1);
    expect(call({ action: 'visitList' }, ADMIN)).toMatchObject({ ok: false, error: 'unauthorized' });
    expect(call({ action: 'visitDelete', ids: ['q1'] }, ADMIN)).toMatchObject({ ok: false, error: 'unauthorized' });
    expect(call({ action: 'visitEdit', id: 'q1', text: 'x' }, ADMIN)).toMatchObject({ ok: false, error: 'unauthorized' });
  });
});
