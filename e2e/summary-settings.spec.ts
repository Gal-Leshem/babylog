import { DEFAULT_VITAMIN_D } from '../src/shared/medicines';
import { expect, test } from '@playwright/test';
import { api, install, nowLocal, pinPageDay, resetServer, seed, addDaysLocal, openSettings, serverEvents } from './helpers';
import { ageText } from '../src/app/labels';

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

// The summary tests pin the app's clock to noon so they do not depend on the time they run.
const NOON = new Date('2026-11-14T10:00:00Z'); // 12:00 in Israel
const FIXED_TODAY = '2026-11-14';
const FIXED_YESTERDAY = '2026-11-13';
// (9 Dec) no "today" computed when the file loads: a run just after midnight had the page on another day than the seeds, and
// "01:00 today" in the future. Tests that seed by day pin the page's day (pinPageDay); the rest read the server's last days.

test('daily summary compares today with yesterday', async ({ page, request }) => {
  await seed(request, [
    { type: 'feed', detail: 'left', start: `${FIXED_TODAY} 01:00` },
    { type: 'feed', detail: 'right', start: `${FIXED_TODAY} 01:10` }, // same feeding (within 20 minutes)
    { type: 'feed', detail: 'left', start: `${FIXED_TODAY} 04:00` },
    { type: 'diaper', detail: 'wet', start: `${FIXED_TODAY} 02:00` },
    { type: 'diaper', detail: 'wet', start: `${FIXED_TODAY} 05:00` },
    { type: 'diaper', detail: 'poop', start: `${FIXED_TODAY} 06:00` },
    { type: 'vitamin_d', start: `${FIXED_TODAY} 08:10` },
    { type: 'sleep', start: `${FIXED_TODAY} 02:00`, end: `${FIXED_TODAY} 03:30` },
    { type: 'feed', detail: 'left', start: `${FIXED_YESTERDAY} 10:00` },
    { type: 'diaper', detail: 'both', start: `${FIXED_YESTERDAY} 11:00` },
    { type: 'diaper', detail: 'both', start: `${FIXED_TODAY} 07:00` },
  ]);
  await page.clock.setFixedTime(NOON);
  await install(page);
  await page.getByTestId('tab-summary').click();
  const cell = (row: string, col: number) => page.getByTestId(`sum-${row}`).locator('td').nth(col);
  await expect(cell('הנקות (האכלות)', 0)).toHaveText('2');
  await expect(cell('הנקות (האכלות)', 1)).toHaveText('1');
  await expect(cell('רווח רגיל בין האכלות', 0)).toHaveText('3:00');
  await expect(cell('רווח רגיל בין האכלות', 1)).toHaveText('—');
  await expect(cell('שמאל / ימין', 0)).toHaveText('2 / 1');
  // (owner) no separate "פיפי + קקי" row: it counts as one pee AND one poop, as in "תובנות"
  await expect(page.getByTestId('sum-פיפי + קקי')).toHaveCount(0);
  await expect(cell('פיפי', 0)).toHaveText('3'); // 2 pee + 1 both
  await expect(cell('קקי', 0)).toHaveText('2'); // 1 poop + 1 both
  await expect(cell('פיפי', 1)).toHaveText('1'); // yesterday: 1 both
  await expect(cell('קקי', 1)).toHaveText('1');
  await expect(page.getByTestId('day-summary')).toContainText('פיפי + קקי נספר גם כפיפי וגם כקקי');
  await expect(cell('שינה סה״כ', 0)).toHaveText('1:30');
  await expect(cell('הרצף הארוך ביותר', 0)).toHaveText('1:30');
  await expect(cell('ויטמין D', 0)).toHaveText('ניתן');
  await expect(cell('ויטמין D', 1)).toHaveText('לא ניתן');
  await expect(page.getByTestId('sum-col-a')).toHaveText('היום');
  await expect(page.getByTestId('sum-col-b')).toHaveText('אתמול');
});

