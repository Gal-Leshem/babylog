import { type Browser, type Page, expect, test } from '@playwright/test';
import { api, install, nowLocal, openSettings, resetServer, serverEvents } from './helpers';

/**
 * (F29 stage 2, owner 12 Dec 2026) A babysitter: a parent (or a caregiver) invites one in "מטפלים ובייביסיטר"; the link opens in the
 * browser on one phone, shows the welcome, logs under the babysitter's name for 24 hours; History shows 48 hours and only its
 * own entries can be changed; revoking ends it at once ("הגישה הסתיימה", with what was not saved). Spec: docs/F29_SPEC.md.
 */

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

/** A parent's phone invites a babysitter with the suggested name; returns the link the window shows. */
async function inviteSitter(page: Page): Promise<string> {
  await openSettings(page, 'family');
  await page.getByTestId('sitter-add-open').click();
  await expect(page.getByTestId('people-name')).toHaveValue('בייביסיטר 1');
  await page.getByTestId('people-submit').click();
  const link = (await page.getByTestId('people-link-text').textContent())!.trim();
  expect(link).toContain('#j=');
  await expect(page.getByTestId('people-link')).toContainText('הגישה בתוקף עד מחר ב-');
  await page.getByTestId('people-close').click();
  return link;
}

async function openLink(browser: Browser, link: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const p = await ctx.newPage();
  await p.goto(link);
  return p;
}

test('a babysitter opens the link: welcome, logs under its name, Home and History of 48 hours, no Summary', async ({ page, browser, request }) => {
  await install(page);
  await api(request, { action: 'log', id: 'old', type: 'diaper', detail: 'wet', start: nowLocal(-50 * 60), user: 'Parent One', source: 'app' });
  await api(request, { action: 'log', id: 'recent', type: 'diaper', detail: 'poop', start: nowLocal(-30 * 60), user: 'Parent One', source: 'app' });
  const link = await inviteSitter(page);
  await expect(page.getByTestId('sitter-line')).toContainText('הקישור עוד לא נפתח');
  // (spec 6.1) the Settings list says a babysitter has access (from the sync answers: no request of its own)
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('set-family')).toContainText('Baby · בייביסיטר', { timeout: 15_000 });

  const s = await openLink(browser, link);
  await expect(s.getByTestId('sitter-welcome')).toContainText('ברוכים הבאים ליומן של Baby');
  await expect(s.getByTestId('sitter-welcome')).toContainText('כל רישום נשמר בשם בייביסיטר 1');
  await expect(s.getByTestId('sitter-until')).toContainText('(עוד 23 שעות)');
  // (consent, owner 17 Dec) a babysitter gets a notice and the summary a tap away, no boxes
  await expect(s.getByTestId('sitter-privacy')).toContainText('בגיליון Google');
  await expect(s.getByTestId('consent-agree')).toHaveCount(0);
  await s.getByTestId('sitter-privacy-open').click();
  await expect(s.getByTestId('privacy-sheet')).toContainText('לא ייעוץ רפואי');
  await s.getByTestId('privacy-close').click();
  expect(s.url()).not.toContain('#j='); // a reload must not open the link again
  await s.getByTestId('sitter-start').click();
  await expect(s.getByTestId('home')).toBeVisible();
  await expect(s.getByTestId('tab-summary')).toHaveCount(0);
  await s.getByTestId('btn-wet').click();
  await expect.poll(async () => (await serverEvents(request)).filter((e) => e.user === 'בייביסיטר 1').length).toBe(1);

  await s.getByTestId('tab-history').click();
  await expect(s.getByTestId('history-sitter')).toHaveText('48 השעות האחרונות');
  await expect(s.getByTestId('hview-day')).toHaveCount(0);
  await expect(s.getByTestId('history-row')).toHaveCount(2); // its own and the recent one; the one 50 hours ago is not sent

  // the parent sees the link was opened, and the entry under the babysitter's name
  await openSettings(page, 'feeding');
  await openSettings(page, 'family');
  await expect(page.getByTestId('sitter-line')).toContainText('הקישור נפתח · הגישה בתוקף עד מחר ב-');
  await expect(page.getByTestId('sitter-link')).toHaveCount(0);

  // a reload keeps it connected (no welcome again)
  await s.reload();
  await expect(s.getByTestId('home')).toBeVisible();
  // (review) the same link opened again (from the chat) is the way back in, not "already opened"
  await s.goto(link);
  await expect(s.getByTestId('home')).toBeVisible();
  await expect(s.getByTestId('sitter-join')).toHaveCount(0);
  await s.context().close();
});

