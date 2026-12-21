import { expect, test, type Page } from '@playwright/test';
import { startMockServer } from '../scripts/mock-server';
import type { BabyEvent } from '../src/shared/types';
import { KEY, actionsSeen, addDaysLocal, api, control, install, installExisting, pickDate, pinPageDay, resetCalls, resetServer, seed } from './helpers';

// (owner, F17, 7 Dec 2026) Summary's third part "לביקור": the parents' questions for the next visit, added by both phones,
// deleted one at a time or all together (after asking once). Read from the server when the part opens: not part of the sync.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const open = async (page: Page) => {
  await page.getByTestId('tab-summary').click();
  // (feedback #15, owner 7 Dec) "לביקור" was not clear enough: the part is "ביקור רופא", on one line at 360 px too
  await expect(page.getByTestId('view-visit')).toHaveText('ביקור רופא');
  await page.getByTestId('view-visit').click();
  await expect(page.getByTestId('visit-questions')).toBeVisible();
};
// (feedback #15) the longer title still fits its part on one line on a narrow phone
test('the part is "ביקור רופא", on one line at 360 px like the other parts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await install(page);
  await open(page);
  const h = async (id: string) => (await page.getByTestId(id).boundingBox())!.height;
  expect(await h('view-visit')).toBe(await h('view-day'));
  const lines = await page.getByTestId('view-visit').evaluate((b) => {
    const r = document.createRange();
    r.selectNodeContents(b);
    return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
  });
  expect(lines).toBe(1);
});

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
  await expect(page.getByTestId('visit-msg')).toHaveText('השרת עוד מתעדכן. אפשר לנסות שוב בעוד כמה דקות.');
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
  await expect(page.getByTestId('visit-msg')).toHaveText('השרת עוד מתעדכן. אפשר לנסות שוב בעוד כמה דקות.');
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
  // (owner, 7 Dec) the ✎ beside ✕, and the question open for editing, at the same size
  expect((await page.getByTestId('visit-edit').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByTestId('visit-edit').first().click();
  for (const id of ['visit-edit-save', 'visit-edit-cancel']) expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // (review) ✎ and ✕ side by side: the middle of each is its own button (the old negative margin of ✕ covered part of ✎)
  const row = page.getByTestId('visit-q').nth(1);
  for (const id of ['visit-edit', 'visit-del']) {
    const b = (await row.getByTestId(id).boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    for (const dx of [2, b.width / 2, b.width - 2])
      expect(await page.evaluate(([x, y]) => (document.elementFromPoint(x!, y!) as HTMLElement | null)?.dataset.testid, [b.x + dx, b.y + b.height / 2])).toBe(id);
  }
  expect(await page.evaluate(() => document.querySelector('.main')!.scrollWidth <= document.querySelector('.main')!.clientWidth)).toBe(true);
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
      const k = JSON.parse(localStorage.getItem('bl.consent.v1')!); // (consent) agreed on that server too
      localStorage.setItem('bl.consent.v1', JSON.stringify({ ...k, url }));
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

// (owner, F17 step 2, 7 Dec 2026) the report: whole days from a chosen date to yesterday (by default the last 7), the family's
// own counts and medians, in a card per subject; what is still missing is said in the row
test('the report with nothing logged says what is missing, never a zero as a fact', async ({ page }) => {
  await pinPageDay(page);
  await install(page);
  await open(page);
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-0 מתוך 7 ימים');
  await expect(page.getByTestId('visit-row-feeds')).toContainText('אין רישום');
  await expect(page.getByTestId('visit-row-wakings')).toContainText('צריך לפחות 4 לילות (יש 0)');
  await expect(page.getByTestId('visit-row-wakings')).toHaveClass(/wait/);
  await expect(page.getByTestId('visit-row-gap')).toHaveCount(0);
  await expect(page.getByTestId('visit-row-bottles')).toHaveCount(0);
});

test('a week of entries: per day, the nights, vitamin D; a date earlier than the loaded days brings them; "7 ימים אחרונים" returns', async ({ page, request }) => {
  const today = await pinPageDay(page);
  const d = (k: number) => addDaysLocal(today, -k); // k = 1..7: the week of the report
  const events: Partial<BabyEvent>[] = [];
  for (let k = 1; k <= 7; k++) {
    for (const h of ['02', '06', '10', '14', '18', '22']) events.push({ type: 'feed', detail: 'left', start: `${d(k)} ${h}:00`, end: `${d(k)} ${h}:10` });
    for (let i = 0; i < 5; i++) events.push({ type: 'diaper', detail: 'wet', start: `${d(k)} 1${i}:30` });
    events.push({ type: 'diaper', detail: 'poop', start: `${d(k)} 16:00` });
    // night k: asleep 20:00 to 02:00, up for half an hour, asleep again until 06:30
    events.push({ type: 'sleep', start: `${d(k)} 20:00`, end: `${d(k - 1)} 02:00` });
    events.push({ type: 'sleep', start: `${d(k - 1)} 02:30`, end: `${d(k - 1)} 06:30` });
  }
  for (const k of [1, 3, 5]) events.push({ type: 'vitamin_d', start: `${d(k)} 09:00` });
  events.push({ type: 'diaper', detail: 'wet', start: `${d(18)} 09:00` }); // outside the 14 days the phone loads
  await seed(request, events);
  await install(page);
  await open(page);

  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-7 מתוך 7 ימים');
  await expect(page.getByTestId('visit-numbers')).toContainText('הדו״ח במספרים');
  await expect(page.getByTestId('visit-row-feeds')).toContainText('בדרך כלל 6');
  // (owner, 13 Dec) one start line in every section: the heading's circle and every row's words begin at the same place
  const starts = await page.locator('.vs').evaluateAll((ss) =>
    ss.flatMap((s) => {
      const circle = s.querySelector('h3 .sc')!.getBoundingClientRect().right;
      return [...s.querySelectorAll('.vrow > span:first-child')].map((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return Math.round(Math.max(...[...r.getClientRects()].filter((x) => x.width > 0).map((x) => x.right)) - circle);
      });
    }),
  );
  expect(starts.length).toBeGreaterThan(5);
  for (const d of starts) expect(Math.abs(d)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId('visit-row-gap')).toContainText('בדרך כלל 4:00 שעות');
  await expect(page.getByTestId('visit-row-nightFeeds')).toContainText('בדרך כלל 3'); // 22:00, 02:00, 06:00
  await expect(page.getByTestId('visit-row-wet')).toContainText('בדרך כלל 5');
  await expect(page.getByTestId('visit-row-poop')).toContainText('בדרך כלל 1');
  await expect(page.getByTestId('visit-row-wakings')).toContainText('בדרך כלל 1');
  await expect(page.getByTestId('visit-row-wakings')).not.toContainText('קצרות'); // half an hour is not short
  await expect(page.getByTestId('visit-row-longest')).toContainText('בדרך כלל 6:00 שעות');
  await expect(page.getByTestId('visit-row-med-vitamin_d')).toContainText('ניתן ב-3 מתוך 7 ימים');
  // (feedback #17) the medicine's icon after its name, at the end of the line (left in RTL), so it does not break the words
  const med = page.getByTestId('visit-row-med-vitamin_d');
  const iconBox = (await med.locator('.emo').boundingBox())!;
  const nameBox = (await med.locator('bdi').boundingBox())!;
  expect(iconBox.x + iconBox.width).toBeLessThanOrEqual(nameBox.x + 1);
  expect(Math.abs(iconBox.y + iconBox.height / 2 - (nameBox.y + nameBox.height / 2))).toBeLessThan(6); // on the same line

  // a date 20 days back: the phone fetches the days it did not hold, and the day 18 days back is counted
  await pickDate(page, 'visit-from', d(20));
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-8 מתוך 20 ימים');
  await expect(page.getByTestId('visit-numbers')).toContainText('הדו״ח במספרים'); // (owner, 7 Dec) one title for any range
  await page.getByTestId('visit-7').click();
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-7 מתוך 7 ימים');
  await expect(page.getByTestId('visit-numbers')).toContainText('הדו״ח במספרים');

  // the smallest screen: nothing wider than the screen
  await page.setViewportSize({ width: 360, height: 560 });
  await page.getByTestId('visit-sec-sleep').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

// (review, 7 Dec) the older days that did not come were shown as days with nothing logged ("ב-7 מתוך 20 ימים"), and never
// asked for again; and every date asked again for the 14 days the phone already held
test('older days that could not be fetched are said so and fetched again on "לנסות שוב"; only the missing days are asked for', async ({ page, request }) => {
  const today = await pinPageDay(page);
  const d = (k: number) => addDaysLocal(today, -k);
  await seed(request, [1, 2, 3, 4, 5, 6, 7, 18].map((k) => ({ type: 'diaper', detail: 'wet', start: `${d(k)} 09:00` })));
  await install(page);
  await open(page);
  // the sync that follows the first opening may still be on its way on a slow runner: a list asked for while it lands is asked
  // for again (see the last test), which this test counts; it starts from a quiet phone
  await page.waitForLoadState('networkidle');
  const lists: { from: string; to: string }[] = [];
  let fail = true;
  await page.route('**/*', async (route) => {
    const body = route.request().postData() ?? '';
    if (!body.includes('"list"')) return route.continue();
    lists.push(JSON.parse(body));
    if (fail) return route.abort();
    return route.continue();
  });
  await pickDate(page, 'visit-from', d(20));
  await expect(page.getByTestId('visit-load-failed')).toContainText('חלק מהימים לא נטענו');
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-7 מתוך 20 ימים');
  fail = false;
  await page.getByTestId('visit-load-again').click();
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-8 מתוך 20 ימים');
  await expect(page.getByTestId('visit-load-failed')).toHaveCount(0);
  expect(lists.map((l) => [l.from, l.to])).toEqual([
    [d(20), d(14)],
    [d(20), d(14)],
  ]);
  // a later date inside what is already held asks for nothing
  await pickDate(page, 'visit-from', d(16));
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-7 מתוך 16 ימים'); // 18 days back is outside it
  expect(lists).toHaveLength(2);
});

// (7 Dec, CI) the sync that follows the first opening (its answer carries the list) landed while the older days' list was on its
// way, in CI only (a slow runner): the days were reported "not loaded" though nothing had failed. Forced here: that sync's answer
// is held until the older days' list is asked for, then lands before the list is answered.
test('older days asked for while a sync lands are fetched again, not reported as not loaded', async ({ page, request }) => {
  const today = await pinPageDay(page);
  const d = (k: number) => addDaysLocal(today, -k);
  await seed(request, [1, 2, 3, 18].map((k) => ({ type: 'diaper', detail: 'wet', start: `${d(k)} 09:00` })));
  let syncs = 0;
  let lists = 0;
  let release!: () => void;
  const listAsked = new Promise<void>((r) => (release = r));
  await page.route('**/*', async (route) => {
    const body = route.request().postData() ?? '';
    if (body.includes('"sync"') && ++syncs === 2) {
      const held = await route.fetch(); // answered by the server now, delivered to the phone later
      await listAsked;
      return route.fulfill({ response: held });
    }
    if (body.includes('"list"')) {
      lists++;
      release();
      if (lists === 1) await new Promise((r) => setTimeout(r, 300)); // the held sync lands in this time
    }
    return route.continue();
  });
  await install(page);
  await open(page);
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-3 מתוך 7 ימים');
  await pickDate(page, 'visit-from', d(20));
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-4 מתוך 20 ימים');
  await expect(page.getByTestId('visit-load-failed')).toHaveCount(0);
  expect(lists).toBe(2);
});

// (owner, 7 Dec) editing a question: the ✎ beside ✕ opens its text in place with "ביטול" / "שמירה"; who asked and when stay,
// and "· נערכה" says it changed, on both phones
test('a question is edited in place: saved for both phones with "· נערכה"; "ביטול" and an unchanged text send nothing', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'פריחה על הלחי');
  await expect(page.getByTestId('visit-edited')).toHaveCount(0);
  // "ביטול" keeps it as it was
  await page.getByTestId('visit-edit').click();
  await expect(page.getByTestId('visit-edit-text')).toHaveValue('פריחה על הלחי');
  await page.getByTestId('visit-edit-text').fill('משהו אחר');
  await page.getByTestId('visit-edit-cancel').click();
  await expect(texts(page)).toHaveText(['פריחה על הלחי']);
  // the same text again: closes, nothing sent
  await resetCalls(request);
  await page.getByTestId('visit-edit').click();
  await page.getByTestId('visit-edit-save').click();
  await expect(page.getByTestId('visit-edit-text')).toHaveCount(0);
  expect(await actionsSeen(request)).not.toContain('visitEdit');
  // a real change
  await page.getByTestId('visit-edit').click();
  await page.getByTestId('visit-edit-text').fill('פריחה על הלחי, לשאול אם זה מהחום');
  await page.getByTestId('visit-edit-save').click();
  await expect(texts(page)).toHaveText(['פריחה על הלחי, לשאול אם זה מהחום']);
  await expect(page.getByTestId('visit-q')).toContainText('Parent One · היום · נערכה');
  const stored = (await api(request, { action: 'visitList' })).visit;
  expect(stored).toEqual([expect.objectContaining({ user: 'Parent One', text: 'פריחה על הלחי, לשאול אם זה מהחום', edited: expect.any(String) })]);
  // read again from the server when the part opens (as the other phone does)
  await page.getByTestId('view-day').click();
  await page.getByTestId('view-visit').click();
  await expect(page.getByTestId('visit-edited')).toHaveCount(1);
});

test('an edit of a question the other parent deleted meanwhile: it goes, and what was typed waits in the field', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'שאלה ישנה');
  const [q] = (await api(request, { action: 'visitList' })).visit;
  await page.getByTestId('visit-edit').click();
  await page.getByTestId('visit-edit-text').fill('שאלה ישנה, בניסוח חדש');
  await page.getByTestId('visit-text').fill('התחלה של שאלה'); // (review) the field was not empty: nothing in it is lost either
  await api(request, { action: 'visitDelete', ids: [q.id] }); // the other phone
  await page.getByTestId('visit-edit-save').click();
  await expect(page.getByTestId('visit-msg')).toContainText('השאלה נמחקה בינתיים');
  await expect(page.getByTestId('visit-q')).toHaveCount(0);
  await expect(page.getByTestId('visit-text')).toHaveValue('התחלה של שאלה שאלה ישנה, בניסוח חדש');
});

// (review) an open edit vanished with no word when an answer brought a list without its question
test('a question open for editing that another answer shows deleted: what was typed is kept, with a message', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'שאלה א');
  await ask(page, 'שאלה ב');
  const [a] = (await api(request, { action: 'visitList' })).visit;
  await page.getByTestId('visit-edit').first().click();
  await page.getByTestId('visit-edit-text').fill('שאלה א, ערוכה');
  await api(request, { action: 'visitDelete', ids: [a.id] }); // the other phone
  await page.getByTestId('visit-del').click(); // this phone deletes ב: the answer's list has no א either
  await expect(page.getByTestId('visit-q')).toHaveCount(0);
  await expect(page.getByTestId('visit-msg')).toContainText('השאלה נמחקה בינתיים');
  await expect(page.getByTestId('visit-text')).toHaveValue('שאלה א, ערוכה');
});

