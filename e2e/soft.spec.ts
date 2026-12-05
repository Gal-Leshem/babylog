import { expect, test, type Page } from '@playwright/test';
import { api, install, nowLocal, resetServer, seed } from './helpers';

// F24 (owner, 5 Dec): the soft look by day. Night keeps its own look as it was.

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

async function theme(page: Page, mode: 'never' | 'always') {
  await page.getByTestId('tab-settings').click();
  await page.getByTestId(`night-${mode}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', mode === 'never' ? 'day' : 'night');
  await page.getByTestId('tab-home').click();
}

/** For every big button: its tint, its icon circle, whether the icon sits above the label, and whether the next tag covers it. */
const buttons = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.home .big')].map((b) => {
      const ico = b.querySelector('.ico');
      const lbl = b.querySelector('.lbl')!;
      const tag = b.querySelector('.nexttag');
      const r = b.getBoundingClientRect();
      const i = ico?.getBoundingClientRect();
      const l = lbl.getBoundingClientRect();
      const t = tag?.getBoundingClientRect();
      return {
        id: b.getAttribute('data-testid'),
        h: r.height,
        bg: getComputedStyle(b).backgroundColor,
        circle: ico ? getComputedStyle(ico).backgroundColor : null,
        wide: i ? i.width / i.height : 0,
        above: i ? i.bottom <= l.top + 1 : true,
        inside: [i, l, t].every((x) => !x || (x.top >= r.top - 1 && x.bottom <= r.bottom + 1)),
        tagClear: !t || !i || t.bottom <= i.top + 1,
      };
    }),
  );

test('by day every button has its colour, the icon in a circle above the label, at every height; two icons make a pill', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' }, { id: 'm1', name: 'ברזל', icon: '🍓', schedule: 'daily', dose: '10', doseUnit: 'טיפות' }] } });
  await install(page);
  await theme(page, 'never');
  // two nursing buttons (their short row used to put the icon beside the label), then with the bottle: three in the row
  for (const bottle of [false, true]) for (const [w, h] of [[393, 852], [375, 667], [360, 560]] as const) {
    if (bottle && w === 393) {
      await page.getByTestId('tab-settings').click();
      await page.getByTestId('feeding-formula').click();
      await page.getByTestId('tab-home').click();
    }
    await page.setViewportSize({ width: w, height: h });
    const all = await buttons(page);
    expect(all.length).toBe(bottle ? 8 : 7);
    for (const b of all) {
      expect.soft(b.h, `${b.id} at ${h}`).toBeGreaterThanOrEqual(56);
      expect.soft(b.above, `${b.id} icon above the label at ${h}`).toBe(true);
      expect.soft(b.inside, `${b.id} fits at ${h}`).toBe(true);
      expect.soft(b.tagClear, `${b.id} tag clear of the icon at ${h}`).toBe(true);
      expect.soft(b.bg, `${b.id} tinted`).not.toBe('rgb(255, 255, 255)');
      expect.soft(b.circle, `${b.id} circle`).not.toBe('rgba(0, 0, 0, 0)');
    }
    const by = Object.fromEntries(all.map((b) => [b.id, b]));
    expect(by['btn-feed_left']!.bg).toBe(by['btn-feed_right']!.bg); // both sides one colour
    expect(new Set([by['btn-feed_left']!.bg, by['btn-wet']!.bg, by['btn-poop']!.bg, by['btn-both']!.bg, by['btn-sleep']!.bg, by['btn-meds']!.bg]).size).toBe(6);
    if (bottle) expect(by['btn-bottle']!.bg).not.toBe(by['btn-feed_left']!.bg);
    expect(by['btn-both']!.wide).toBeGreaterThan(1.3); // two icons: a longer pill
    expect(by['btn-meds']!.wide).toBeGreaterThan(1.3);
    expect(by['btn-wet']!.wide).toBeLessThan(1.05); // one icon: a circle
  }
  expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('600 16px Rubik', 'שלום')))).toBe(true);
});

test('by day "התעורר" has the colours of a morning; at night it keeps the night look', async ({ page }) => {
  await install(page);
  await theme(page, 'never');
  await page.getByTestId('btn-sleep').click();
  await expect(page.getByTestId('btn-sleep')).toContainText('התעורר');
  const look = () => page.getByTestId('btn-sleep').evaluate((b) => ({ img: getComputedStyle(b).backgroundImage, circle: getComputedStyle(b.querySelector('.ico')!).backgroundColor, border: getComputedStyle(b).borderTopColor }));
  const day = await look();
  expect(day.img).toContain('gradient');
  expect(day.circle).toBe('rgb(255, 210, 122)');
  expect(day.border).toBe('rgba(0, 0, 0, 0)'); // only the warm ring, not the night's purple border around it
  await theme(page, 'always');
  const night = await look();
  expect(night.img).toBe('none');
  expect(night.circle).toBe('rgba(0, 0, 0, 0)');
});

test('by day "הוספה בדיעבד" and tummy time share one white card, half each; without tummy time it takes the whole card', async ({ page, request }) => {
  await install(page);
  await theme(page, 'never');
  const halves = () =>
    page.evaluate(() => {
      const card = document.querySelector('.lrow')!.getBoundingClientRect();
      return {
        card: { w: card.width, bg: getComputedStyle(document.querySelector('.lrow')!).backgroundColor },
        links: [...document.querySelectorAll('.lrow .link')].map((l) => {
          const r = l.getBoundingClientRect();
          return { id: l.getAttribute('data-testid'), w: r.width, h: r.height, top: r.top };
        }),
      };
    });
  let m = await halves();
  expect(m.card.bg).toBe('rgb(255, 255, 255)');
  expect(m.links.map((l) => l.id)).toEqual(['add-late']);
  expect(m.links[0]!.w).toBeGreaterThan(m.card.w - 2);
  expect(m.links[0]!.h).toBeGreaterThanOrEqual(36);
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 } } });
  await page.reload();
  await expect(page.getByTestId('open-tummy')).toBeVisible();
  m = await halves();
  expect(m.links.map((l) => l.id)).toEqual(['add-late', 'open-tummy']);
  for (const l of m.links) expect(Math.abs(l.w - m.card.w / 2)).toBeLessThan(2);
  expect(Math.abs(m.links[0]!.top - m.links[1]!.top)).toBeLessThan(1);
  await theme(page, 'always');
  expect((await halves()).card.bg).toBe('rgba(0, 0, 0, 0)'); // night: the quiet links as before
});

test('by day the recent list puts each icon in a light circle of its colour; at night there is none', async ({ page, request }) => {
  await seed(request, [
    { type: 'diaper', detail: 'wet', start: nowLocal(-30) },
    { type: 'feed', detail: 'left', start: nowLocal(-20) },
  ]);
  await install(page);
  await theme(page, 'never');
  const dots = () => page.locator('.rrow .ri .dot').evaluateAll((xs) => xs.map((x) => [x.className, getComputedStyle(x).backgroundColor]));
  const day = await dots();
  expect(day.map(([c]) => c)).toEqual(['dot t-feed', 'dot t-wet']);
  expect(day[0]![1]).not.toBe(day[1]![1]);
  for (const [, bg] of day) expect(bg).not.toBe('rgba(0, 0, 0, 0)');
  await theme(page, 'always');
  for (const [, bg] of await dots()) expect(bg).toBe('rgba(0, 0, 0, 0)');
});
