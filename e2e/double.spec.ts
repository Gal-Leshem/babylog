import { expect, test } from '@playwright/test';
import { api, control, install, nowLocal, resetServer, seed, serverEvents } from './helpers';

// (owner, F1, 4 Dec 2026) Both parents logged the same thing: when the other parent logged exactly the same kind up to 5 minutes
// before, the toast says so ("כבר נרשם ע״י ... לפני 2 דק׳") and offers "מחיקת הרישום שלי"; theirs stays. No blocking dialog.
// This phone is "Parent One"; the other parent is "Parent Two".
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const wets = async (request: Parameters<typeof serverEvents>[0]) => (await serverEvents(request)).filter((e) => e.type === 'diaper' && e.detail === 'wet');

test('the other parent logged פיפי 2 minutes ago: the toast says so; "מחיקת הרישום שלי" deletes this one and theirs stays', async ({ page, request }) => {
  await seed(request, [{ id: 'theirs', type: 'diaper', detail: 'wet', start: nowLocal(-2), user: 'Parent Two' }]);
  await install(page);
  await page.getByTestId('btn-wet').click();
  await expect(page.getByTestId('toast-double-text')).toContainText('כבר נרשם ע״י');
  await expect(page.getByTestId('toast-double-text')).toContainText('Parent Two');
  await expect(page.getByTestId('toast-double-text')).toContainText(/לפני (2|3) דק׳/);
  await expect(page.getByTestId('toast')).toHaveClass(/warn/);
  await expect(page.getByTestId('toast-earlier')).toHaveCount(0); // "היה לפני" makes room for it
  await expect.poll(async () => (await wets(request)).length).toBe(2);

  await page.getByTestId('toast-double-delete').click();
  await expect(page.getByTestId('toast-text')).toHaveText('נמחק · נשאר הרישום של ⁨Parent Two⁩');
  await expect(page.getByTestId('toast-double')).toHaveCount(0);
  await expect.poll(async () => (await wets(request)).map((e) => e.id)).toEqual(['theirs']);
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
});

test('no warning: another kind, this parent\'s own entry, or more than 5 minutes ago', async ({ page, request }) => {
  await seed(request, [
    { type: 'diaper', detail: 'poop', start: nowLocal(-1), user: 'Parent Two' },
    { type: 'diaper', detail: 'both', start: nowLocal(-1), user: 'Parent Two' },
    { type: 'feed', detail: 'right', start: nowLocal(-2), user: 'Parent Two' },
    { type: 'diaper', detail: 'wet', start: nowLocal(-7), user: 'Parent Two' },
    { type: 'feed', detail: 'left', start: nowLocal(-2), user: 'Parent One' },
  ]);
  await install(page);
  await page.getByTestId('btn-wet').click();
  await expect(page.getByTestId('toast-earlier')).toBeVisible();
  await expect(page.getByTestId('toast-double')).toHaveCount(0);
  await page.getByTestId('btn-feed_left').click();
  await expect(page.getByTestId('toast-text')).toContainText('הנקה שמאל');
  await expect(page.getByTestId('toast-earlier')).toBeVisible();
  // the sync answer of the tap came and went: still no warning
  await expect.poll(async () => (await serverEvents(request)).filter((e) => e.user === 'Parent One').length).toBe(3);
  await expect(page.getByTestId('toast-double')).toHaveCount(0);
});

test('both tapped at about the same time: the other entry arrives with the tap\'s own sync answer and the toast is updated', async ({ page, request }) => {
  await install(page);
  // (CI, 5 Dec) seeding before the tap raced the phone's own checks just after install, which could bring the entry before
  // the tap: now the tap comes first, its sync is held at the server, and the other phone logs its entry meanwhile
  await control(request, 'opsDelay=1500');
  await page.getByTestId('btn-feed_left').click();
  await expect(page.getByTestId('toast-text')).toContainText('הנקה שמאל');
  await expect(page.getByTestId('toast-double')).toHaveCount(0); // not on this phone at the tap
  // (a minute before: in the same minute the later id is the one warned, and that may be theirs)
  await seed(request, [{ type: 'feed', detail: 'left', start: nowLocal(-1), user: 'Parent Two' }]);
  await expect(page.getByTestId('toast-double-text')).toContainText('Parent Two');
  await expect(page.getByTestId('toast-earlier')).toHaveCount(0);
});

test('a bottle of the same kind: the warning takes the place of the amount and "היה לפני"', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { feeding: { breast: true, expressed: false, formula: true, expressedMl: 60, formulaMl: 90 } } });
  await seed(request, [{ type: 'bottle', detail: 'formula:90', start: nowLocal(-3), user: 'Parent Two' }]);
  await install(page);
  await page.getByTestId('btn-bottle').click();
  await expect(page.getByTestId('toast-double-text')).toContainText('Parent Two');
  await expect(page.getByTestId('toast-amount')).toHaveCount(0);
  await expect(page.getByTestId('toast-earlier')).toHaveCount(0);
});
