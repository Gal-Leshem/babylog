import { expect, test, type Page } from '@playwright/test';
import { CODE, actionsSeen, consentFlag, consentRows, install, openSettings, resetServer, usageRows } from './helpers';
import { localDate } from '../src/shared/tz';

/**
 * (consent, owner 17 and 20 Dec 2026) "פרטיות ותנאים": a required box in the first-run screen (a new family and a joining
 * parent), before a caregiver joins, and once in a window on every phone already connected; the usage box is checked by
 * default and decides whether usage counts are sent. Each agreement is recorded on the server ("הסכמות").
 * (F34, owner 21 Dec) The feature ships OFF behind a flag (`src/app/flags.ts`): these tests turn it on per browser; the last
 * describe checks that, off, the app is as it was (the other specs run with it off).
 */

test.beforeEach(async ({ page, request }) => {
  await resetServer(request);
  if (!test.info().title.startsWith('flag off')) await consentFlag(page);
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
  // (CI, slow server) the phone marks its agreement sent when the answer lands, after the server stored it: removed before
  // that, the late mark wrote it back and the window never came -> wait for the phone's own mark first
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('bl.consent.v1') ?? '{}').sent === true);
  await page.evaluate(() => localStorage.removeItem('bl.consent.v1')); // as every phone before this version
  await page.reload();
  const win = page.getByTestId('consent-again');
  await expect(win).toBeVisible();
  await expect(win).toContainText('הפרטיות והתנאים עודכנו');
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
  await consentFlag(ctx);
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

test('a caregiver agrees before joining; the code is used only after it; recorded as a caregiver under its own name', async ({ page, browser, request }) => {
  await install(page);
  await openSettings(page, 'family');
  await page.getByTestId('people-add-open').click();
  await page.getByTestId('people-submit').click();
  const code = (await page.getByTestId('people-code-text').textContent())!.trim();
  await page.getByTestId('people-close').click();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  await consentFlag(ctx);
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('setup-code').fill(code);
  await p.getByTestId('connect').click();
  await expect(p.getByTestId('carer-consent')).toBeVisible();
  await p.getByTestId('carer-join').click();
  await expect(p.getByTestId('consent-need')).toBeVisible();
  await expect(p.getByTestId('home')).toHaveCount(0);
  await p.getByTestId('consent-agree').check();
  await p.getByTestId('carer-join').click();
  await expect(p.getByTestId('home')).toBeVisible();
  await expect.poll(async () => (await consentRows(request)).map((c) => `${c.user}:${c.role}`).sort()).toEqual(['Parent One:parent', 'מטפל/ת 1:carer']);
  await ctx.close();
});

test('a babysitter gets a notice and the summary a tap away, no boxes', async ({ page, browser }) => {
  await install(page);
  await openSettings(page, 'family');
  await page.getByTestId('sitter-add-open').click();
  await page.getByTestId('people-submit').click();
  const link = (await page.getByTestId('people-link-text').textContent())!.trim();
  await page.getByTestId('people-close').click();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  await consentFlag(ctx);
  const s = await ctx.newPage();
  await s.goto(link);
  await expect(s.getByTestId('sitter-privacy')).toContainText('בגיליון Google');
  await expect(s.getByTestId('consent-agree')).toHaveCount(0);
  await s.getByTestId('sitter-privacy-open').click();
  await expect(s.getByTestId('privacy-sheet')).toContainText('לא ייעוץ רפואי');
  await s.getByTestId('privacy-close').click();
  await s.getByTestId('sitter-start').click();
  await expect(s.getByTestId('home')).toBeVisible();
  await expect(s.getByTestId('consent-again')).toHaveCount(0);
  await ctx.close();
});

test('the page: a summary in cards, the full text, a Settings row of its own (last) with the usage switch', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('install-privacy').click();
  const sheet = page.getByTestId('privacy-sheet');
  await expect(sheet.locator('.pcard')).toHaveCount(6);
  await sheet.getByTestId('privacy-full').click();
  await expect(sheet.getByTestId('privacy-doc')).toContainText('היא אינה מכשיר רפואי, אינה מאבחנת, אינה ממליצה על טיפול');
  await page.getByTestId('privacy-close').click();
  await install(page);
  await page.getByTestId('tab-settings').click();
  expect(await page.locator('[data-testid="settings-menu"] .srow b').allTextContents()).toEqual(['אני והמשפחה', 'האכלה', 'פעילות', 'תוספים ותרופות', 'תצוגה והתנהגות', 'משוב', 'מתקדם', 'פרטיות ותנאים']);
  await page.getByTestId('set-privacy').click();
  const p = page.getByTestId('privacy');
  await expect(p.locator('.pcard')).toHaveCount(6);
  await expect(p).toContainText('ובמצב חירום חייגו 101');
  await expect(page.getByTestId('privacy-updated')).toContainText('גרסה 1');
  await expect(page.getByTestId('usage-switch')).toHaveAttribute('aria-checked', 'true'); // (owner, 20 Dec) on by default
  await page.getByTestId('privacy-full').click();
  const doc = page.getByTestId('privacy-doc');
  await expect(doc).toContainText('מטפלים קבועים שההורים הוסיפו'); // (F29, owner 13 Dec)
  await expect(doc).toContainText('באחריותה הבלעדית של כל משפחה'); // (owner, 20 Dec)
  await expect(doc).toContainText('על המסמך חל הדין הישראלי');
  // back goes to the summary first, then to Settings
  await page.getByTestId('privacy-back').click();
  await expect(page.getByTestId('privacy-text')).toBeVisible();
  await page.getByTestId('privacy-back').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible();
  await openSettings(page, 'advanced');
  await expect(page.getByTestId('open-privacy')).toHaveCount(0);
});

// (F34) the flag off, as it ships: nothing of the feature shows, and nothing is recorded
test('flag off: no box at install, no window for a phone that never agreed, the old page, usage as before', async ({ page, request }) => {
  await page.goto('/');
  await page.getByTestId('setup-code').fill(CODE);
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('install-step2')).toBeVisible();
  await expect(page.getByTestId('consent')).toHaveCount(0);
  await install(page);
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByTestId('consent-again')).toHaveCount(0);
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('set-privacy')).toHaveCount(0);
  await openSettings(page, 'advanced');
  await page.getByTestId('open-privacy').click();
  await expect(page.getByTestId('privacy')).toContainText('סטטיסטיקת שימוש');
  await expect(page.locator('.pcard')).toHaveCount(0);
  expect(await consentRows(request)).toEqual([]);
  expect(await actionsSeen(request)).not.toContain('consent');
});

