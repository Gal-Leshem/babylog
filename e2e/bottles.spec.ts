import { type APIRequestContext, expect, test } from '@playwright/test';
import { api, install, nowLocal, pinPageDay, resetServer, seed, serverEvents, openSettings, pickKind } from './helpers';

// F18 (owner): bottles of expressed milk and formula, next to breastfeeding or instead of it.

const FEEDING = { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 };
async function feeding(request: APIRequestContext, f: Partial<typeof FEEDING>): Promise<void> {
  await resetServer(request);
  await api(request, { action: 'settings', set: { feeding: { ...FEEDING, ...f } } });
}
const bottles = async (request: APIRequestContext) => (await serverEvents(request)).filter((e) => e.type === 'bottle');

test('families that only breastfeed see no change: two nursing buttons, no bottle anywhere', async ({ page, request }) => {
  await resetServer(request);
  await install(page);
  await expect(page.locator('.feedrow .big')).toHaveCount(2);
  await expect(page.getByTestId('btn-bottle')).toHaveCount(0);
  await page.getByTestId('add-late').click();
  await expect(page.getByTestId('kind-feed_left')).toBeVisible(); // the feeding options are shown
  await expect(page.getByTestId('kind-bottle_formula')).toHaveCount(0);
});

test('Settings: turning on formula adds "בקבוק" beside the nursing buttons; one tap logs the default amount, the toast changes it', async ({ page, request }) => {
  await resetServer(request);
  await install(page);
  await openSettings(page, 'feeding');
  await page.getByTestId('feeding-formula').click();
  await expect(page.getByTestId('feeding-formula')).toHaveAttribute('aria-checked', 'true');
  // (owner, F22 replaced F18 here) a kind turned on starts as "ללא מדידה": this test turns measuring on to test the amounts
  await expect(page.getByTestId('no-measure-formula')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('no-measure-formula').click();
  await page.getByTestId('default-ml-formula-plus').click();
  await expect(page.getByTestId('default-ml-formula-value')).toHaveText('100 מ״ל');
  await page.getByTestId('tab-home').click();
  await expect(page.locator('.feedrow .big')).toHaveCount(3);
  // (owner) the bottle is on the left of the nursing buttons; nursing left stays on the left of nursing right
  const x = async (id: string) => (await page.getByTestId(id).boundingBox())!.x;
  expect(await x('btn-bottle')).toBeLessThan(await x('btn-feed_left'));
  expect(await x('btn-feed_left')).toBeLessThan(await x('btn-feed_right'));
  await page.getByTestId('btn-bottle').click();
  await expect(page.getByTestId('toast-text')).toContainText('בקבוק תמ״ל · 100 מ״ל');
  await expect(page.getByTestId('toast-ml')).toHaveText('100 מ״ל');
  await page.getByTestId('toast-ml-plus-20').click();
  await page.getByTestId('toast-ml-minus-10').click();
  await expect(page.getByTestId('toast-ml')).toHaveText('110 מ״ל');
  await expect(page.getByTestId('toast-text')).toContainText('110 מ״ל');
  // (owner) it stays while it is used: longer than the moment after other toast buttons, and "היה לפני" still works
  await page.waitForTimeout(1_500);
  await page.getByTestId('toast-back-10').click();
  await page.waitForTimeout(1_500); // the other toasts go a moment after a tap (TOAST_DONE_MS)
  await expect(page.getByTestId('toast')).not.toHaveAttribute('data-gone', '1');
  await page.getByTestId('toast-ml-plus-10').click();
  await page.getByTestId('toast-ml-minus-10').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula:110']);
  await expect(page.getByTestId('recent-row').first()).toContainText('בקבוק תמ״ל · 110 מ״ל');
  // the next bottle starts from the default again, not from the last one
  await expect(page.getByTestId('toast')).toBeHidden({ timeout: 8_000 });
  await page.getByTestId('btn-bottle').click();
  await expect(page.getByTestId('toast-ml')).toHaveText('100 מ״ל');
});

test('"ביטול" in the bottle toast takes back the bottle with its amount changes', async ({ page, request }) => {
  await feeding(request, { formula: true });
  await install(page);
  await page.getByTestId('btn-bottle').click();
  await page.getByTestId('toast-ml-plus-10').click();
  await page.getByTestId('toast-undo').click();
  await expect.poll(async () => (await bottles(request)).length).toBe(0);
  await expect(page.getByTestId('recent-row')).toHaveCount(0);
});

test('nursing and both bottle kinds: "בקבוק" opens the window; the kind picked last is chosen next time', async ({ page, request }) => {
  await feeding(request, { expressed: true, formula: true });
  await install(page);
  await page.getByTestId('btn-bottle').click();
  const win = page.getByTestId('bottle-window');
  await expect(win).toBeVisible();
  await page.getByTestId('bottle-kind-expressed').click();
  await expect(page.getByTestId('bottle-ml-value')).toHaveText('60 מ״ל');
  await expect(page.getByTestId('bottle-default')).toContainText('ברירת המחדל לחלב שאוב: 60 מ״ל');
  await page.getByTestId('bottle-ml-plus').click();
  await page.getByTestId('bottle-log').click();
  await expect(win).toBeHidden();
  await expect(page.getByTestId('toast-text')).toContainText('בקבוק חלב שאוב · 70 מ״ל');
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['expressed:70']);
  // the tile: the last feeding was a bottle; the next side still comes from nursing
  await expect(page.getByTestId('tile-feed')).toContainText('· 🍼');
  await expect(page.getByTestId('tile-feed-sub')).toHaveText('אין עדיין'); // the next side comes from nursing only: none yet
  await page.getByTestId('btn-bottle').click();
  await expect(page.getByTestId('bottle-kind-expressed')).toHaveAttribute('aria-checked', 'true');
  // (owner) only the default and − / +: no quick amounts (F22's "ללא מדידה" / "עם כמות" choice is not an amount)
  await expect(page.locator('[data-testid="bottle-window"] .chip:not([data-testid^="bottle-measure"])')).toHaveCount(0);
  await page.getByTestId('bottle-ml-plus').click();
  await expect(page.getByTestId('bottle-ml-value')).toHaveText('70 מ״ל');
  await page.getByTestId('bottle-cancel').click();
  await expect.poll(async () => (await bottles(request)).length).toBe(1);
});