// (review) the pages ship before the servers: for a while a server a version behind answers unknown_action
test('a server that does not know editing yet: the edit stays open with its text and "השרת עוד מתעדכן"', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'שאלה');
  await control(request, 'refuse=visitEdit');
  await page.getByTestId('visit-edit').click();
  await page.getByTestId('visit-edit-text').fill('שאלה ערוכה');
  await page.getByTestId('visit-edit-save').click();
  await expect(page.getByTestId('visit-msg')).toContainText('השרת עוד מתעדכן');
  await expect(page.getByTestId('visit-edit-text')).toHaveValue('שאלה ערוכה');
});

test('an edit that could not be sent stays open with its text and a message; sent again, it is saved', async ({ page, request }) => {
  await install(page);
  await open(page);
  await ask(page, 'שאלה');
  await page.getByTestId('visit-edit').click();
  await page.getByTestId('visit-edit-text').fill('שאלה ערוכה');
  await control(request, 'offline=1');
  await page.getByTestId('visit-edit-save').click();
  await expect(page.getByTestId('visit-msg')).toContainText('השינוי לא נשמר');
  await expect(page.getByTestId('visit-edit-text')).toHaveValue('שאלה ערוכה');
  await control(request, 'offline=0');
  await page.getByTestId('visit-edit-save').click();
  await expect(texts(page)).toHaveText(['שאלה ערוכה']);
  expect((await api(request, { action: 'visitList' })).visit[0].text).toBe('שאלה ערוכה');
});

