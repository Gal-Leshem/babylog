import { expect, test } from '@playwright/test';
import { formatLocal } from '../src/shared/tz';
import { addDaysLocal, allServerRows, api, install, pinPageDay, pinnedDay, resetServer, seed } from './helpers';

// The page's today is yesterday, from 12:00 (see pinPageDay): the times seeded below (00:01 to 00:55) are then always in the past.
const today = pinnedDay().day;

test.beforeEach(async ({ page, request }) => {
  await resetServer(request);
  await pinPageDay(page, today);
});

async function seedToday(request: Parameters<typeof seed>[0]) {
  await seed(request, [
    { id: 'h-feed', type: 'feed', detail: 'left', start: `${today} 00:01`, user: 'Parent Two' },
    { id: 'h-diaper', type: 'diaper', detail: 'wet', start: `${today} 00:02`, user: 'Parent One' },
    { id: 'h-vit', type: 'vitamin_d', start: `${today} 00:03`, user: 'Parent One', source: 'siri' },
    { id: 'h-yday', type: 'diaper', detail: 'poop', start: `${addDaysLocal(today, -1)} 12:00` },
  ]);
}

async function openHistory(page: import('@playwright/test').Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history')).toBeVisible();
}

test('lists today newest first with who logged it and whether it came from voice', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  const rows = page.getByTestId('history-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('ויטמין D');
  await expect(rows.nth(0)).toContainText('Parent One 🎙');
  await expect(rows.nth(2)).toContainText('הנקה שמאל');
  await expect(rows.nth(2)).toContainText('Parent Two');
  await expect(rows.nth(2)).toContainText('00:01');
});

test('filters by event type', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await page.getByTestId('filter-diaper').click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expect(page.getByTestId('history-row')).toContainText('פיפי');
  await page.getByTestId('filter-all').click();
  await expect(page.getByTestId('history-row')).toHaveCount(3);
});

test('navigates between days', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await expect(page.getByTestId('day-next')).toBeDisabled();
  await page.getByTestId('day-prev').click();
  await expect(page.getByTestId('day-title')).toHaveText('אתמול');
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expect(page.getByTestId('history-row')).toContainText('קקי');
  await page.getByTestId('day-prev').click();
  await expect(page.getByText('אין אירועים ביום הזה')).toBeVisible();
  await page.getByTestId('day-today').click();
  await expect(page.getByTestId('history-row')).toHaveCount(3);
});

test('editing an event changes it everywhere and keeps its creation time', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await page.getByTestId('filter-diaper').click();
  await page.getByTestId('history-row').click();
  await expect(page.getByTestId('event-form')).toBeVisible();
  await page.getByTestId('kind-poop').click();
  await page.getByTestId('note').fill('בדיקה');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('event-form')).toBeHidden();
  await expect(page.getByTestId('history-row')).toContainText('קקי');
  await expect(page.getByTestId('history-row')).toContainText('בדיקה');
  await expect(page.getByTestId('history-row')).toContainText('נערך');
  await expect.poll(async () => (await allServerRows(request)).find((e) => e.id === 'h-diaper')?.detail).toBe('poop');
  const row = (await allServerRows(request)).find((e) => e.id === 'h-diaper')!;
  expect(row.note).toBe('בדיקה');
  expect(row.edited).not.toBe('');
  expect(row.created).toBe(`${today} 00:02`); // unchanged by the edit
});

test('editing the time moves the event', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await page.getByTestId('filter-feed').click();
  await page.getByTestId('history-row').click();
  await page.getByTestId('start-time').fill('00:00');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('history-row')).toContainText('00:00');
  await expect.poll(async () => (await allServerRows(request)).find((e) => e.id === 'h-feed')?.start).toBe(`${today} 00:00`);
});