test('bottles without nursing: a button per kind in place of the nursing buttons, and the tile shows the last bottle', async ({ page, request }) => {
  await feeding(request, { breast: false, formula: true });
  await install(page);
  await expect(page.getByTestId('btn-feed_left')).toHaveCount(0);
  await expect(page.locator('.feedrow .big')).toHaveCount(1);
  await page.getByTestId('btn-bottle_formula').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula:90']);
  await expect(page.getByTestId('tile-feed-sub')).toHaveText('בקבוק תמ״ל · 90 מ״ל');
  await expect(page.getByTestId('tile-feed')).not.toContainText('הבאה');
});

test('the edit form: given and left with − / + (left from 0), eaten worked out; saved in the entry', async ({ page, request }) => {
  await feeding(request, { formula: true });
  await seed(request, [{ type: 'bottle', detail: 'formula:120', start: nowLocal(-30) }]);
  await install(page);
  await page.getByTestId('recent-row').first().click();
  await expect(page.getByTestId('given-value')).toHaveText('120 מ״ל');
  await expect(page.getByTestId('left-value')).toHaveText('0 מ״ל');
  await expect(page.getByTestId('left-minus')).toBeDisabled();
  for (let i = 0; i < 3; i++) await page.getByTestId('left-plus').click();
  await expect(page.getByTestId('eaten')).toHaveText('נאכל: 90 מ״ל');
  await page.getByTestId('save').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula:120:30']);
  // the list shows what was eaten (short: one line)
  await expect(page.getByTestId('recent-row').first()).toContainText('בקבוק תמ״ל · 90 מ״ל');
  // the leftover can never be more than what was given
  await page.getByTestId('recent-row').first().click();
  for (let i = 0; i < 10; i++) await page.getByTestId('given-minus').click();
  await expect(page.getByTestId('given-value')).toHaveText('20 מ״ל');
  await expect(page.getByTestId('left-value')).toHaveText('20 מ״ל');
  await expect(page.getByTestId('left-plus')).toBeDisabled();
  await expect(page.getByTestId('eaten')).toHaveText('נאכל: 0 מ״ל');
});

