import { test, expect } from '@playwright/test';
import { CODE, addDaysLocal, api, install, pickDate, resetServer, todayLocal } from './helpers';

// F27 (owner, 8 Dec): onboarding for a new family. One long screen after the code: the parents, who am I, the baby's name
// and sex (required, nothing preselected), the date of birth (optional), the feeding kinds (nursing on; a bottle turned on
// here is "ללא מדידה"), a note on vitamin D and one on tummy time; then Home. A phone joining a family that is set up only
// says who it is (nothing preselected) and changes nothing on the server.

test.beforeEach(async ({ request }) => resetServer(request));

const connect = async (page: import('@playwright/test').Page) => {
  await page.goto('/');
  await expect(page.getByTestId('install')).toContainText('ברוכים הבאים');
  await page.getByTestId('setup-code').fill(CODE);
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('install-step2')).toBeVisible();
};

test('a new family: empty fields, sex required, bottles without an amount, everything saved in one go', async ({ page, request }) => {
  await connect(page);
  await expect(page.getByTestId('install-step2')).toContainText('נעים להכיר');
  // no defaults to delete first
  await expect(page.getByTestId('name-1')).toHaveValue('');
  await expect(page.getByTestId('name-2')).toHaveValue('');
  await expect(page.getByTestId('name-baby')).toHaveValue('');
  // nursing on, bottles off; the bottle note only once a bottle is on
  await expect(page.getByTestId('ob-feeding-breast')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('ob-feeding-formula')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('ob-feeding-note')).not.toContainText('בלי כמות');
  await page.getByTestId('ob-feeding-formula').click();
  await expect(page.getByTestId('ob-feeding-note')).toContainText('בקבוק נרשם בלי כמות');
  await expect(page.locator('.amtpick')).toHaveCount(0); // no amount here (owner)
  // (owner, F21b) the vitamin D line names its source, with the link and the page's date
  const vitd = page.getByTestId('vitd-source');
  await expect(vitd).toHaveAttribute('href', 'https://me.health.gov.il/parenting/raising-children/early-childhood-care/vitamin-d-for-babies/');
  await expect(vitd).toContainText('משרד הבריאות');
  await expect(vitd).toContainText('5.1.2025');
  // nursing can be turned off while a bottle is on, but the last kind cannot
  await page.getByTestId('ob-feeding-breast').click();
  await expect(page.getByTestId('ob-feeding-formula')).toBeDisabled();
  await page.getByTestId('ob-feeding-breast').click();

  await page.getByTestId('name-1').fill('Parent One');
  await page.getByTestId('name-2').fill('Parent Two');
  await page.getByTestId('name-baby').fill('Baby');
  await page.getByTestId('me-2').click();
  // nothing preselected for the sex: "מתחילים" without it stays here and asks
  await expect(page.getByTestId('ob-sex-boy')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('ob-sex-girl')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('sex-need')).toHaveText('רק עוד דבר אחד: בן או בת? כך נדע איך לכתוב (ער או ערה).');
  await expect(page.getByTestId('home')).toHaveCount(0);
  expect((await api(request, { action: 'settings' })).settings.babySex).toBeUndefined();
  await page.getByTestId('ob-sex-girl').click();
  await expect(page.getByTestId('sex-need')).toHaveCount(0);
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();

  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('btn-bottle')).toBeVisible();
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings).toMatchObject({
    parents: ['Parent One', 'Parent Two'],
    babyName: 'Baby',
    babySex: 'girl',
    feeding: { breast: true, expressed: false, formula: true, formulaMeasure: false },
  });
  const s = (await api(request, { action: 'settings' })).settings;
  expect(s.babyBirth).toBeUndefined(); // optional, not asked again
  expect(s.feeding.expressedMeasure).toBeUndefined(); // a kind left off keeps its choice unmade
  // this phone is the parent chosen
  await page.getByTestId('btn-wet').click();
  await expect.poll(async () => (await api(request, { action: 'list', from: '2000-01-01', to: '2100-01-01' })).events.map((e: { user: string }) => e.user)).toEqual(['Parent Two']);
});

test('a new family may give the date of birth: it is saved with the rest', async ({ page, request }) => {
  await connect(page);
  await page.getByTestId('name-1').fill('Parent One');
  await page.getByTestId('name-2').fill('Parent Two');
  await page.getByTestId('name-baby').fill('Baby');
  await page.getByTestId('ob-sex-boy').click();
  const birth = addDaysLocal(todayLocal(), -18); // relative to today: a fixed date would rot
  await pickDate(page, 'ob-birth', birth);
  await expect(page.getByTestId('ob-birth-label')).not.toHaveText('לבחירת תאריך');
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings.babyBirth).toBe(birth);
});

test('a phone joining a family that is set up only says who it is, nothing preselected, and changes nothing', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { parents: ['Parent One', 'Parent Two'], babyName: 'Baby', babySex: 'boy' } });
  const before = (await api(request, { action: 'settings' })).settings;
  await connect(page);
  await expect(page.getByTestId('install-step2')).toContainText('ברוכים הבאים');
  await expect(page.getByTestId('install-step2')).toContainText('Baby');
  await expect(page.getByTestId('name-1')).toHaveCount(0);
  await expect(page.getByTestId('ob-sex-boy')).toHaveCount(0);
  await expect(page.getByTestId('me-1')).toHaveText('Parent One');
  await expect(page.locator('.chip.on')).toHaveCount(0);
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('install-error')).toHaveText('בחרו מי אתם בטלפון הזה');
  await page.getByTestId('me-2').click();
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.getByTestId('btn-wet').click();
  await expect.poll(async () => (await api(request, { action: 'list', from: '2000-01-01', to: '2100-01-01' })).events.map((e: { user: string }) => e.user)).toEqual(['Parent Two']);
  expect((await api(request, { action: 'settings' })).settings).toEqual(before);
});

test('a phone already connected never sees the first-run screen again, even on a server whose settings look new', async ({ page, request }) => {
  await install(page);
  await resetServer(request); // the server's settings are back to the defaults (as a fresh sheet)
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('install')).toHaveCount(0);
  await expect(page.getByTestId('install-step2')).toHaveCount(0);
});

test('an older family that kept the default baby name is not new: a joining phone does not undo its bottles or names', async ({ page, request }) => {
  // the install screen before F27 prefilled "התינוק" and let a family keep it
  await api(request, { action: 'settings', set: { parents: ['Parent One', 'Parent Two'], feeding: { breast: true, expressed: false, formula: true, expressedMl: 60, formulaMl: 120 } } });
  const before = (await api(request, { action: 'settings' })).settings;
  expect(before.babyName).toBe('התינוק');
  await connect(page);
  await expect(page.getByTestId('name-1')).toHaveCount(0);
  await page.getByTestId('me-1').click();
  await page.getByTestId('consent-agree').check();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('btn-bottle')).toBeVisible();
  expect((await api(request, { action: 'settings' })).settings).toEqual(before);
});
