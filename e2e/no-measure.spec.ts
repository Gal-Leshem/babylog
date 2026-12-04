import { type APIRequestContext, expect, test } from '@playwright/test';
import { api, install, nowLocal, pinPageDay, resetServer, seed, serverEvents } from './helpers';

// F22 (owner, feedback #12): a bottle without a measured amount ("ללא מדידה"), the default for a kind turned on from now;
// a kind already on keeps measuring; each bottle can still get an amount (or lose it).

const FEEDING = { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 };
async function feeding(request: APIRequestContext, f: Record<string, unknown>): Promise<void> {
  await resetServer(request);
  await api(request, { action: 'settings', set: { feeding: { ...FEEDING, ...f } } });
}
const bottles = async (request: APIRequestContext) => (await serverEvents(request)).filter((e) => e.type === 'bottle');

test('a kind turned on starts "ללא מדידה": one tap logs the bottle with no ml; "+ כמות" gives it the default, then − / +', async ({ page, request }) => {
  await resetServer(request);
  await install(page);
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('feeding-formula').click();
  await expect(page.getByTestId('no-measure-formula')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('default-ml-formula')).toHaveCount(0);
  await page.getByTestId('tab-home').click();
  await page.getByTestId('btn-bottle').click();
  await expect(page.getByTestId('toast-text')).toContainText('בקבוק תמ״ל');
  await expect(page.getByTestId('toast-text')).not.toContainText(/\d+ מ״ל/);
  await expect(page.getByTestId('toast-ml')).toHaveCount(0);
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula']);
  await expect(page.getByTestId('recent-row').first()).toContainText('בקבוק תמ״ל');
  await expect(page.getByTestId('recent-row').first()).not.toContainText(/\d+ מ״ל/);
  // this time they measured: "+ כמות" gives the kind's default, then the usual − / +
  await page.getByTestId('toast-ml-add').click();
  await expect(page.getByTestId('toast-ml')).toHaveText('90 מ״ל');
  await page.getByTestId('toast-ml-plus-10').click();
  await expect(page.getByTestId('toast-text')).toContainText('בקבוק תמ״ל · 100 מ״ל');
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula:100']);
  // "בטל" takes the whole bottle back
  await page.getByTestId('toast-undo').click();
  await expect.poll(async () => (await bottles(request)).length).toBe(0);
});

test('a kind already on keeps measuring (no silent change); switching it to "ללא מדידה" is shared and the amount is kept', async ({ page, request }) => {
  await feeding(request, { formula: true, formulaMl: 120 });
  await install(page);
  await page.getByTestId('tab-settings').click();
  await expect(page.getByTestId('no-measure-formula')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('default-ml-formula-value')).toHaveText('120 מ״ל');
  await page.getByTestId('no-measure-formula').click();
  await expect(page.getByTestId('default-ml-formula')).toHaveCount(0);
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings.feeding).toMatchObject({ formulaMl: 120, formulaMeasure: false });
  await page.getByTestId('no-measure-formula').click();
  await expect(page.getByTestId('default-ml-formula-value')).toHaveText('120 מ״ל');
});

test('the bottle window: each kind starts as set in Settings; this bottle can differ', async ({ page, request }) => {
  await feeding(request, { expressed: true, formula: true, formulaMeasure: false });
  await install(page);
  await page.getByTestId('btn-bottle').click();
  await page.getByTestId('bottle-kind-formula').click();
  await expect(page.getByTestId('bottle-measure-none')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('bottle-ml')).toHaveCount(0);
  await expect(page.getByTestId('bottle-default')).toContainText('ברירת המחדל לתמ״ל: ללא מדידה');
  await page.getByTestId('bottle-kind-expressed').click();
  await expect(page.getByTestId('bottle-measure-ml')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('bottle-ml-value')).toHaveText('60 מ״ל');
  // expressed is measured, but this time it was not
  await page.getByTestId('bottle-measure-none').click();
  await page.getByTestId('bottle-log').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['expressed']);
  await expect(page.getByTestId('toast-ml-add')).toBeVisible();
});

test('the edit form: a bottle without an amount can get one, and lose it again; adding after the fact follows the kind', async ({ page, request }) => {
  await feeding(request, { formula: true, formulaMeasure: false });
  await seed(request, [{ type: 'bottle', detail: 'formula', start: nowLocal(-30) }]);
  await install(page);
  await page.getByTestId('recent-row').first().click();
  await expect(page.getByTestId('form-measure-none')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('given')).toHaveCount(0);
  await page.getByTestId('form-measure-ml').click();
  await expect(page.getByTestId('given-value')).toHaveText('90 מ״ל');
  await page.getByTestId('left-plus').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula:90:10']);
  await page.getByTestId('recent-row').first().click();
  await expect(page.getByTestId('form-measure-ml')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('form-measure-none').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await bottles(request)).map((e) => e.detail)).toEqual(['formula']);
  await page.getByTestId('add-late').click();
  await page.getByTestId('kind-bottle_formula').click();
  await expect(page.getByTestId('form-measure-none')).toHaveAttribute('aria-checked', 'true');
});

test('Summary and the week: ml only from measured bottles, and a day with others says so', async ({ page, request }) => {
  await feeding(request, { formula: true });
  const d = await pinPageDay(page);
  await seed(request, [
    { type: 'bottle', detail: 'formula:120', start: `${d} 06:20` },
    { type: 'bottle', detail: 'formula', start: `${d} 09:20` },
    { type: 'bottle', detail: 'formula:90:30', start: `${d} 12:20` },
  ]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  const cell = (row: string) => page.getByTestId(`sum-${row}`).locator('td').first();
  await expect(cell('בקבוקים')).toHaveText('3');
  await expect(cell('מ״ל בבקבוקים')).toHaveText('180 (ועוד בקבוק ללא מדידה)');
  await expect(page.getByTestId('cnt-bottleMl')).toContainText('מ״ל בבקבוקים (רק מה שנמדד)');
});

test('the week with no bottle measured: the count of bottles in place of the ml', async ({ page, request }) => {
  await feeding(request, { formula: true, formulaMeasure: false });
  const d = await pinPageDay(page);
  await seed(request, [
    { type: 'bottle', detail: 'formula', start: `${d} 06:20` },
    { type: 'bottle', detail: 'formula', start: `${d} 09:20` },
  ]);
  await install(page);
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-מ״ל בבקבוקים').locator('td').first()).toHaveText('ללא מדידה');
  await expect(page.getByTestId('cnt-bottleMl')).toHaveCount(0);
  await expect(page.getByTestId('cnt-bottles')).toBeVisible();
});

test('the offer to update the default counts measured bottles only: one without an amount between them breaks no run', async ({ page, request }) => {
  await feeding(request, { formula: true });
  await seed(request, [
    ...[1, 2, 4, 5].map((i) => ({ type: 'bottle' as const, detail: 'formula:120', start: nowLocal(-i * 120) })),
    { type: 'bottle' as const, detail: 'formula', start: nowLocal(-3 * 120) },
  ]);
  await install(page);
  await page.getByTestId('btn-bottle').click();
  await page.getByTestId('toast-ml-plus-20').click();
  await page.getByTestId('toast-ml-plus-10').click();
  await expect(page.getByTestId('toast-suggest-text')).toHaveText('חמשת הבקבוקים האחרונים היו 120 מ״ל. לעדכן את ברירת המחדל?');
});
