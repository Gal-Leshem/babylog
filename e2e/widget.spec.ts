import { expect, test } from '@playwright/test';
import { addDays, formatLocal, localDate, parseLocal } from '../src/shared/tz';
import type { BabyEvent } from '../src/shared/types';
import { MOCK, control, install, resetServer, seed } from './helpers';

// (F33, owner 21 Dec 2026) "בווידג׳ט" in "בחירת שאלות": up to 2 insights in the owner's iPhone widget, shared by both parents,
// and their short lines written to the sheet's "Widget" tab from a parent's phone of the owner's server.
const MIN = 60_000;
const at = (t: number) => formatLocal(t);

/**
 * a regular week of feeds (left + right), some poops and a night stretch every night, up to now: the server checks a line's
 * "until" against its own clock, so the page keeps the real time (seeded relative to today, never fixed dates)
 */
function week(): Partial<BabyEvent>[] {
  const out: Partial<BabyEvent>[] = [];
  const end = Date.now() - 20 * MIN;
  let t = end - 9 * 24 * 60 * MIN;
  let i = 0;
  while (t < end) {
    out.push({ type: 'feed', detail: 'left', start: at(t) }, { type: 'feed', detail: 'right', start: at(t + 10 * MIN) });
    if (i % 3 === 0) out.push({ type: 'diaper', detail: 'poop', start: at(t + 20 * MIN) });
    const h = Number(at(t).slice(11, 13));
    t += (h >= 19 || h < 7 ? 195 : 150) * MIN;
    i++;
  }
  // nights that ended before yesterday's evening, so a run just after midnight has no night still open (review)
  for (let d = 2; d <= 9; d++) {
    const a = parseLocal(`${addDays(localDate(Date.now()), -d)} 22:00`);
    out.push({ type: 'sleep', start: at(a), end: at(a + 220 * MIN) });
  }
  return out;
}

const widgetTab = async (request: import('@playwright/test').APIRequestContext) =>
  (await (await request.get(`${MOCK}/__widget`)).json()) as { lines: { id: string; q: string; v: string; until?: number }[]; at: string } | null;

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

async function openPicker(page: import('@playwright/test').Page) {
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-insights').click();
  await page.getByTestId('q-pick').click();
}

test('the owner marks up to 2 insights; a third asks to unmark one first; the lines reach the Widget tab', async ({ page, request }) => {
  await control(request, 'sheet=1');
  await seed(request, week());
  await install(page);
  await openPicker(page);
  await expect(page.getByTestId('pick-widget-note')).toContainText('עד 2 תובנות');
  await expect(page.getByTestId('pick-nextFeed-widget')).toHaveText('+ בווידג׳ט');
  await page.getByTestId('pick-nextFeed-widget').click();
  await page.getByTestId('pick-night-widget').click();
  await expect(page.getByTestId('pick-nextFeed-widget')).toHaveText('✓ בווידג׳ט');
  await expect(page.getByTestId('pick-nextFeed-widget')).toHaveAttribute('aria-pressed', 'true');
  // a third: refused with a toast, nothing changes
  await page.getByTestId('pick-gaps-widget').click();
  await expect(page.getByTestId('toast')).toHaveText(/^בווידג׳ט יש מקום לעד 2 תובנות\. כדי להוסיף את התובנה לווידג׳ט יש להסיר את הסימון מאחת התובנות המסומנות/);
  await expect(page.getByTestId('pick-gaps-widget')).toHaveAttribute('aria-pressed', 'false');
  // the marks are a shared setting on the server, in the order marked
  await expect.poll(async () => (await (await request.post(MOCK, { data: { key: 'test-key', action: 'settings' } })).json()).settings.widgetQs).toEqual(['nextFeed', 'night']);
  // and the phone writes their lines
  await expect.poll(async () => (await widgetTab(request))?.lines.map((l) => l.id), { timeout: 15_000 }).toEqual(['nextFeed', 'night']);
  const tab = (await widgetTab(request))!;
  expect(tab.lines[0]).toMatchObject({ q: 'ההנקה הבאה צפויה' });
  expect(tab.lines[0]!.v).toMatch(/^בסביבות \d\d:\d\d$/);
  expect(tab.lines[1]).toMatchObject({ q: 'הרצף הארוך בלילה' });
  // unmarking one writes the tab again with the other alone
  await page.getByTestId('pick-nextFeed-widget').click();
  await expect(page.getByTestId('pick-nextFeed-widget')).toHaveText('+ בווידג׳ט');
  await expect.poll(async () => (await widgetTab(request))?.lines.map((l) => l.id), { timeout: 15_000 }).toEqual(['night']);
});

test('no sheet link (a family`s server or a caregiver): no mark and nothing written', async ({ page, request }) => {
  await seed(request, week());
  await install(page);
  await openPicker(page);
  await expect(page.getByTestId('pick-gaps')).toBeVisible();
  await expect(page.getByTestId('pick-gaps-widget')).toHaveCount(0);
  await expect(page.getByTestId('pick-widget-note')).toHaveCount(0);
  await page.waitForTimeout(6_000); // longer than the settle time: checks that nothing is written
  expect(await widgetTab(request)).toBeNull();
});
