import { type Page, expect, test } from '@playwright/test';
import { api, install, nowLocal, resetServer } from './helpers';

/**
 * (owner bug, 22 Dec 2026) After a sync the parent could not leave the screen the app had opened on. One error while Home was
 * being drawn again did exactly that: the tabs took the taps, the screen and the lit tab stayed.
 */
test.beforeEach(async ({ request }) => resetServer(request));

/** Makes Home's recent list fail the next `times` times it is worked out (it is worked out again when a sync brings news). */
const breakHome = (page: Page, times: number) =>
  page.evaluate((left) => {
    const sort = Array.prototype.sort;
    Array.prototype.sort = function (this: unknown[], ...a: []) {
      if (left > 0 && this.some((x) => typeof x === 'object' && x !== null && 'tone' in x && 'who' in x)) {
        left--;
        throw new TypeError('forced: Private Name');
      }
      return sort.apply(this, a);
    } as typeof sort;
  }, times);

const otherParentLogs = (request: Parameters<typeof api>[0]) => api(request, { action: 'log', id: 'guard-1', type: 'diaper', detail: 'poop', start: nowLocal(-3), user: 'Parent Two', source: 'app' });
const crashes = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('bl.synclog.v1') ?? '[]') as { result: string; crash?: string }[]).filter((e) => e.result === 'crash').map((e) => e.crash));

async function everyTabOpens(page: Page): Promise<void> {
  for (const [tab, screen] of [['history', '.page'], ['settings', '[data-testid=settings-menu]'], ['summary', '[data-testid=summary]']] as const) {
    await page.getByTestId(`tab-${tab}`).click();
    await expect(page.getByTestId(`tab-${tab}`)).toHaveClass('on');
    await expect(page.locator('.main')).toHaveCount(1);
    await expect(page.locator(`.main ${screen}`)).toBeVisible();
    await expect(page.getByTestId('home')).toHaveCount(0);
  }
}

test('an error while Home is redrawn after a sync: Home is built again with the news, the tabs work, the log says it', async ({ page, request }) => {
  await install(page);
  await breakHome(page, 1);
  await otherParentLogs(request);
  await expect.poll(() => crashes(page), { timeout: 15_000 }).toHaveLength(1);
  const [text] = await crashes(page);
  expect(text).toContain('home | TypeError forced');
  expect(text, 'what follows a colon may quote data').not.toContain('Private Name');
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
  await everyTabOpens(page);
  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
});

test('a Home that fails every time leaves the other tabs working and does not loop', async ({ page, request }) => {
  await install(page);
  await breakHome(page, 1e9);
  await otherParentLogs(request);
  await expect.poll(() => crashes(page), { timeout: 15_000 }).toHaveLength(1);
  await everyTabOpens(page);
  expect(await crashes(page)).toHaveLength(1);
});