test('summary splits a sleep that crosses midnight between the two days', async ({ page, request }) => {
  await seed(request, [{ type: 'sleep', start: `${FIXED_YESTERDAY} 23:00`, end: `${FIXED_TODAY} 01:30` }]);
  await page.clock.setFixedTime(NOON);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-שינה סה״כ').locator('td').nth(0)).toHaveText('1:30'); // 00:00-01:30 today
  await expect(page.getByTestId('sum-שינה סה״כ').locator('td').nth(1)).toHaveText('1:00'); // 23:00-24:00 yesterday
});

test('summary can look at an earlier day', async ({ page, request }) => {
  const day = await pinPageDay(page);
  await seed(request, [{ type: 'diaper', detail: 'wet', start: `${addDaysLocal(day, -1)} 12:00` }]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('day-prev').click();
  await expect(page.getByTestId('day-title')).toHaveText('אתמול');
  await expect(page.getByTestId('sum-פיפי').locator('td').nth(0)).toHaveText('1');
});

test('settings: names, baby name and merge window are saved to the sheet', async ({ page, request }) => {
  await install(page);
  await openSettings(page, 'family');
  await expect(page.getByTestId('baby-name')).toHaveValue('Baby');
  await page.getByTestId('baby-name').fill('Little One');
  await page.getByTestId('parent-2').fill('Parent B');
  await openSettings(page, 'feeding');
  await page.getByTestId('merge-window').fill('30');
  await openSettings(page, 'family');
  await page.getByTestId('save-settings').click();
  await expect(page.getByTestId('settings-msg')).toHaveText('נשמר');
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings).toEqual({
    babyName: 'Little One',
    mergeWindowMin: 30,
    parents: ['Parent One', 'Parent B'],
    medicines: [DEFAULT_VITAMIN_D],
    // (F27) saved by the first-run screen
    babySex: 'boy',
    feeding: { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 },
    // (F29, owner 12 Dec) a renamed parent: the history shows the new name on the old entries
    renamed: { 'Parent Two': 'Parent B' },
  });
});

test('settings: invalid values are refused', async ({ page }) => {
  await install(page);
  await openSettings(page, 'feeding');
  await page.getByTestId('merge-window').fill('500');
  await page.getByTestId('save-merge').click();
  await expect(page.getByTestId('settings-msg')).toContainText('לא נשמר');
});

test('settings: a merge window change affects how feedings are counted', async ({ page, request }) => {
  const day = await pinPageDay(page);
  await seed(request, [
    { type: 'feed', detail: 'left', start: `${day} 01:00` },
    { type: 'feed', detail: 'right', start: `${day} 01:30` },
  ]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-הנקות (האכלות)').locator('td').nth(0)).toHaveText('2');
  await openSettings(page, 'feeding');
  await page.getByTestId('merge-window').fill('45');
  await page.getByTestId('save-merge').click();
  await expect(page.getByTestId('sect-feeding').getByTestId('settings-msg')).toHaveText('נשמר');
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-הנקות (האכלות)').locator('td').nth(0)).toHaveText('1');
});

test('settings: "who am I" can be changed and is used for new entries', async ({ page, request }) => {
  await install(page, 1);
  await openSettings(page, 'family');
  await page.getByTestId('me-option').nth(1).click();
  await page.getByTestId('tab-home').click();
  await page.getByTestId('btn-wet').click();
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.user)).toEqual(['Parent Two']);
});

test('settings: renaming the parent keeps "who am I" pointing at the same person', async ({ page, request }) => {
  await install(page, 1);
  await openSettings(page, 'family');
  await page.getByTestId('parent-1').fill('Renamed');
  await page.getByTestId('save-settings').click();
  await expect(page.getByTestId('settings-msg')).toHaveText('נשמר');
  await page.getByTestId('tab-home').click();
  await page.getByTestId('btn-wet').click();
  await expect.poll(async () => (await serverEvents(request)).map((e) => e.user)).toEqual(['Renamed']);
});

test('settings: the connection can be removed, after a confirmation tap', async ({ page }) => {
  await install(page);
  await openSettings(page, 'advanced');
  await page.getByTestId('reset').click();
  await expect(page.getByTestId('reset')).toContainText('לחצו שוב');
  await expect(page.getByTestId('install')).toBeHidden();
  await page.getByTestId('reset').click();
  await expect(page.getByTestId('install')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('install')).toBeVisible(); // really forgotten
});

