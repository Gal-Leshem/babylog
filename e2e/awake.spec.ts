import { type APIRequestContext, type Page, expect, test } from '@playwright/test';
import type { BabyEvent } from '../src/shared/types';
import { addDays } from '../src/shared/tz';
import { api, forgetBabyName, install, resetServer, seed } from './helpers';

// (owner, F12, 4 Dec 2026) "כמה זמן ערות בין שינה לשינה?": from 3 months only, from the family's own sleeps since then, shown
// by itself only once the numbers are stable; its explanation says why 3 months and links the sources.
const NOW = new Date('2026-11-15T08:00:00Z'); // 10:00 in Israel; the window is Nov 8 .. 14

/** Each day: the night until 06:30, naps 08:00-09:30, 11:30-13:00, 15:15-16:00, the night from 20:00 (awake 90 / 120 / 135 / 240). */
function week(): Partial<BabyEvent>[] {
  const out: Partial<BabyEvent>[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays('2026-11-08', i);
    out.push(
      { type: 'sleep', start: `${addDays(d, -1)} 20:00`, end: `${d} 06:30` },
      { type: 'sleep', start: `${d} 08:00`, end: `${d} 09:30` },
      { type: 'sleep', start: `${d} 11:30`, end: `${d} 13:00` },
      { type: 'sleep', start: `${d} 15:15`, end: `${d} 16:00` },
    );
  }
  out.push({ type: 'sleep', start: '2026-11-14 20:00', end: '2026-11-15 06:30' });
  return out;
}

async function open(page: Page, request?: APIRequestContext) {
  await page.clock.setFixedTime(NOW);
  await install(page);
  if (request) await forgetBabyName(page, request); // no name saved: "התינוקת" (with a name, feedback #14)
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-insights').click();
}

test.beforeEach(async ({ request }) => {
  await resetServer(request);
  await seed(request, week());
});

test('awake time: past 3 months with a stable week it shows by itself: the usual, the first of the morning, each part', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { babyBirth: '2026-08-01', babySex: 'girl' } });
  await open(page, request);
  const card = page.getByTestId('q-awake');
  await expect(card).toContainText('כמה זמן ערות בין שינה לשינה?');
  await expect(card.locator('.qa')).toHaveText('כ-2:10 שעות בדרך כלל, ביום');
  await expect(card).toContainText('רוב הפעמים: בין 1:55 ל-2:40 שעות');
  await expect(page.getByTestId('q-awake-first')).toContainText('אחרי שנת הלילה');
  await expect(page.getByTestId('q-awake-first')).toContainText('כ-1:30 שעות');
  await expect(page.getByTestId('q-awake-0')).toContainText('07:00 עד 11:00');
  await expect(page.getByTestId('q-awake-0')).toContainText('כ-2:00 שעות');
  await expect(page.getByTestId('q-awake-1')).toContainText('כ-2:15 שעות');
  await expect(page.getByTestId('q-awake-2')).toContainText('כ-4:00 שעות');
  await expect(card.locator('.qbasis')).toHaveText('לפי 28 זמני ערות ב-7 ימים · תיאור של הימים שלכם, לא לוח זמנים');
  // (owner) the explanation says it is shown only from 3 months, why, and links the sources
  await page.getByTestId('q-awake-about').click();
  const sheet = page.getByTestId('q-how-sheet');
  expect(await page.getByTestId('q-about-part').locator('h3').allTextContents()).toEqual(['מה זה', 'למה רק מגיל 3 חודשים', 'למה כדאי לדעת', 'אם משהו מדאיג']);
  await expect(sheet).toContainText('כמה זמן התינוקת ערה בדרך כלל');
  await expect(sheet).toContainText('עד גיל 3 חודשים לתינוקות עדיין אין שעון ביולוגי');
  await expect(sheet).toContainText('אף גוף רשמי לא מפרסם זמני ערות לפי גיל');
  const links = page.getByTestId('q-source');
  await expect(links).toHaveCount(2);
  expect(await links.evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))).toEqual([
    'https://me.health.gov.il/parenting/raising-children/early-childhood-care/sleep/sleeping-habits/',
    'https://caringforkids.cps.ca/handouts/healthy-living/healthy_sleep_for_your_baby_and_child',
  ]);
  await expect(links.nth(1)).toContainText('בתרגום שלנו');
  // (owner, F21b) the day a person last read the pages, as in the tummy time window
  await expect(page.getByTestId('q-sources-checked')).toHaveText(/^המקורות נבדקו: \d{1,2}\.\d{1,2}\.\d{4}\.$/);
  await expect(page.getByTestId('q-how-disclaimer')).toContainText('לא ייעוץ רפואי');
});

test('awake time: before 3 months it never shows by itself; turned on by hand it says from when, with no count', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { babyBirth: '2026-08-20' } });
  await open(page);
  await expect(page.getByTestId('q-awake')).toHaveCount(0);
  await page.getByTestId('q-pick').click();
  await expect(page.getByTestId('pick-awake-switch')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('pick-awake')).toContainText('תופיע לבד מגיל 3 חודשים');
  await page.getByTestId('pick-awake-switch').click();
  await page.getByTestId('pick-back').click();
  await expect(page.getByTestId('q-awake-wait-why')).toHaveText('השאלה מוצגת רק מגיל 3 חודשים, ונספרות בה רק שינות מאותו יום. 3 חודשים: ב-20.11.2026.');
  await expect(page.getByTestId('q-awake-wait').locator('.ring')).toHaveCount(0);
});

test('awake time: without a date of birth, turned on by hand, it asks for the date of birth', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('q-awake')).toHaveCount(0);
  await page.getByTestId('q-pick').click();
  await page.getByTestId('pick-awake-switch').click();
  await page.getByTestId('pick-back').click();
  await expect(page.getByTestId('q-awake-wait-why')).toContainText('צריכה את תאריך הלידה');
});

test('awake time: the card fits a narrow phone (360 wide) with nothing sticking out', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { babyBirth: '2026-08-01' } });
  await page.setViewportSize({ width: 360, height: 560 });
  await open(page);
  const card = page.getByTestId('q-awake');
  await card.scrollIntoViewIfNeeded();
  await expect(page.getByTestId('q-awake-parts').locator('> div')).toHaveCount(4);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBe(0);
  const parts = await page.getByTestId('q-awake-parts').locator('> div').evaluateAll((ds) => ds.map((d) => d.scrollWidth - d.clientWidth));
  expect(parts.every((x) => x <= 0)).toBe(true);
});
