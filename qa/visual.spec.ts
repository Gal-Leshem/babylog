/**
 * Visual QA run (`.claude/skills/visual-qa`): opens every screen and window with a day of data, by day, by night and at a
 * height of 560, measures it (`qa/measure.ts`), marks each finding on the screenshot and writes a report.
 *   npm run build && npx playwright test --config qa/playwright.config.ts --trace off
 *   QA_VIEWS=summary,visit   only the views whose name starts with one of these
 *   QA_OUT=<dir>             where the report goes (default qa/report, ignored by git; under test-results any other Playwright run would wipe it)
 * Findings the owner already accepted are listed in `qa/accepted.json` and reported apart, not as new.
 */
import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, consentFlag, control, install, nowLocal, openSettings, resetServer, seed } from '../e2e/helpers';
import { measurePage, type Finding } from './measure';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.QA_OUT ?? resolve(HERE, 'report'));
const only = (process.env.QA_VIEWS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
type Accepted = { view?: string; kind: string; where: string; why: string };
const accepted: Accepted[] = JSON.parse(readFileSync(resolve(HERE, 'accepted.json'), 'utf8'));

/** A view: how to reach it from Home. */
const VIEWS: [string, (page: Page) => Promise<unknown>][] = [
  ['home', async () => {}],
  ['meds-window', (p) => p.getByTestId('btn-meds').click()],
  ['bottle-window', (p) => p.getByTestId('btn-bottle').click()],
  ['tummy-window', (p) => p.getByTestId('open-tummy').click()],
  // (F30) pumping: the side window, the amount ("+ מ״ל" on a pump without an amount), and a pump in the edit form
  ['pump-window', (p) => p.getByTestId('open-pump').click()],
  ['pump-ml-window', (p) => p.getByTestId('add-ml').first().click()],
  ['pump-form', async (p) => { await p.getByTestId('recent-row').filter({ has: p.getByTestId('add-ml') }).first().locator('.rt').click(); await p.getByTestId('note').waitFor(); }],
  ['event-form', async (p) => { await p.getByTestId('recent-row').first().click(); await p.getByTestId('note').waitFor(); }],
  ['history', (p) => p.getByTestId('tab-history').click()],
  ['summary-day', async (p) => { await p.getByTestId('tab-summary').click(); await p.getByTestId('view-day').click(); }],
  ['summary-insights', async (p) => { await p.getByTestId('tab-summary').click(); await p.getByTestId('view-insights').click(); }],
  // (F33) "בחירת שאלות" with the widget marks (the owner's server: sheet link on, two insights marked)
  ['summary-pick', async (p) => { await p.getByTestId('tab-summary').click(); await p.getByTestId('view-insights').click(); await p.getByTestId('q-pick').click(); }],
  ['summary-visit', async (p) => { await p.getByTestId('tab-summary').click(); await p.getByTestId('view-visit').click(); }],
  ['settings', (p) => p.getByTestId('tab-settings').click()],
  ...(['family', 'feeding', 'activity', 'medicines', 'behaviour', 'feedback', 'advanced'] as const).map(
    (c) => [`settings-${c}`, (p: Page) => openSettings(p, c)] as [string, (page: Page) => Promise<unknown>],
  ),
  ['people-add', async (p) => { await openSettings(p, 'family'); await p.getByTestId('people-add-open').click(); }],
  ['sitter-add', async (p) => { await openSettings(p, 'family'); await p.getByTestId('sitter-add-open').click(); }],
  // (consent) "פרטיות ותנאים": the summary with the usage switch, the full text, and the one-time window (agreement taken
  // away for the view, given back by home())
  ['privacy', async (p) => { await p.getByTestId('tab-settings').click(); await p.getByTestId('set-privacy').click(); }],
  ['privacy-doc', async (p) => { await p.getByTestId('tab-settings').click(); await p.getByTestId('set-privacy').click(); await p.getByTestId('privacy-full').click(); }],
  ['consent-again', async (p) => {
    await p.evaluate(() => { localStorage.setItem('bl.qa.consent', localStorage.getItem('bl.consent.v1') ?? ''); localStorage.removeItem('bl.consent.v1'); });
    await p.reload();
    await p.getByTestId('consent-again').waitFor();
  }],
];

const PASSES = [
  { pass: 'day', night: 'never', height: 852 },
  { pass: 'night', night: 'always', height: 852 },
  { pass: 'h700', night: 'never', height: 700 },
  { pass: 'h560', night: 'never', height: 560 },
] as const;

async function home(page: Page) {
  await page.goto('/');
  const gaveBack = await page.evaluate(() => {
    const c = localStorage.getItem('bl.qa.consent');
    if (c) localStorage.setItem('bl.consent.v1', c);
    localStorage.removeItem('bl.qa.consent');
    return Boolean(c);
  });
  if (gaveBack) await page.reload();
  await page.getByTestId('tab-home').click();
  await page.getByTestId('home').waitFor();
}

/** Marks each finding with a numbered red frame, takes the whole page, removes the marks. */
async function marked(page: Page, file: string, fs: (Finding & { n: number })[]) {
  await page.evaluate((list) => {
    const layer = document.createElement('div');
    layer.id = '__qa';
    layer.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
    list.forEach((f) => {
      for (const [k, [l, t, w, h]] of (f.marks ?? [f.box]).entries()) {
        const d = document.createElement('div');
        d.style.cssText = `position:absolute;left:${l - 2}px;top:${t - 2}px;width:${w + 4}px;height:${h + 4}px;outline:2px solid #e0245e;border-radius:3px`;
        if (k === 0) {
          const n = document.createElement('b');
          n.textContent = String(f.n);
          n.style.cssText = 'position:absolute;top:-9px;right:-9px;font:700 10px/16px system-ui;min-width:16px;text-align:center;color:#fff;background:#e0245e;border-radius:8px';
          d.append(n);
        }
        layer.append(d);
      }
    });
    document.body.append(layer);
  }, fs);
  await page.screenshot({ path: file });
  await page.evaluate(() => document.getElementById('__qa')?.remove());
}

/** Design-wide: the same colour, size or control everywhere; counted once per run, not per element, and not marked. */
const WIDE = new Set(['contrast', 'contrast (bold)', 'tiny text', 'small target', 'target under 44']);

const isAccepted = (view: string, f: Finding) =>
  accepted.find((a) => (!a.view || view.startsWith(a.view)) && a.kind === f.kind && f.where.includes(a.where));

test('visual QA', async ({ page, request }) => {
  mkdirSync(OUT, { recursive: true });
  await resetServer(request);
  await control(request, 'sheet=1');
  await api(request, {
    action: 'settings',
    set: {
      tummy: { on: true, goal: 3 },
      babyBirth: '2026-10-01',
      widgetQs1: ['nextFeed', 'night'],
      feeding: { breast: true, expressed: true, formula: true, expressedMl: 60, formulaMl: 90, pump: true }, medicines: [{ id: 'm1', name: 'ברזל', schedule: 'daily' }, { id: 'm2', name: 'ויטמין D', schedule: 'daily' }] },
  });
  await seed(request, [
    { type: 'feed', detail: 'left', start: nowLocal(-30), end: nowLocal(-15) },
    { type: 'feed', detail: 'right', start: nowLocal(-200), end: nowLocal(-185) },
    { type: 'bottle', detail: 'formula', start: nowLocal(-400) },
    { type: 'diaper', detail: 'wet', start: nowLocal(-50) },
    { type: 'diaper', detail: 'poop', start: nowLocal(-250) },
    { type: 'diaper', detail: 'both', start: nowLocal(-1500) },
    { type: 'sleep', start: nowLocal(-180), end: nowLocal(-100) },
    { type: 'sleep', start: nowLocal(-1700), end: nowLocal(-1500) },
    { type: 'medicine', detail: 'm1', start: nowLocal(-120) },
    { type: 'activity', detail: 'tummy:5', start: nowLocal(-90) },
    { type: 'pump', detail: 'right', start: nowLocal(-60) },
    { type: 'pump', detail: 'both:180:20', start: nowLocal(-500) },
    { type: 'feed', detail: 'left', start: nowLocal(-1600), end: nowLocal(-1590), note: 'הערה קצרה' },
  ]);
  await consentFlag(page); // (F34) measure the consent feature's screens too (it ships off)
  await install(page);

  const numbers: Record<string, string[]> = {}; // per view: one number for a finding in every pass
  const wide: Record<string, { views: Set<string>; examples: Set<string> }> = {};
  const report: Record<string, { pass: string; findings: Finding[]; accepted: (Finding & { why: string })[]; shot: string }[]> = {};
  for (const p of PASSES) {
    await page.setViewportSize({ width: 393, height: p.height });
    await home(page);
    await openSettings(page, 'behaviour');
    await page.getByTestId(`night-${p.night}`).click();
    for (const [view, open] of VIEWS) {
      if (only.length && !only.some((o) => view.startsWith(o))) continue;
      await home(page);
      try {
        await open(page);
      } catch (e) {
        (report[view] ??= []).push({ pass: p.pass, findings: [{ kind: 'not reached', where: view, detail: String(e).split('\n')[0]!, box: [0, 0, 0, 0] }], accepted: [], shot: '' });
        continue;
      }
      await page.waitForTimeout(450); // windows rise, fonts and icons settle
      // the screen scrolls inside <main> (the page never does): with no window open, the phone grows to the whole screen so
      // that everything is measured and seen in one picture; a window is taken at its true height (what it hides is reported)
      const grow = await page.evaluate(() => {
        const m = document.querySelector('main');
        return document.querySelector('.sheet-backdrop') || !m ? 0 : Math.max(0, m.scrollHeight - m.clientHeight);
      });
      if (grow) {
        await page.setViewportSize({ width: 393, height: p.height + grow });
        await page.waitForTimeout(250);
      }
      const hiddenInWindow = await page.evaluate(() => {
        const s = [...document.querySelectorAll('.sheet')].pop();
        return s ? Math.max(0, s.scrollHeight - s.clientHeight) : 0;
      });
      const all = await page.evaluate(measurePage);
      if (hiddenInWindow > 0)
        all.push({ kind: 'window scrolls', where: view, detail: `${hiddenInWindow} px of the window are below its fold at this height`, box: [0, 0, 0, 0] });
      const acc = all.flatMap((f) => { const a = isAccepted(view, f); return a ? [{ ...f, why: a.why }] : []; });
      const fresh = all.filter((f) => !isAccepted(view, f) && !WIDE.has(f.kind));
      for (const f of all.filter((f) => WIDE.has(f.kind) && !isAccepted(view, f))) {
        const key = `${f.kind}: ${f.kind.startsWith('contrast') ? f.detail.split('» ')[1] : f.kind === 'tiny text' ? f.detail.split(' at ')[1] : f.where.replace(/^\[[^\]]*\]\s*/, '') + ' ' + (f.detail.match(/x([\d.]+) px/)?.[1] ?? '') + ' px high'}`;
        const w = (wide[key] ??= { views: new Set(), examples: new Set() });
        w.views.add(`${view}/${p.pass}`);
        if (w.examples.size < 4) w.examples.add(`${f.where} ${(f.detail.split(' (')[0] ?? '').slice(0, 40)}`);
      }
      const shot = `${view}-${p.pass}.png`;
      const known = (numbers[view] ??= []);
      const numbered = fresh.map((f) => {
        const k = `${f.kind} ${f.where} ${f.detail}`;
        if (!known.includes(k)) known.push(k);
        return { ...f, n: known.indexOf(k) + 1 };
      });
      await marked(page, resolve(OUT, shot), numbered);
      if (grow) await page.setViewportSize({ width: 393, height: p.height });
      (report[view] ??= []).push({ pass: p.pass, findings: fresh, accepted: acc, shot });
    }
  }
  await home(page);
  await openSettings(page, 'behaviour');
  await page.getByTestId('night-auto').click();

  // the report: new findings by view and pass, numbered as on the screenshot; accepted ones counted apart
  const lines = ['# Visual QA', '', `Views: ${Object.keys(report).length}, each by day, by night and at 560 px high. Screenshots beside this file: <view>-<pass>.png, numbers as below.`, ''];
  const kinds = new Map<string, number>();
  for (const [view, rows] of Object.entries(report)) {
    // one line per finding, with the passes it was met in (the same number on every screenshot)
    const met = new Map<string, { f: Finding; passes: string[] }>();
    for (const r of rows) for (const f of r.findings) {
      const k = `${f.kind} ${f.where} ${f.detail}`;
      if (!met.has(k)) met.set(k, { f, passes: [] });
      met.get(k)!.passes.push(r.pass);
    }
    const acc = rows.flatMap((r) => r.accepted);
    lines.push(`## ${view}${acc.length ? ` (${new Set(acc.map((a) => a.why)).size} accepted kind(s) left out: ${[...new Set(acc.map((a) => a.why))].join('; ')})` : ''}`);
    const order = numbers[view] ?? [];
    const list = [...met.entries()].sort((a, b) => (order.indexOf(a[0]) + 1 || 999) - (order.indexOf(b[0]) + 1 || 999));
    for (const [k, { f, passes }] of list) {
      kinds.set(f.kind, (kinds.get(f.kind) ?? 0) + 1);
      lines.push(`${order.indexOf(k) + 1 || '-'}. **${f.kind}** (${passes.join(', ')}) \`${f.where}\`: ${f.detail}`);
    }
    if (!list.length) lines.push('none');
    lines.push('');
  }
  lines.splice(3, 0, 'New findings by kind: ' + ([...kinds].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'), '');
  lines.push('## Design-wide (once per run: a colour, a size or a control used in many places)');
  for (const [k, w] of Object.entries(wide).sort((a, b) => b[1].views.size - a[1].views.size))
    lines.push(`- **${k}** in ${w.views.size} view(s) (${[...new Set([...w.views].map((v) => v.split('/')[1]))].join(', ')}), e.g. ${[...w.examples].map((e) => `\`${e}\``).join('; ')}`);
  writeFileSync(resolve(OUT, 'report.md'), lines.join('\n'));
  writeFileSync(resolve(OUT, 'report.json'), JSON.stringify(report, null, 1));

  // one sheet of every view by day and night, scaled down, to look at as a whole
  const tiles = Object.entries(report).flatMap(([view, rows]) => rows.filter((r) => r.shot && (r.pass === 'day' || r.pass === 'night')).map((r) => ({ label: `${view} · ${r.pass}`, file: resolve(OUT, r.shot) })));
  const html = `<body style="margin:0;background:#555;font:12px system-ui;color:#fff;display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:${6 * 206}px">${tiles
    .map((t) => `<figure style="margin:0;width:198px"><figcaption>${t.label}</figcaption><img style="width:198px" src="data:image/png;base64,${readFileSync(t.file).toString('base64')}"></figure>`)
    .join('')}</body>`;
  const sheet = await page.context().newPage();
  await sheet.setViewportSize({ width: 6 * 206 + 16, height: 800 });
  await sheet.setContent(html);
  await sheet.screenshot({ path: resolve(OUT, 'sheet.png'), fullPage: true });
  await sheet.close();
  console.log(`visual QA report: ${resolve(OUT, 'report.md')}`);
});
