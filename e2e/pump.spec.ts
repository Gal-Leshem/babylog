import { type Page, expect, test } from '@playwright/test';
import { api, install, nowLocal, openSettings, resetServer, seed, serverEvents } from './helpers';

// (owner, F30, 15 Dec 2026) pumping with a side: off until turned on; a window of left / right / both that logs at once;
// the side pumped moves the next nursing side; the amount added later from "+ מ״ל" on its row, an empty field
// (17 Dec: on every pump in the recent list that has none, not only the newest).

const FEEDING = { breast: true, expressed: false, formula: false, expressedMl: 60, formulaMl: 90 };
const pumpOnServer = (request: Parameters<typeof api>[0]) => api(request, { action: 'settings', set: { feeding: { ...FEEDING, pump: true } } });
const pumps = async (request: Parameters<typeof api>[0]) => (await serverEvents(request)).filter((e) => e.type === 'pump').map((e) => e.detail);
const x = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!.x;

test('off by default; turned on in Settings > האכלה: "שאיבה" on the right of the bottom row, tummy time on the left', async ({ page, request }) => {
  await resetServer(request);
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 0 }, medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' }] } });
  await install(page);
  await expect(page.getByTestId('open-tummy')).toBeVisible();
  await expect(page.getByTestId('open-pump')).toHaveCount(0);
  await openSettings(page, 'feeding');
  await expect(page.getByTestId('feeding-pump')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('pump-icon-0')).toHaveCount(0);
  await page.getByTestId('feeding-pump').click();
  await expect(page.getByTestId('feeding-pump')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await api(request, { action: 'settings' })).settings.feeding.pump).toBe(true);
  await page.getByTestId('tab-home').click();
  await expect(page.getByTestId('open-pump')).toBeVisible();
  // (owner) RTL: pumping on the right, the medicines in the middle, tummy time on the left
  expect(await x(page, 'open-tummy')).toBeLessThan(await x(page, 'btn-vitamin_d'));
  expect(await x(page, 'btn-vitamin_d')).toBeLessThan(await x(page, 'open-pump'));
});

test('a side logs at once with the usual toast; "הבא" marks the side whose turn it is, and a pump from one side moves it', async ({ page, request }) => {
  await resetServer(request);
  await pumpOnServer(request);
  await seed(request, [{ type: 'feed', detail: 'left', start: nowLocal(-40), user: 'Parent One' }]);
  await install(page);
  await expect(page.getByTestId('btn-feed_right')).toHaveClass(/next/);
  await page.getByTestId('open-pump').click();
  await expect(page.getByTestId('pump-window')).toBeVisible();
  await expect(page.getByTestId('pump-right')).toHaveAttribute('data-next', '1');
  await expect(page.getByTestId('pump-left')).not.toHaveAttribute('data-next', '1');
  // left on the left, right on the right
  expect(await x(page, 'pump-left')).toBeLessThan(await x(page, 'pump-right'));
  await page.getByTestId('pump-right').click();
  await expect(page.getByTestId('pump-window')).toHaveCount(0);
  await expect(page.getByTestId('toast-text')).toContainText('שאיבה ימין');
  await expect.poll(() => pumps(request)).toEqual(['right']);
  // the right side was emptied last: the next nursing starts on the left
  await expect(page.getByTestId('btn-feed_left')).toHaveClass(/next/);
  // "both" changes nothing
  await page.getByTestId('toast-undo').click();
  await expect.poll(() => pumps(request)).toEqual([]);
  await expect(page.getByTestId('btn-feed_right')).toHaveClass(/next/);
  await page.getByTestId('open-pump').click();
  await page.getByTestId('pump-both').click();
  await expect.poll(() => pumps(request)).toEqual(['both']);
  await expect(page.getByTestId('btn-feed_right')).toHaveClass(/next/);
});

