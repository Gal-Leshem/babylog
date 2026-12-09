import { expect, test, type Page } from '@playwright/test';
import { api, install, nowLocal, openSettings, pinPageDay, resetServer, seed } from './helpers';

// F25 (owner, 9 Dec): BabyLog's own icons in place of the emoji. The emoji stays as hidden text (copy, tests); the drawn
// picture is what a parent sees. Variants: the wake-up's sun, the formula bottle, nursing on the right (the left mirrored).

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

/** Every drawn icon on the screen: its id, whether its file loaded, whether it is mirrored, its size. */
const icons = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('.icw')].map((w) => {
      const img = w.querySelector('img')!;
      const r = img.getBoundingClientRect();
      return { id: w.dataset.icon!, loaded: img.complete && img.naturalWidth > 0, mirror: img.classList.contains('mirror'), w: r.width, h: r.height };
    }),
  );

async function allLoaded(page: Page): Promise<void> {
  await expect.poll(async () => (await icons(page)).filter((i) => !i.loaded).map((i) => i.id)).toEqual([]);
}

test('Home draws its own icons: every kind, the formula bottle, the right side mirrored, the wake-up sun', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { feeding: { breast: true, expressed: false, formula: true } } });
  await seed(request, [
    { type: 'bottle', detail: 'formula:60', start: nowLocal(-30) },
    { type: 'sleep', detail: '', start: nowLocal(-200), end: nowLocal(-110) },
  ]);
  await install(page);
  await allLoaded(page);
  const icon = async (testId: string) => page.getByTestId(testId).locator('.icw').first().getAttribute('data-icon');
  expect(await icon('btn-feed_left')).toBe('nursing_left');
  expect(await icon('btn-feed_right')).toBe('nursing_left');
  await expect(page.getByTestId('btn-feed_right').locator('img.ic')).toHaveClass(/mirror/);
  await expect(page.getByTestId('btn-feed_left').locator('img.ic')).not.toHaveClass(/mirror/);
  expect(await icon('btn-wet')).toBe('pee');
  expect(await page.getByTestId('btn-both').locator('.icw').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.icon))).toEqual(['pee', 'poop']);
  expect(await icon('btn-sleep')).toBe('sleep');
  // the emoji is still the button's text (hidden), so copying and the older tests read it
  await expect(page.getByTestId('btn-feed_left')).toContainText('🤱');
  // the recent list: the formula bottle and the wake-up's sun (not vitamin D's)
  const rows = page.getByTestId('recent-row');
  await expect(rows.filter({ hasText: 'בקבוק תמ״ל' }).locator('.icw')).toHaveAttribute('data-icon', 'formula');
  await expect(rows.filter({ hasText: 'התעורר' }).locator('.icw')).toHaveAttribute('data-icon', 'wake');
  // (owner, 9 Dec) the sleep tile's icon is its title: big enough to read (about 25 px), and the tile no taller than the feed tile
  const tile = await page.evaluate(() => ({
    icon: document.querySelector('[data-testid="tile-sleep-icon"] .icw')!.getBoundingClientRect().height,
    sleep: document.querySelector('[data-testid="tile-sleep"]')!.getBoundingClientRect().height,
    feed: document.querySelector('[data-testid="tile-feed"]')!.getBoundingClientRect().height,
  }));
  expect(tile.icon).toBeGreaterThanOrEqual(22);
  expect(tile.sleep).toBeLessThanOrEqual(tile.feed);
  // the sleep button turns into the wake-up's sun
  await page.getByTestId('btn-sleep').click();
  await expect(page.getByTestId('btn-sleep').locator('.icw')).toHaveAttribute('data-icon', 'wake');
  // about the emoji's size: the big button's icon at 26 to 28 px is drawn 32 to 36 px
  const big = (await icons(page)).find((i) => i.id === 'pee')!;
  expect(big.w).toBeGreaterThan(28);
  expect(big.w).toBeLessThan(40);
  expect(big.h).toBe(big.w);
});

