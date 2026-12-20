import { expect, test, type Page } from '@playwright/test';
import { CODE, actionsSeen, consentRows, install, openSettings, resetServer, usageRows } from './helpers';
import { localDate } from '../src/shared/tz';

/**
 * (consent, owner 17 and 20 Dec 2026) "פרטיות ותנאים": a required box in the first-run screen (a new family and a joining
 * parent), before a caregiver joins, and once in a window on every phone already connected; the usage box is checked by
 * default and decides whether usage counts are sent. Each agreement is recorded on the server ("הסכמות").
 */

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const setVisibility = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

async function newFamily(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('setup-code').fill(CODE);
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('install-step2')).toBeVisible();
  await page.getByTestId('name-1').fill('Parent One');
  await page.getByTestId('name-2').fill('Parent Two');
  await page.getByTestId('name-baby').fill('Baby');
  await page.getByTestId('ob-sex-boy').click();
  await page.getByTestId('me-1').click();
}

test('a new family cannot start without agreeing; the agreement is recorded with the usage box checked by default', async ({ page, request }) => {
  await newFamily(page);
  const sect = page.getByTestId('consent');
  await expect(sect).toContainText('בגיליון Google');
  await expect(page.getByTestId('consent-agree')).not.toBeChecked(); // nothing agreed for them
  await expect(page.getByTestId('consent-usage')).toBeChecked(); // (owner, 20 Dec) checked by default
  // the summary and the full text a tap away, the screen kept as it was
  await page.getByTestId('consent-doc').click();
  await expect(page.getByTestId('privacy-sheet')).toContainText('באחריותה הבלעדית של כל משפחה');
  await page.getByTestId('privacy-close').click();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('consent-need')).toHaveText('כדי להתחיל צריך לאשר את הפרטיות והתנאים.');
  await expect(page.getByTestId('home')).toHaveCount(0);
  expect(await actionsSeen(request)).not.toContain('consent');
  await page.getByTestId('consent-agree').check();
  await expect(page.getByTestId('consent-need')).toHaveCount(0);
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('consent-again')).toHaveCount(0);
  await expect.poll(async () => consentRows(request)).toEqual([expect.objectContaining({ user: 'Parent One', role: 'parent', version: 1, usage: true })]);
  // a reload neither asks again nor sends again
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(page.getByTestId('consent-again')).toHaveCount(0);
  expect(await consentRows(request)).toHaveLength(1);
});

test('a phone connected before the page existed agrees once in a window with no way around it', async ({ page, request }) => {
  await install(page);
  await expect.poll(async () => (await consentRows(request)).length).toBe(1);
  await page.evaluate(() => localStorage.removeItem('bl.consent.v1')); // as every phone before this version
  await page.reload();
  const win = page.getByTestId('consent-again');
  await expect(win).toBeVisible();
  await expect(win).toContainText('עדכנו את הפרטיות והתנאים');
  await expect(win.getByText('לא עכשיו')).toHaveCount(0); // (owner, 20 Dec) no "not now"
  await win.click({ position: { x: 20, y: 20 } }); // the dimmed screen does not close it
  await expect(win).toBeVisible();
  await page.getByTestId('consent-ok').click();
  await expect(page.getByTestId('consent-need')).toBeVisible();
  await expect(win).toBeVisible();
  await page.getByTestId('consent-usage').uncheck();
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('consent-ok').click();
  await expect(win).toHaveCount(0);
  await expect.poll(async () => (await consentRows(request)).map((c) => c.usage)).toEqual([true, false]);
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(win).toHaveCount(0);
});

test('usage counts go only with the usage box: off drops them, the Settings switch turns them back on', async ({ page, request }) => {
  const start = Date.now();
  await page.clock.setSystemTime(start);
  await newFamily(page);
  await page.getByTestId('consent-usage').uncheck();
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.getByTestId('btn-wet').click();
  await setVisibility(page, 'hidden');
  await setVisibility(page, 'visible');
  // the next day the app is left: with the box off nothing is sent and nothing is kept
  await page.clock.setSystemTime(start + 24 * 3600_000);
  await setVisibility(page, 'hidden');
  await page.waitForTimeout(1_000);
  expect(await actionsSeen(request)).not.toContain('usage');
  expect(await usageRows(request)).toEqual([]);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('bl.usage.v1') ?? '{}'));
  expect(kept.days?.[localDate(start)]).toBeUndefined();

  // Settings > פרטיות ותנאים: the switch, off as chosen; on is recorded as a new agreement
  await setVisibility(page, 'visible');
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('set-privacy')).toContainText('ספירות שימוש כבויות');
  await page.getByTestId('set-privacy').click();
  const sw = page.getByTestId('usage-switch');
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await consentRows(request)).map((c) => c.usage)).toEqual([false, true]);
});

test('a joining parent agrees on its own phone too', async ({ page, browser, request }) => {
  await install(page, 1);
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('setup-code').fill(CODE);
  await p.getByTestId('connect').click();
  await p.getByTestId('me-2').click();
  await p.getByTestId('finish').click();
  await expect(p.getByTestId('consent-need')).toBeVisible();
  await p.getByTestId('consent-agree').check();
  await p.getByTestId('finish').click();
  await expect(p.getByTestId('home')).toBeVisible();
  await expect.poll(async () => (await consentRows(request)).map((c) => c.user).sort()).toEqual(['Parent One', 'Parent Two']);
  await ctx.close();
});