// (owner, F17 step 3, 7 Dec 2026) one button copies the report and the questions as text; the report starts no earlier than
// the date of birth
test('"העתקת הדו״ח והשאלות" copies the title with the age, the range, the questions and the report; the date stops at birth', async ({ page, context, request }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const today = await pinPageDay(page);
  const d = (k: number) => addDaysLocal(today, -k);
  const events: Partial<BabyEvent>[] = [];
  for (let k = 1; k <= 5; k++) {
    for (const h of ['02', '06', '10', '14', '18', '22']) events.push({ type: 'feed', detail: 'left', start: `${d(k)} ${h}:00` });
    for (let i = 0; i < 5; i++) events.push({ type: 'diaper', detail: 'wet', start: `${d(k)} 1${i}:30` });
  }
  await seed(request, events);
  await api(request, { action: 'settings', set: { babyBirth: d(5), babySex: 'girl' } });
  await install(page);
  await open(page);
  // born 5 days ago: the report covers those 5 days, and the picker offers nothing earlier
  await expect(page.getByTestId('visit-basis')).toContainText('יש רישום ב-5 מתוך 5 ימים');
  await expect(page.getByTestId('visit-from')).toHaveAttribute('min', d(5));
  await expect(page.getByTestId('visit-copy')).toHaveText(/העתקת הדו״ח$/); // no questions yet
  await ask(page, 'עד מתי ויטמין D?');
  await page.getByTestId('visit-copy').click();
  await expect(page.getByTestId('visit-copied')).toContainText('הועתק');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const lines = text.split('\n');
  expect(lines[0]).toBe('לקראת הביקור · Baby בת 5 ימים');
  expect(lines[1]).toMatch(/^מ-\d+ .*\d{4} \(יש רישום ב-5 מתוך 5 ימים\)$/);
  expect(text).toContain('❓ שאלות\n\u200F• עד מתי ויטמין D?\n');
  expect(text).toContain('🍼 האכלה\n• האכלות ביום: בדרך כלל 6\n');
  expect(text).toContain('• פיפי ביום: בדרך כלל 5');
  expect(text).not.toContain('צריך לפחות'); // a row still waiting for data is not copied
  expect(text).not.toContain('🌙'); // nor a section left with no row
});

// (review) with no copy of the list on this phone and its answer not come yet, a copy left the questions out in silence
test('a copy taken before the questions loaded says they were left out', async ({ page, context, request }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await install(page);
  await api(request, { action: 'visitAdd', id: 'q1', user: 'Parent Two', text: 'שאלה של ההורה השני' });
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route('**/*', async (route) => {
    if ((route.request().postData() ?? '').includes('"visitList"')) await held;
    return route.continue();
  });
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-visit').click();
  await expect(page.getByTestId('visit-questions')).toContainText('טוען');
  await page.getByTestId('visit-copy').click();
  await expect(page.getByTestId('visit-copied')).toContainText('הועתק בלי השאלות');
  expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('❓');
  release();
  await expect(texts(page)).toHaveText(['שאלה של ההורה השני']);
  await expect(page.getByTestId('visit-copy')).toContainText('העתקת הדו״ח והשאלות');
});

