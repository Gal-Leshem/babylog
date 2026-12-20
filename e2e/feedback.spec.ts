import { expect, test, type Page } from '@playwright/test';
import { startMockServer } from '../scripts/mock-server';
import { encodeAdminCode } from '../src/app/config';
import { api, control, install, installExisting, resetServer, openSettings } from './helpers';

// Owner: a quick place in the app to note a bug, an idea or anything else. Settings > מתקדם > "🐞 משוב", next to the sync log.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const open = async (page: Page) => {
  await openSettings(page, 'feedback');
  await expect(page.getByTestId('feedback')).toBeVisible();
};
const write = async (page: Page, kind: 'bug' | 'idea' | 'other', text: string) => {
  await page.getByTestId(`fb-kind-${kind}`).click();
  await page.getByTestId('fb-text').fill(text);
  await page.getByTestId('fb-send').click();
};

// (owner, 7 Dec 2026) feedback is a category of its own, right above "מתקדם", and opens the feedback screen itself (it was a
// button inside "מתקדם", next to "יומן סנכרון"; that button is gone)
test('feedback is a category above "מתקדם" that opens the screen itself; each kind is sent with a number and listed newest first', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('tab-settings').click();
  const ids = await page.locator('[data-testid="settings-menu"] .srow').evaluateAll((rs) => rs.map((r) => r.getAttribute('data-testid')));
  expect(ids.slice(-3)).toEqual(['set-feedback', 'set-advanced', 'set-privacy']); // (consent) privacy last, its own row
  await expect(page.getByTestId('set-feedback')).toContainText('משוב');
  await expect(page.getByTestId('set-feedback')).toContainText('באג, רעיון או שאלה');
  await expect(page.getByTestId('set-advanced')).not.toContainText('משוב');
  await page.getByTestId('set-feedback').click();
  await expect(page.getByTestId('feedback')).toBeVisible(); // no page in between
  await expect(page.getByTestId('fb-back')).toHaveText(/הגדרות/);
  await page.getByTestId('fb-back').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible(); // back to the list of categories
  await page.getByTestId('set-advanced').click();
  await expect(page.getByTestId('sect-advanced')).not.toContainText('משוב');
  await openSettings(page, 'feedback');
  await expect(page.getByTestId('fb-kind-bug')).toHaveAttribute('aria-checked', 'true'); // a bug by default
  await expect(page.getByTestId('fb-attach')).toBeChecked(); // with the sync log, for a bug
  await expect(page.getByTestId('fb-send')).toBeDisabled(); // nothing written yet
  await write(page, 'bug', 'הטוסטר נעלם לפני הלחיצה');
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#1)');
  await expect(page.getByTestId('fb-text')).toHaveValue('');
  await page.getByTestId('fb-kind-idea').click();
  await expect(page.getByTestId('fb-attach')).not.toBeChecked(); // other kinds: without it
  await write(page, 'idea', 'בקבוק עם כמות');
  await write(page, 'other', 'תודה!');
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#3)');
  const items = page.getByTestId('fb-item');
  await expect(items).toHaveCount(3);
  await expect(items.nth(0).locator('.lh')).toHaveText(/^#3 · 💬 אחר · היום \d\d:\d\d · Parent One · גרסה \S+$/);
  await expect(items.nth(1)).toContainText('#2 · 💡 רעיון');
  await expect(items.nth(2)).toContainText('#1 · 🐞 באג');
  await expect(items.nth(2)).toContainText('יומן סנכרון מצורף');
  await expect(items.nth(1)).not.toContainText('יומן סנכרון מצורף');
  const stored = (await api(request, { action: 'feedbackList' })).feedback as { no: number; kind: string; user: string; log: string; text: string }[];
  expect(stored.map((f) => [f.no, f.kind, f.user, f.text])).toEqual([
    [1, 'bug', 'Parent One', 'הטוסטר נעלם לפני הלחיצה'],
    [2, 'idea', 'Parent One', 'בקבוק עם כמות'],
    [3, 'other', 'Parent One', 'תודה!'],
  ]);
  expect(stored[0]!.log).toMatch(/פתיחה|בדיקה|רישום/); // the sync log lines, as the sync log copies them
  await page.getByTestId('fb-back').click();
  await expect(page.getByTestId('settings-menu')).toBeVisible(); // (owner, 7 Dec) back to the categories, not "מתקדם"
});