test('(review) the answer to opening the link was lost: "ניסיון חוזר" on the same phone gets in', async ({ page, browser }) => {
  await install(page);
  const link = await inviteSitter(page);
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const s = await ctx.newPage();
  let lost = false;
  await s.route('**/*', async (route) => {
    if (!lost && (route.request().postData() ?? '').includes('"join"')) {
      lost = true;
      await route.fetch(); // the server took the link...
      return route.abort(); // ...and its answer never arrived
    }
    return route.continue();
  });
  await s.goto(link);
  await expect(s.getByTestId('sitter-retry')).toBeVisible();
  await s.getByTestId('sitter-retry').click();
  await expect(s.getByTestId('sitter-welcome')).toBeVisible();
  // another phone still cannot
  const other = await openLink(browser, link);
  await expect(other.getByTestId('sitter-join-error')).toContainText('הקישור כבר נפתח בטלפון אחר');
  await ctx.close();
  await other.context().close();
});

test('the link works on one phone only; a second phone is told so', async ({ page, browser }) => {
  await install(page);
  const link = await inviteSitter(page);
  const first = await openLink(browser, link);
  await expect(first.getByTestId('sitter-welcome')).toBeVisible();
  const second = await openLink(browser, link);
  await expect(second.getByTestId('sitter-join-error')).toHaveText('הקישור כבר נפתח בטלפון אחר. כדי לקבל גישה, צריך לבקש מההורים קישור חדש.');
  await expect(second.getByTestId('home')).toHaveCount(0);
  await first.context().close();
  await second.context().close();
});

test('a babysitter changes only its own entries; a tap on another`s says why', async ({ page, browser, request }) => {
  await install(page);
  await api(request, { action: 'log', id: 'p1', type: 'diaper', detail: 'poop', start: nowLocal(-20), user: 'Parent One', source: 'app' });
  const s = await openLink(browser, await inviteSitter(page));
  await s.getByTestId('sitter-start').click();
  await s.getByTestId('btn-wet').click();
  await expect.poll(async () => (await serverEvents(request)).length).toBe(2);
  await s.getByTestId('tab-history').click();
  await s.getByTestId('history-row').filter({ hasText: 'Parent One' }).click();
  await expect(s.getByTestId('toast-text')).toHaveText('אפשר לערוך רק רישומים שלך, עד 6 שעות אחרי שנרשמו');
  await expect(s.getByTestId('event-form')).toHaveCount(0);
  await s.getByTestId('history-row').filter({ hasText: 'בייביסיטר 1' }).click();
  await expect(s.getByTestId('event-form')).toBeVisible();
  await s.context().close();
});

test('its Settings: "הגישה שלי", display, feedback (send only) and privacy; nothing of the family', async ({ page, browser }) => {
  await install(page);
  const s = await openLink(browser, await inviteSitter(page));
  await s.getByTestId('sitter-start').click();
  await s.getByTestId('tab-settings').click();
  await expect(s.locator('.srow b')).toHaveText(['הגישה שלי', 'תצוגה והתנהגות', 'משוב', 'פרטיות ותנאים']);
  await openSettings(s, 'family');
  await expect(s.getByTestId('sitter-access')).toHaveText('הרישומים שלך נשמרים בשם בייביסיטר 1.');
  await expect(s.getByTestId('sitter-access-until')).toContainText('ההורים יכולים לבטל אותה בכל שלב.');
  await expect(s.getByTestId('sect-people')).toHaveCount(0);
  await openSettings(s, 'feedback');
  await expect(s.getByTestId('fb-intro')).toHaveText('באג, רעיון או כל דבר אחר. נשלח ליוצר האפליקציה עם השעה, השם והגרסה.');
  await s.context().close();
});