test('every screen draws its icons from files that load, and the medicines keep their chosen icons', async ({ page, request }) => {
  await api(request, {
    action: 'settings',
    set: {
      tummy: { on: true, goal: 3 },
      medicines: [
        { id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' },
        { id: 'm1', name: 'ברזל', icon: '🍓', schedule: 'daily' },
      ],
    },
  });
  // (CI at 00:01, 9 Dec) "5 minutes ago" was yesterday and History, which opens on today, drew 4 icons: the page's day is pinned
  const d = await pinPageDay(page);
  await seed(request, [{ type: 'diaper', detail: 'wet', start: `${d} 11:55`, source: 'siri' }]);
  await install(page);
  await allLoaded(page);
  const ids = new Set((await icons(page)).map((i) => i.id));
  for (const id of ['vitamin_d', 'strawberry', 'tummy', 'siri', 'tab_home', 'tab_history', 'tab_summary', 'tab_settings']) expect(ids, id).toContain(id);
  for (const tab of ['history', 'summary', 'settings'] as const) {
    await page.getByTestId(`tab-${tab}`).click();
    await allLoaded(page);
    expect((await icons(page)).length, tab).toBeGreaterThan(4);
  }
  // the tummy icon chosen on this phone is drawn too
  await openSettings(page, 'activity');
  await page.getByTestId('tummy-icon-🐢').click();
  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('open-tummy').locator('.icw')).toHaveAttribute('data-icon', 'turtle');
});

test('at night the red tint covers the drawn icons as it covered the emoji', async ({ page }) => {
  await install(page);
  await openSettings(page, 'behaviour');
  await page.getByTestId('night-always').click();
  await page.getByTestId('tint-red').click();
  await page.getByTestId('tab-home').click();
  const filter = await page.getByTestId('btn-wet').locator('.ico').evaluate((e) => getComputedStyle(e).filter);
  expect(filter).toContain('sepia');
  await expect(page.getByTestId('btn-wet').locator('img.ic')).toBeVisible();
});

// (owner, 9 Dec, a bug) formula alone showed the expressed-milk bottle on Home: the bottle button shows the kind it logs;
// both kinds show the plain bottle and the window that opens offers each kind with its own icon
test('the bottle button shows the bottle of the kind it logs', async ({ browser, request }) => {
  test.setTimeout(90_000); // five phones set up in turn
  const cases: [Record<string, boolean>, Record<string, string>][] = [
    [{ breast: true, expressed: true, formula: false }, { 'btn-bottle': 'bottle' }],
    [{ breast: true, expressed: false, formula: true }, { 'btn-bottle': 'formula' }],
    [{ breast: false, expressed: false, formula: true }, { 'btn-bottle_formula': 'formula' }],
    [{ breast: false, expressed: true, formula: true }, { 'btn-bottle_expressed': 'bottle', 'btn-bottle_formula': 'formula' }],
    [{ breast: true, expressed: true, formula: true }, { 'btn-bottle': 'bottle' }],
  ];
  for (const [feeding, want] of cases) {
    await resetServer(request);
    await api(request, { action: 'settings', set: { feeding: { ...feeding, expressedMl: 60, formulaMl: 90 } } });
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const icon = (testId: string) => page.getByTestId(testId).locator('.icw').first().getAttribute('data-icon', { timeout: 5000 });
    await install(page);
    for (const [testId, id] of Object.entries(want)) expect(await icon(testId), `${JSON.stringify(feeding)} ${testId}`).toBe(id);
    if (feeding.breast && feeding.expressed && feeding.formula) {
      // both kinds with nursing: the window offers each kind with its own icon
      await page.getByTestId('btn-bottle').click();
      expect(await icon('bottle-kind-expressed')).toBe('bottle');
      expect(await icon('bottle-kind-formula')).toBe('formula');
    }
    await ctx.close();
  }
});
