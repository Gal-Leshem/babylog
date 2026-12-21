import { type Browser, type Page, expect, test } from '@playwright/test';
import { encodeCarerCode } from '../src/app/config';
import { MOCK, consentRows, control, install, openSettings, resetServer, serverEvents } from './helpers';

/**
 * (F29 stage 1, owner 12 Dec 2026) A permanent caregiver: a parent adds one in Settings > אני והמשפחה > "מטפלים ובייביסיטר", the
 * caregiver's phone joins with the personal code (BL2), logs under its own name, sees the family's details read-only; a
 * parent renames it (the history follows) and removes it (its phone shows "המכשיר נותק"). Spec: docs/F29_SPEC.md.
 */

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

/** A parent's phone adds a caregiver with the suggested name; returns the code the window shows. */
async function addCarer(page: Page): Promise<string> {
  await openSettings(page, 'family');
  await expect(page.getByTestId('sect-people')).toContainText('עדיין אין מטפלים קבועים');
  await page.getByTestId('people-add-open').click();
  await expect(page.getByTestId('people-name')).toHaveValue('מטפל/ת 1');
  // (owner, 14 Dec) the window says the caregiver stays; the 24 hours are said only once the code exists, as a time to join by
  await expect(page.getByTestId('people-add')).toContainText('ונשאר מחובר עד שתסירו אותו');
  await expect(page.getByTestId('people-add')).not.toContainText('24');
  await expect(page.getByTestId('sect-people')).toContainText('ונשארים מחוברים עד שמסירים אותם');
  await expect(page.getByTestId('sect-people')).not.toContainText('קוד אישי, שבתוקף');
  await page.getByTestId('people-submit').click();
  const code = (await page.getByTestId('people-code-text').textContent())!.trim();
  expect(code.startsWith('BL2.')).toBe(true);
  await expect(page.getByTestId('people-join-by')).toContainText('הקוד יפוג מחר ב-'); // 24 hours from now
  await expect(page.getByTestId('people-code')).toContainText('אחרי שמתחברים, החיבור קבוע. הקוד יפוג מחר ב-');
  await expect(page.getByTestId('people-code')).toContainText("אפשר ליצור קוד חדש בהגדרות, במסך ״אני והמשפחה״.");
  await expect(page.getByTestId('people-code')).not.toContainText('צריך להתחבר');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByTestId('people-copy').click();
  await expect(page.getByTestId('people-copied')).toBeVisible();
  const message = await page.evaluate(() => navigator.clipboard.readText());
  expect(message).toContain(code);
  expect(message).toMatch(/\(הקוד יפוג מחר ב-\d\d:\d\d\. אם לא הספקתם להתחבר עד אז, בקשו מההורים קוד חדש\. אחרי שמתחברים, החיבור קבוע\.\)$/);
  await page.getByTestId('people-close').click();
  return code;
}

/** A second phone (its own browser profile) enters a caregiver's code. */
async function joinPhone(browser: Browser, code: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('setup-code').fill(code);
  await p.getByTestId('connect').click();
  // no "מי אני": the code says who it is; (consent, owner 17 Dec) a caregiver agrees before joining
  await expect(p.getByTestId('carer-consent')).toBeVisible();
  await p.getByTestId('carer-join').click();
  await expect(p.getByTestId('consent-need')).toBeVisible();
  await expect(p.getByTestId('home')).toHaveCount(0);
  await p.getByTestId('consent-agree').check();
  await p.getByTestId('carer-join').click();
  await expect(p.getByTestId('home')).toBeVisible();
  return p;
}

test('a caregiver joins with a personal code, logs under its own name and sees the family read-only', async ({ page, browser, request }) => {
  await install(page);
  const code = await addCarer(page);
  await expect(page.getByTestId('person-line')).toContainText('עדיין אין מכשיר מחובר');

  const carer = await joinPhone(browser, code);
  await carer.getByTestId('btn-feed_left').click(); // Home is the same as a parent's
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.user)).toEqual(['מטפל/ת 1']);
  // (consent) the parent's agreement and the caregiver's, each under its own name and role (the server stamps the caregiver)
  await expect.poll(async () => (await consentRows(request)).map((c) => `${c.user}:${c.role}`).sort()).toEqual(['Parent One:parent', 'מטפל/ת 1:carer']);
  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('recent-row').first()).toContainText('מטפל/ת 1', { timeout: 20_000 });

  // the caregiver's Settings: no feeding, activity or medicines; the family's details read-only, no saving
  await carer.getByTestId('tab-settings').click();
  await expect(carer.getByTestId('set-family')).toBeVisible();
  for (const cat of ['feeding', 'activity', 'medicines']) await expect(carer.getByTestId(`set-${cat}`)).toHaveCount(0);
  await openSettings(carer, 'family');
  await expect(carer.getByTestId('me-option')).toHaveText('מטפל/ת 1');
  for (const id of ['baby-name', 'baby-birth', 'parent-1', 'parent-2']) await expect(carer.getByTestId(id)).toBeDisabled(); // inside the disabled fieldset
  await expect(carer.getByTestId('baby-name')).toHaveValue('Baby');
  await expect(carer.getByTestId('save-settings')).toHaveCount(0);
  await expect(carer.getByTestId('person-row')).toHaveCount(1);
  await expect(carer.getByTestId('person-line')).toContainText('מכשיר אחד מחובר, כולל המכשיר הזה');
  await expect(carer.getByTestId('person-rename')).toHaveCount(0);
  await expect(carer.getByTestId('people-add-open')).toHaveCount(0);
  await expect(carer.getByTestId('sect-people')).toContainText('רק ההורים יכולים');

  // the parent's list shows the connected device and the parent's own Settings are unchanged
  await openSettings(page, 'feeding');
  await openSettings(page, 'family');
  await expect(page.getByTestId('person-line')).toContainText('מכשיר אחד מחובר');
  await expect(page.getByTestId('save-settings')).toBeVisible();
  await expect(page.getByTestId('me-option')).toHaveCount(2);
  await carer.context().close();
});

