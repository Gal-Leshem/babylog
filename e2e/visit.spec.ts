import { expect, test, type Page } from '@playwright/test';
import { startMockServer } from '../scripts/mock-server';
import { KEY, api, control, install, installExisting, resetServer } from './helpers';

// (owner, F17, 7 Dec 2026) Summary's third part "לביקור": the parents' questions for the next visit, added by both phones,
// deleted one at a time or all together (after asking once). Read from the server when the part opens: not part of the sync.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const open = async (page: Page) => {
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-visit').click();
  await expect(page.getByTestId('visit-questions')).toBeVisible();
};
const ask = async (page: Page, text: string) => {
  await page.getByTestId('visit-text').fill(text);
  await page.getByTestId('visit-add').click();
  await expect(page.getByTestId('visit-q').filter({ hasText: text })).toBeVisible();
  await expect(page.getByTestId('visit-text')).toHaveValue('');
};
const texts = (page: Page) => page.getByTestId('visit-q').locator('.vt > span');

test('both parents add questions; each phone sees the other\'s when it opens the part; one question is deleted at once', async ({ page, browser, request }) => {
  await install(page);
  await open(page);
  await expect(page.getByTestId('visit-empty')).toBeVisible();
  await expect(page.getByTestId('visit-clear')).toHaveCount(0); // nothing to delete
  await ask(page, 'עד מתי ממשיכים לתת ויטמין D?');
  await expect(page.getByTestId('visit-q').first()).toContainText('Parent One · היום');
  await expect(page.getByTestId('visit-clear')).toHaveCount(0); // one question: its own ✕ is enough

  const ctx2 = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const other = await ctx2.newPage();
  await installExisting(other);
  await open(other);
  await expect(texts(other)).toHaveText(['עד מתי ממשיכים לתת ויטמין D?']);
  await ask(other, 'פריחה קטנה על הלחי');
  await expect(other.getByTestId('visit-q').nth(1)).toContainText('Parent Two · היום');

  // the first phone sees it the next time the part opens
  await page.getByTestId('view-day').click();
  await page.getByTestId('view-visit').click();
  await expect(texts(page)).toHaveText(['עד מתי ממשיכים לתת ויטמין D?', 'פריחה קטנה על הלחי']);
  await page.getByTestId('visit-del').first().click();
  await expect(texts(page)).toHaveText(['פריחה קטנה על הלחי']);
  expect((await api(request, { action: 'visitList' })).visit.map((q: { text: string }) => q.text)).toEqual(['פריחה קטנה על הלחי']);
  await ctx2.close();
});

test('"delete all" asks once; "ביטול" keeps them; it deletes only what this phone showed (one added meanwhile stays)', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'שאלה 1');
  await ask(page, 'שאלה 2');
  await page.getByTestId('visit-clear').click();
  await expect(page.getByTestId('visit-sure')).toContainText('למחוק את שתי השאלות?');
  await page.getByTestId('visit-clear-no').click();
  await expect(page.getByTestId('visit-sure')).toHaveCount(0);
  await expect(texts(page)).toHaveCount(2);
  await ask(page, 'שאלה 3');
  await page.getByTestId('visit-clear').click();
  await expect(page.getByTestId('visit-sure')).toContainText('למחוק את כל 3 השאלות?');
  // the other parent adds one while this phone shows three
  await api(request, { action: 'visitAdd', id: 'other-1', user: 'Parent Two', text: 'שאלה של ההורה השני' });
  await page.getByTestId('visit-clear-yes').click();
  await expect(texts(page)).toHaveText(['שאלה של ההורה השני']);
  expect((await api(request, { action: 'visitList' })).visit.map((q: { id: string }) => q.id)).toEqual(['other-1']);
});

test('a question the server did not take stays in the field with a message; a failed delete puts the question back', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'נשמרה');
  await control(request, 'refuse=visitAdd,visitDelete');
  await page.getByTestId('visit-text').fill('לא תישמר');
  await page.getByTestId('visit-add').click();
  await expect(page.getByTestId('visit-msg')).toHaveText('השרת עוד מתעדכן. נסו שוב בעוד כמה דקות.');
  await expect(page.getByTestId('visit-text')).toHaveValue('לא תישמר');
  await page.getByTestId('visit-del').click();
  await expect(texts(page)).toHaveText(['נשמרה']);
  await control(request, 'refuse=');
  await page.getByTestId('visit-add').click();
  await expect(texts(page)).toHaveText(['נשמרה', 'לא תישמר']);
});

test('the last list shows at once when the part opens again, even before the server answers', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'נשמרה בטלפון');
  await page.getByTestId('view-day').click();
  await control(request, 'refuse=visitList');
  await page.getByTestId('view-visit').click();
  await expect(texts(page)).toHaveText(['נשמרה בטלפון']);
  await expect(page.getByTestId('visit-msg')).toHaveText('השרת עוד מתעדכן. נסו שוב בעוד כמה דקות.');
});