test('the other phone sees the same list; copy gives the whole list as text; clear asks once more and keeps the numbering', async ({ page, browser, context, request }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await install(page, 1);
  await open(page);
  await write(page, 'bug', 'שורה ראשונה\nשורה שנייה');
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#1)');

  const ctx2 = await browser.newContext({ viewport: { width: 393, height: 852 }, locale: 'he-IL' });
  const other = await ctx2.newPage();
  await installExisting(other, 2);
  await open(other);
  await expect(other.getByTestId('fb-item')).toHaveCount(1);
  await expect(other.getByTestId('fb-item')).toContainText('#1 · 🐞 באג');
  await expect(other.getByTestId('fb-item')).toContainText('Parent One');
  await write(other, 'idea', 'רעיון מהטלפון השני');
  await expect(other.getByTestId('fb-msg')).toHaveText('נשלח (#2)');
  await ctx2.close();

  await page.getByTestId('fb-back').click();
  await page.getByTestId('set-feedback').click(); // opening again fetches the list
  await expect(page.getByTestId('fb-item')).toHaveCount(2);
  await page.getByTestId('fb-copy').click();
  await expect(page.getByTestId('fb-msg')).toHaveText('הועתק');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^#2 · 💡 רעיון · היום \d\d:\d\d · Parent Two · גרסה \S+\nרעיון מהטלפון השני\n\n#1 · 🐞 באג · היום \d\d:\d\d · Parent One · גרסה \S+\nשורה ראשונה\nשורה שנייה\nיומן סנכרון:\n/);

  await page.getByTestId('fb-clear').click();
  await expect(page.getByTestId('fb-clear')).toHaveText('לחצו שוב לניקוי כל הרשימה');
  await expect(page.getByTestId('fb-item')).toHaveCount(2); // nothing cleared yet
  await page.getByTestId('fb-clear').click();
  await expect(page.getByTestId('fb-item')).toHaveCount(0);
  await expect(page.getByTestId('fb-msg')).toHaveText('הרשימה נוקתה');
  expect((await api(request, { action: 'feedbackList' })).feedback).toEqual([]);
  await write(page, 'other', 'אחרי הניקוי');
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#3)'); // numbers are never reused
});

test('without a connection the text stays and nothing is lost; sending again stores it once', async ({ page, request }) => {
  await install(page);
  await open(page);
  await expect(page.getByTestId('fb-msg')).toHaveCount(0);
  await control(request, 'offline=1');
  await write(page, 'bug', 'נכתב בלי קליטה');
  await expect(page.getByTestId('fb-msg')).toHaveText('לא נשלח, הטקסט נשמר כאן: אין חיבור לשרת. נסו שוב.', { timeout: 25_000 });
  await expect(page.getByTestId('fb-text')).toHaveValue('נכתב בלי קליטה');
  await control(request, 'offline=0');
  await page.getByTestId('fb-send').click();
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#1)');
  await expect(page.getByTestId('fb-send')).toBeDisabled(); // the box is empty again
  expect(((await api(request, { action: 'feedbackList' })).feedback as unknown[]).length).toBe(1);
});

// Found by the slow-server run: the answer to the first send wiped what was typed meanwhile.
test('what is typed while a send is on its way stays when that send comes back', async ({ page, request }) => {
  await install(page);
  await open(page);
  await control(request, 'delay=1500');
  await write(page, 'bug', 'הראשון');
  await expect(page.getByTestId('fb-send')).toHaveText('שולח…');
  await page.getByTestId('fb-text').fill('השני, נכתב בינתיים');
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#1)', { timeout: 10_000 });
  await expect(page.getByTestId('fb-text')).toHaveValue('השני, נכתב בינתיים');
});

test('an older server says so instead of failing silently', async ({ page, request }) => {
  await install(page);
  await control(request, 'old=1');
  await open(page);
  await expect(page.getByTestId('fb-msg')).toHaveText('השרת עוד לא מעודכן למשוב. נסו שוב בעוד כמה דקות.');
  await write(page, 'idea', 'רעיון');
  await expect(page.getByTestId('fb-msg')).toHaveText('השרת עוד לא מעודכן למשוב. נסו שוב בעוד כמה דקות.');
  await expect(page.getByTestId('fb-text')).toHaveValue('רעיון');
});

test('the Settings tab returns from the feedback screen to Settings', async ({ page }) => {
  await install(page);
  await open(page);
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('feedback')).toHaveCount(0);
  await expect(page.getByTestId('settings-menu')).toBeVisible(); // the tab starts Settings over, at its list of categories
});

