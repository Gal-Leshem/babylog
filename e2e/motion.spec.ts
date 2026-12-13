import { expect, test, type Page } from '@playwright/test';
import { api, install, nowLocal, pinPageDay, resetServer, seed, serverEvents, openSettings } from './helpers';

// F26 light motion (owner, 6 Dec): the press, the toast, a new row in the recent list, the tummy dot that fills and the
// windows that rise from below; no tab fade; night the same as day; off with this phone's switch or the phone's Reduce Motion.

test.use({ reducedMotion: 'no-preference' }); // the suite runs with Reduce Motion (playwright.config.ts)

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const anim = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => getComputedStyle(e).animationName);

/** Taps a big button and reads its circle's animation in the next frame (the `flash` that carries it lasts 350 ms). */
const tapAndReadPop = async (page: Page, testId: string) => {
  await expect(page.getByTestId(testId)).toBeEnabled(); // after a tap the others rest for a moment (LOCK_OTHERS_MS)
  return page.evaluate(
    (id) =>
      new Promise<string>((done) => {
        const b = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)!;
        b.click();
        const read = () => (b.classList.contains('flash') ? done(getComputedStyle(b.querySelector('.ico')!).animationName) : requestAnimationFrame(read));
        requestAnimationFrame(read);
      }),
    testId,
  );
};

/** Records every row or dot that ever gets its motion class from now on (a class can be gone by the time an expect looks). */
const watchMoves = (page: Page, selector = '.rrow.in, .tdots i.pop') =>
  page.evaluate((sel) => {
    const w = window as unknown as { __moved: string[] };
    w.__moved = [];
    const look = () => document.querySelectorAll(sel).forEach((e) => w.__moved.push(e.textContent ?? ''));
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }, selector);
const moved = (page: Page) => page.evaluate(() => (window as unknown as { __moved: string[] }).__moved);

async function motionSwitch(page: Page, v: 'on' | 'off') {
  await openSettings(page, 'behaviour');
  await page.getByTestId(`motion-${v}`).click();
  await page.getByTestId('tab-home').click();
}

test('a tap: the circle pops back, the toast rises, the new row eases in; no fade between tabs', async ({ page }) => {
  await install(page);
  await page.getByTestId('btn-poop').click();
  await expect(page.getByTestId('toast')).toBeVisible();
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
  // the row's motion is read the moment it gets its class: the class lasts ROW_IN_MS (1 s), and on a slow CI runner the
  // expects below took longer, so a later read found the class gone ("none", 13 Dec)
  await page.evaluate(() => {
    const w = window as unknown as { __rowIn: string[] };
    w.__rowIn = [];
    const look = () =>
      document.querySelectorAll('.rrow.in').forEach((e) => w.__rowIn.push(`${e.textContent}=${getComputedStyle(e).animationName}`));
    new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  expect(await tapAndReadPop(page, 'btn-wet')).toBe('m-pop');
  expect(await anim(page, '[data-testid="toast"]')).toBe('m-rise');
  await expect(page.getByTestId('recent-row')).toHaveCount(2);
  // only the row that just came in eases in; the one before it does not move again
  const rowIn = await page.evaluate(() => (window as unknown as { __rowIn: string[] }).__rowIn);
  expect(rowIn.some((r) => r.includes('פיפי') && r.endsWith('=m-row-in'))).toBe(true);
  await expect(page.getByTestId('recent-row').nth(0)).toContainText('פיפי');
  await expect(page.getByTestId('recent-row').nth(1)).not.toHaveClass(/\bin\b/);
  // (owner) no tab fade
  await page.getByTestId('tab-history').click();
  expect(await anim(page, 'main.main')).toBe('none');
  // nothing moves when Home shows again
  await page.getByTestId('tab-home').click();
  await expect(page.locator('.rrow.in')).toHaveCount(0);
});

test('the toast fades away in its place: its box does not move while it still guards a late tap', async ({ page }) => {
  await install(page);
  await page.getByTestId('btn-wet').click();
  const toast = page.getByTestId('toast');
  await expect(toast).toBeVisible();
  await page.waitForTimeout(400); // the rise (220 ms) is over
  const before = await toast.boundingBox();
  await expect(toast).toHaveAttribute('data-gone', '1', { timeout: 15_000 });
  expect(await toast.evaluate((e) => getComputedStyle(e).transitionProperty)).toContain('opacity');
  expect(await toast.boundingBox()).toEqual(before);
});

test('tummy time: the dot that just filled pops; none pops when Home first shows', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 4 } } });
  const day = await pinPageDay(page); // (failed just after midnight: "30 minutes ago" was yesterday)
  await seed(request, [{ id: 'tt-1', type: 'activity', detail: 'tummy:5', start: `${day} 11:30` }]);
  await install(page);
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '1'); // (it came with the first sync: that one may pop)
  await page.reload(); // the app opened again: shown from the phone's own copy
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '1');
  await expect(page.locator('.tdots i.pop')).toHaveCount(0);
  await page.getByTestId('open-tummy').click();
  await page.getByTestId('tummy-3').click();
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '2');
  await expect(page.locator('.tdots i')).toHaveCount(2);
  await expect(page.locator('.tdots i').nth(1)).toHaveClass(/\bpop\b/);
  await expect(page.locator('.tdots i').nth(0)).not.toHaveClass(/\bpop\b/);
  expect(await anim(page, '.tdots i.pop')).toBe('m-dot');
});

