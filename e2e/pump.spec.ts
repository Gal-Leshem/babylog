import { type Page, expect, test } from '@playwright/test';
import { api, install, nowLocal, openSettings, resetServer, seed, serverEvents, pickKind, pinPageDay } from './helpers';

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
  // "ביטול" takes the amount back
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
  const d = await pinPageDay(page); // half an hour ago is yesterday just after midnight, and History opens on today
  await pumpOnServer(request);
  await seed(request, [{ id: 'p', type: 'pump', detail: 'left', start: `${d} 11:30`, user: 'Parent One' }]);
  await install(page);
  // the row opens the form (its time; the "+ מ״ל" beside the label opens the amount)
  await page.getByTestId('recent-row').first().locator('.rt').click();
  await expect(page.getByTestId('event-form')).toBeVisible();
  await expect(page.getByTestId('kind-pump_left')).toHaveClass(/on/);
  await expect(page.getByTestId('form-pump-ml')).toHaveValue('');
  await pickKind(page, 'pump_both');
  await page.getByTestId('form-pump-ml').fill('200');
  await page.getByTestId('save').click();
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'p')!.detail).toBe('both:200');
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-pump-ml')).toHaveText(' · 200 מ״ל');
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('sum-pump')).toContainText('פעם אחת');
  await expect(page.getByTestId('sum-pump')).toContainText('200 מ״ל');
});

// (owner, F32, feedback #22, 17-18 Dec 2026) the minutes a pump lasted: typed like the ml, in the same window; "+ פרטים"
test('"+ פרטים" asks for the ml and the minutes: either alone is enough, both empty fields; the row shows what was added', async ({ page, request }) => {
  await resetServer(request);
  await pumpOnServer(request);
  await seed(request, [{ id: 'p', type: 'pump', detail: 'right', start: nowLocal(-20), user: 'Parent One' }]);
  await install(page);
  await expect(page.getByTestId('add-ml')).toHaveText('+ פרטים');
  await page.getByTestId('add-ml').click();
  await expect(page.getByTestId('pump-ml-input')).toHaveValue('');
  await expect(page.getByTestId('pump-min-input')).toHaveValue('');
  await expect(page.getByTestId('pump-ml-save')).toBeDisabled();
  for (const bad of ['0', '181']) {
    await page.getByTestId('pump-min-input').fill(bad);
    await expect(page.getByTestId('pump-ml-save'), bad).toBeDisabled();
  }
  await page.getByTestId('pump-min-input').fill('15');
  await page.getByTestId('pump-ml-save').click();
  await expect(page.getByTestId('toast-text')).toContainText('שאיבה ימין · 15 דק׳');
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'p')!.detail).toBe('right::15');
  await expect(page.getByTestId('pump-ml')).toHaveText('· 15 דק׳');
  await expect(page.getByTestId('add-ml')).toHaveCount(0); // the minutes alone are enough: nothing more is asked
  // the edit form adds the ml beside them
  await page.getByTestId('recent-row').first().locator('.rt').click();
  await expect(page.getByTestId('form-pump-min')).toHaveValue('15');
  await page.getByTestId('form-pump-ml').fill('90');
  await page.getByTestId('save').click();
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'p')!.detail).toBe('right:90:15');
  await expect(page.getByTestId('pump-ml')).toHaveText('· 90 מ״ל · 15 דק׳');
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-pump-ml')).toHaveText(' · 90 מ״ל · 15 דק׳');
});

// (owner, 18 Dec: "critical that every row is the same size, no row lost") a pump's details never make a row taller
for (const width of [393, 360]) {
  test(`every recent row is one line of the same height, whatever a pump holds (width ${width})`, async ({ page, request }) => {
    await resetServer(request);
    await pumpOnServer(request);
    await page.setViewportSize({ width, height: 852 });
    await install(page);
    // a parent's name of everyday length, as in the test above
    await api(request, { action: 'settings', set: { parents: ['Parent One', 'Ann'] } });
    await seed(request, [
      { type: 'pump', detail: 'both:180:25', start: nowLocal(-300), user: 'Ann' },
      { type: 'pump', detail: 'right:120:20', start: nowLocal(-250), user: 'Ann' },
      { type: 'pump', detail: 'left::15', start: nowLocal(-200), user: 'Ann' },
      { type: 'feed', detail: 'right', start: nowLocal(-150), user: 'Ann' },
      { type: 'diaper', detail: 'both', start: nowLocal(-100), user: 'Ann' },
      { type: 'pump', detail: 'left', start: nowLocal(-10), user: 'Ann' },
    ]);
    await page.reload();
    await expect(page.getByTestId('add-ml')).toHaveCount(1);
    const rows = await page.getByTestId('recent-row').evaluateAll((els) =>
      els.map((r) => {
        const box = r.getBoundingClientRect();
        const rl = r.querySelector('.rl')!.getBoundingClientRect();
        const rt = r.querySelector('.rt')!.getBoundingClientRect();
        const mlv = r.querySelector('.mlv') as HTMLElement | null;
        const m = mlv?.getBoundingClientRect();
        const pill = r.querySelector('.addml')?.getBoundingClientRect();
        const label = r.querySelector('.rlt') as HTMLElement | null;
        return {
          h: Math.round(box.height),
          labelCut: label ? label.scrollWidth > label.clientWidth : false,
          // shown on the label's line (then wide enough for a number), or wrapped out of sight: never a lone "· …"
          mlv: m ? (m.top - rl.top < 2 ? (m.width >= 40 ? 'shown' : 'lone') : m.top >= rl.bottom - 1 ? 'hidden' : 'half') : null,
          pillOverTime: pill ? pill.left < rt.right : false,
          // the details never spill out of the label's column onto the time
          mlvOver: m ? m.top - rl.top < 2 && m.left < rl.left - 1 : false,
        };
      }),
    );
    expect(new Set(rows.map((r) => r.h)).size, JSON.stringify(rows)).toBe(1);
    expect(rows.filter((r) => r.labelCut || r.pillOverTime || r.mlvOver || r.mlv === 'lone' || r.mlv === 'half'), JSON.stringify(rows)).toEqual([]);
    // the details give way rather than squeeze: at 360 the both-sides label leaves too little room, and they are hidden
    if (width === 360) expect(rows[5]!.mlv, JSON.stringify(rows)).toBe('hidden');
    // at the usual width a right pump's ml and minutes show whole
    if (width === 393) await expect(page.getByTestId('pump-ml').filter({ hasText: '120' })).toHaveText('· 120 מ״ל · 20 דק׳');
  });
}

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