test('adding a bottle after the fact starts from the default of its kind', async ({ page, request }) => {
  await feeding(request, { expressed: true });
  await install(page);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'bottle_expressed');
  await expect(page.getByTestId('given-value')).toHaveText('60 מ״ל');
  await page.getByTestId('back-30').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['expressed:60']);
  await expect(page.getByTestId('kind-bottle_formula')).toHaveCount(0);
});

// (owner) three buttons in the feed row: the icon stays above the label and every label stays on one line, on every phone size
for (const [width, height] of [[393, 852], [393, 700], [393, 560], [375, 667], [375, 560], [360, 560]] as const) {
  test(`three in the feed row: labels on one line, icon above, nothing scrolls (${width}x${height})`, async ({ page, request }) => {
    await feeding(request, { formula: true });
    await seed(request, Array.from({ length: 10 }, (_, i) => ({ type: 'diaper', detail: 'wet', start: nowLocal(-20 - i * 10) })));
    await page.setViewportSize({ width, height });
    await install(page);
    await expect(page.getByTestId('recent-row').first()).toBeVisible();
    await check(page);
    // after a bottle the feed tile says "🍼": it must not grow and squeeze the buttons
    await page.getByTestId('btn-bottle').click();
    await expect(page.getByTestId('tile-feed')).toContainText('לפני 0:00');
    await check(page);
  });
}

async function check(page: import('@playwright/test').Page): Promise<void> {
    for (const id of ['btn-feed_left', 'btn-feed_right', 'btn-bottle']) {
      const b = page.getByTestId(id);
      const box = (await b.boundingBox())!;
      expect(box.height, `${id} is big enough`).toBeGreaterThanOrEqual(56);
      const m = await b.evaluate((el) => {
        const ico = el.querySelector('.ico')!.getBoundingClientRect();
        const lbl = el.querySelector('.lbl')! as HTMLElement;
        const r = lbl.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(lbl).lineHeight) || parseFloat(getComputedStyle(lbl).fontSize) * 1.3;
        const btn = el.getBoundingClientRect();
        return { above: ico.bottom <= r.top + 1, oneLine: r.height < line * 1.5, inside: r.left >= btn.left - 0.5 && r.right <= btn.right + 0.5 && r.bottom <= btn.bottom + 0.5 };
      });
      expect(m, id).toEqual({ above: true, oneLine: true, inside: true });
    }
    const scrolls = await page.evaluate(() => {
      const main = document.querySelector('.main')!;
      return main.scrollHeight > main.clientHeight + 1 || document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(scrolls).toBe(false);
    const tile = await page.getByTestId('tile-feed').locator('.tv').evaluate((el) => el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).fontSize) * 2);
    expect(tile, 'the feed tile value stays on one line').toBe(true);
}

// ---------- stage 2 ----------