test('settings: shows sync state and offers the sheet link when the server provides one', async ({ page }) => {
  await install(page);
  await openSettings(page, 'advanced');
  await expect(page.getByTestId('sync-info')).toContainText('הכל מסונכרן');
  await expect(page.getByTestId('sync-now')).toBeVisible();
});

// Owner: settings split into sections, each with its own icon and title, so it is easy to find your way.
// (F24, owner 6 Dec) the sections are now a list of categories, each opening its own page with the same icon and title.
// (owner, 7 Dec) and "משוב" a category of its own above "מתקדם", opening the feedback screen itself
test('settings: eight sections with an icon and a title each, in order', async ({ page }) => {
  await install(page);
  await page.getByTestId('tab-settings').click();
  // (F18) feeding: the kinds of feeding and the default bottle amounts
  // (owner, F21) activity: tummy time on or off, its goal and this phone's icon (the section's icon)
  // (consent, owner 17 Dec) "פרטיות ותנאים" last, a row of its own (it was a button inside "מתקדם")
  await expect(page.locator('.srow .sic')).toHaveText(['👤', '🍼', '🦭', '💊', '🌙', '🐞', '🛠️', '📋']);
  await expect(page.locator('.srow b')).toHaveText(['אני והמשפחה', 'האכלה', 'פעילות', 'תוספים ותרופות', 'תצוגה והתנהגות', 'משוב', 'מתקדם', 'פרטיות ותנאים']);
  // (owner, 6 Dec) "תרופות" opens the medicines screen itself, with no page of its own in between
  await page.getByTestId('set-medicines').click();
  await expect(page.getByTestId('medicines')).toBeVisible();
  await expect(page.getByTestId('open-medicines')).toHaveCount(0);
  await expect(page.getByTestId('sect-medicines')).toHaveCount(0);
  await page.getByTestId('med-back').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible();
  const cats = ['family', 'feeding', 'activity', 'behaviour', 'advanced'] as const;
  // (F29) the family category also holds "מטפלים ובייביסיטר" (owner, 14 Dec: before "בני המשפחה" with the parents' picture)
  const heads = [['👤אני והמשפחה', '👶מטפלים ובייביסיטר'], ['🍼האכלה'], ['🦭פעילות'], ['🌙תצוגה והתנהגות'], ['🛠️מתקדם']];
  for (const [i, c] of cats.entries()) {
    await openSettings(page, c);
    await expect(page.locator('.sect-h')).toHaveText(heads[i]!);
  }
  await openSettings(page, 'activity');
  await expect(page.getByTestId('sect-activity').getByTestId('tummy-on')).toHaveAttribute('aria-checked', 'false');
  await openSettings(page, 'feeding');
  await expect(page.getByTestId('sect-feeding').getByTestId('feeding-breast')).toBeVisible();
  // (owner, 6 Dec) the merge window is in feeding, named for feedings, and no longer in display and behaviour
  await expect(page.getByTestId('sect-feeding').getByTestId('merge-window')).toBeVisible();
  await expect(page.getByTestId('sect-feeding').getByText('חלון איחוד האכלות (דקות)')).toBeVisible();
  await openSettings(page, 'family');
  await expect(page.getByTestId('sect-family').getByTestId('baby-name')).toBeVisible();
  await openSettings(page, 'behaviour');
  await expect(page.getByTestId('sect-behaviour').getByTestId('night-auto')).toBeVisible();
  await expect(page.getByTestId('merge-window')).toHaveCount(0);
  await openSettings(page, 'advanced');
  await expect(page.getByTestId('sect-advanced').getByTestId('sync-now')).toBeVisible();
  await expect(page.getByTestId('sect-advanced').getByTestId('reset')).toBeVisible();
});

// Owner: the medicine form keeps a way back to Settings, and tapping the Settings tab always returns to Settings.
test('settings: back from the medicine form, and the Settings tab returns to Settings from anywhere inside it', async ({ page }) => {
  await install(page);
  await openSettings(page, 'medicines');
  await page.getByTestId('med-add').click();
  await page.getByTestId('med-back-settings').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible(); // (owner, 6 Dec) back to the list of categories
  for (const deeper of [[], ['med-add']]) {
    await openSettings(page, 'medicines');
    for (const id of deeper) await page.getByTestId(id).click();
    await page.getByTestId('tab-settings').click();
    await expect(page.getByTestId('settings-menu')).toBeVisible(); // the tab: Settings from the start, its list
    await expect(page.getByTestId('medicines')).toHaveCount(0);
  }
});

