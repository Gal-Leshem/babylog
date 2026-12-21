import { DEFAULT_VITAMIN_D } from '../src/shared/medicines';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { T } from './helpers';
import { createGasRuntime } from './gas-fake';

let code = '';
beforeAll(() => {
  execFileSync('npx', ['tsx', 'scripts/build-server.ts'], { stdio: 'pipe' });
  code = readFileSync('apps-script/dist/Code.js', 'utf8');
});

function boot(opts?: Parameters<typeof createGasRuntime>[0]) {
  const rt = createGasRuntime(opts);
  const g = rt.load(code);
  const post = (body: unknown) => JSON.parse(g.doPost!({ postData: { contents: JSON.stringify(body) } }).getContent());
  return { rt, g, post };
}

describe('built Apps Script bundle against a fake Google runtime', () => {
  it('declares the entry points as top-level functions, which is what the editor lists', () => {
    // The Apps Script editor finds functions statically; a function attached at run time shows as "No function".
    for (const f of ['doPost', 'doGet', 'setup', 'rotateKey', 'printInstallCode']) {
      expect(code, f).toMatch(new RegExp(`^function ${f}\\(`, 'm'));
    }
  });

  it('exposes the entry points as globals', () => {
    const { g } = boot();
    for (const f of ['doPost', 'doGet', 'setup', 'rotateKey', 'printInstallCode']) expect(typeof g[f]).toBe('function');
    expect(JSON.parse(g.doGet!().getContent())).toMatchObject({ ok: true, app: 'babylog' });
  });

  it('setup creates sheets, a key and a decodable install code', () => {
    const { rt, g } = boot();
    g.setup!();
    expect([...rt.sheets.keys()].sort()).toEqual(['Events', 'Medicines', 'Settings', 'קרא אותי'].sort());
    expect(rt.sheets.get('Events')![0]).toEqual(['id', 'type', 'detail', 'start', 'end', 'user', 'source', 'note', 'created', 'edited', 'deleted', 'prev']);
    const key = rt.props.get('API_KEY')!;
    expect(key).toHaveLength(64);
    const line = rt.logs.find((l) => l.startsWith('BL1.'))!;
    const decoded = JSON.parse(Buffer.from(line.slice(4), 'base64url').toString('utf8'));
    expect(decoded).toEqual({ u: 'https://script.google.com/macros/s/FAKE/exec', k: key });
  });

  it('setup is repeatable and keeps the key and the data', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    post({ key, action: 'log', id: 'x1', type: 'diaper', detail: 'wet', start: '2000-01-01 00:00', user: 'P', source: 'app' });
    g.setup!();
    expect(rt.props.get('API_KEY')).toBe(key);
    expect(rt.sheets.get('Events')!.length).toBe(2);
  });

  it('falls back with guidance when the web app URL is unavailable', () => {
    const { rt, g } = boot({ url: null });
    g.setup!();
    expect(rt.logs.some((l) => l.startsWith('KEY: '))).toBe(true);
    expect(rt.logs.some((l) => l.startsWith('BL1.'))).toBe(false);
  });

  it('warns when only the editor test address (/dev) is available, but still prints a code', () => {
    const { rt, g } = boot({ url: 'https://script.google.com/macros/s/FAKE/dev' });
    g.setup!();
    expect(rt.logs.some((l) => l.startsWith('WARNING') && l.includes('/dev'))).toBe(true);
    expect(rt.logs.some((l) => l.startsWith('BL1.'))).toBe(true);
  });

  it('does not warn for a proper /exec address', () => {
    const { rt, g } = boot();
    g.setup!();
    expect(rt.logs.some((l) => l.startsWith('WARNING'))).toBe(false);
  });

  it('rejects calls without the right key and bad JSON', () => {
    const { g, post } = boot();
    g.setup!();
    expect(post({ key: 'wrong', action: 'ping' })).toMatchObject({ ok: false, error: 'unauthorized' });
    expect(JSON.parse(g.doPost!({ postData: { contents: 'not json' } }).getContent())).toMatchObject({ ok: false, error: 'bad_request' });
  });

  // API 0.4.0: a phone's whole exchange in one request, through the real sheet code
  it('sync: applies a batch through the sheet, answers "unchanged" to an up-to-date phone, and reports its own time', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const day = '2026-01-10';
    const range = { from: day, to: day };
    const first = post({ key, action: 'sync', ...range });
    expect(first.events).toEqual([]);
    const ops = [
      { action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' },
      { action: 'asleep', id: 's1', start: `${day} 02:00`, user: 'P', source: 'app' },
      { action: 'awake', id: 's2', end: `${day} 03:30`, user: 'P', source: 'app' },
    ];
    const r = post({ key, action: 'sync', ...range, rev: first.rev, ops });
    expect(r).toMatchObject({ ok: true, unchanged: true });
    expect(r.results.map((x: { ok: boolean }) => x.ok)).toEqual([true, true, true]);
    expect(r.rev).not.toBe(first.rev);
    expect(rt.sheets.get('Events')!.slice(1).map((row) => row[0])).toEqual(['f1', 's1']);
    expect(rt.openLocks()).toBe(0);

    const idleCheck = post({ key, action: 'sync', ...range, rev: r.rev });
    expect(idleCheck).toMatchObject({ ok: true, unchanged: true, rev: r.rev });
    expect(idleCheck.events).toBeUndefined();
    expect(typeof idleCheck.ms).toBe('number');
    expect(idleCheck.t).toBeUndefined(); // the breakdown only on request

    const other = post({ key, action: 'log', id: 'd1', type: 'diaper', detail: 'wet', start: `${day} 04:00`, user: 'Q', source: 'app' });
    expect(other.ok).toBe(true);
    const news = post({ key, action: 'sync', ...range, rev: r.rev, debug: true });
    expect(news.events.map((e: { id: string }) => e.id)).toEqual(['f1', 's1', 'd1']);
    expect(news.t['read#']).toBeGreaterThan(0);
  });

  it('runs a full day of logging through the sheet and releases the lock', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const base = { key, user: 'P', source: 'app' as const };
    // Times in the past avoid depending on the wall clock.
    const day = '2026-01-10';
    const a = post({ ...base, action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00` });
    expect(a).toMatchObject({ ok: true });
    expect(post({ ...base, action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00` })).toMatchObject({ ok: true, duplicate: true });
    post({ ...base, action: 'log', id: 'd1', type: 'diaper', detail: 'both', start: `${day} 01:30` });
    post({ ...base, action: 'asleep', id: 's1', start: `${day} 02:00` });
    expect(post({ ...base, action: 'awake', id: 's2', end: `${day} 03:30` })).toMatchObject({ ok: true, speech: 'Awake. Slept 1 hour 30 minutes' });

    const list = post({ key, action: 'list', from: day, to: day });
    expect(list.ok).toBe(true);
    expect(list.events.map((e: { id: string }) => e.id)).toEqual(['f1', 'd1', 's1']);
    expect(list.events[2]).toMatchObject({ start: `${day} 02:00`, end: `${day} 03:30`, type: 'sleep' });
    expect(list.settings.mergeWindowMin).toBe(20);

    const del = post({ key, action: 'delete', id: 'd1' });
    expect(del.event.deleted).toBe(true);
    expect(post({ key, action: 'list', from: day, to: day }).events).toHaveLength(2);
    expect(rt.sheets.get('Events')!.length).toBe(4); // header + 3 rows, nothing removed
    expect(rt.openLocks()).toBe(0);
  });

  it('stores times as real dates in the sheet and reads them back unchanged', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    post({ key, action: 'log', id: 'x', type: 'feed', detail: 'right', start: '2026-07-04 23:59', user: 'P', source: 'siri' });
    const row = rt.sheets.get('Events')![1]!;
    // The Date comes from the sandbox realm, so check its type tag instead of instanceof.
    expect(Object.prototype.toString.call(row[3])).toBe('[object Date]');
    expect((row[3] as Date).getTime()).toBe(T('2026-07-04 23:59'));
    expect(post({ key, action: 'list', from: '2026-07-04', to: '2026-07-04' }).events[0].start).toBe('2026-07-04 23:59');
  });

  it('keeps the data revision in a script property, so every phone sees the same number', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const rev = () => post({ key, action: 'poll' }).rev;
    expect(rev()).toBe('0');
    post({ key, action: 'log', id: 'r1', type: 'diaper', detail: 'wet', start: '2000-01-01 00:00', user: 'P', source: 'app' });
    expect(rev()).toBe('1');
    post({ key, action: 'log', id: 'r1', type: 'diaper', detail: 'wet', start: '2000-01-01 00:00', user: 'P', source: 'app' }); // duplicate
    expect(rev()).toBe('1');
    post({ key, action: 'delete', id: 'r1' });
    expect(rev()).toBe('2');
    expect(rt.props.get('REV')).toBe('2');
  });

  it('keeps settings in the Settings sheet', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const r = post({ key, action: 'settings', set: { babyName: 'Baby', parents: ['A', 'B'], mergeWindowMin: 25 } });
    expect(r.settings).toEqual({ babyName: 'Baby', mergeWindowMin: 25, parents: ['A', 'B'], medicines: [DEFAULT_VITAMIN_D] });
    expect(post({ key, action: 'settings' }).settings).toEqual(r.settings);
    expect(rt.sheets.get('Settings')).toContainEqual(['mergeWindowMin', 25]);
  });

  it('(F33) the widget: each parent`s marks in a Settings row, read back; each parent`s 2 rows in the "Widget" tab, a formula kept as text, fewer lines clear the rest', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    expect(post({ key, action: 'settings', set: { widgetQs1: ['nextFeed', 'night'] } }).settings.widgetQs1).toEqual(['nextFeed', 'night']);
    expect(post({ key, action: 'settings', set: { widgetQs2: ['gaps'] } }).settings.widgetQs2).toEqual(['gaps']);
    expect(rt.sheets.get('Settings')).toContainEqual(['widgetQs1', 'nextFeed,night']);
    expect(rt.sheets.get('Settings')).toContainEqual(['widgetQs2', 'gaps']);
    const back = post({ key, action: 'settings' }).settings;
    expect([back.widgetQs1, back.widgetQs2]).toEqual([['nextFeed', 'night'], ['gaps']]);
    const [p1, p2] = back.parents as string[];
    const two = [
      { id: 'nextFeed', cat: 'feed', q: 'ההאכלה הבאה צפויה', v: '=HYPERLINK("x")', until: Date.now() + 3_600_000 },
      { id: 'night', cat: 'sleep', q: 'הרצף הארוך בלילה', v: 'בדרך כלל 3:05' },
    ];
    expect(post({ key, action: 'widget', user: p2, items: [two[1]] }).ok).toBe(true);
    expect(post({ key, action: 'widget', user: p1, items: two }).ok).toBe(true);
    const tab = rt.sheets.get('Widget')!;
    expect(tab[0]).toEqual(['parent', 'id', 'cat', 'q', 'v', 'until', 'at']);
    expect(tab[1]!.slice(0, 5)).toEqual([1, 'nextFeed', 'feed', 'ההאכלה הבאה צפויה', `'=HYPERLINK("x")`]);
    expect(typeof (tab[1]![5] as Date).getTime).toBe('function'); // a date cell (another realm's Date)
    expect(tab[2]!.slice(0, 6)).toEqual([1, 'night', 'sleep', 'הרצף הארוך בלילה', 'בדרך כלל 3:05', '']);
    expect(tab[3]!.slice(0, 6)).toEqual([2, 'night', 'sleep', 'הרצף הארוך בלילה', 'בדרך כלל 3:05', '']); // the second parent's rows
    expect(tab[4]).toEqual([2, '', '', '', '', '', '']);
    expect(post({ key, action: 'widget', user: p1, items: [two[1]] }).ok).toBe(true);
    expect(rt.sheets.get('Widget')![2]).toEqual([1, '', '', '', '', '', '']);
    expect(rt.sheets.get('Widget')![3]![1]).toBe('night'); // the other parent's rows stay
  });

  it('(F33) a "Widget" tab from the first, shared build (6 columns) gets the new header at the first write', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    rt.sheets.set('Widget', [['id', 'cat', 'q', 'v', 'until', 'at'], ['night', 'sleep', 'old', 'old', '', '']]);
    const p1 = (post({ key, action: 'settings' }).settings.parents as string[])[0];
    expect(post({ key, action: 'widget', user: p1, items: [{ id: 'gaps', cat: 'feed', q: 'רווח רגיל בין האכלות', v: '2:30 שעות' }] }).ok).toBe(true);
    const tab = rt.sheets.get('Widget')!;
    expect(tab[0]).toEqual(['parent', 'id', 'cat', 'q', 'v', 'until', 'at']);
    expect(tab[1]!.slice(0, 5)).toEqual([1, 'gaps', 'feed', 'רווח רגיל בין האכלות', '2:30 שעות']);
    expect(tab.flat()).not.toContain('old');
  });

  it('(F29) a caregiver: invited, joined with its code, logs under its own key and name; hashes in a script property; settings rows', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    post({ key, action: 'settings', set: { babyName: 'Baby', parents: ['A', 'B'] } });
    const inv = post({ key, action: 'peopleInvite', name: 'Grandma' });
    expect(inv.ok).toBe(true);
    const j = post({ action: 'join', secret: inv.code });
    expect(j).toMatchObject({ ok: true, name: 'Grandma', role: 'carer' });
    expect(rt.props.get('PEOPLE')).not.toContain(inv.code);
    expect(rt.props.get('PEOPLE')).not.toContain(j.token);
    expect(post({ key: j.token, action: 'log', id: 'c1', type: 'diaper', detail: 'wet', start: '2000-01-01 00:00', user: 'A', source: 'app' }).event.user).toBe('Grandma');
    expect(post({ key: j.token, action: 'settings', set: { babyName: 'X' } })).toMatchObject({ ok: false, error: 'forbidden' });
    expect(rt.sheets.get('Settings')).toContainEqual(['carer1', 'Grandma']);
    post({ key, action: 'peopleRename', id: inv.people[0].id, name: 'Nana' });
    expect(rt.sheets.get('Settings')).toContainEqual(['renamed', JSON.stringify({ Grandma: 'Nana' })]);
    // the copy in the properties is gone: read back from the sheet
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings).toMatchObject({ carers: ['Nana'], renamed: { Grandma: 'Nana' } });
    // a parent's check still reads the properties once; a caregiver's too (its key is looked up in the same read)
    rt.calls.props = 0;
    post({ key, action: 'poll' });
    expect(rt.calls.props).toBe(1);
    rt.calls.props = 0;
    post({ key: j.token, action: 'poll' });
    expect(rt.calls.props).toBe(1);
    post({ key, action: 'peopleRemove', id: inv.people[0].id });
    expect(post({ key: j.token, action: 'poll' })).toMatchObject({ ok: false, error: 'unauthorized' });
  });

  it('(F29 stage 2) a babysitter: a link that works once, its name, one properties read a check, revoked at once', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    post({ key, action: 'settings', set: { babyName: 'Baby', parents: ['A', 'B'] } });
    const inv = post({ key, action: 'peopleInvite', role: 'sitter', name: 'Dana' });
    const j = post({ action: 'join', secret: inv.code });
    expect(j).toMatchObject({ ok: true, name: 'Dana', role: 'sitter' });
    expect(j.ends).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(post({ action: 'join', secret: inv.code })).toMatchObject({ ok: false, error: 'link_used' });
    expect(post({ key: j.token, action: 'log', id: 's1', type: 'diaper', detail: 'wet', start: '2000-01-01 00:00', user: 'A', source: 'app' }).event.user).toBe('Dana');
    expect(post({ key: j.token, action: 'settings' }).sheetUrl).toBeUndefined();
    rt.calls.props = 0;
    post({ key: j.token, action: 'poll' });
    expect(rt.calls.props).toBe(1);
    post({ key, action: 'peopleRemove', id: inv.people.find((p: { role: string }) => p.role === 'sitter').id });
    expect(post({ key: j.token, action: 'poll' })).toMatchObject({ ok: false, error: 'access_ended' });
  });

  it('keeps medicines in their own readable sheet, one row each, and reads them back', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    // a sheet set up before medicines existed: no Medicines tab and an older guide
    rt.sheets.delete('Medicines');
    rt.sheets.set('קרא אותי', [['old guide']]);
    const med = { id: 'm1', name: 'אקמול', icon: '🍓', dose: '2.5', doseUnit: 'מ״ל', schedule: 'prn', minGapHours: 4, maxPerDay: 4, course: 'until', courseUntil: '2026-12-01' };
    const r = post({ key, action: 'settings', set: { medicines: [med] } });
    expect(r.ok).toBe(true);
    const rows = rt.sheets.get('Medicines')!;
    // new columns go at the end, so rows written by the first version still line up
    expect(rows[0]).toEqual(['id', 'name', 'dose', 'schedule', 'times_per_day', 'every_hours', 'min_gap_hours', 'max_per_day', 'course', 'course_count', 'status', 'created', 'icon', 'dose_unit', 'course_until', 'course_start']);
    expect(rows.map((r) => r[0])).toEqual(['id', 'vitamin_d', 'm1']); // vitamin D is written along, so the sheet shows it too
    expect(rows[2]!.slice(0, 11)).toEqual(['m1', 'אקמול', '2.5', 'prn', '', '', 4, 4, 'until', '', 'active']);
    expect(rows[2]!.slice(12)).toEqual(['🍓', 'מ״ל', "'2026-12-01", '']);
    expect(post({ key, action: 'settings' }).settings.medicines).toEqual(r.settings.medicines);
    expect(JSON.stringify(rt.sheets.get('קרא אותי'))).toContain('Sheet \\"Medicines\\"');
    expect(post({ key, action: 'log', id: 'd1', type: 'medicine', detail: 'm1', start: '2000-01-01 08:00', user: 'P', source: 'app' }).ok).toBe(true);
    // archiving keeps the row, and a later names change does not lose the medicines
    post({ key, action: 'settings', set: { medicines: [{ ...med, status: 'archived' }] } });
    post({ key, action: 'settings', set: { babyName: 'B' } });
    expect(post({ key, action: 'settings' }).settings.medicines.map((m: { status: string }) => m.status)).toEqual(['active', 'archived']);
    // the sheet may hand the date back with its apostrophe, or as a date: both read as the same day
    expect(post({ key, action: 'settings' }).settings.medicines[1].courseUntil).toBe('2026-12-01');
    // (the server keeps a copy of the settings; these two checks are about reading the sheet itself, so the copy is dropped)
    rt.sheets.get('Medicines')![2]![14] = new Date('2026-12-01T10:00:00Z');
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.medicines[1].courseUntil).toBe('2026-12-01');
    // (owner, 28 Nov 2026) the start of a course of days is kept in its own column, as text, and read back as the same day
    const days = { ...med, id: 'm2', name: 'ברזל', schedule: 'daily', minGapHours: 0, maxPerDay: 0, course: 'days', courseCount: 30, courseUntil: '', courseStart: '2026-11-01' };
    post({ key, action: 'settings', set: { medicines: [days] } });
    expect(rt.sheets.get('Medicines')!.find((r) => r[0] === 'm2')![15]).toBe("'2026-11-01");
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.medicines.find((m: { id: string }) => m.id === 'm2').courseStart).toBe('2026-11-01');
    // a row written by the first version (12 columns, dose as free text) still reads
    rt.sheets.get('Medicines')!.push(['old', 'ישן', '5 מ״ל', 'daily', '', '', '', '', 'none', '', 'active', '']);
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.medicines.find((m: { id: string }) => m.id === 'old')).toMatchObject({ id: 'old', dose: '5 מ״ל', doseUnit: '', icon: '💊', course: 'none', courseStart: '' });
  });

  // Measured on the real server: reading the settings tabs took 0.5 to 2 s of every list; properties 20 to 400 ms per call.
  describe('cheap requests: a copy of the settings, properties read once', () => {
    const day = '2026-01-10';
    const range = { from: day, to: day };
    const start = () => {
      const b = boot();
      b.g.setup!();
      const key = b.rt.props.get('API_KEY')!;
      const count = <T,>(fn: () => T) => {
        const before = { ...b.rt.calls };
        const out = fn();
        return { out, props: b.rt.calls.props - before.props, values: b.rt.calls.values - before.values, find: b.rt.calls.find - before.find };
      };
      return { ...b, key, count };
    };

    it('a list reads the settings tabs only the first time; later lists read just the events', () => {
      const { post, key, count } = start();
      post({ key, action: 'log', id: 'f0', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' });
      post({ key, action: 'sync', ...range }); // fills the copy
      const second = count(() => post({ key, action: 'sync', ...range }));
      expect(second.out.settings.medicines).toEqual([DEFAULT_VITAMIN_D]);
      expect(second.values, 'one read: the events').toBe(1);
      expect(second.props, 'one call for all properties').toBe(1);
    });

    it('a check with nothing new is ONE call to Google (the properties) and no sheet read', () => {
      const { post, key, count } = start();
      const first = post({ key, action: 'sync', ...range });
      const check = count(() => post({ key, action: 'sync', ...range, rev: first.rev }));
      expect(check.out.unchanged).toBe(true);
      expect([check.props, check.values, check.find]).toEqual([1, 0, 0]);
    });

    // Owner, after reading the sync log: catching up after the other parent wrote must not open the sheet.
    it('a phone a little behind gets only the changes: ONE call to Google (the properties) and no sheet read', () => {
      const { post, key, count } = start();
      const first = post({ key, action: 'sync', ...range });
      post({ key, action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P2', source: 'app' });
      post({ key, action: 'sync', ...range, ops: [{ action: 'update', id: 'f1', patch: { note: 'שקט' } }] });
      const behind = count(() => post({ key, action: 'sync', ...range, rev: first.rev, delta: true }));
      expect(behind.out.changes.map((e: { id: string; note: string }) => [e.id, e.note])).toEqual([['f1', 'שקט']]);
      expect(behind.out.events).toBeUndefined();
      expect([behind.props, behind.values, behind.find]).toEqual([1, 0, 0]);
    });

    it('the revision and the journal of changes are written together in one call, and stay within the property limit', () => {
      const { rt, post, key, count } = start();
      const first = post({ key, action: 'sync', ...range });
      const tap = count(() => post({ key, action: 'log', id: 'n0', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' }));
      expect(tap.props, 'read, read under the lock, one write').toBe(3);
      const note = 'הערה ארוכה בעברית על הלילה 🌙 '.repeat(6).slice(0, 200);
      for (let i = 1; i <= 80; i++) expect(post({ key, action: 'log', id: `n${i}`, type: 'diaper', detail: 'wet', start: `${day} 02:00`, user: 'P', source: 'app', note }).ok).toBe(true);
      expect(Buffer.byteLength(rt.props.get('JOURNAL')!, 'utf8')).toBeLessThan(9000);
      const recent = post({ key, action: 'sync', ...range, rev: String(Number(rt.props.get('REV')) - 3), delta: true });
      expect(recent.changes.map((e: { id: string }) => e.id)).toEqual(['n78', 'n79', 'n80']);
      const far = post({ key, action: 'sync', ...range, rev: first.rev, delta: true }); // dropped out of the journal long ago
      expect(far.changes).toBeUndefined();
      expect(far.events).toHaveLength(81);
    });

    it('a saved change shows at once, on this request and the next ones', () => {
      const { post, key } = start();
      post({ key, action: 'sync', ...range });
      const saved = post({ key, action: 'settings', set: { babyName: 'New', medicines: [{ id: 'm1', name: 'ברזל', schedule: 'daily' }] } });
      expect(saved.settings.babyName).toBe('New');
      for (let i = 0; i < 2; i++) {
        const r = post({ key, action: 'sync', ...range });
        expect(r.settings.babyName).toBe('New');
        expect(r.settings.medicines.map((m: { id: string }) => m.id)).toEqual(['vitamin_d', 'm1']);
      }
      expect(post({ key, action: 'log', id: 'd1', type: 'medicine', detail: 'm1', start: `${day} 08:00`, user: 'P', source: 'app' }).ok).toBe(true);
    });

    it('a copy stored by a reader that raced with a save is ignored (it carries the older settings version)', () => {
      const { rt, post, key } = start();
      post({ key, action: 'sync', ...range });
      const stale = rt.props.get('SETTINGS_JSON')!; // what a slow reader is about to store
      post({ key, action: 'settings', set: { babyName: 'New' } });
      rt.props.set('SETTINGS_JSON', stale); // ...and it lands after the save
      expect(post({ key, action: 'sync', ...range }).settings.babyName).toBe('New');
    });

    it('settings too large for a property are simply read from the sheet every time', () => {
      const { rt, post, key } = start();
      const many = Array.from({ length: 29 }, (_, i) => ({ id: `m${i}`, name: `${'תרופה ארוכה מאוד '.repeat(3)}${i}`.slice(0, 30), schedule: 'prn', dose: '12.5', doseUnit: 'מ״ל', minGapHours: 4, maxPerDay: 4, course: 'until', courseUntil: '2026-12-01' }));
      for (let i = 0; i < 29; i += 10) expect(post({ key, action: 'settings', set: { medicines: many.slice(i, i + 10) } }).ok).toBe(true);
      const r = post({ key, action: 'sync', ...range });
      expect(r.settings.medicines).toHaveLength(30);
      expect((rt.props.get('SETTINGS_JSON') ?? '').includes('m28')).toBe(false);
      expect(post({ key, action: 'sync', ...range }).settings.medicines).toHaveLength(30);
    });

    it('running setup again takes in a hand edit of the settings tab', () => {
      const { rt, g, post, key } = start();
      post({ key, action: 'sync', ...range });
      rt.sheets.get('Settings')![0]![1] = 'ByHand';
      expect(post({ key, action: 'sync', ...range }).settings.babyName).not.toBe('ByHand'); // the copy still answers
      g.setup!();
      expect(post({ key, action: 'sync', ...range }).settings.babyName).toBe('ByHand');
    });

    it('a tap asks for the properties twice (before and under the lock) and writes the revision once', () => {
      const { post, key, count } = start();
      const first = post({ key, action: 'sync', ...range });
      const tap = count(() => post({ key, action: 'sync', ...range, rev: first.rev, ops: [{ action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' }] }));
      expect(tap.out.unchanged).toBe(true);
      expect(tap.props).toBe(3);
    });

    // (owner's sync log 3: a tap took 1.1 to 4.2 s on the server, of which 0.5 to 2.8 s was not timed: finding the Events tab
    // and counting its rows, several times per request; on the real sheet the spreadsheet loads on the first of these calls)
    it('a tap, a check after a foreign write and an edit each find the Events tab once and count its rows once', () => {
      const { post, key, rt } = start();
      const first = post({ key, action: 'sync', ...range });
      const tabsAndRows = (fn: () => unknown) => {
        const before = { ...rt.calls };
        fn();
        return [rt.calls.tabs - before.tabs, rt.calls.lastRow - before.lastRow];
      };
      const op = { action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app', fresh: true };
      expect(tabsAndRows(() => post({ key, action: 'sync', ...range, rev: first.rev, ops: [op] })), 'a tap').toEqual([1, 1]);
      expect(tabsAndRows(() => post({ key, action: 'sync', ...range, rev: first.rev })), 'the list').toEqual([1, 1]);
      expect(tabsAndRows(() => post({ key, action: 'sync', ...range, ops: [{ action: 'update', id: 'f1', patch: { note: 'x' } }] })), 'an edit').toEqual([1, 1]);
      // three taps in one request: still once
      const three = [1, 2, 3].map((i) => ({ ...op, id: `t${i}` }));
      expect(tabsAndRows(() => post({ key, action: 'sync', ...range, ops: three })), 'three taps').toEqual([1, 1]);
      expect(rt.sheets.get('Events')!.filter((r) => /^t\d$/.test(String(r[0])))).toHaveLength(3);
    });

    it('rows that another request wrote while this one waited for the lock are seen (a re-sent entry is not written twice)', () => {
      let other: (() => void) | null = null;
      const b = boot({ whileWaitingForLock: () => { const run = other; other = null; run?.(); } });
      b.g.setup!();
      const key = b.rt.props.get('API_KEY')!;
      const op = { action: 'log', id: 'b1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' };
      // the phone's beacon delivers the entry while the phone's own retry of it waits for the lock
      other = () => b.post({ key, ...op });
      const retry = b.post({ key, action: 'sync', ...range, ops: [{ ...op, queuedAt: Date.now() }] });
      expect(retry.results[0].ok).toBe(true);
      expect(b.rt.sheets.get('Events')!.filter((r) => r[0] === 'b1')).toHaveLength(1);
    });

    // owner (performance session): stage 0 of the script-cache proposal, measurement only (REFACTOR_PLAN section 8)
    it('the cache probe times a properties read and cache reads and writes, leaves nothing behind, and needs the key', () => {
      const { post, key, rt } = start();
      const revBefore = rt.props.get('REV');
      const r = post({ key, action: 'cacheProbe', debug: true });
      expect(r).toMatchObject({ ok: true, missed: true, found: 3 });
      for (const k of ['propsRead', 'cacheMiss', 'cachePut', 'cacheHit', 'cacheRemove']) expect(r.t[`${k}#`], k).toBeGreaterThan(0);
      expect(rt.cache.size, 'its own keys are removed again').toBe(0);
      expect(rt.props.get('REV'), 'no data moves').toBe(revBefore);
      expect(post({ key: 'wrong-key-123456', action: 'cacheProbe' })).toEqual(expect.objectContaining({ ok: false, error: 'unauthorized' }));
    });

    it('a first-attempt tap, a retry and an edit of a recent entry do not search the whole sheet', () => {
      const { post, key, count } = start();
      const first = post({ key, action: 'sync', ...range });
      const op = { action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' };
      const tap = count(() => post({ key, action: 'sync', ...range, rev: first.rev, ops: [{ ...op, fresh: true }] }));
      expect(tap.find).toBe(0);
      const retry = count(() => post({ key, action: 'sync', ...range, ops: [op] }));
      expect(retry.out.results[0].duplicate).toBe(true);
      expect(retry.find, 'a short sheet: the recent rows are all of it').toBe(0);
      const edit = count(() => post({ key, action: 'sync', ...range, ops: [{ action: 'update', id: 'f1', patch: { note: 'x' } }] }));
      expect(edit.out.results[0].event.note).toBe('x');
      // (owner's sync log: each "היה לפני" move searched the whole sheet) a recent entry is found in the recent rows
      expect(edit.find, 'a recent entry is not searched for').toBe(0);
      const del = count(() => post({ key, action: 'sync', ...range, ops: [{ action: 'delete', id: 'f1' }] }));
      expect([del.out.results[0].event.deleted, del.find]).toEqual([true, 0]);
    });

    it('on a long sheet a retry that says when it was queued is not searched for; one that does not (an older app) is', () => {
      const { post, key, count } = start();
      for (let i = 0; i < 510; i++) post({ key, action: 'log', id: `n${i}`, type: 'diaper', detail: 'wet', start: `${day} 01:00`, user: 'P', source: 'app' });
      const op = { action: 'log', id: 'r1', type: 'feed', detail: 'left', start: `${day} 02:00`, user: 'P', source: 'app' };
      // the sheet's rows were all written "now" in this test: queued a day and a half later, the recent rows reach back before it
      const later = count(() => post({ key, action: 'sync', ...range, ops: [{ ...op, queuedAt: Date.now() + 36 * 3_600_000 }] }));
      expect([later.out.results[0].ok, later.find]).toEqual([true, 0]);
      const old = count(() => post({ key, action: 'sync', ...range, ops: [{ ...op, id: 'r2' }] }));
      expect([old.out.results[0].ok, old.find]).toEqual([true, 1]);
    }, 60_000); // 500+ requests through the built bundle: about 1 s here, over 5 s on a busy CI runner

    it('an edit of an entry older than the recent rows still finds it (one search) and writes the right row', () => {
      const { rt, post, key, count } = start();
      post({ key, action: 'log', id: 'old', type: 'feed', detail: 'left', start: `${day} 00:30`, user: 'P', source: 'app' });
      for (let i = 0; i < 520; i++) post({ key, action: 'log', id: `n${i}`, type: 'diaper', detail: 'wet', start: `${day} 01:00`, user: 'P', source: 'app' });
      const edit = count(() => post({ key, action: 'sync', ...range, ops: [{ action: 'update', id: 'old', patch: { note: 'x' } }] }));
      expect(edit.out.results[0].event.note).toBe('x');
      expect(edit.find).toBe(1);
      const rows = rt.sheets.get('Events')!;
      expect(rows.find((r) => r[0] === 'old')![7]).toBe('x');
      expect(rows.filter((r) => r[7] === 'x')).toHaveLength(1);
    }, 60_000); // 500+ requests through the built bundle: about 1 s here, over 5 s on a busy CI runner

    it('the revision is read under the lock: a write that slipped in while waiting for it is not missed', () => {
      const { rt, post, key } = start();
      const first = post({ key, action: 'sync', ...range });
      // the other phone writes between this request's first look at the properties and its turn with the lock
      const ctx = rt.context;
      const realLock = ctx.LockService.getScriptLock;
      ctx.LockService.getScriptLock = () => {
        const l = realLock();
        return { ...l, waitLock: (ms: number) => (rt.props.set('REV', String(Number(rt.props.get('REV') ?? '0') + 1)), l.waitLock(ms)) };
      };
      const r = post({ key, action: 'sync', ...range, rev: first.rev, ops: [{ action: 'log', id: 'f1', type: 'feed', detail: 'left', start: `${day} 01:00`, user: 'P', source: 'app' }] });
      ctx.LockService.getScriptLock = realLock;
      expect(r.unchanged, 'someone else wrote: the list must come back').toBeUndefined();
      expect(r.events).toHaveLength(1);
      expect(Number(r.rev)).toBe(Number(first.rev) + 2); // theirs and ours
    });
  });

  // Owner: an edit made by mistake must be undoable later, also from the other phone: the version before the last edit is kept.
  it('an edit keeps the version before it in a "prev" column, added to a sheet made before that column existed', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const ev = rt.sheets.get('Events')!;
    ev[0] = ev[0]!.slice(0, 11); // a sheet from before the column
    const day = '2026-01-10';
    post({ key, action: 'log', id: 's1', type: 'sleep', detail: '', start: `${day} 01:00`, user: 'P', source: 'app' });
    expect(rt.sheets.get('Events')![0]).toHaveLength(11); // a log does not need the column
    const r = post({ key, action: 'update', id: 's1', patch: { start: `${day} 01:30`, end: `${day} 03:00` } });
    expect(JSON.parse(r.event.prev)).toEqual({ type: 'sleep', detail: '', start: `${day} 01:00`, end: '', note: '' });
    expect(rt.sheets.get('Events')![0]![11]).toBe('prev');
    const listed = post({ key, action: 'list', from: day, to: day }).events[0];
    expect(JSON.parse(listed.prev).start).toBe(`${day} 01:00`);
    // restoring is an ordinary edit back to those values; its own "before" is the mistaken version
    const back = post({ key, action: 'update', id: 's1', patch: JSON.parse(listed.prev) });
    expect(back.event).toMatchObject({ start: `${day} 01:00`, end: '' });
    expect(JSON.parse(back.event.prev)).toMatchObject({ start: `${day} 01:30`, end: `${day} 03:00` });
  });

  it('every answer says which build it comes from (the live test waits for the new one after a deploy)', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const build = post({ key, action: 'ping' }).build;
    expect(build).toBe((process.env.GITHUB_SHA ?? 'local').slice(0, 7));
    expect(post({ key: 'wrong', action: 'ping' }).build).toBe(build);
  });

  it("the baby's sex is a row of the Settings sheet and survives the settings copy", () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    expect(post({ key, action: 'settings' }).settings.babySex).toBeUndefined();
    post({ key, action: 'settings', set: { babySex: 'girl' } });
    expect(rt.sheets.get('Settings')!.some((r) => r[0] === 'babySex' && r[1] === 'girl')).toBe(true);
    expect(post({ key, action: 'sync', from: '2026-01-10', to: '2026-01-10' }).settings.babySex).toBe('girl');
    rt.props.delete('SETTINGS_JSON'); // straight from the sheet as well
    expect(post({ key, action: 'settings' }).settings.babySex).toBe('girl');
  });

  it('usage (F15): a "שימוש" tab with a column per counter, a row per day / parent / phone, replaced when sent again, without the lock or a new revision', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    let taken = 0;
    rt.context.LockService = { getScriptLock: () => ({ waitLock: () => void taken++, tryLock: () => (taken++, true), releaseLock: () => undefined }) };
    const rev = rt.props.get('REV');
    const send = (user: string, install: string, days: unknown) => post({ key, action: 'usage', user, install, version: 'abc1234', days });
    expect(send('Parent 1', 'p1', [{ date: '2026-11-12', counts: { open: 3, 'summary.insights': 2 } }])).toMatchObject({ ok: true });
    expect(send('Parent 2', 'p2', [{ date: '2026-11-12', counts: { 'log.wet': 1 } }])).toMatchObject({ ok: true });
    expect(send('Parent 1', 'p1', [{ date: '2026-11-12', counts: { open: 5 } }, { date: '2026-11-13', counts: { open: 1 } }])).toMatchObject({ ok: true });
    const rows = rt.sheets.get('שימוש')!;
    const head = rows[0]!.map(String);
    expect(head.slice(0, 5)).toEqual(['תאריך', 'הורה', 'מכשיר', 'גרסה', 'עודכן']);
    const col = (label: string) => head.indexOf(label);
    expect(col('פתיחת האפליקציה')).toBeGreaterThan(4);
    expect(col('סיכום: תובנות')).toBeGreaterThan(4);
    const body = rows.slice(1).map((r) => [String(r[0]).replace(/^'/, ''), r[1], r[2], r[col('פתיחת האפליקציה')], r[col('סיכום: תובנות')], r[col('רישום: פיפי')]]);
    expect(body).toEqual([
      ['2026-11-12', 'Parent 1', 'p1', 5, '', ''], // sent again: replaced, not added
      ['2026-11-12', 'Parent 2', 'p2', '', '', 1],
      ['2026-11-13', 'Parent 1', 'p1', 1, '', ''],
    ]);
    expect(taken).toBe(0);
    expect(rt.props.get('REV')).toBe(rev);
    // (owner) the state of each question that day, in words, in a column per question
    send('Parent 1', 'p1', [{ date: '2026-11-14', counts: { open: 1, 'seen.gaps': 2 }, states: { gaps: 'shown', night: 'off', sides: 'waiting', nextFeed: 'on' } }]);
    const h2 = rows[0]!.map(String);
    const last = rows[rows.length - 1]!;
    expect(last[h2.indexOf('שאלה: כל כמה זמן מאכילים')]).toBe('מוצגת');
    expect(last[h2.indexOf('שאלה: הרצף הארוך בלילה')]).toBe('כובתה ידנית');
    expect(last[h2.indexOf('שאלה: ימין ושמאל')]).toBe('ממתינה לנתונים');
    expect(last[h2.indexOf('שאלה: ההנקה הבאה')]).toBe('הודלקה ידנית');
    expect(last[h2.indexOf('נצפתה: כל כמה זמן מאכילים')]).toBe(2);
  });

  it('(F18) the feeding settings are rows of the Settings sheet, read back after the stored copy is gone; broken by hand: ignored', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    expect(post({ key, action: 'settings' }).settings.feeding).toBeUndefined();
    const f = { breast: false, expressed: true, formula: true, expressedMl: 70, formulaMl: 120 };
    post({ key, action: 'settings', set: { feeding: f } });
    const rows = rt.sheets.get('Settings')!;
    expect(rows.find((r) => r[0] === 'mlFormula')![1]).toBe(120);
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toEqual(f);
    // the owner breaks an amount by hand: the default amount instead; a kind broken by hand: no feeding settings at all
    rows.find((r) => r[0] === 'mlFormula')![1] = 'lots';
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toEqual({ ...f, formulaMl: 90 });
    rows.find((r) => r[0] === 'feedBreast')![1] = 'maybe';
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toBeUndefined();
    // a bottle is logged through the real bundle
    expect(post({ key, action: 'log', id: 'b1', type: 'bottle', detail: 'formula:120:30', start: '2026-11-14 11:00', user: 'P', source: 'app' }).ok).toBe(true);
  });

  it('(F22) the measure choice per bottle kind is a row of the Settings sheet; empty or broken by hand: never chosen (measured)', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const f = { breast: true, expressed: true, formula: true, expressedMl: 60, formulaMl: 120 };
    post({ key, action: 'settings', set: { feeding: f } });
    const rows = rt.sheets.get('Settings')!;
    expect(rows.find((r) => r[0] === 'measureFormula')![1]).toBe('');
    post({ key, action: 'settings', set: { feeding: { ...f, formulaMeasure: false } } });
    expect(rows.find((r) => r[0] === 'measureFormula')![1]).toBe(false);
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toEqual({ ...f, formulaMeasure: false });
    rows.find((r) => r[0] === 'measureFormula')![1] = 'maybe';
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toEqual(f);
    expect(post({ key, action: 'log', id: 'b2', type: 'bottle', detail: 'formula', start: '2026-11-14 11:00', user: 'P', source: 'app' }).ok).toBe(true);
  });

  it('(F30) pumping on / off is a row of the Settings sheet; empty or broken by hand: off; a pump is logged through the bundle', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const f = { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 };
    post({ key, action: 'settings', set: { feeding: f } });
    const rows = rt.sheets.get('Settings')!;
    expect(rows.find((r) => r[0] === 'feedPump')![1]).toBe('');
    post({ key, action: 'settings', set: { feeding: { ...f, pump: true } } });
    expect(rows.find((r) => r[0] === 'feedPump')![1]).toBe(true);
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toEqual({ ...f, pump: true });
    rows.find((r) => r[0] === 'feedPump')![1] = 'maybe';
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.feeding).toEqual(f);
    expect(post({ key, action: 'log', id: 'p1', type: 'pump', detail: 'right', start: '2026-11-14 11:00', user: 'P', source: 'app' }).ok).toBe(true);
    expect(post({ key, action: 'update', id: 'p1', patch: { detail: 'right:110' } }).ok).toBe(true);
    // (F32) the minutes it lasted, with the ml or alone; out of range refused
    expect(post({ key, action: 'update', id: 'p1', patch: { detail: 'right:110:15' } }).ok).toBe(true);
    expect(post({ key, action: 'log', id: 'p2', type: 'pump', detail: 'left::20', start: '2026-11-14 12:00', user: 'P', source: 'app' }).ok).toBe(true);
    expect(post({ key, action: 'update', id: 'p2', patch: { detail: 'left::181' } })).toMatchObject({ ok: false, error: 'invalid_event' });
  });

  it('(F21) tummy time on / off and its goal are rows of the Settings sheet; broken by hand: off or no goal', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    post({ key, action: 'settings', set: { tummy: { on: true, goal: 6 } } });
    const rows = rt.sheets.get('Settings')!;
    expect(rows.find((r) => r[0] === 'tummyOn')![1]).toBe(true);
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.tummy).toEqual({ on: true, goal: 6 });
    rows.find((r) => r[0] === 'tummyGoal')![1] = 'many';
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.tummy).toEqual({ on: true, goal: 0 });
    rows.find((r) => r[0] === 'tummyOn')![1] = 'maybe';
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.tummy).toBeUndefined();
    expect(post({ key, action: 'log', id: 't1', type: 'activity', detail: 'tummy:3', start: '2026-11-14 11:00', user: 'P', source: 'app' }).ok).toBe(true);
  });

  it("the baby's date of birth is a text row of the Settings sheet; a date typed by hand is read as that day", () => {
    const { rt, g, post } = boot();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    expect(post({ key, action: 'settings' }).settings.babyBirth).toBeUndefined();
    post({ key, action: 'settings', set: { babyBirth: '2026-09-14' } });
    expect(rt.sheets.get('Settings')!.some((r) => r[0] === 'babyBirth' && r[1] === "'2026-09-14")).toBe(true);
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.babyBirth).toBe('2026-09-14');
    // the owner fixes it in the sheet by hand: Sheets keeps a Date there
    const row = rt.sheets.get('Settings')!.find((r) => r[0] === 'babyBirth')!;
    row[1] = new Date('2026-09-13T22:00:00Z'); // midnight of 14 September in Israel
    rt.props.delete('SETTINGS_JSON');
    expect(post({ key, action: 'settings' }).settings.babyBirth).toBe('2026-09-14');
  });

  // A text that starts like a formula must stay text in the sheet (Sheets would compute "=1+1").
  it('feedback starting with = + - or @ is kept as text in the sheet and comes back unchanged', () => {
    const b = boot();
    b.g.setup!();
    const key = b.rt.props.get('API_KEY')!;
    const r = b.post({ key, action: 'feedback', id: 'fx', kind: 'other', text: '=1+1 ולא 2', user: 'P', version: 'v' });
    expect(r.ok).toBe(true);
    const row = b.rt.sheets.get('משוב')!.find((x) => x[7] === 'fx')!;
    expect(row[4]).toBe("'=1+1 ולא 2");
    expect(b.post({ key, action: 'feedbackList' }).feedback[0].text).toBe('=1+1 ולא 2');
  });

  // Owner: feedback in its own readable tab; the number lives in a script property and survives clearing.
  it('feedback: a readable "משוב" tab, numbers that go on after clearing, a retry stored once', () => {
    const b = boot();
    b.g.setup!();
    const key = b.rt.props.get('API_KEY')!;
    const send = (id: string, kind: string, text: string) => b.post({ key, action: 'feedback', id, kind, text, user: 'P', version: 'abc1234', log: 'line' });
    expect(b.post({ key, action: 'feedbackList' }).feedback).toEqual([]); // no tab yet: nothing, and nothing created
    expect(b.rt.sheets.has('משוב')).toBe(false);
    expect(send('a', 'bug', 'טקסט ראשון').item.no).toBe(1);
    expect(send('b', 'idea', 'רעיון חדש').item.no).toBe(2);
    expect(send('a', 'bug', 'טקסט ראשון').duplicate).toBe(true);
    const tab = b.rt.sheets.get('משוב')!;
    expect(tab[0]).toEqual(['מספר', 'נוצר', 'מי', 'סוג', 'טקסט', 'גרסה', 'יומן סנכרון', 'id']);
    expect(tab[2]!.slice(2, 6)).toEqual(['P', 'רעיון', 'רעיון חדש', 'abc1234']);
    const list = b.post({ key, action: 'feedbackList' }).feedback;
    expect(list.map((f: { no: number; kind: string; log: string }) => [f.no, f.kind, f.log])).toEqual([
      [1, 'bug', 'line'],
      [2, 'idea', 'line'],
    ]);
    expect(list[0].created).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
    expect(b.post({ key, action: 'feedbackClear' }).feedback).toEqual([]);
    expect(b.post({ key, action: 'feedbackList' }).feedback).toEqual([]);
    expect(tab[0]![0]).toBe('מספר'); // the titles stay
    expect(send('c', 'other', 'עוד').item.no).toBe(3);
    expect(b.rt.props.get('FEEDBACK_SEQ')).toBe('3');
    expect(b.post({ key, action: 'feedbackList' }).feedback.map((f: { no: number }) => f.no)).toEqual([3]);
  });

  // (consent, owner 17 Dec 2026) every agreement to "פרטיות ותנאים" as a readable row: who, when, phone, version, usage box
  it('consent: a readable "הסכמות" tab made by the first agreement; a retry stored once', () => {
    const b = boot();
    b.g.setup!();
    const key = b.rt.props.get('API_KEY')!;
    const send = (id: string, usage: boolean) => b.post({ key, action: 'consent', id, user: 'P', install: 'phone-1', version: 1, usage });
    expect(b.rt.sheets.has('הסכמות')).toBe(false);
    expect(send('a', true).ok).toBe(true);
    expect(send('a', true).duplicate).toBe(true);
    expect(send('b', false).ok).toBe(true);
    const tab = b.rt.sheets.get('הסכמות')!;
    expect(tab[0]).toEqual(['נוצר', 'מי', 'תפקיד', 'מכשיר', 'גרסה', 'ספירות שימוש', 'id']);
    expect(tab.slice(1).map((r) => r.slice(1))).toEqual([
      ['P', 'הורה', 'phone-1', 1, 'כן', 'a'],
      ['P', 'הורה', 'phone-1', 1, 'לא', 'b'],
    ]);
    // (review) a parent's name the phone sent stays text, never a formula; its retry is still found
    const f = () => b.post({ key, action: 'consent', id: 'c', user: '=1+1', install: 'phone-1', version: 1, usage: true });
    expect(f().ok).toBe(true);
    expect(tab[3]![1]).toBe("'=1+1");
    expect(f().duplicate).toBe(true);
  });

  // (owner, F17, 7 Dec 2026) the parents' questions for the visit: a readable tab of their own, made by the first question;
  // a deleted question's row is emptied (the titles stay) and skipped; the log's revision does not move
  it('questions for the visit: a "שאלות לביקור" tab, a retry stored once, a delete empties only its own row', () => {
    const b = boot();
    b.g.setup!();
    const key = b.rt.props.get('API_KEY')!;
    const rev = b.rt.props.get('REV');
    const add = (id: string, text: string) => b.post({ key, action: 'visitAdd', id, user: 'P', text });
    expect(b.post({ key, action: 'visitList' }).visit).toEqual([]);
    expect(b.rt.sheets.has('שאלות לביקור')).toBe(false); // reading creates nothing
    add('a', 'שאלה ראשונה');
    add('b', '=1+1 שאלה שנייה');
    expect(add('a', 'שאלה ראשונה').duplicate).toBe(true);
    const tab = b.rt.sheets.get('שאלות לביקור')!;
    expect(tab[0]).toEqual(['נוצר', 'מי', 'שאלה', 'id', 'נערך']); // (7 Dec) 'נערך' since editing
    expect(tab.length).toBe(3);
    const list = b.post({ key, action: 'visitList' }).visit;
    expect(list.map((q: { id: string; user: string; text: string }) => [q.id, q.user, q.text])).toEqual([
      ['a', 'P', 'שאלה ראשונה'],
      ['b', 'P', '=1+1 שאלה שנייה'], // kept as text in the sheet, given back as typed
    ]);
    expect(list[0].created).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
    expect(b.post({ key, action: 'visitDelete', ids: ['a'] }).visit.map((q: { id: string }) => q.id)).toEqual(['b']);
    expect(tab[0]![2]).toBe('שאלה');
    add('c', 'שלישית');
    expect(b.post({ key, action: 'visitList' }).visit.map((q: { id: string }) => q.id)).toEqual(['b', 'c']);
    expect(b.rt.props.get('REV')).toBe(rev);
  });

  // (owner, 7 Dec) editing: the new text and when in the question's own row; a tab made before editing gets "נערך" then
  it('questions for the visit: an edit writes its own row, and the title "נערך" in a tab made before it', () => {
    const b = boot();
    b.g.setup!();
    const key = b.rt.props.get('API_KEY')!;
    b.post({ key, action: 'visitAdd', id: 'a', user: 'P', text: 'ראשונה' });
    b.post({ key, action: 'visitAdd', id: 'b', user: 'P', text: 'שנייה' });
    const tab = b.rt.sheets.get('שאלות לביקור')!;
    tab[0] = ['נוצר', 'מי', 'שאלה', 'id']; // as made before editing
    const list = b.post({ key, action: 'visitEdit', id: 'b', text: '=שנייה ערוכה' }).visit;
    expect(list.map((q: { id: string; text: string; edited?: string }) => [q.id, q.text, !!q.edited])).toEqual([
      ['a', 'ראשונה', false],
      ['b', '=שנייה ערוכה', true],
    ]);
    expect(tab[0]).toEqual(['נוצר', 'מי', 'שאלה', 'id', 'נערך']);
    expect(tab[2]![2]).toBe("'=שנייה ערוכה"); // kept as text in the sheet
    expect(b.post({ key, action: 'visitEdit', id: 'zz', text: 'x' })).toMatchObject({ ok: false, error: 'not_found' });
    b.post({ key, action: 'visitDelete', ids: ['b'] });
    expect(tab[2]!.every((c) => c === '')).toBe(true); // the delete empties the edited column too
  });

  it('rotateKey invalidates the old key', () => {
    const { rt, g, post } = boot();
    g.setup!();
    const old = rt.props.get('API_KEY')!;
    g.rotateKey!();
    expect(rt.props.get('API_KEY')).not.toBe(old);
    expect(post({ key: old, action: 'ping' })).toMatchObject({ ok: false, error: 'unauthorized' });
  });
});

// Owner (family servers): the same bundle built with --family is a family's server.
describe('the bundle built for a family (--family)', () => {
  let famCode = '';
  beforeAll(() => {
    execFileSync('npx', ['tsx', 'scripts/build-server.ts', '--family'], { stdio: 'pipe' });
    famCode = readFileSync('apps-script/dist/Code.js', 'utf8');
    execFileSync('npx', ['tsx', 'scripts/build-server.ts'], { stdio: 'pipe' }); // leave the owner's build in place
  });
  const bootFam = () => {
    const rt = createGasRuntime();
    const g = rt.load(famCode);
    const post = (body: unknown) => JSON.parse(g.doPost!({ postData: { contents: JSON.stringify(body) } }).getContent());
    return { rt, g, post };
  };

  it("setup makes a separate admin key and prints the admin code for the owner after the family's code", () => {
    const { rt, g } = bootFam();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const admin = rt.props.get('ADMIN_KEY')!;
    expect(admin).toHaveLength(64);
    expect(admin).not.toBe(key);
    const decode = (l: string) => JSON.parse(Buffer.from(l.slice(4), 'base64url').toString('utf8'));
    const famLine = rt.logs.findIndex((l) => l.startsWith('BL1.'));
    const adminLine = rt.logs.findIndex((l) => l.startsWith('BLA.'));
    expect(decode(rt.logs[famLine]!)).toEqual({ u: 'https://script.google.com/macros/s/FAKE/exec', k: key });
    expect(decode(rt.logs[adminLine]!)).toEqual({ u: 'https://script.google.com/macros/s/FAKE/exec', k: admin });
    expect(adminLine).toBeGreaterThan(famLine);
    g.setup!(); // repeatable: the keys stay
    expect([rt.props.get('API_KEY'), rt.props.get('ADMIN_KEY')]).toEqual([key, admin]);
  });

  it("works for the family, gives no sheet link, and keeps the feedback for the owner's admin key", () => {
    const { rt, g, post } = bootFam();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const admin = rt.props.get('ADMIN_KEY')!;
    expect(post({ key, action: 'log', id: 'x1', type: 'diaper', detail: 'wet', start: '2000-01-01 00:00', user: 'P', source: 'app' }).ok).toBe(true);
    const s = post({ key, action: 'settings' });
    expect(s.ok).toBe(true);
    expect(s.sheetUrl).toBeUndefined();
    expect(post({ key, action: 'feedback', id: 'f1', kind: 'idea', text: 'רעיון', user: 'P' }).item.no).toBe(1);
    expect(post({ key, action: 'feedbackList' }).error).toBe('send_only');
    expect(post({ key: admin, action: 'feedbackList' }).feedback.map((f: { id: string }) => f.id)).toEqual(['f1']);
    expect(post({ key: admin, action: 'list', from: '2000-01-01', to: '2000-01-01' }).error).toBe('unauthorized');
    expect(post({ key: admin, action: 'feedbackClear', ids: ['f1'] }).feedback).toEqual([]);
  });

  it("the admin key reads the day totals of the phones' request counts from the usage tab (numbers only)", () => {
    const { rt, g, post } = bootFam();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const admin = rt.props.get('ADMIN_KEY')!;
    const today = post({ key, action: 'ping' }).serverNow.slice(0, 10);
    expect(post({ key, action: 'usage', user: 'P', install: 'i1', days: [{ date: today, counts: { 'sync.requests': 120, 'sync.ops': 7 } }] }).ok).toBe(true);
    expect(post({ key, action: 'usage', user: 'Q', install: 'i2', days: [{ date: today, counts: { 'sync.requests': 30 } }] }).ok).toBe(true);
    const r = post({ key: admin, action: 'usageTotals', days: 1 });
    expect(r.usageTotals).toEqual([{ date: today, requests: 150, ops: 7, phones: 2 }]);
    expect(post({ key, action: 'usageTotals' }).error).toBe('send_only');
  });

  it('the admin key reads every phone\'s usage days back from the usage tab, parents as "הורה 1" / "הורה 2" (F15 option B)', () => {
    const { rt, g, post } = bootFam();
    g.setup!();
    const key = rt.props.get('API_KEY')!;
    const admin = rt.props.get('ADMIN_KEY')!;
    const now = post({ key, action: 'ping' }).serverNow.slice(0, 10);
    const today = new Date(Date.parse(`${now}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10); // yesterday: a whole day
    expect(post({ key, action: 'settings', set: { parents: ['Parent A', 'Parent B'] } }).ok).toBe(true);
    expect(post({ key, action: 'usage', user: 'Parent B', install: 'i2', version: 'v2', days: [{ date: today, counts: { 'log.wet': 4, 'sync.requests': 30 }, states: { gaps: 'off' } }] }).ok).toBe(true);
    expect(post({ key, action: 'usage', user: 'Parent A', install: 'i1', version: 'v2', days: [{ date: today, counts: { 'log.feed_left': 2 } }] }).ok).toBe(true);
    const r = post({ key: admin, action: 'usageDays', days: 1 });
    expect(r.usageDays).toEqual([
      { date: today, parent: 'הורה 2', phone: 1, version: 'v2', counts: { 'log.wet': 4, 'sync.requests': 30 }, states: { gaps: 'off' } },
      { date: today, parent: 'הורה 1', phone: 2, version: 'v2', counts: { 'log.feed_left': 2 } },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/Parent A|Parent B|"i1"|"i2"/);
    expect(post({ key, action: 'usageDays' }).error).toBe('send_only');
  });

  it("the owner's build has no admin key: setup makes none and prints no admin code", () => {
    const { rt, g } = boot();
    g.setup!();
    expect(rt.props.has('ADMIN_KEY')).toBe(false);
    expect(rt.logs.some((l) => l.startsWith('BLA.'))).toBe(false);
  });
});
