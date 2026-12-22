import { describe, expect, it } from 'vitest';
import type { SyncLogEntry } from '../src/app/engine';
import { logLines } from '../src/app/synclog';
import { crashText } from '../src/app/engine';

const tap: SyncLogEntry = {
  at: Date.parse('2026-11-26T09:39:14Z'),
  why: 'tap',
  result: 'ok',
  totalMs: 5900,
  serverMs: 4200,
  t: { props: 400, 'props#': 3, open: 0, 'open#': 1, sheet: 1900, 'sheet#': 2, lock: 200, 'lock#': 1, read: 300, 'read#': 1, write: 500, 'write#': 1, unlock: 10, 'unlock#': 1 },
  list: false,
  ops: 1,
};

describe('sync log lines', () => {
  it('say that a request was cut by the reload into a new version, not "no connection" (owner, sync log 8)', () => {
    const cut = logLines({ ...tap, why: 'poll', result: 'reload', totalMs: 700, serverMs: null, t: undefined, ops: 0 });
    expect(cut).toEqual([`${cut[0]!.split(' · ')[0]} · ${cut[0]!.split(' · ')[1]} · בדיקה · 0.7 ש׳ · נקטעה: גרסה חדשה של האפליקציה נטענה · הסנכרון חזר מיד`]);
    expect(cut[0]).not.toContain('אין חיבור');
  });

  it('name the Events tab lookup and say how much of the server time was not timed (owner, log 3)', () => {
    const lines = logLines(tap);
    expect(lines[1]).toBe('שרת 4.2 ש׳ · רשת וגוגל 1.7 ש׳ · בלי שינוי · 1 נשלחו');
    expect(lines[2]).toBe('בשרת: מאפיינים 0.4 ש׳ · לשונית ושורות 1.9 ש׳ · נעילה 0.2 ש׳ · קריאה 0.3 ש׳ · כתיבה 0.5 ש׳ · לא מדוד 0.9 ש׳');
  });

  it('say nothing about untimed work under a tenth of a second, and leave out parts that would read 0.0', () => {
    const lines = logLines({ ...tap, serverMs: 3350 });
    expect(lines[2]).not.toContain('לא מדוד');
    expect(lines[2]).not.toContain('שחרור נעילה');
    const check = logLines({ ...tap, why: 'poll', totalMs: 1200, serverMs: 30, t: { props: 25, 'props#': 1, open: 3, 'open#': 1 }, ops: 0 });
    expect(check).toHaveLength(2); // no "בשרת:" line of zeros
  });

  // (owner, 9 Dec) a request with no answer after a few seconds goes out a second time: the log says so and which one answered
  it('say when a second request went out and which one answered', () => {
    const check = { ...tap, why: 'poll' as const, totalMs: 5600, serverMs: 30, t: undefined, ops: 0 };
    expect(logLines({ ...check, second: 'second' })).toEqual([expect.stringContaining('בדיקה · 5.6 ש׳'), 'שרת 0.0 ש׳ · רשת וגוגל 5.6 ש׳ · בלי שינוי', 'נשלחה בקשה שנייה · השנייה ענתה']);
    expect(logLines({ ...check, second: 'first' }).at(-1)).toBe('נשלחה בקשה שנייה · הראשונה ענתה');
    const failed = logLines({ ...check, result: 'timeout', totalMs: 10_000, serverMs: null, second: 'none' });
    expect(failed).toEqual([expect.stringContaining('10.0 ש׳ · פג הזמן'), 'נשלחה בקשה שנייה · אף אחת לא ענתה']);
    expect(logLines(check)).toHaveLength(2); // no second request, no line
  });
});

describe('a failure of the screen in the log (owner bug, 22 Dec 2026)', () => {
  it('keeps the part, the kind of error and the places in the code, never an address or what follows a colon', () => {
    const e = new TypeError("null is not an object (evaluating 'e.x'): 2026-12-22 Private Name");
    e.stack = 'Home@https://someone.example/babylog/assets/index-ABC.js:6:119109\nrender@https://someone.example/babylog/assets/index-ABC.js:1:12405';
    const text = crashText('home', e);
    expect(text).toBe("home | TypeError null is not an object (evaluating 'e.x') | index-ABC.js:6:119109 index-ABC.js:1:12405");
    expect(logLines({ at: 0, why: 'poll', result: 'crash', totalMs: 0, serverMs: null, crash: text })[1]).toBe(text);
  });
  it('takes anything thrown', () => expect(crashText('toast', 'x')).toBe('toast | Error'));
});