test('(owner) the windows rise from below like the toast and their backdrop fades in', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 4 } } });
  await install(page);
  await page.getByTestId('open-tummy').click();
  expect(await anim(page, '[data-testid="tummy-window"]')).toBe('m-fade');
  expect(await anim(page, '[data-testid="tummy-window"] > .sheet')).toBe('m-sheet');
  await page.getByTestId('tummy-close').click();
  await page.getByTestId('add-late').click();
  expect(await anim(page, '[data-testid="event-form"] > .sheet')).toBe('m-sheet');
});

test('(owner) night moves the same as day', async ({ page }) => {
  await install(page);
  await openSettings(page, 'behaviour');
  await page.getByTestId('night-always').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await page.getByTestId('tab-home').click();
  expect(await tapAndReadPop(page, 'btn-wet')).toBe('m-pop');
  expect(await anim(page, '[data-testid="toast"]')).toBe('m-rise');
});

test("(owner) this phone's switch turns every motion off and is kept; the phone's Reduce Motion turns it off too", async ({ page }) => {
  await install(page);
  await motionSwitch(page, 'off');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  expect(await tapAndReadPop(page, 'btn-wet')).toBe('none');
  expect(await anim(page, '[data-testid="toast"]')).toBe('none');
  expect(await anim(page, '[data-testid="recent-row"]')).toBe('none');
  await page.getByTestId('add-late').click();
  expect(await anim(page, '[data-testid="event-form"] > .sheet')).toBe('none');
  // (#19) the sync pill appears and goes without moving
  const pill = () => page.getByTestId('banner-sync').evaluate((e) => getComputedStyle(e).transitionDuration);
  expect((await pill()).split(',').every((d) => parseFloat(d) === 0), 'no transition').toBe(true);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await openSettings(page, 'behaviour');
  await expect(page.getByTestId('motion-off')).toHaveClass(/\bon\b/);
  await page.getByTestId('motion-on').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-motion', 'off');
  await page.getByTestId('tab-home').click();
  expect(await tapAndReadPop(page, 'btn-poop')).toBe('m-pop');
  expect((await pill()).split(',').some((d) => parseFloat(d) > 0), 'the pill moves with the motion on').toBe(true);
  // the phone asks for less motion
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await tapAndReadPop(page, 'btn-both')).toBe('none');
  expect(await anim(page, '[data-testid="toast"]')).toBe('none');
  expect((await pill()).split(',').every((d) => parseFloat(d) === 0), 'no transition with Reduce Motion').toBe(true);
});

// (reviewer) what is not new must not move
test('a log beyond the goal pops no dot: no dot filled', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 2 } } });
  const day = await pinPageDay(page); // (failed just after midnight: "an hour ago" was yesterday)
  await seed(request, [
    { id: 'tt-1', type: 'activity', detail: 'tummy:5', start: `${day} 11:00` },
    { id: 'tt-2', type: 'activity', detail: 'tummy:5', start: `${day} 11:30` },
  ]);
  await install(page);
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '2');
  await page.reload();
  await expect(page.getByTestId('tummy-dots')).toHaveAttribute('data-done', '2');
  await watchMoves(page, '.tdots i.pop'); // (the new row of the log eases in, as it should)
  await page.getByTestId('open-tummy').click();
  await page.getByTestId('tummy-3').click();
  await expect(page.locator('.tdots .more')).toHaveText('+1');
  expect(await moved(page)).toEqual([]);
});

test('the first list on a new phone does not ease in; a delete that brings up an older row does not move it', async ({ page, request }) => {
  await seed(request, Array.from({ length: 11 }, (_, i) => ({ id: `r-${i}`, type: 'diaper', detail: 'wet', start: nowLocal(-20 - i * 10) })));
  await page.addInitScript(() => {
    const w = window as unknown as { __first: number };
    w.__first = 0;
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => (w.__first += document.querySelectorAll('.rrow.in').length)).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }),
    );
  });
  await install(page);
  await expect(page.getByTestId('recent-row')).toHaveCount(10);
  expect(await page.evaluate(() => (window as unknown as { __first: number }).__first)).toBe(0);
  await watchMoves(page);
  await page.getByTestId('recent-row').first().click();
  await page.getByTestId('delete').click();
  await expect(page.getByTestId('toast-text')).toContainText('נמחק');
  await expect(page.getByTestId('recent-row')).toHaveCount(10); // the 11th came up from below
  await expect(page.getByTestId('recent-row').last()).toContainText('פיפי');
  expect(await moved(page)).toEqual([]);
  // a new one still does
  await expect(page.getByTestId('btn-poop')).toBeEnabled();
  await page.getByTestId('btn-poop').click();
  await expect(page.locator('.rrow.in')).toHaveCount(1);
});

test('a double tap with the motion on still logs once', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('btn-wet').dblclick();
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
  await page.waitForTimeout(1_000); // nothing more arrives (checks that something does NOT happen)
  await expect(page.getByTestId('recent-row')).toHaveCount(1);
  await expect.poll(async () => (await serverEvents(request)).length).toBe(1);
});