test('revoked: "הגישה הסתיימה" at once, naming an entry that was not sent in time', async ({ page, browser, request }) => {
  await install(page);
  const s = await openLink(browser, await inviteSitter(page));
  await s.getByTestId('sitter-start').click();
  await expect(s.getByTestId('home')).toBeVisible();
  await s.context().setOffline(true);
  await s.getByTestId('btn-poop').click();
  await openSettings(page, 'family');
  await page.getByTestId('sitter-revoke').click();
  await page.getByTestId('people-revoke-yes').click();
  await expect(page.getByTestId('sitter-row')).toHaveCount(0);
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('set-family')).not.toContainText('בייביסיטר', { timeout: 15_000 });
  await openSettings(page, 'family');
  await s.context().setOffline(false);
  await s.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(s.getByTestId('sitter-ended')).toBeVisible({ timeout: 20_000 });
  await expect(s.getByTestId('sitter-ended')).toContainText('ההורים ביטלו את הגישה ליומן של Baby.');
  await expect(s.getByTestId('sitter-lost')).toContainText('רישום אחד לא נשלח בזמן ולכן לא נשמר: קקי ב-');
  expect((await serverEvents(request)).length).toBe(0);

  // (review) a new link on the same phone starts clean: the entry it never sent does not go out under the new name
  await page.getByTestId('sitter-add-open').click();
  await page.getByTestId('people-submit').click();
  const again = (await page.getByTestId('people-link-text').textContent())!.trim();
  await page.getByTestId('people-close').click();
  await s.goto(again);
  await s.getByTestId('sitter-start').click();
  await s.getByTestId('btn-wet').click();
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.detail)).toEqual(['wet']);
  await s.context().close();
});

test('24 hours after the link was made the access is over by itself', async ({ page, browser }) => {
  await install(page);
  const s = await openLink(browser, await inviteSitter(page));
  await s.getByTestId('sitter-start').click();
  await expect(s.getByTestId('home')).toBeVisible();
  // the phone's own end time passed (the server ends it too: tests/people.test.ts)
  await s.evaluate(() => {
    const c = JSON.parse(localStorage.getItem('bl.config.v1')!);
    localStorage.setItem('bl.config.v1', JSON.stringify({ ...c, ends: '2020-01-01 10:15' }));
  });
  await s.reload();
  await expect(s.getByTestId('sitter-ended')).toContainText('הייתה בתוקף עד');
  await s.context().close();
});

test('a caregiver may invite and revoke a babysitter; when two have access, a third waits', async ({ page, browser, request }) => {
  await install(page);
  await openSettings(page, 'family');
  await page.getByTestId('people-add-open').click();
  await page.getByTestId('people-submit').click();
  const code = (await page.getByTestId('people-code-text').textContent())!.trim();
  await page.getByTestId('people-close').click();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const carer = await ctx.newPage();
  await carer.goto('/');
  await carer.getByTestId('setup-code').fill(code);
  await carer.getByTestId('connect').click();
  await carer.getByTestId('consent-agree').check(); // (consent) a caregiver agrees before joining
  await carer.getByTestId('carer-join').click();
  await expect(carer.getByTestId('home')).toBeVisible();
  await inviteSitter(carer);
  await carer.getByTestId('sitter-add-open').click();
  await expect(carer.getByTestId('people-name')).toHaveValue('בייביסיטר 2');
  await carer.getByTestId('people-submit').click();
  await carer.getByTestId('people-close').click();
  await expect(carer.getByTestId('sitters-full')).toBeVisible();
  await carer.getByTestId('sitter-revoke').first().click();
  await carer.getByTestId('people-revoke-yes').click();
  await expect(carer.getByTestId('sitter-row')).toHaveCount(1);
  await expect(carer.getByTestId('sitter-add-open')).toBeVisible();
  expect((await api(request, { action: 'people' })).people.filter((p: { role: string }) => p.role === 'sitter')).toHaveLength(1);
  await ctx.close();
});
