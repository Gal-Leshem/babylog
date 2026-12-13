import { expect, test, type Page } from '@playwright/test';
import { api, install, nowLocal, openSettings, resetServer, seed } from './helpers';

// (owner, 13 Dec 2026) "go by the experts' standards" (.claude/skills/visual-qa/standards.md): one start line per screen
// (Apple's inset grouped lists, Material 3's supporting text, GOV.UK / Carbon / Polaris labels), text a parent reads at
// least 11 px (Apple's minimum), grey text at WCAG's 4.5:1. The app is right to left: a line starts at its right.

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

/** Distance from the screen's right edge to where each element's first line starts: the ink of its text (a Range), or the
 *  right of its box for `box:` selectors, or the start of its content box (inside padding and border) for `content:`. */
const starts = (page: Page, sels: string[]) =>
  page.evaluate((sels) => {
    const W = document.documentElement.clientWidth;
    return sels.map((s) => {
      const [kind, sel] = s.includes(':') && /^(box|content|ink):/.test(s) ? [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)] : ['ink', s];
      const el = document.querySelector(sel);
      if (!el) return { sel: s, at: NaN };
      const r = el.getBoundingClientRect();
      if (kind === 'box') return { sel: s, at: Math.round((W - r.right) * 2) / 2 };
      if (kind === 'content') {
        const cs = getComputedStyle(el);
        return { sel: s, at: Math.round((W - r.right + parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth)) * 2) / 2 };
      }
      const range = document.createRange();
      range.selectNodeContents(el);
      const first = [...range.getClientRects()].filter((x) => x.width > 0);
      const top = Math.min(...first.map((x) => x.top));
      const line = first.filter((x) => x.top < top + 4);
      return { sel: s, at: Math.round((W - Math.max(...line.map((x) => x.right))) * 2) / 2 };
    });
  }, sels);

function oneLine(found: { sel: string; at: number }[]) {
  for (const f of found) expect(f.at, f.sel).not.toBeNaN();
  const at = found[0]!.at;
  for (const f of found) expect(Math.abs(f.at - at), `${f.sel} starts ${f.at} px in, ${found[0]!.sel} ${at}`).toBeLessThanOrEqual(1);
}

async function seedWeek(page: Page, request: Parameters<typeof seed>[0]) {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 }, babyBirth: '2026-10-01' } });
  const ev: Record<string, unknown>[] = [];
  for (let d = 0; d < 8; d++)
    ev.push(
      { type: 'feed', detail: 'left', start: nowLocal(-30 - d * 1440), end: nowLocal(-15 - d * 1440) },
      { type: 'diaper', detail: 'wet', start: nowLocal(-50 - d * 1440) },
      { type: 'sleep', start: nowLocal(-300 - d * 1440), end: nowLocal(-200 - d * 1440) },
    );
  await seed(request, ev);
  await install(page);
}

test('a heading or note beside a card starts on the card\'s text line; a page title and back link on the cards\' edge', async ({ page, request }) => {
  await seedWeek(page, request);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-day').click();
  await expect(page.getByTestId('week-note')).toBeAttached();
  // Summary: the tables' rows, the notes under them, the week's headings and notes, the timeline's and counts' insides
  oneLine(
    await starts(page, [
      'box:table.sum tbody .shead .sc',
      "[data-testid='day-summary'] > p.muted",
      '.week h3',
      "[data-testid='tl-note']",
      'content:.tlcard',
      "[data-testid='cnt-note']",
      'content:.cnt',
      "[data-testid='week-note']",
    ]),
  );
  // Visit: the section's icon and the note under the report on the cards' text line
  await page.getByTestId('view-visit').click();
  await expect(page.getByTestId('visit-questions')).toBeVisible();
  await expect(page.locator('.vnote')).toBeAttached();
  oneLine(await starts(page, ['box:.qsec .ico', 'content:.q.vq', '.vnote']));
  // Settings: the title on the list's edge; in a category the back link on the card's edge, its headings and rows on one line
  await page.getByTestId('tab-settings').click();
  oneLine(await starts(page, ["[data-testid='settings'] > h2", 'box:.smenu']));
  await openSettings(page, 'feeding');
  oneLine(await starts(page, ["[data-testid='settings-back']", 'box:.sect']));
  oneLine(await starts(page, ['content:.sect', '.sect h3', '.sect .prow .t b']));
});

/** Relative luminance contrast of two computed colours. */
function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = c.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => {
      const x = Number(v) / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

test('grey text reads at WCAG\'s 4.5:1 on every surface, by day and at night; nothing on Summary or Home under 11 px', async ({ page, request }) => {
  await seedWeek(page, request);
  const colours = () =>
    page.evaluate(() => {
      const probe = document.createElement('div');
      document.body.append(probe);
      const get = (v: string) => {
        probe.style.color = `var(${v})`;
        return getComputedStyle(probe).color;
      };
      const out = { muted: get('--muted'), surfaces: ['--surface', '--bg', '--field'].map(get) };
      probe.remove();
      return out;
    });
  for (const mode of ['never', 'always'] as const) {
    await openSettings(page, 'behaviour');
    await page.getByTestId(`night-${mode}`).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', mode === 'never' ? 'day' : 'night');
    const c = await colours();
    for (const s of c.surfaces) expect(contrast(c.muted, s), `${mode}: ${c.muted} on ${s}`).toBeGreaterThanOrEqual(4.5);
  }
  await openSettings(page, 'behaviour');
  await page.getByTestId('night-never').click();
  /** Every element that holds visible text of its own, with a size under 11 px. */
  const tiny = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('#app *:not(.ic-t)')] /* .ic-t: the emoji kept behind a drawn icon for copying */
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && /[^\s●•·‹›✓]/.test(n.textContent ?? '')))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
        })
        .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 11)
        .map((e) => `${e.className || e.tagName} «${e.textContent?.trim().slice(0, 20)}» ${getComputedStyle(e).fontSize}`),
    );
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-day').click();
  await expect(page.getByTestId('week-note')).toBeAttached();
  expect(await tiny()).toEqual([]);
  // Home at every height (the next feed's tag got smaller on short screens)
  for (const [w, h] of [[393, 852], [393, 700], [393, 560], [360, 560]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.getByTestId('tab-home').click();
    await expect(page.getByTestId('next-tag')).toBeVisible();
    expect(await tiny(), `${w} x ${h}`).toEqual([]);
  }
});