test('Summary with nursing and bottles: feedings (a top-up is the same feeding), nursings, bottles, ml eaten', async ({ page, request }) => {
  await feeding(request, { formula: true });
  const d = await pinPageDay(page); // "200 minutes ago" is yesterday before 03:20: the Summary of today would miss it (CI at 01:15)
  await seed(request, [
    { type: 'feed', detail: 'left', start: `${d} 08:20` },
    { type: 'bottle', detail: 'formula:60', start: `${d} 08:30` }, // a top-up 10 minutes later: one feeding
    { type: 'bottle', detail: 'formula:120:30', start: `${d} 10:20` },
  ]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  const cell = (row: string) => page.getByTestId(`sum-${row}`).locator('td').first();
  await expect(cell('האכלות')).toHaveText('2');
  await expect(cell('הנקות')).toHaveText('1');
  await expect(cell('בקבוקים')).toHaveText('2');
  await expect(cell('מ״ל בבקבוקים')).toHaveText('150');
  await expect(page.getByTestId('sum-הנקות (האכלות)')).toHaveCount(0);
  await expect(page.getByTestId('day-summary')).toContainText('הנקות ובקבוקים בהפרש של עד 20 דקות נספרים כהאכלה אחת');
});

test('Summary with bottles only: no nursing or left / right rows', async ({ page, request }) => {
  await feeding(request, { breast: false, formula: true });
  const d = await pinPageDay(page); // "an hour ago" is yesterday before 01:00
  await seed(request, [{ type: 'bottle', detail: 'formula:90', start: `${d} 10:20` }]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-האכלות').locator('td').first()).toHaveText('1');
  await expect(page.getByTestId('sum-הנקות')).toHaveCount(0);
  await expect(page.getByTestId('sum-שמאל / ימין')).toHaveCount(0);
});

test('the fifth bottle of the same amount (not the default) offers to make it the default; "עדכון" saves it for both phones', async ({ page, request }) => {
  await feeding(request, { formula: true });
  await seed(request, [1, 2, 3, 4].map((i) => ({ type: 'bottle', detail: 'formula:120', start: nowLocal(-i * 180) })));
  await install(page);
  await page.getByTestId('btn-bottle').click();
  await expect(page.getByTestId('toast-suggest')).toHaveCount(0); // 90, the default
  await page.getByTestId('toast-ml-plus-20').click();
  await expect(page.getByTestId('toast-suggest')).toHaveCount(0); // 110
  await page.getByTestId('toast-ml-plus-10').click();
  await expect(page.getByTestId('toast-suggest-text')).toHaveText('חמשת הבקבוקים האחרונים היו 120 מ״ל. לעדכן את ברירת המחדל?');
  await page.getByTestId('toast-suggest-yes').click();
  await expect(page.getByTestId('toast-text')).toHaveText('ברירת המחדל עודכנה ל-120 מ״ל');
  await expect(page.getByTestId('toast-suggest')).toHaveCount(0);
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings.feeding.formulaMl).toBe(120);
});

test('"לא עכשיו": the same amount is not offered again on this phone', async ({ page, request }) => {
  await feeding(request, { formula: true });
  await seed(request, [1, 2, 3, 4].map((i) => ({ type: 'bottle', detail: 'formula:120', start: nowLocal(-i * 180) })));
  await install(page);
  await page.getByTestId('btn-bottle').click();
  await page.getByTestId('toast-ml-plus-20').click();
  await page.getByTestId('toast-ml-plus-10').click();
  await page.getByTestId('toast-suggest-no').click();
  await expect(page.getByTestId('toast-suggest')).toHaveCount(0);
  await expect(page.getByTestId('toast')).toBeHidden({ timeout: 8_000 });
  await page.getByTestId('btn-bottle').click();
  await page.getByTestId('toast-ml-plus-20').click();
  await page.getByTestId('toast-ml-plus-10').click();
  await expect(page.getByTestId('toast-ml')).toHaveText('120 מ״ל');
  await expect(page.getByTestId('toast-suggest')).toHaveCount(0);
});

/** (F18) a week of nursing with top-ups and formula bottles, until 07:00 of NOW's day */
const QNOW = new Date('2026-11-15T08:00:00Z'); // 10:00 in Israel; the window is Nov 8 .. 14
function mixedWeek(): Partial<import('../src/shared/types').BabyEvent>[] {
  const out: Partial<import('../src/shared/types').BabyEvent>[] = [];
  for (let d = 8; d <= 15; d++) {
    const day = `2026-11-${String(d).padStart(2, '0')}`;
    for (const h of d === 15 ? [0, 3, 6] : [0, 3, 6, 9, 12, 15, 18, 21]) {
      const hh = String(h).padStart(2, '0');
      if (h % 6 === 0) out.push({ type: 'feed', detail: h % 12 ? 'right' : 'left', start: `${day} ${hh}:00` }, { type: 'bottle', detail: 'expressed:60', start: `${day} ${hh}:10` });
      else out.push({ type: 'bottle', detail: 'formula:120', start: `${day} ${hh}:00` });
    }
  }
  return out;
}

test('questions with nursing and bottles: bottle questions, "מתוכן X עם בקבוק", the share only by hand', async ({ page, request }) => {
  await feeding(request, { formula: true, expressed: true });
  await seed(request, mixedWeek());
  await page.clock.setFixedTime(QNOW);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-insights').click();
  await expect(page.getByTestId('q-feedsToday')).toBeVisible();
  await expect(page.getByTestId('q-feedsToday-bottles')).toHaveText('מתוכן 3 עם בקבוק');
  await expect(page.getByTestId('q-nextFeed')).toContainText('מתי ההאכלה הבאה צפויה?');
  await expect(page.getByTestId('q-bottlesToday')).toContainText('3 בקבוקים · 240 מ״ל');
  // (F18) per kind: the top-ups and the formula bottles are different sizes
  await expect(page.getByTestId('q-bottleSize-expressed')).toHaveText('60 מ״ל בדרך כלל, חלב שאוב');
  await expect(page.getByTestId('q-bottleSize-formula')).toHaveText('120 מ״ל בדרך כלל, תמ״ל');
  await expect(page.getByTestId('q-sides')).toBeVisible();
  // the share of feedings with a bottle: never by itself
  await expect(page.getByTestId('q-bottleShare')).toHaveCount(0);
  await page.getByTestId('q-pick').click();
  await expect(page.getByTestId('pick-bottleShare')).toContainText('מוצגת רק כשמדליקים אותה');
  await page.getByTestId('pick-bottleShare-switch').click();
  await page.getByTestId('pick-back').click();
  await expect(page.getByTestId('q-bottleShare')).toContainText('56 מתוך 56');
});

test('questions without nursing: no left / right, no cluster feeding, no share by themselves (listed off, feedback #5); "היום חריג" can speak of ml', async ({ page, request }) => {
  await feeding(request, { breast: false, formula: true });
  await seed(request, mixedWeek().filter((e) => e.type === 'bottle'));
  await page.clock.setFixedTime(QNOW);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-insights').click();
  await expect(page.getByTestId('q-bottlesToday')).toBeVisible();
  await expect(page.getByTestId('q-feedsToday-bottles')).toHaveCount(0); // only when the family both nurses and gives bottles
  for (const id of ['sides', 'cluster', 'bottleShare']) await expect(page.getByTestId(`q-${id}`)).toHaveCount(0);
  await page.getByTestId('q-pick').click();
  // (owner, feedback #5, replaces the F18 rule that left them out) every question is listed; these are off
  for (const id of ['sides', 'cluster', 'bottleShare']) await expect(page.getByTestId(`pick-${id}-switch`)).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('pick-nextFeed')).toContainText('מתי ההאכלה הבאה צפויה?');
});