// Owner: a sync log, hidden behind a button in Settings > advanced.
test('settings: "יומן סנכרון" opens the log of the last syncs; back returns to Settings', async ({ page, request }) => {
  await install(page);
  await api(request, { action: 'log', id: 'other-1', type: 'feed', detail: 'right', start: nowLocal(), user: 'Parent Two', source: 'app' });
  await expect(page.getByTestId('tile-feed')).toContainText('ימין', { timeout: 15_000 });
  await page.reload(); // the app is opened again
  await expect(page.getByTestId('home')).toBeVisible();
  await page.waitForTimeout(1_000);
  await openSettings(page, 'advanced');
  await expect(page.getByTestId('sync-log')).toHaveCount(0); // hidden until asked for
  await page.getByTestId('open-sync-log').click();
  const entries = page.getByTestId('log-entry');
  await expect(entries.first()).toBeVisible();
  // the newest entry is that opening, with how long it took until the data was on screen
  await expect(entries.first().locator('.lh')).toContainText(/^\d\d:\d\d:\d\d · היום · פתיחה · \d+\.\d ש׳/);
  await expect(entries.first()).toContainText(/מהפתיחה עד שהנתונים הוצגו: \d+\.\d ש׳/);
  await expect(entries.filter({ hasText: 'נתונים חדשים: ' }).first()).toContainText(/שרת \d+\.\d ש׳ · רשת וגוגל \d+\.\d ש׳/);
  await page.getByTestId('log-back').click();
  await expect(page.getByTestId('sect-advanced')).toBeVisible();
});

// Owner (family servers): a privacy and terms page, from the install screen and from Settings; the install screen speaks to any family.
// (consent, owner 17 and 20 Dec) a short summary in cards, the full text as a document, a Settings row of its own.
test('privacy and terms: on the install screen before connecting, and in Settings with a way back', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('install')).toContainText('הדביקו כאן את קוד ההתקנה שקיבלתם');
  await expect(page.getByTestId('privacy-text')).toHaveCount(0);
  await page.getByTestId('install-privacy').click();
  await expect(page.getByTestId('privacy-text')).toContainText('לא ייעוץ רפואי');
  // (owner, 8 Dec) a window rising from below, drawn over the screen (not inside it), with a purple "סגירה" always in view
  const sheet = page.getByTestId('privacy-sheet');
  await expect(sheet.getByRole('dialog', { name: 'פרטיות ותנאים' })).toBeVisible();
  await expect(page.getByTestId('install').getByTestId('privacy-text')).toHaveCount(0);
  const close = page.getByTestId('privacy-close');
  await expect(close).toHaveClass(/primary/);
  await expect(close).toBeInViewport();
  const box = (await close.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  expect(await page.evaluate(({ x, y }) => (document.elementFromPoint(x, y) as HTMLElement | null)?.dataset.testid, at)).toBe('privacy-close');
  // the summary's button opens the full text in the same window
  await sheet.getByTestId('privacy-full').click();
  await expect(sheet.getByTestId('privacy-doc')).toContainText('היא אינה מכשיר רפואי, אינה מאבחנת, אינה ממליצה על טיפול');
  await close.click();
  await expect(sheet).toHaveCount(0);
  // a tap on the dimmed screen above it closes it too, back to the code as it was
  await page.getByTestId('setup-code').fill('BL1.abc');
  await page.getByTestId('install-privacy').click();
  await sheet.click({ position: { x: 20, y: 20 } });
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('setup-code')).toHaveValue('BL1.abc');
  await page.getByTestId('setup-code').fill('');
  await install(page);
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('set-privacy').click();
  const p = page.getByTestId('privacy');
  // six cards, each with a drawn icon and a heading
  await expect(p.locator('.pcard')).toHaveCount(6);
  await expect(p).toContainText('מי רואה');
  await expect(p).toContainText('מספרים בלבד, בלי תוכן הרישומים');
  await expect(p).toContainText('ובמצב חירום חייגו 101');
  await expect(page.getByTestId('privacy-updated')).toContainText('גרסה 1');
  await expect(page.getByTestId('usage-switch')).toHaveAttribute('aria-checked', 'true'); // (owner, 20 Dec) on by default
  await page.getByTestId('privacy-full').click();
  const doc = page.getByTestId('privacy-doc');
  // (F29, owner 13 Dec) the permanent caregivers are named
  await expect(doc).toContainText('מטפלים קבועים שההורים הוסיפו');
  // (owner, 20 Dec) the use and its results are each family's own
  await expect(doc).toContainText('באחריותה הבלעדית של כל משפחה');
  await expect(doc).toContainText('על המסמך חל הדין הישראלי');
  // back goes to the summary first, then to Settings
  await page.getByTestId('privacy-back').click();
  await expect(page.getByTestId('privacy-text')).toBeVisible();
  await page.getByTestId('privacy-back').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible();
});

