import { expect, test } from '@playwright/test';
import { addDaysLocal, control, install, resetServer, seed, todayLocal } from './helpers';

// (owner, F20, 29 Nov) TEMPORARY: the nursing length check in Settings > מתקדם, on the owner's phone only. Remove with the screen.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

test('without a sheet link (as on a family server) there is no nursing check button', async ({ page }) => {
  await install(page);
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('open-feedback')).toBeVisible();
  await expect(page.getByTestId('open-nursing-check')).toHaveCount(0);
});

test('with the owner server the check shows numbers only and copies the same lines', async ({ page, context, request }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await control(request, 'sheet=1');
  const day = addDaysLocal(todayLocal(), -1); // relative to today: always inside the loaded days
  await seed(request, [
    { type: 'feed', detail: 'left', start: `${day} 10:00` },
    { type: 'feed', detail: 'right', start: `${day} 10:12` },
    { type: 'feed', detail: 'left', start: `${day} 14:00` },
    { type: 'feed', detail: 'right', start: `${day} 14:25` },
  ]);
  await install(page);
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('open-nursing-check').click();
  await expect(page.getByTestId('nursing-check')).toBeVisible();
  await expect(page.getByTestId('nc-line').nth(3)).toContainText('מהם 21 עד 59 דק׳: 1');
  await expect(page.getByTestId('nursing-check')).toContainText('עד 20 דק׳ (מ-2): 1 מדידות');
  await page.getByTestId('nc-copy').click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('לחיצות הנקה: 4');
  expect(text).not.toMatch(/\d{1,2}:\d{2}|20\d\d-/); // no times of day or dates
  await page.getByTestId('nc-back').click();
  await expect(page.getByTestId('sect-advanced')).toBeVisible();
});
