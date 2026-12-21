import { expect, test } from '@playwright/test';
import { addDaysLocal, api, install, pinPageDay, pointsRight, resetServer, seed, serverEvents, todayLocal, openSettings, pickKind } from './helpers';

// (owner, F21, 30 Nov 2026) Tummy time: off until the parents turn it on (shared), a quiet link on Home (F24, 5 Dec: a button of the grid), a window where one tap on
// about how long it was logs it now (no timer), the parents' own goal as dots, a Summary row, the sources by age, an icon per phone.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const turnOn = (request: Parameters<typeof api>[0], goal = 0) => api(request, { action: 'settings', set: { tummy: { on: true, goal } } });

test('off by default: nothing new on Home, in Summary, in History or in the add form', async ({ page }) => {
  await install(page);
  await expect(page.getByTestId('add-late')).toBeVisible();
  await expect(page.getByTestId('open-tummy')).toHaveCount(0);
  await page.getByTestId('add-late').click();
  await expect(page.getByTestId('event-form')).toBeVisible();
  await expect(page.getByTestId('cat-feed')).toBeVisible();
  await expect(page.getByTestId('cat-tummy')).toHaveCount(0);
  await page.getByTestId('cancel').click();
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('day-summary')).toBeVisible();
  await expect(page.getByTestId('sum-tummy')).toHaveCount(0);
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('filter-all')).toBeVisible();
  await expect(page.getByTestId('filter-activity')).toHaveCount(0);
});

test('turned on in Settings (for both phones): one tap on about how long logs it now, with "ביטול"; the dots follow the goal', async ({ page, request }) => {
  await pinPageDay(page);
  await install(page);
  await openSettings(page, 'activity');
  await page.getByTestId('tummy-on').click();
  await expect(page.getByTestId('tummy-on')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('tummy-goal-6').click();
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings.tummy).toEqual({ on: true, goal: 6 });

  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '0');
  await page.getByTestId('open-tummy').click();
  await expect(page.getByTestId('tummy-today')).toContainText('עוד לא היום');
  await page.getByTestId('tummy-3').click();
  await expect(page.getByTestId('tummy-window')).toHaveCount(0);
  await expect(page.getByTestId('toast-text')).toContainText('זמן בטן · 3 דק׳');
  await expect(page.getByTestId('recent-row').first()).toContainText('זמן בטן · 3 דק׳');
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '1');
  await expect.poll(async () => (await serverEvents(request)).filter((e) => e.type === 'activity').map((e) => e.detail)).toEqual(['tummy:3']);

  // a short try counts too; "ביטול" takes it back
  await page.getByTestId('open-tummy').click();
  await page.getByTestId('tummy-0').click();
  await expect(page.getByTestId('toast-text')).toContainText('זמן בטן · פחות מדקה');
  await page.getByTestId('toast-undo').click();
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '1');
  await page.getByTestId('open-tummy').click();
  await expect(page.getByTestId('tummy-today')).toContainText('פעם אחת · 3 דק׳');
  await page.getByTestId('tummy-close').click();

  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-tummy')).toContainText('פעם אחת');
  await expect(page.getByTestId('sum-tummy')).toContainText('3 דק׳');
});

test('without a goal the link shows only how many times today; Summary and History show earlier days', async ({ page, request }) => {
  const day = await pinPageDay(page);
  await turnOn(request);
  await seed(request, [
    { type: 'activity', detail: 'tummy:2', start: `${day} 09:00` },
    { type: 'activity', detail: 'tummy:5', start: `${day} 11:00` },
    { type: 'activity', detail: 'tummy:1', start: `${addDaysLocal(day, -1)} 10:00` },
  ]);
  await install(page);
  await expect(page.getByTestId('tummy-count')).toHaveText('2 היום');
  await expect(page.getByTestId('tummy-dots')).toHaveCount(0);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-tummy').locator('td').first()).toContainText('2 פעמים7 דק׳');
  await expect(page.getByTestId('sum-tummy').locator('td').nth(1)).toContainText('פעם אחת1 דק׳');
  await page.getByTestId('tab-history').click();
  await page.getByTestId('filter-activity').click();
  await expect(page.getByTestId('history-row')).toHaveCount(2);
});

test('an entry is fixed in the form: its minutes are chips; a new one asks for them first', async ({ page, request }) => {
  const day = await pinPageDay(page);
  await turnOn(request);
  await seed(request, [{ type: 'activity', detail: 'tummy:2', start: `${day} 09:00` }]);
  await install(page);
  await page.getByTestId('recent-row').first().click();
  await expect(page.getByTestId('form-tummy-2')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('form-tummy-5').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.detail)).toEqual(['tummy:5']);

  await page.getByTestId('add-late').click();
  await pickKind(page, 'tummy');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('form-error')).toHaveText('כמה זמן היה, בערך?');
  await page.getByTestId('form-tummy-10').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('event-form')).toHaveCount(0);
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.detail).sort()).toEqual(['tummy:10', 'tummy:5']);
});