test('"+ מ״ל" on each pump without an amount: an empty field (no number suggested), saved into the entry, shown quietly in the row', async ({ page, request }) => {
  await resetServer(request);
  await pumpOnServer(request);
  await seed(request, [
    { id: 'old', type: 'pump', detail: 'left', start: nowLocal(-200), user: 'Parent One' },
    { id: 'new', type: 'pump', detail: 'right', start: nowLocal(-20), user: 'Parent One' },
  ]);
  await install(page);
  // (owner, 17 Dec, replacing F30's "the newest pump only") both pumps ask; the list is newest first
  await expect(page.getByTestId('add-ml')).toHaveCount(2);
  await page.getByTestId('add-ml').first().click();
  await expect(page.getByTestId('pump-ml-window')).toBeVisible();
  await expect(page.getByTestId('event-form')).toHaveCount(0); // the chip, not the row
  await expect(page.getByTestId('pump-ml-input')).toHaveValue('');
  await expect(page.getByTestId('pump-ml-save')).toBeDisabled();
  await page.getByTestId('pump-ml-input').fill('3');
  await expect(page.getByTestId('pump-ml-save')).toBeDisabled(); // under 5 ml
  await page.getByTestId('pump-ml-input').fill('120');
  await page.getByTestId('pump-ml-save').click();
  await expect(page.getByTestId('toast-text')).toContainText('שאיבה ימין · 120 מ״ל');
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'new')!.detail).toBe('right:120');
  await expect(page.getByTestId('pump-ml')).toHaveText('· 120 מ״ל');
  // the newest pump has its amount: only the older one still asks
  await expect(page.getByTestId('add-ml')).toHaveCount(1);
  // "בטל" takes the amount back
  await page.getByTestId('toast-undo').click();
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'new')!.detail).toBe('right');
  await expect(page.getByTestId('add-ml')).toHaveCount(2);
});

// (owner, 17 Dec, a screenshot from the phone) a right then a left pump five minutes apart: only the newest offered "+ מ״ל",
// and its label was cut ("שאיבה שמ…") by a name column wider than the parents' names
for (const width of [393, 360]) {
  test(`a right then a left pump: both offer "+ מ״ל" and both labels show whole (width ${width})`, async ({ page, request }) => {
    await resetServer(request);
    await pumpOnServer(request);
    await page.setViewportSize({ width, height: 852 });
    await install(page);
    await api(request, { action: 'settings', set: { parents: ['Parent One', 'Ann'] } });
    await seed(request, [
      { id: 'r', type: 'pump', detail: 'right', start: nowLocal(-10), user: 'Ann' },
      { id: 'l', type: 'pump', detail: 'left', start: nowLocal(-5), user: 'Ann' },
    ]);
    await page.reload();
    const rows = page.getByTestId('recent-row');
    await expect(rows).toHaveCount(2);
    for (const i of [0, 1]) await expect(rows.nth(i).getByTestId('add-ml')).toBeVisible();
    // no label cut with "…": the whole text fits its box
    const cut = await page.locator('.rlt').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(cut).toEqual([]);
    // the time stays lined up in every row
    const xs = await page.locator('.rrow .rt').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
    expect(new Set(xs).size).toBe(1);
  });
}

test('the edit form: a pump’s side and its optional amount; History and Summary show it', async ({ page, request }) => {
  await resetServer(request);
  await pumpOnServer(request);
  await seed(request, [{ id: 'p', type: 'pump', detail: 'left', start: nowLocal(-30), user: 'Parent One' }]);
  await install(page);
  // the row opens the form (its time; the "+ מ״ל" beside the label opens the amount)
  await page.getByTestId('recent-row').first().locator('.rt').click();
  await expect(page.getByTestId('event-form')).toBeVisible();
  await expect(page.getByTestId('kind-pump_left')).toHaveClass(/on/);
  await expect(page.getByTestId('form-pump-ml')).toHaveValue('');
  await page.getByTestId('kind-pump_both').click();
  await page.getByTestId('form-pump-ml').fill('200');
  await page.getByTestId('save').click();
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'p')!.detail).toBe('both:200');
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-pump-ml')).toHaveText(' · 200 מ״ל');
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-pump')).toContainText('פעם אחת');
  await expect(page.getByTestId('sum-pump')).toContainText('200 מ״ל');
});

test('each phone picks its own drawing (a by default)', async ({ page, request }) => {
  await resetServer(request);
  await pumpOnServer(request);
  await install(page);
  await expect(page.locator('[data-testid="open-pump"] [data-icon]')).toHaveAttribute('data-icon', 'pump_a');
  await openSettings(page, 'feeding');
  await expect(page.getByTestId('pump-icon-0')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('pump-icon-2').click();
  await expect(page.getByTestId('pump-icon-2')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('tab-home').click();
  await expect(page.locator('[data-testid="open-pump"] [data-icon]')).toHaveAttribute('data-icon', 'pump_c');
  await page.reload();
  await expect(page.locator('[data-testid="open-pump"] [data-icon]')).toHaveAttribute('data-icon', 'pump_c');
});