test('deleting is soft and can be undone', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await page.getByTestId('filter-feed').click();
  await page.getByTestId('history-row').click();
  await page.getByTestId('delete').click();
  await expect(page.getByTestId('history-row')).toHaveCount(0);
  await expect(page.getByTestId('toast-text')).toContainText('נמחק');
  await expect.poll(async () => (await allServerRows(request)).some((e) => e.id === 'h-feed')).toBe(false);
  await page.getByTestId('toast-undo').click();
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expect.poll(async () => (await allServerRows(request)).some((e) => e.id === 'h-feed')).toBe(true);
});

test('a deleted event no longer counts anywhere (home status)', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('btn-feed_left').click();
  await expect(page.getByTestId('tile-feed')).toContainText('שמאל');
  await page.getByTestId('recent-row').click();
  await page.getByTestId('delete').click();
  await expect(page.getByTestId('tile-feed')).toContainText('אין עדיין');
  await expect(page.getByTestId('btn-feed_left')).not.toHaveClass(/next/);
  void request;
});

test('marks entries that were added after the fact', async ({ page, request }) => {
  await install(page);
  await seed(request, [{ id: 'late', type: 'feed', detail: 'right', start: `${today} 00:01`, created: `${today} 00:50` }]);
  await openHistory(page);
  await expect(page.getByTestId('history-row')).toContainText('בדיעבד');
});

test('an open sleep is shown as still sleeping', async ({ page, request }) => {
  await install(page);
  await seed(request, [{ id: 'open', type: 'sleep', start: `${today} 00:01` }]);
  await openHistory(page);
  await expect(page.getByTestId('history-row')).toContainText('ישן עכשיו');
  void api;
});

// Owner screenshot: a sleep's time range ("17:30–18:23") wrapped onto two lines in the 92px time column and stretched the row.
// The time column fits a range on one line, centred, like the icons; a sleep row is no taller than a feed row.
test('history: a sleep time range stays on one line, centred, and its row is as tall as the others', async ({ page, request }) => {
  const d = today;
  await seed(request, [
    { type: 'sleep', start: `${d} 00:10`, end: `${d} 00:53` },
    { type: 'feed', detail: 'right', start: `${d} 00:55` },
  ]);
  await install(page);
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('history-row')).toHaveCount(2);
  const m = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="history-row"]')].map((row) => {
      const cell = row.querySelector('.ht')!;
      const r = document.createRange();
      r.selectNodeContents(cell);
      const text = r.getBoundingClientRect();
      const box = cell.getBoundingClientRect();
      return { rowH: row.getBoundingClientRect().height, textH: text.height, off: Math.abs(text.left + text.width / 2 - (box.left + box.width / 2)), t: cell.textContent };
    }),
  );
  const sleep = m.find((x) => x.t!.includes('–'))!;
  const feed = m.find((x) => !x.t!.includes('–'))!;
  expect(sleep.textH).toBeLessThan(30); // one line
  expect(Math.abs(sleep.rowH - feed.rowH)).toBeLessThan(1);
  for (const x of m) expect(x.off).toBeLessThan(2); // centred
});

// Owner feedback #1: in History, the last 24 hours across midnight besides day by day.
test('history: "24 שעות אחרונות" shows exactly the last 24 hours with the day where it changes, and is remembered', async ({ page, request }) => {
  const at = (minsAgo: number) => formatLocal(pinnedDay(today).noon - minsAgo * 60_000); // before the page's now (12:00, pinned)
  await seed(request, [
    { id: 'h1', type: 'feed', detail: 'left', start: at(60) },
    { id: 'h20', type: 'diaper', detail: 'wet', start: at(20 * 60) },
    { id: 'h30', type: 'diaper', detail: 'poop', start: at(30 * 60) }, // more than a day ago: not in it
  ]);
  await install(page);
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('hview-day')).toHaveAttribute('aria-selected', 'true'); // day by day stays the default
  await page.getByTestId('hview-last24').click();
  await expect(page.getByTestId('daynav')).toHaveCount(0);
  await expect(page.getByTestId('history-since')).toContainText('עד עכשיו');
  await expect(page.getByTestId('history-row')).toHaveCount(2);
  await expect(page.getByTestId('history-row').first()).toContainText(at(60).slice(11));
  await expect(page.getByTestId('history-row').nth(1)).toContainText(at(20 * 60).slice(11));
  const name = (d: string) => (d === today ? 'היום' : 'אתמול');
  const days = [...new Set([at(60), at(20 * 60)].map((t) => name(t.slice(0, 10))))];
  await expect(page.getByTestId('history-day')).toHaveText(days);
  await page.getByTestId('filter-diaper').click(); // the kind filter still works
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await page.reload();
  await page.getByTestId('tab-history').click();
  await expect(page.getByTestId('hview-last24')).toHaveAttribute('aria-selected', 'true'); // remembered on this phone
  await page.getByTestId('hview-day').click();
  await expect(page.getByTestId('daynav')).toBeVisible();
  await expect(page.getByTestId('history-day')).toHaveCount(0);
});