test('the sources open at the baby’s age band, any band can be browsed, every link has its date', async ({ page, request }) => {
  await pinPageDay(page, todayLocal());
  await turnOn(request);
  await api(request, { action: 'settings', set: { babyBirth: addDaysLocal(todayLocal(), -50) } }); // 7 weeks: 6 weeks to 3 months
  await install(page);
  await page.getByTestId('open-tummy').click();
  await page.getByTestId('tummy-sources-open').click();
  await expect(page.getByTestId('band-title')).toHaveText('רעיונות מגיל 6 שבועות עד 3 חודשים');
  await expect(page.getByTestId('band-source')).toHaveAttribute('href', 'https://me.health.gov.il/parenting/age-menu/6-12-weeks/grow-6-12-weeks/');
  await expect(page.getByTestId('tummy-sources')).toContainText('כל תינוק ותינוקת שונים זה מזה ומתפתחים בזמנם.');
  // (feedback #13) the arrows were reversed: an RTL line mirrors ‹ and ›. The younger band is on the right and points right.
  const younger = page.getByTestId('band-younger');
  const older = page.getByTestId('band-older');
  expect((await younger.boundingBox())!.x).toBeGreaterThan((await older.boundingBox())!.x);
  expect(await pointsRight(page, younger), '"גיל צעיר יותר" (on the right) points right').toBe(true);
  expect(await pointsRight(page, older), '"גיל מבוגר יותר" (on the left) points left').toBe(false);
  await page.getByTestId('band-younger').click();
  await expect(page.getByTestId('band-title')).toHaveText('רעיונות מלידה עד 6 שבועות');
  await expect(page.getByTestId('band-younger')).toBeDisabled();
  for (let i = 0; i < 6; i++) await page.getByTestId('band-older').click();
  await expect(page.getByTestId('band-title')).toHaveText('רעיונות מגיל שנה וחצי עד שנתיים');
  await expect(page.getByTestId('band-older')).toBeDisabled();
  const links = await page.locator('.tsrc a.src').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.textContent, target: a.getAttribute('target') })));
  expect(links.length).toBe(4);
  for (const l of links) {
    expect(l.href).toMatch(/^https:\/\//);
    expect(l.text).toMatch(/\d{1,2}\.\d{1,2}\.\d{4}/);
    expect(l.target).toBe('_blank');
  }
  await page.getByTestId('tummy-sources-close').click();
  await expect(page.getByTestId('tummy-window')).toBeVisible(); // back to the window
});

test('each phone picks its own icon; the seal by default', async ({ page, request }) => {
  await turnOn(request);
  await install(page);
  await expect(page.getByTestId('open-tummy')).toContainText('🦭');
  await openSettings(page, 'activity');
  await page.getByTestId('tummy-icon-🐢').click();
  await expect(page.getByTestId('tummy-icon-🐢')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('open-tummy')).toContainText('🐢');
  await page.reload();
  await expect(page.getByTestId('open-tummy')).toContainText('🐢');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bl.prefs.v1')!).tummyIcon)).toBe('🐢');
});

// (owner) Home is fixed and calm: buttons stay 56 px or more, nothing scrolls. (owner, F24 option 2) tummy time is a button
// of the grid: beside the medicines, or alone in their row when there are none
for (const [width, height] of [[393, 852], [375, 667], [360, 560]] as const) for (const meds of [true, false]) {
  test(`tummy time is a button in the grid at ${width} x ${height}, with a goal, ${meds ? 'beside a medicine' : 'without medicines'}`, async ({ page, request }) => {
    await page.setViewportSize({ width, height });
    await turnOn(request, 8);
    if (!meds) await api(request, { action: 'settings', set: { medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily', status: 'archived' }] } });
    await install(page);
    const btn = page.getByTestId('open-tummy');
    await expect(btn).toBeVisible();
    expect(await btn.evaluate((b) => b.matches('.grid .big'))).toBe(true);
    const b = await btn.boundingBox();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(width);
    const late = await page.getByTestId('add-late').boundingBox();
    expect(late!.y, '"הוספה בדיעבד" under the grid').toBeGreaterThan(b!.y + b!.height);
    const med = page.locator('.row1 .big:not([data-testid="open-tummy"])');
    if (meds) expect(Math.abs((await med.boundingBox())!.y - b!.y)).toBeLessThan(1);
    else expect(await med.count()).toBe(0);
    const small = await page.locator('.grid button.big').evaluateAll((bs) => bs.map((x) => x.getBoundingClientRect().height).filter((h) => h < 56));
    expect(small).toEqual([]);
    const scrolls = await page.evaluate(() => {
      const m = document.querySelector('.main')!;
      return m.scrollHeight > m.clientHeight + 1;
    });
    expect(scrolls).toBe(false);
  });
}