// (owner) the baby's date of birth in Settings > family: saved at once in the sheet (both phones), with the age under it.
test("settings: the baby's date of birth is saved for both phones and shows the age", async ({ page, request }) => {
  const day = await pinPageDay(page);
  await install(page);
  await openSettings(page, 'family');
  await expect(page.getByTestId('baby-birth-label')).toHaveText('לבחירת תאריך');
  await expect(page.getByTestId('baby-age')).toHaveCount(0);
  const birth = addDaysLocal(day, -40);
  await page.getByTestId('baby-birth').fill(birth);
  await expect(page.getByTestId('baby-age')).toHaveText(`גיל: ${ageText(birth, day)}`);
  expect(ageText(birth, day)).toMatch(/^חודש ו-\d+ ימים$/);
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings.babyBirth).toBe(birth); // in the sheet
  // set on the other phone: this one follows
  const other = addDaysLocal(day, -12);
  await api(request, { action: 'settings', set: { babyBirth: other } });
  await page.getByTestId('tab-home').click();
  await openSettings(page, 'family');
  await expect(page.getByTestId('baby-age')).toHaveText('גיל: 12 ימים', { timeout: 20_000 });
  await expect(page.getByTestId('baby-birth')).toHaveValue(other);
});

// Owner (a family, November 2026): the setup screen came back on every opening of the home-screen app. The code had been entered
// only in the browser, which keeps its own storage; and a phone that blocks saving forgets silently. Both are said now.
test('the install screen says the home-screen app needs the code itself; not shown inside the installed app', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('install-hint')).toContainText('פתחו אותה מהאייקון והזינו את הקוד שם');
  await expect(page.getByTestId('install-storage')).toHaveCount(0);
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  await page.reload();
  await expect(page.getByTestId('setup-code')).toBeVisible();
  await expect(page.getByTestId('install-hint')).toHaveCount(0);
});

test('a phone that does not keep what the app saves is told so, on the install screen and after connecting', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
  });
  await page.goto('/');
  await expect(page.getByTestId('install-storage')).toContainText('חסום את כל העוגיות');
  await install(page);
  await expect(page.getByTestId('banner-storage')).toBeVisible();
  await page.getByTestId('btn-wet').click(); // the app still works in memory
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
});

// (owner) the age where the parents look, and a quiet line on the day the baby turns a whole number of months
test('the age above Summary and "תובנות", and on a month day a line at the top of the recent list (girl wording)', async ({ page, request }) => {
  await resetServer(request);
  const day = new Date('2026-11-14T10:00:00Z'); // 12:00 in Israel
  await api(request, { action: 'settings', set: { babyBirth: '2026-09-14', babySex: 'girl' } });
  await page.clock.setFixedTime(day);
  await install(page);
  await expect(page.getByTestId('month-day')).toHaveText('🎉 היום Baby בת חודשיים');
  await page.getByTestId('tab-summary').click();
  // (owner, F19) the warmer line: name, girl wording, age, and the day of her life (14 Sep to 14 Nov = day 62)
  await expect(page.getByTestId('summary-age')).toContainText('🌱 Baby בת חודשיים');
  await expect(page.getByTestId('summary-day')).toHaveText('היום ה-62 שלה בעולם');
  await page.getByTestId('view-insights').click();
  await expect(page.getByTestId('summary-age')).toContainText('🌱 Baby בת חודשיים');
});