// (owner, F24 stage 2, 6 Dec 2026) the filters are toggles: several kinds together; "הכל" clears them
test('filters are toggles: several kinds together, "הכל" shows everything again', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await expect(page.getByTestId('filter-vitamin_d')).toHaveText('תרופות ותוספים');
  await expect(page.getByTestId('filter-all')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('filter-diaper').click();
  await page.getByTestId('filter-feed').click();
  await expect(page.getByTestId('history-row')).toHaveCount(2);
  await expect(page.getByTestId('filter-all')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('filter-diaper')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('filter-diaper').click(); // off again
  await expect(page.getByTestId('history-row')).toHaveCount(1);
  await expect(page.getByTestId('history-row')).toContainText('הנקה שמאל');
  await page.getByTestId('filter-vitamin_d').click();
  await expect(page.getByTestId('history-row')).toHaveCount(2);
  await page.getByTestId('filter-all').click();
  await expect(page.getByTestId('history-row')).toHaveCount(3);
  for (const id of ['feed', 'vitamin_d']) await expect(page.getByTestId(`filter-${id}`)).toHaveAttribute('aria-pressed', 'false');
});

// (owner, F24) no sideways scroll: one row when the chips fit; else "הכל" alone on the first row and the kinds below it
for (const width of [393, 360, 700]) {
  test(`the chips at ${width} wide: one row, or "הכל" on a row of its own`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 852 });
    await api(request, { action: 'settings', set: { tummy: { on: true, goal: 0 } } });
    await install(page);
    await openHistory(page);
    await expect(page.getByTestId('filter-activity')).toHaveText('פעילות'); // (owner, 6 Dec) was "זמן בטן"
    const box = async (id: string) => (await page.getByTestId(`filter-${id}`).boundingBox())!;
    const all = await box('all');
    const others = await Promise.all(['feed', 'diaper', 'sleep', 'vitamin_d', 'activity'].map(box));
    const rows = new Set([all, ...others].map((b) => Math.round(b.y)));
    const bar = (await page.locator('.chips.small').boundingBox())!;
    for (const b of [all, ...others]) expect(b.x + b.width).toBeLessThanOrEqual(bar.x + bar.width + 0.5);
    if (rows.size === 1) {
      await expect(page.getByTestId('filter-break')).toHaveCount(0);
    } else {
      await expect(page.getByTestId('filter-break')).toHaveCount(1);
      for (const b of others) expect(b.y, 'the kinds start below "הכל"').toBeGreaterThan(all.y + all.height - 1);
      expect(Math.abs(others[0]!.y - all.y - all.height), 'right below it').toBeLessThan(12);
    }
    if (width === 700) expect(rows.size).toBe(1);
    if (width === 360) expect(rows.size).toBeGreaterThan(1);
  });
}