test('renaming a caregiver shows the new name on its entries and on its phone; removing it disconnects the phone', async ({ page, browser, request }) => {
  await install(page);
  const carer = await joinPhone(browser, await addCarer(page));
  await carer.getByTestId('btn-wet').click();
  await expect.poll(async () => (await serverEvents(request)).length).toBe(1);

  await openSettings(page, 'feeding');
  await openSettings(page, 'family');
  await page.getByTestId('person-rename').click();
  await page.getByTestId('people-name').fill('Parent One'); // a parent's name is taken
  await page.getByTestId('people-submit').click();
  await expect(page.getByTestId('people-msg')).toContainText('זה השם של אחד ההורים');
  await page.getByTestId('people-name').fill('Grandma');
  await page.getByTestId('people-submit').click();
  await expect(page.getByTestId('people-rename')).toBeHidden();
  await expect(page.getByTestId('person-row')).toContainText('Grandma');

  // the entry stays as logged on the server; every phone shows the current name
  expect((await serverEvents(request))[0]?.user).toBe('מטפל/ת 1');
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-row').first()).toContainText('Grandma', { timeout: 20_000 });
  await expect(page.getByTestId('history-row').first()).not.toContainText('מטפל/ת 1');
  await carer.getByTestId('tab-settings').click();
  await openSettings(carer, 'family');
  await expect(carer.getByTestId('me-option')).toHaveText('Grandma', { timeout: 20_000 });
  // a new entry from the renamed phone carries the new name
  await carer.getByTestId('tab-home').click();
  await carer.getByTestId('btn-poop').click();
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.user).sort()).toEqual(['Grandma', 'מטפל/ת 1']);

  // removal: the phone is cut off at its next check
  await page.getByTestId('tab-settings').click();
  await openSettings(page, 'family');
  await page.getByTestId('person-remove').click();
  await expect(page.getByTestId('people-remove')).toContainText('המכשיר של');
  await page.getByTestId('people-remove-yes').click();
  await expect(page.getByTestId('sect-people')).toContainText('עדיין אין מטפלים קבועים');
  await expect(carer.getByTestId('disconnected')).toBeVisible({ timeout: 20_000 });
  await expect(carer.getByTestId('disconnected')).toContainText('המכשיר נותק מהיומן של Baby');
  await carer.getByTestId('disconnected-new-code').click();
  await expect(carer.getByTestId('setup-code')).toBeVisible();
  await carer.context().close();
});

test('a used-up or cancelled code is refused with the 24-hour explanation', async ({ page, browser }) => {
  await install(page);
  const code = await addCarer(page);
  await page.getByTestId('person-cancel').click(); // nobody joined yet: "ביטול הקוד" removes the invitation
  await expect(page.getByTestId('sect-people')).toContainText('עדיין אין מטפלים קבועים');
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByTestId('setup-code').fill(code);
  await p.getByTestId('connect').click();
  // (consent) the code is tried when joining, after the caregiver agreed
  await p.getByTestId('consent-agree').check();
  await p.getByTestId('carer-join').click();
  await expect(p.getByTestId('install-error')).toContainText('קוד אישי עובד 24 שעות');
  await p.getByTestId('carer-back').click();
  await p.getByTestId('setup-code').fill(encodeCarerCode(`${MOCK}/`, 'not-a-real-secret-123'));
  await p.getByTestId('connect').click();
  await p.getByTestId('consent-agree').check();
  await p.getByTestId('carer-join').click();
  await expect(p.getByTestId('install-error')).toContainText('קוד אישי עובד 24 שעות');
  await expect(p.getByTestId('home')).toBeHidden();
  await ctx.close();
});

test('a server a version behind (no people actions): no "מטפלים ובייביסיטר" card, the parent family section as before', async ({ page, request }) => {
  await install(page);
  await control(request, 'refuse=people');
  await openSettings(page, 'family');
  await expect(page.getByTestId('save-settings')).toBeVisible();
  await expect(page.getByTestId('me-option')).toHaveCount(2);
  await expect(page.getByTestId('sect-people')).toHaveCount(0); // the answer (unknown_action) hides the card
});