test('no month-day line on other days, and no age line without a date of birth', async ({ page, request }) => {
  await resetServer(request);
  await page.clock.setFixedTime(new Date('2026-11-15T10:00:00Z'));
  await install(page);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('summary-age')).toHaveCount(0);
  await api(request, { action: 'settings', set: { babyBirth: '2026-09-14' } });
  await page.getByTestId('tab-home').click();
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('month-day')).toHaveCount(0);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('summary-age')).toContainText('בן חודשיים ויום אחד'); // no sex saved: boy wording
  await expect(page.getByTestId('summary-day')).toHaveText('היום ה-63 שלו בעולם');
});

// (owner, F24, 6 Dec 2026) Settings is a list of categories with a line of what is set; each opens its own page, "הגדרות"
// goes back to the list
test('settings: a list of categories, each with what is set, each opening its own page', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { babyName: 'Baby', tummy: { on: true, goal: 4 } } });
  await install(page);
  await page.getByTestId('tab-settings').click();
  const rows = page.locator('[data-testid="settings-menu"] .srow');
  await expect(rows).toHaveCount(8); // (owner, 7 Dec) "משוב" joined, above "מתקדם"; (consent) "פרטיות ותנאים" last
  expect(await rows.locator('b').allTextContents()).toEqual(['אני והמשפחה', 'האכלה', 'פעילות', 'תוספים ותרופות', 'תצוגה והתנהגות', 'משוב', 'מתקדם', 'פרטיות ותנאים']);
  await expect(page.getByTestId('set-family')).toContainText('Parent One · Baby');
  await expect(page.getByTestId('set-feeding')).toContainText('הנקה');
  await expect(page.getByTestId('set-activity')).toContainText('זמן בטן · מטרה 4 ביום');
  await expect(page.getByTestId('set-medicines')).toContainText('ויטמין D');
  await expect(page.locator('.sect')).toHaveCount(0); // no section until one is opened
  await page.getByTestId('set-behaviour').click();
  await expect(page.locator('.sect')).toHaveCount(1);
  await expect(page.getByTestId('sect-behaviour')).toBeVisible();
  await page.getByTestId('night-never').click();
  await page.getByTestId('settings-back').click();
  await expect(page.getByTestId('set-behaviour')).toContainText('מצב לילה: אף פעם');
  // by day each category's icon is in its own colour
  const circles = await page.locator('.srow .sic').evaluateAll((cs) => cs.map((c) => getComputedStyle(c).backgroundColor));
  expect(new Set(circles).size).toBe(7);
  // the sync log opened from "מתקדם" comes back to "מתקדם"
  await page.getByTestId('set-advanced').click();
  await page.getByTestId('open-sync-log').click();
  await page.getByTestId('log-back').click();
  await expect(page.getByTestId('sect-advanced')).toBeVisible();
});

// (owner, 9 Dec, a bug) a two-line cell ("פעם אחת" over "15 דק׳") made its row taller and the line above its neighbours
// lower: a row's line is one line across the row
test('summary: every row line is straight, also beside a cell of two lines', async ({ page, request }) => {
  const day = await pinPageDay(page);
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 } } });
  await seed(request, [{ type: 'activity', detail: 'tummy:15', start: `${addDaysLocal(day, -1)} 10:00` }, { type: 'vitamin_d', start: `${addDaysLocal(day, -1)} 08:00` }]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-tummy').locator('td').nth(1)).toContainText('15');
  const lines = await page.evaluate(() =>
    [...document.querySelectorAll('.sum tbody tr')].map((tr) =>
      [tr, ...tr.querySelectorAll('th, td')]
        .filter((e) => parseFloat(getComputedStyle(e).borderTopWidth) > 0)
        .map((e) => Math.round(e.getBoundingClientRect().top)),
    ),
  );
  expect(lines.some((l) => l.length > 0)).toBe(true);
  for (const l of lines) expect(new Set(l).size, JSON.stringify(lines)).toBeLessThanOrEqual(1);
});