test('layout at 360 x 560: no sideways overflow, touch targets of 44 px, the quiet "delete all" on the left', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await install(page);
  await open(page);
  await ask(page, 'שאלה ארוכה מאוד על משהו שקרה בלילה ורוצים לשאול את האחות בטיפת חלב בביקור הבא שלנו');
  await ask(page, 'עוד שאלה');
  expect(await page.evaluate(() => document.querySelector('.main')!.scrollWidth <= document.querySelector('.main')!.clientWidth)).toBe(true);
  for (const id of ['visit-add', 'visit-text']) expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await page.getByTestId('visit-del').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const [clear, card] = await Promise.all([page.getByTestId('visit-clear').boundingBox(), page.getByTestId('visit-questions').boundingBox()]);
  expect(clear!.height).toBeGreaterThanOrEqual(40);
  expect(clear!.width).toBeLessThan(card!.width / 2); // small, not a full-width button
  expect(clear!.x - card!.x).toBeLessThan(card!.x + card!.width - (clear!.x + clear!.width)); // nearer the left edge
});

// (review, 7 Dec) a send stored by the server whose answer never arrived kept its id; an edited text sent again with that id
// was taken as the stored question and the edit was lost -> an edited text goes with a new id
test('an answer lost on the way, then an edited question: the edit is stored, not taken as the first one', async ({ page, request }) => {
  await install(page);
  await open(page);
  let cut = true;
  await page.route('**/*', async (route) => {
    const body = route.request().postData() ?? '';
    if (cut && body.includes('"visitAdd"')) {
      cut = false;
      await route.fetch(); // the server stores it...
      return route.abort(); // ...and the phone never hears back
    }
    return route.continue();
  });
  await page.getByTestId('visit-text').fill('גרסה ראשונה');
  await page.getByTestId('visit-add').click();
  await expect(page.getByTestId('visit-msg')).toContainText('אין חיבור');
  await page.getByTestId('visit-text').fill('גרסה מתוקנת');
  await page.getByTestId('visit-add').click();
  await expect(texts(page)).toHaveText(['גרסה ראשונה', 'גרסה מתוקנת']);
  expect((await api(request, { action: 'visitList' })).visit.map((q: { text: string }) => q.text)).toEqual(['גרסה ראשונה', 'גרסה מתוקנת']);
});

// (review, 7 Dec) a failed delete put back the whole list it started from, so another delete made meanwhile came back too
test('two quick deletes, the first fails: only its question comes back', async ({ page, request }) => {
  await install(page);
  await open(page);
  for (const t of ['א', 'ב', 'ג']) await ask(page, t);
  const ids: string[] = (await api(request, { action: 'visitList' })).visit.map((q: { id: string }) => q.id);
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/*', async (route) => {
    const body = route.request().postData() ?? '';
    if (body.includes('"visitDelete"') && body.includes(ids[0]!)) {
      await held; // answered only after the second delete is done
      return route.abort();
    }
    return route.continue();
  });
  await page.getByTestId('visit-del').nth(0).click(); // א: will fail
  await expect(texts(page)).toHaveText(['ב', 'ג']);
  await page.getByTestId('visit-del').nth(0).click(); // ב: goes through
  await expect(texts(page)).toHaveText(['ג']);
  await expect.poll(async () => (await api(request, { action: 'visitList' })).visit.length).toBe(2);
  release();
  await expect(texts(page)).toHaveText(['א', 'ג']);
  await expect(page.getByTestId('visit-msg')).toContainText('לא נמחק');
});

// (review, 7 Dec) the phone's copy of the list was not tied to a server: set up again for another server, it showed the first one's
test("a phone set up again for another server never shows the first server's questions", async ({ page }) => {
  await install(page);
  await open(page);
  await ask(page, 'של השרת הראשון');
  const other = startMockServer(0, KEY);
  await other.listen();
  try {
    // the same phone, now connected to another server (as after setting it up again), whose list does not answer yet
    await page.evaluate((url) => {
      const c = JSON.parse(localStorage.getItem('bl.config.v1')!);
      localStorage.setItem('bl.config.v1', JSON.stringify({ ...c, url }));
    }, `http://127.0.0.1:${other.port()}/`);
    await page.route('**/*', (route) => ((route.request().postData() ?? '').includes('"visitList"') ? undefined : route.continue()));
    await page.reload();
    await page.getByTestId('tab-summary').click();
    await page.getByTestId('view-visit').click();
    await expect(page.getByTestId('visit-questions')).toContainText('טוען');
    await expect(page.getByTestId('visit-questions')).not.toContainText('של השרת הראשון');
  } finally {
    await other.close();
  }
});