for (const height of [852, 700, 560]) {
  test(`the feedback screen fits the width and its main button is big at height ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 393, height });
    await install(page);
    await open(page);
    await write(page, 'bug', 'טקסט ארוך מאוד '.repeat(30));
    await expect(page.getByTestId('fb-msg')).toHaveText('נשלח (#1)');
    const m = await page.evaluate(() => {
      const main = document.querySelector('.main') as HTMLElement;
      const send = document.querySelector('[data-testid="fb-send"]')!.getBoundingClientRect();
      const box = document.querySelector('[data-testid="fb-text"]')!.getBoundingClientRect();
      return { overflow: main.scrollWidth - main.clientWidth, send: send.height, boxRight: box.right, width: window.innerWidth };
    });
    expect(m.overflow, 'no sideways scrolling').toBeLessThanOrEqual(0);
    expect(m.send).toBeGreaterThanOrEqual(56);
    expect(m.boxRight).toBeLessThanOrEqual(m.width);
  });
}

// Owner (family servers): on a family's phone the feedback goes to the app's maker; the family only sends.
test("a family's phone only sends: no list, no clearing, no other families; a thank-you after sending", async ({ page, request }) => {
  await control(request, 'family=1');
  await install(page);
  await open(page);
  await expect(page.getByTestId('fb-intro')).toHaveText('באג, רעיון או כל דבר אחר. נשלח ליוצר האפליקציה עם השעה, השם והגרסה.');
  await write(page, 'idea', 'כפתור לבקבוק');
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח, תודה');
  await expect(page.getByTestId('fb-item')).toHaveCount(0);
  await expect(page.getByTestId('fb-clear')).toHaveCount(0);
  await expect(page.getByTestId('fam-section')).toHaveCount(0);
  expect((await api(request, { action: 'feedback', id: 'probe', kind: 'bug', text: 'x', user: 'P' })).ok).toBe(true); // stored on the server
});

// Owner: the other families' feedback, read on the owner's phone with each family's admin code (feedback only).
test("the owner adds a family with its admin code, reads its feedback, clears what was seen; the list stays on the phone", async ({ page }) => {
  const fam = startMockServer(0, 'fam-key-123', 'fam-admin-123');
  await fam.listen();
  const url = `http://127.0.0.1:${fam.port()}/`;
  try {
    await fetch(`${url}__control?family=1`);
    const post = (body: Record<string, unknown>) => fetch(url, { method: 'POST', body: JSON.stringify({ key: 'fam-key-123', ...body }) }).then((r) => r.json());
    await post({ action: 'feedback', id: 'q1', kind: 'bug', text: 'הכפתור לא נלחץ', user: 'Mom' });
    await post({ action: 'feedback', id: 'q2', kind: 'idea', text: 'בקבוק', user: 'Dad' });

    await install(page);
    await open(page);
    await expect(page.getByTestId('fam-section')).toBeVisible();
    await expect(page.getByTestId('fam-source')).toHaveCount(0);
    await page.getByTestId('fam-add-open').click();
    await page.getByTestId('fam-label').fill('חברים מהעבודה');
    await page.getByTestId('fam-code').fill(encodeAdminCode(url, 'wrong-admin-key'));
    await page.getByTestId('fam-add').click();
    await expect(page.getByTestId('fam-error')).toHaveText('קוד המנהל לא תקין');
    await page.getByTestId('fam-remove').click();
    await page.getByTestId('fam-remove').click();
    await expect(page.getByTestId('fam-source')).toHaveCount(0);

    await page.getByTestId('fam-add-open').click();
    await page.getByTestId('fam-label').fill('חברים מהעבודה');
    await page.getByTestId('fam-code').fill(encodeAdminCode(url, 'fam-admin-123'));
    await page.getByTestId('fam-add').click();
    const items = page.getByTestId('fam-item');
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText('#2 · 💡 רעיון');
    await expect(page.getByTestId('fam-source').locator('> .lh')).toHaveText('חברים מהעבודה');

    // sent after the owner looked: clearing takes only what was shown
    await post({ action: 'feedback', id: 'q3', kind: 'other', text: 'תודה', user: 'Mom' });
    await page.getByTestId('fam-clear').click();
    await expect(page.getByTestId('fam-clear')).toHaveText('לחצו שוב לניקוי');
    await page.getByTestId('fam-clear').click();
    await expect(items).toHaveCount(1);
    await expect(items.nth(0)).toContainText('#3');

    // the list of families stays on this phone
    await page.reload();
    await open(page);
    await expect(page.getByTestId('fam-source')).toHaveCount(1);
    await expect(items).toHaveCount(1);
  } finally {
    await fam.close();
  }
});

// (owner, 7 Dec 2026, a screenshot) the advanced page's rows: "🐞 משוב" sat in the middle of its row; every row starts its words
// at the same edge, the arrow at the far end (feedback has since become a category of its own; the rule stays for the rest)
test('the advanced rows start at one edge, by day and at night', async ({ page }) => {
  await install(page);
  for (const mode of ['never', 'always'] as const) {
    await openSettings(page, 'behaviour');
    await page.getByTestId(`night-${mode}`).click();
    await openSettings(page, 'advanced');
    const rows = await page.locator('[data-testid="sect-advanced"] .actions > button:not(.primary)').evaluateAll((bs) =>
      bs.map((b) => {
        const r = document.createRange();
        r.selectNodeContents(b);
        const box = b.getBoundingClientRect();
        const content = [...r.getClientRects()].filter((x) => x.width > 0);
        return { id: b.getAttribute('data-testid'), start: Math.round(box.right - Math.max(...content.map((x) => x.right))), span: Math.round(Math.max(...content.map((x) => x.right)) - Math.min(...content.map((x) => x.left))) };
      }),
    );
    expect(rows.length, `${mode}: rows to compare`).toBeGreaterThan(1);
    for (const x of rows) expect.soft(Math.abs(x.start - rows[0]!.start), `${mode}: ${x.id} starts at the edge`).toBeLessThanOrEqual(2);
  }
});