test('the week in Summary: daily bars for the ml from bottles (no count of bottles), the numbers fit their bars (360 wide)', async ({ page, request }) => {
  await feeding(request, { formula: true });
  await seed(request, mixedWeek());
  await page.clock.setFixedTime(QNOW);
  await page.setViewportSize({ width: 360, height: 700 });
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-day').click();
  await expect(page.getByTestId('cnt-bottleMl')).toBeVisible();
  await expect(page.getByTestId('cnt-bottles')).toHaveCount(0); // (owner) the ml per day is enough
  await expect(page.getByTestId('cnt-bottleMl').locator('.bn').first()).toHaveText(String(4 * 60 + 4 * 120));
  // (owner) formula and expressed milk both given: each bar in two parts (formula on top) and a key; the number is the total
  const first = page.getByTestId('cnt-bottleMl').getByTestId('bar-split').first();
  await expect(first.locator('i.p1')).toHaveAttribute('data-ml', String(4 * 120));
  await expect(first.locator('i.p2')).toHaveAttribute('data-ml', String(4 * 60));
  await expect(page.getByTestId('cnt-bottleMl-key')).toHaveText(/תמ״ל\s*חלב שאוב/);
  const overflow = await page.getByTestId('cnt-bottleMl').evaluate((card) =>
    [...card.querySelectorAll('.bar')].some((bar) => {
      const n = bar.querySelector('.bn') as HTMLElement;
      return n.scrollWidth > (bar as HTMLElement).clientWidth + 1 || n.getBoundingClientRect().width > bar.getBoundingClientRect().width + 1;
    }),
  );
  expect(overflow, 'every ml number fits its bar').toBe(false);
});

