import { type APIRequestContext, type Page, expect, test } from '@playwright/test';
import { addDays } from '../src/shared/tz';
import type { BabyEvent } from '../src/shared/types';
import { api, forgetBabyName, install, resetServer, seed } from './helpers';

// (owner, F12 card B, 21 Dec 2026) "מתי צפויה עייפות?": a range from the last wake-up and the family's own awake times; it
// shows by itself together with the awake time question (3 months, enough stable data), and says why when there is no estimate.
const at = (d: string, min: number) => `${d} ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Seven days that drift by 5 minutes a day: awake 80 to 110 after the night, 105 to 135 in the morning, 120 to 150 at midday. */
function week(): Partial<BabyEvent>[] {
  const out: Partial<BabyEvent>[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays('2026-11-08', i);
    const j = i * 5;
    const n1 = 390 + 80 + j;
    const n2 = n1 + 60 + 105 + j;
    const n3 = n2 + 60 + 120 + j;
    for (const [start, end] of [[`${addDays(d, -1)} 20:30`, `${d} 06:30`], [at(d, n1), at(d, n1 + 60)], [at(d, n2), at(d, n2 + 60)], [at(d, n3), at(d, n3 + 45)]]) out.push({ type: 'sleep', start, end });
  }
  out.push({ type: 'sleep', start: '2026-11-14 20:30', end: '2026-11-15 06:30' });
  return out;
}

async function open(page: Page, request: APIRequestContext, utc: string, today: Partial<BabyEvent>[] = [], birth = '2026-08-01') {
  await seed(request, [...week(), ...today]);
  await api(request, { action: 'settings', set: { babyBirth: birth, babySex: 'girl' } });
  await page.clock.setFixedTime(new Date(`2026-11-15T${utc}:00Z`)); // Israel is two hours ahead
  await install(page);
  await forgetBabyName(page, request);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-insights').click();
}

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

test('when tired: after a nap, a range from the wake-up in the usual of that part of the day, with its explanation', async ({ page, request }) => {
  await open(page, request, '09:00', [{ type: 'sleep', start: '2026-11-15 09:00', end: '2026-11-15 10:30' }]);
  const card = page.getByTestId('q-tired');
  await expect(card).toContainText('מתי צפויה עייפות?');
  await expect(card.locator('.qa')).toHaveText('בין 12:25 ל-12:40');
  await expect(card.locator('.qs')).toHaveText('התינוקת ערה מאז 10:30 · בבוקר (07:00 עד 11:00) זמן הערות הוא בדרך כלל בין 1:55 ל-2:10 שעות');
  await expect(card.locator('.qbasis')).toHaveText('הערכה לפי הקצב שלכם בלבד, לא המלצה');
  await page.getByTestId('q-tired-about').click();
  await expect(page.getByTestId('q-how-sheet')).toContainText('התינוקת צפויה להתעייף');
  await expect(page.getByTestId('q-source')).toHaveCount(2);
});

test('when tired: once the range is over the card says so', async ({ page, request }) => {
  await open(page, request, '06:30');
  await expect(page.getByTestId('q-tired').locator('.qa')).toHaveText('בין 08:00 ל-08:15');
  await expect(page.getByTestId('q-tired')).toContainText('הטווח הזה כבר עבר');
});

test('when tired: asleep now, no estimate and the reason', async ({ page, request }) => {
  await open(page, request, '07:30', [{ type: 'sleep', start: '2026-11-15 09:00', end: '' }]);
  await expect(page.getByTestId('q-tired').locator('.qa')).toHaveText('אין הערכה כרגע');
  await expect(page.getByTestId('q-tired').locator('.qs')).toHaveText('התינוקת ישנה עכשיו. ההערכה תופיע אחרי ההתעוררות.');
});

test('when tired: before 3 months it is not shown; the picker says from when', async ({ page, request }) => {
  await open(page, request, '07:30', [], '2026-08-20');
  await expect(page.getByTestId('q-window')).toBeVisible();
  await expect(page.getByTestId('q-tired')).toHaveCount(0);
  await page.getByTestId('q-pick').click();
  await expect(page.getByTestId('pick-tired')).toContainText('תופיע לבד מגיל 3 חודשים');
});