// (owner, F24) the day arrows pointed inward: an RTL line mirrors ‹ and ›. The earlier day is on the right and points right.
test('the day arrows point outward', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await openHistory(page);
  await page.getByTestId('hview-day').click();
  const prev = page.getByTestId('day-prev');
  const next = page.getByTestId('day-next');
  expect((await prev.boundingBox())!.x).toBeGreaterThan((await next.boundingBox())!.x);
  // where the ink sits: a mark pointing right has its middle row further right than its top and bottom
  const pointsRight = async (b: typeof prev) => {
    const png = (await b.screenshot()).toString('base64');
    return page.evaluate(async (src) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const { data } = g.getImageData(0, 0, c.width, c.height);
      const ink: { x: number; y: number }[] = [];
      for (let y = 4; y < c.height - 4; y++)
        for (let x = 4; x < c.width - 4; x++) {
          const i = (y * c.width + x) * 4;
          if (data[i]! + data[i + 1]! + data[i + 2]! < 300) ink.push({ x, y });
        }
      const ys = ink.map((p) => p.y);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      const mid = (top + bottom) / 2;
      const avg = (ps: { x: number }[]) => ps.reduce((s, p) => s + p.x, 0) / ps.length;
      const middle = avg(ink.filter((p) => Math.abs(p.y - mid) <= 1));
      const ends = avg(ink.filter((p) => p.y <= top + 1 || p.y >= bottom - 1));
      return middle > ends;
    }, png);
  };
  expect(await pointsRight(prev), '"היום הקודם" (on the right) points right').toBe(true);
  await prev.click(); // the next day is enabled only on an earlier day
  expect(await pointsRight(next), '"היום הבא" (on the left) points left').toBe(false);
});

// (owner, F24) by day: each day's entries one white card, the icon in its family's colour, a longer pill for two emoji
test('each day is one card; icons in their colour; two emoji make a longer pill and the rows stay aligned', async ({ page, request }) => {
  await install(page);
  await seedToday(request);
  await seed(request, [
    { id: 'h-both', type: 'diaper', detail: 'both', start: `${today} 00:04` },
    { id: 'h-y2', type: 'sleep', start: `${addDaysLocal(today, -1)} 13:00`, end: `${addDaysLocal(today, -1)} 14:00` },
  ]);
  await openHistory(page);
  await page.getByTestId('hview-last24').click();
  const rows = page.getByTestId('history-row');
  await expect(rows).toHaveCount(5); // the last 24 hours (from yesterday 12:00): today's four and yesterday's sleep
  await expect(page.getByTestId('history-day')).toHaveCount(2);
  const edges = await page.locator('[data-testid="history-list"] > li:not(.hday)').evaluateAll((ls) => ls.map((l) => l.className));
  expect(edges).toEqual(['gfirst', '', '', 'glast', 'gfirst glast']);
  expect(await rows.nth(0).getAttribute('class')).toContain('t-both');
  expect(await rows.nth(1).getAttribute('class')).toContain('t-meds');
  expect(await rows.nth(3).getAttribute('class')).toContain('t-feed');
  expect(await rows.nth(4).getAttribute('class')).toContain('t-sleep');
  const card = await page.locator('li.gfirst').first().evaluate((l) => ({ bg: getComputedStyle(l).backgroundColor, r: getComputedStyle(l).borderTopLeftRadius }));
  expect(card).toEqual({ bg: 'rgb(255, 255, 255)', r: '20px' });
  const pill = (i: number) => rows.nth(i).locator('.hi').boundingBox();
  const two = (await pill(0))!;
  const one = (await pill(2))!;
  expect(two.width).toBeGreaterThan(one.width + 8);
  expect(Math.abs(two.height - one.height)).toBeLessThan(1);
  expect(await rows.nth(2).locator('.hi').evaluate((h) => getComputedStyle(h).backgroundColor)).toBe('rgb(230, 241, 253)'); // pee's light blue
  const labels = await page.locator('.hrow .hl').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().right)));
  expect(new Set(labels).size, 'every label starts at the same place').toBe(1);
  const centres = await page.locator('.hrow .hi').evaluateAll((hs) => hs.map((h) => Math.round((h.getBoundingClientRect().left + h.getBoundingClientRect().right) / 2)));
  expect(new Set(centres).size).toBe(1);
});