test('the week without bottles: no bottle bars', async ({ page, request }) => {
  await resetServer(request);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-day').click();
  await expect(page.getByTestId('cnt-feeds')).toBeVisible();
  await expect(page.getByTestId('cnt-bottleMl')).toHaveCount(0);
});

test('the week with one bottle kind: whole bars, no key', async ({ page, request }) => {
  await feeding(request, { breast: false, formula: true });
  await seed(request, mixedWeek().filter((e) => e.detail?.startsWith('formula')));
  await page.clock.setFixedTime(QNOW);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-day').click();
  await expect(page.getByTestId('cnt-bottleMl')).toBeVisible();
  await expect(page.getByTestId('bar-split')).toHaveCount(0);
  await expect(page.getByTestId('cnt-bottleMl-key')).toHaveCount(0);
});

// Owner (feedback #5): "בחירת שאלות" lists every question for every family; one its kinds of feeding do not offer is off,
// and turned on it says that there is not enough data yet (nothing breaks).
for (const [name, f, unfit] of [
  ['nursing only', {}, ['bottlesToday', 'bottleSize', 'bottleShare']],
  ['bottles only', { breast: false, formula: true }, ['sides', 'nursingLength', 'cluster', 'bottleShare']],
] as const) {
  test(`every question is listed in "בחירת שאלות", the unsuitable ones off and safe to turn on (${name})`, async ({ page, request }) => {
    await feeding(request, f);
    await install(page);
    await page.getByTestId('tab-summary').click();
    await page.getByTestId('view-insights').click();
    await page.getByTestId('q-pick').click();
    await expect(page.locator('[data-testid^="pick-"][data-testid$="-switch"]')).toHaveCount(19); // 19 since F12 card B (when tired)
    for (const id of unfit) {
      await expect(page.getByTestId(`pick-${id}-switch`)).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByTestId(`pick-${id}`)).toContainText('כבויה: לא בסוגי ההאכלה שבהגדרות');
      await page.getByTestId(`pick-${id}-switch`).click();
      await expect(page.getByTestId(`pick-${id}-switch`)).toHaveAttribute('aria-checked', 'true');
    }
    await page.getByTestId('pick-back').click();
    for (const id of unfit) await expect(page.getByTestId(`q-${id}-wait`)).toContainText('עוד אין מספיק נתונים');
  });
}

// (review of feedback #5) with plenty of bottle data, a nursing question turned on by a bottle-only family gives no answer made
// from bottles (cluster feeding), and "כמה מההאכלות עם בקבוק?" says nothing once nursing is off: only why there is no answer
test('an unsuitable question turned on never answers from data of another kind of feeding', async ({ page, request }) => {
  await feeding(request, { breast: false, formula: true });
  await seed(request, mixedWeek().filter((e) => e.type === 'bottle'));
  await page.clock.setFixedTime(QNOW);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-insights').click();
  await page.getByTestId('q-pick').click();
  for (const id of ['cluster', 'bottleShare']) await page.getByTestId(`pick-${id}-switch`).click();
  await page.getByTestId('pick-back').click();
  for (const id of ['cluster', 'bottleShare']) {
    await expect(page.getByTestId(`q-${id}-wait`)).toContainText('על סוג האכלה שלא נבחר בהגדרות');
    await expect(page.getByTestId(`q-${id}`)).not.toContainText('מתוך');
  }
  await expect(page.getByTestId('q-cluster-days')).toHaveCount(0);
});
