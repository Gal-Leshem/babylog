import { expect, test } from '@playwright/test';
import { addDaysLocal, allServerRows, api, install, pickDate, pinPageDay, pinnedDay, resetServer, seed, todayLocal, pickKind, nowLocal, serverEvents } from './helpers';
import { parseLocal } from '../src/shared/tz';

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

test('add after the fact: "an hour ago" chip records the earlier time', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'both');
  await page.getByTestId('back-60').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('toast-text')).toContainText('נוסף: פיפי + קקי');
  await expect.poll(async () => (await allServerRows(request)).length).toBe(1);
  const e = (await allServerRows(request))[0]!;
  expect([e.type, e.detail]).toEqual(['diaper', 'both']);
  const gapMin = (parseLocal(e.created) - parseLocal(e.start)) / 60_000;
  expect(gapMin).toBeGreaterThanOrEqual(59);
  expect(gapMin).toBeLessThanOrEqual(61);
});

test('the quick buttons offer "10 minutes ago" and no "now" button', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('add-late').click();
  await expect(page.getByTestId('back-10')).toHaveText('לפני 10 דק׳');
  await expect(page.getByTestId('back-0')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'עכשיו', exact: true })).toHaveCount(0);
  await pickKind(page, 'wet');
  await page.getByTestId('back-10').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await allServerRows(request)).length).toBe(1);
  const e = (await allServerRows(request))[0]!;
  const gapMin = (parseLocal(e.created) - parseLocal(e.start)) / 60_000;
  expect(gapMin).toBeGreaterThanOrEqual(9);
  expect(gapMin).toBeLessThanOrEqual(11);
});

test('add a finished sleep with start and end', async ({ page, request }) => {
  await install(page);
  const yesterday = addDaysLocal(todayLocal(), -1);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'sleep');
  await pickDate(page, 'start-date', yesterday);
  await page.getByTestId('start-time').fill('22:00');
  await page.getByTestId('moment-end').click();
  await page.getByTestId('still-asleep').uncheck();
  await pickDate(page, 'end-date', yesterday);
  await page.getByTestId('end-time').fill('23:30');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('event-form')).toBeHidden();
  await expect.poll(async () => (await allServerRows(request)).map((e) => [e.type, e.start, e.end])).toEqual([['sleep', `${yesterday} 22:00`, `${yesterday} 23:30`]]);
});

test('refuses a sleep that ends before it starts and keeps the form open', async ({ page, request }) => {
  await install(page);
  const yesterday = addDaysLocal(todayLocal(), -1);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'sleep');
  await pickDate(page, 'start-date', yesterday);
  await page.getByTestId('start-time').fill('22:00');
  await page.getByTestId('moment-end').click();
  await page.getByTestId('still-asleep').uncheck();
  await pickDate(page, 'end-date', yesterday);
  await page.getByTestId('end-time').fill('21:00');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('form-error')).toContainText('שעת ההתעוררות לפני שעת ההירדמות');
  await expect(page.getByTestId('event-form')).toBeVisible();
  expect(await allServerRows(request)).toHaveLength(0);
});

test('refuses a time in the future', async ({ page }) => {
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hour12: false }));
  test.skip(hour >= 23, 'needs a later time of day to still be in the future');
  await install(page);
  await page.getByTestId('add-late').click();
  await page.getByTestId('start-time').fill('23:59');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('form-error')).toContainText('השעה בעתיד');
});

test('"still asleep" records an open sleep and flips the home button', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'sleep');
  await page.getByTestId('back-30').click();
  await page.getByTestId('moment-end').click(); // the wake-up side of the sleep
  await page.getByTestId('still-asleep').check();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('btn-sleep')).toContainText('התעורר');
  await expect(page.getByTestId('tile-sleep')).toContainText(/ישן כבר 0:(29|3\d)/); // the tile's clock refreshes every 15 s: just after a minute boundary it may still say 0:29
  await expect.poll(async () => (await allServerRows(request)).filter((e) => !e.end).length).toBe(1);
});

// Owner report: a sleep added after the fact ("fell asleep 15 minutes ago") was saved as already over, ending at the moment the
// form was opened, so the home button stayed on "נרדם". The usual case is a baby who is still asleep, so that is the default.
test('a sleep added after the fact is "still asleep" by default and flips the home button', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'sleep');
  await expect(page.getByTestId('moment-end-value')).toHaveText('עדיין ישן');
  await expect(page.getByTestId('end-time')).toHaveCount(0);
  await page.getByTestId('back-15').click();
  await page.getByTestId('save').click();
  await expect(page.getByTestId('btn-sleep')).toContainText('התעורר');
  await expect(page.getByTestId('tile-sleep')).toContainText('ישן כבר 0:1');
  await expect.poll(async () => (await allServerRows(request)).map((e) => [e.type, e.end])).toEqual([['sleep', '']]);
});

test('while the baby is already asleep, a sleep added after the fact asks for its end', async ({ page }) => {
  await install(page);
  await page.getByTestId('btn-sleep').click();
  await expect(page.getByTestId('btn-sleep')).toContainText('התעורר');
  await page.getByTestId('add-late').click();
  await pickKind(page, 'sleep');
  await expect(page.getByTestId('moment-end-value')).not.toHaveText('עדיין ישן'); // it asks for a wake-up time
  await page.getByTestId('moment-end').click();
  await expect(page.getByTestId('still-asleep')).not.toBeChecked();
  await expect(page.getByTestId('end-time')).toBeVisible();
});

test('cancel and tapping outside close the form without saving', async ({ page, request }) => {
  await install(page);
  await page.getByTestId('add-late').click();
  await page.getByRole('button', { name: 'ביטול' }).click();
  await expect(page.getByTestId('event-form')).toBeHidden();
  await page.getByTestId('add-late').click();
  await page.getByTestId('event-form').click({ position: { x: 10, y: 10 } });
  await expect(page.getByTestId('event-form')).toBeHidden();
  expect(await allServerRows(request)).toHaveLength(0);
});

test('the quick-time buttons light up when chosen, and stop when the time is set by hand', async ({ page }) => {
  const d = await pinPageDay(page); // (just after midnight "5 minutes ago" is already yesterday, and 01:23 still to come)
  await install(page);
  await page.getByTestId('add-late').click();
  const on = (id: string) => page.getByTestId(id).evaluate((el) => el.classList.contains('on'));
  // (owner) "5 minutes ago" is new; "today" and "yesterday" are gone (another day: the date field)
  await expect(page.locator('.chips.small .chip')).toHaveText(['לפני 5 דק׳', 'לפני 10 דק׳', 'לפני 15 דק׳', 'לפני 30 דק׳', 'לפני שעה', 'לפני שעתיים']);
  await expect(page.getByTestId('chip-today')).toHaveCount(0);
  await expect(page.getByTestId('chip-yesterday')).toHaveCount(0);
  expect(await on('back-5')).toBe(false); // nothing lit before a choice
  await page.getByTestId('back-10').click();
  expect(await on('back-10')).toBe(true);
  await expect(page.getByTestId('back-10')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('back-30').click();
  expect(await on('back-30')).toBe(true);
  expect(await on('back-10')).toBe(false); // one lit button at a time
  await page.getByTestId('start-time').fill('01:23'); // typing a time by hand
  expect(await on('back-30')).toBe(false);
  await page.getByTestId('back-5').click();
  expect(await on('back-5')).toBe(true);
  await pickDate(page, 'start-date', addDaysLocal(d, -1)); // choosing another day clears it
  expect(await on('back-5')).toBe(false);
});

// Owner: the chosen "X minutes ago" sometimes did not light up although the time changed. The phone's time wheel can report its
// (unchanged) value just after the tap; that used to switch the button off. Now it stays lit as long as the time is the one it set.
test('a late report of the same time from the time field does not switch the chosen button off', async ({ page }) => {
  await install(page);
  await page.getByTestId('add-late').click();
  await page.getByTestId('back-15').click();
  await page.getByTestId('start-time').evaluate((el: HTMLInputElement) => el.dispatchEvent(new Event('input', { bubbles: true })));
  await page.getByTestId('start-date').evaluate((el: HTMLInputElement) => el.dispatchEvent(new Event('input', { bubbles: true })));
  await expect(page.getByTestId('back-15')).toHaveClass(/\bon\b/);
});

test.describe('the date is in Hebrew', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-14T10:00:00Z')); // 14 November 2026 in Israel
  });

  test('the date is written in Hebrew and no calendar is drawn by the app', async ({ page }) => {
    await install(page);
    await page.getByTestId('add-late').click();
    await expect(page.getByTestId('start-date-label')).toHaveText('14 בנובמבר 2026');
    await expect(page.getByTestId('start-date')).toHaveAttribute('type', 'date'); // the phone's own picker
    await expect(page.getByTestId('start-date')).toHaveAttribute('max', '2026-11-14'); // no future days
    await expect(page.locator('.cal')).toHaveCount(0);
    // the control is laid over the label, so a tap on the date reaches it directly
    const label = (await page.locator('.datebtn').boundingBox())!;
    const input = (await page.getByTestId('start-date').boundingBox())!;
    expect(Math.abs(label.x - input.x)).toBeLessThan(2);
    expect(Math.abs(label.y - input.y)).toBeLessThan(2);
    expect(Math.abs(label.width - input.width)).toBeLessThan(2);
    expect(Math.abs(label.height - input.height)).toBeLessThan(2);
  });

  test('choosing another day updates the Hebrew label and is saved with that date', async ({ page, request }) => {
    await install(page);
    await page.getByTestId('add-late').click();
    await pickKind(page, 'wet');
    await pickDate(page, 'start-date', '2026-10-31');
    await expect(page.getByTestId('start-date-label')).toHaveText('31 באוקטובר 2026');
    await page.getByTestId('start-time').fill('23:30');
    await page.getByTestId('save').click();
    await expect(page.getByTestId('event-form')).toBeHidden();
    await expect.poll(async () => (await api(request, { action: 'list', from: '2026-10-31', to: '2026-10-31' })).events.map((e: { start: string }) => e.start)).toEqual(['2026-10-31 23:30']);
  });

  test('a future day or an empty value is ignored', async ({ page }) => {
    await install(page);
    await page.getByTestId('add-late').click();
    await page.getByTestId('start-date').evaluate((el: HTMLInputElement) => {
      for (const v of ['2026-12-25', '']) {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await expect(page.getByTestId('start-date-label')).toHaveText('14 בנובמבר 2026');
  });

  test('another day shows in Hebrew, and editing an event shows its own date', async ({ page, request }) => {
    await seed(request, [{ id: 'old1', type: 'diaper', detail: 'wet', start: '2026-11-13 08:15' }]);
    await install(page);
    await page.getByTestId('add-late').click();
    await pickDate(page, 'start-date', '2026-11-13');
    await expect(page.getByTestId('start-date-label')).toHaveText('13 בנובמבר 2026');
    await page.getByRole('button', { name: 'ביטול' }).click();
    await page.getByTestId('tab-history').click();
    await page.getByTestId('day-prev').click();
    await page.getByTestId('history-row').click();
    await expect(page.getByTestId('start-date-label')).toHaveText('13 בנובמבר 2026');
    await expect(page.getByTestId('start-time')).toHaveValue('08:15');
  });
});

test('the diaper buttons use the everyday words', async ({ page }) => {
  await install(page);
  await expect(page.getByTestId('btn-wet').locator('.lbl')).toHaveText('פיפי'); // exactly this word
  await expect(page.getByTestId('btn-poop').locator('.lbl')).toHaveText('קקי');
  await expect(page.getByTestId('btn-both').locator('.lbl')).toHaveText('פיפי + קקי');
  await expect(page.getByTestId('btn-both')).toContainText('פיפי + קקי');
  await page.getByTestId('add-late').click();
  // (F32) the category says it in the same words
  await expect(page.getByTestId('cat-diaper').locator('.cl')).toHaveText('פיפי וקקי');
  await page.getByTestId('cat-diaper').click();
  await expect(page.getByTestId('kind-wet')).toContainText('פיפי');
  await expect(page.getByTestId('kind-wet')).not.toContainText('חיתול');
  await expect(page.getByTestId('kind-poop')).toContainText('קקי');
  await expect(page.getByTestId('kind-both')).toContainText('פיפי + קקי');
  expect(await page.locator('body').innerText()).not.toMatch(/רטוב|צואה|חיתול/);
});

// Owner: when a sleep was edited, only falling asleep could be set with the quick buttons, and a sleep opened from its
// "התעורר" row still showed falling asleep first. Now the two moments are edited separately, and the tapped one opens first.
test.describe('editing a sleep: falling asleep and waking up separately', () => {
  const seedSleep = async (page: import('@playwright/test').Page, request: import('@playwright/test').APIRequestContext) => {
    const d = await pinPageDay(page);
    await seed(request, [{ id: 'sl', type: 'sleep', start: `${d} 00:05`, end: `${d} 00:40` }]);
    return d;
  };
  const sleepRow = async (request: import('@playwright/test').APIRequestContext) => (await allServerRows(request)).find((e) => e.id === 'sl')!;

  test('the "התעורר" row opens on waking up; its own quick buttons change only the wake-up', async ({ page, request }) => {
    const d = await seedSleep(page, request);
    await install(page);
    await page.getByTestId('recent-row').filter({ hasText: 'התעורר' }).click();
    await expect(page.getByTestId('moment-end')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('end-time')).toHaveValue('00:40');
    await expect(page.getByTestId('start-time')).toHaveCount(0); // falling asleep is not in the way
    await expect(page.getByTestId('moment-start-value')).toHaveText('00:05'); // but its time is shown
    await page.getByTestId('end-back-10').click();
    await expect(page.getByTestId('end-back-10')).toHaveClass(/\bon\b/);
    const t = await page.getByTestId('end-time').inputValue();
    await page.getByTestId('save').click();
    await expect.poll(async () => (await sleepRow(request)).end).toBe(`${d} ${t}`);
    expect((await sleepRow(request)).start).toBe(`${d} 00:05`); // untouched
  });

  test('the "נרדם" row opens on falling asleep, and changes only that', async ({ page, request }) => {
    const d = await seedSleep(page, request);
    await install(page);
    await page.getByTestId('recent-row').filter({ hasText: 'נרדם' }).click();
    await expect(page.getByTestId('moment-start')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('end-time')).toHaveCount(0);
    await page.getByTestId('start-time').fill('00:01');
    await page.getByTestId('save').click();
    await expect.poll(async () => (await sleepRow(request)).start).toBe(`${d} 00:01`);
    expect((await sleepRow(request)).end).toBe(`${d} 00:40`);
  });

  test('switching moments keeps what was changed in the other one', async ({ page, request }) => {
    const d = await seedSleep(page, request);
    await install(page);
    await page.getByTestId('recent-row').filter({ hasText: 'התעורר' }).click();
    await page.getByTestId('end-time').fill('00:45');
    await page.getByTestId('moment-start').click();
    await page.getByTestId('start-time').fill('00:02');
    await expect(page.getByTestId('moment-end-value')).toHaveText('00:45');
    await page.getByTestId('save').click();
    await expect.poll(async () => [(await sleepRow(request)).start, (await sleepRow(request)).end]).toEqual([`${d} 00:02`, `${d} 00:45`]);
  });

  test('a wake-up before falling asleep is refused, and the form shows the wake-up side', async ({ page, request }) => {
    await seedSleep(page, request);
    await install(page);
    await page.getByTestId('recent-row').filter({ hasText: 'נרדם' }).click();
    await page.getByTestId('start-time').fill('00:50');
    await page.getByTestId('save').click();
    await expect(page.getByTestId('form-error')).toHaveText('שעת ההתעוררות לפני שעת ההירדמות');
    await expect(page.getByTestId('moment-end')).toHaveAttribute('aria-selected', 'true');
    expect((await sleepRow(request)).start.endsWith('00:05')).toBe(true);
  });

  test('History opens a finished sleep on waking up, an open one on falling asleep', async ({ page, request }) => {
    const d = await pinPageDay(page);
    await seed(request, [
      { id: 'done', type: 'sleep', start: `${d} 00:05`, end: `${d} 00:40` },
      { id: 'open', type: 'sleep', start: `${d} 00:50` },
    ]);
    await install(page);
    await page.getByTestId('tab-history').click();
    await page.getByTestId('history-row').filter({ hasText: '00:05' }).click();
    await expect(page.getByTestId('moment-end')).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'ביטול' }).click();
    await page.getByTestId('history-row').filter({ hasText: '00:50' }).click();
    await expect(page.getByTestId('moment-start')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('moment-end-value')).toHaveText('עדיין ישן');
  });
});


// Owner: an edit made by mistake must be undoable, putting back exactly what was there before it; one step back is kept.
test.describe('taking back an edit', () => {
  const row = async (request: import('@playwright/test').APIRequestContext, id: string) => (await allServerRows(request)).find((e) => e.id === id)!;

  test('"ביטול" in the toast after saving puts back what was there before the edit', async ({ page, request }) => {
    const d = await pinPageDay(page);
    await seed(request, [{ id: 'f1', type: 'feed', detail: 'left', start: `${d} 00:10`, note: 'שקט' }]);
    await install(page);
    await page.getByTestId('recent-row').click();
    await pickKind(page, 'feed_right');
    await page.getByTestId('start-time').fill('00:30');
    await page.getByTestId('save').click();
    await expect(page.getByTestId('toast-text')).toHaveText('השינויים נשמרו');
    await expect.poll(async () => (await row(request, 'f1')).start).toBe(`${d} 00:30`);
    await page.getByTestId('toast-undo').click();
    await expect.poll(async () => { const e = await row(request, 'f1'); return [e.detail, e.start, e.note]; }).toEqual(['left', `${d} 00:10`, 'שקט']);
    await expect(page.getByTestId('recent-row')).toContainText('00:10');
    await expect(page.getByTestId('banner-rejected')).toHaveCount(0);
  });

  test('later, the form shows the version before the last edit and puts it back in one tap (one step back)', async ({ page, request }) => {
    const d = await pinPageDay(page);
    await seed(request, [{ id: 's1', type: 'sleep', start: `${d} 00:05`, end: `${d} 00:40` }]);
    // the other parent changed falling asleep by mistake, on her phone
    await api(request, { action: 'update', id: 's1', patch: { start: `${d} 00:25` } });
    await install(page);
    await page.getByTestId('recent-row').filter({ hasText: 'נרדם' }).click();
    await expect(page.getByTestId('prev-line')).toContainText('לפני העריכה האחרונה: נרדם 00:05 · התעורר 00:40');
    await page.getByTestId('restore-prev').click();
    await expect(page.getByTestId('event-form')).toBeHidden();
    await expect(page.getByTestId('toast-text')).toHaveText('הוחזר למה שהיה לפני העריכה');
    await expect.poll(async () => (await row(request, 's1')).start).toBe(`${d} 00:05`);
    // one step: now "before the last edit" is the mistaken version, so it can be toggled back if needed
    await page.getByTestId('recent-row').filter({ hasText: 'נרדם' }).click();
    await expect(page.getByTestId('prev-line')).toContainText('נרדם 00:25');
  });

  test('an entry that was never edited shows no such line', async ({ page, request }) => {
    await seed(request, [{ id: 'w1', type: 'diaper', detail: 'wet', start: `${await pinPageDay(page)} 00:10` }]);
    await install(page);
    await page.getByTestId('recent-row').click();
    await expect(page.getByTestId('event-form')).toBeVisible();
    await expect(page.getByTestId('prev-line')).toHaveCount(0);
  });
});

// Owner-approved: a sleep that overlaps another one is probably a mistake; say so, and a second tap saves anyway.
// (yesterday: just after midnight today's 00:30 and 01:00 are still in the future, which the form refuses)
test('a sleep that overlaps another asks first; a second tap saves; changing the time asks again', async ({ page, request }) => {
  const d = addDaysLocal(todayLocal(), -1);
  await seed(request, [{ id: 'a', type: 'sleep', start: `${d} 00:10`, end: `${d} 00:50` }]);
  await install(page);
  await page.getByTestId('add-late').click();
  await pickKind(page, 'sleep');
  await pickDate(page, 'start-date', d);
  await page.getByTestId('start-time').fill('00:30');
  await page.getByTestId('moment-end').click();
  await page.getByTestId('still-asleep').uncheck();
  await pickDate(page, 'end-date', d);
  await page.getByTestId('end-time').fill('01:00');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('form-error')).toHaveText('חופף לשינה אחרת (נרדם 00:10 · אתמול · התעורר 00:50 · אתמול). לשמור בכל זאת?');
  await expect(page.getByTestId('save')).toHaveText('לשמור בכל זאת');
  expect(await allServerRows(request)).toHaveLength(1);
  await page.getByTestId('end-time').fill('01:05'); // a change asks again
  await expect(page.getByTestId('save')).toHaveText('שמירה');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('save')).toHaveText('לשמור בכל זאת');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('event-form')).toBeHidden();
  await expect.poll(async () => (await allServerRows(request)).length).toBe(2);
});

test('editing a sleep does not count it as overlapping itself', async ({ page, request }) => {
  const d = addDaysLocal(todayLocal(), -1); // (not today: just after midnight 00:55 is still in the future)
  await seed(request, [{ id: 'a', type: 'sleep', start: `${d} 00:10`, end: `${d} 00:50` }]);
  await install(page);
  await page.getByTestId('recent-row').filter({ hasText: 'התעורר' }).click();
  await page.getByTestId('end-time').fill('00:55');
  await page.getByTestId('save').click();
  await expect(page.getByTestId('event-form')).toBeHidden();
  await expect.poll(async () => (await allServerRows(request))[0]!.end).toBe(`${d} 00:55`);
});

// Owner: in the edit form "ביטול" must always be there and work, even when nothing was changed: it leaves without changing
// anything. On short screens it was below the bottom of the form, and the toast of the tap just made could lie over it.
for (const height of [852, 700, 560]) {
  test(`edit form: "ביטול" is always visible and tappable, and changes nothing (height ${height})`, async ({ page, request }) => {
    await page.setViewportSize({ width: 393, height });
    const d = await pinPageDay(page);
    await seed(request, [{ id: 's1', type: 'sleep', start: `${d} 00:05`, end: `${d} 00:40`, note: 'ok' }]);
    await install(page);
    await page.getByTestId('btn-wet').click(); // a toast is on screen
    await expect(page.getByTestId('toast')).toBeVisible();
    // an edit with the longest form (sleep), opened while the toast is still there (a plain tap: the toast may lie over the row)
    await page.getByTestId('recent-row').filter({ hasText: 'התעורר' }).evaluate((b: HTMLElement) => b.click());
    await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 1000 }); // the toast makes way for the form (at once, not after its 6 s)
    const cancel = page.getByTestId('cancel');
    // visible without scrolling, and nothing covers it
    const free = await cancel.evaluate((b) => {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return r.bottom <= window.innerHeight && r.top >= 0 && (hit === b || b.contains(hit));
    });
    expect(free, 'ביטול visible and on top').toBe(true);
    await expect(cancel).toBeEnabled();
    await page.getByTestId('note').fill('typed but cancelled');
    await cancel.click({ trial: false });
    await expect(page.getByTestId('event-form')).toHaveCount(0);
    const e = (await allServerRows(request)).find((x) => x.id === 's1')!;
    expect([e.start, e.end, e.note, e.edited]).toEqual([`${d} 00:05`, `${d} 00:40`, 'ok', '']);
  });
}

// Owner: after saving an edit the toast stayed too long (6 s), after adding something too short (3 s): both 4.5 s now.
for (const kind of ['add', 'edit'] as const) {
  test(`the toast after ${kind === 'add' ? 'adding' : 'saving an edit'} stays 4.5 seconds`, async ({ page, request }) => {
    const { day, noon } = pinnedDay(); // (see pinPageDay)
    await page.clock.install({ time: noon });
    await seed(request, [{ id: 'w1', type: 'diaper', detail: 'wet', start: `${day} 00:10` }]);
    await install(page);
    if (kind === 'add') {
      await page.getByTestId('add-late').click();
      await pickKind(page, 'poop');
      await page.getByTestId('back-10').click();
    } else {
      await page.getByTestId('recent-row').click();
      await page.getByTestId('note').fill('x');
    }
    // freeze time just before saving, so only the toast's own time is measured
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 100);
    await page.getByTestId('save').click();
    await expect(page.getByTestId('toast-text')).toHaveText(kind === 'add' ? /^נוסף: קקי/ : 'השינויים נשמרו');
    await page.clock.runFor(4_300);
    await expect(page.getByTestId('toast')).not.toHaveAttribute('data-gone', '1'); // longer than the old 3 s
    await page.clock.runFor(400);
    await expect(page.getByTestId('toast')).toHaveAttribute('data-gone', '1'); // shorter than the old 6 s (then it still catches a late tap)
    await page.clock.runFor(700);
    await expect(page.getByTestId('toast')).toHaveCount(0);
  });
}

// (owner, F32, 17 Dec 2026: "too many events to choose from") the kind in two steps: a category, then its options
test('the form picks a category, then its options; a category with several chooses none until one is tapped', async ({ page, request }) => {
  await resetServer(request);
  await install(page);
  await page.getByTestId('add-late').click();
  // the categories the family uses; the options of the chosen one only, its word not repeated
  await expect(page.getByTestId('cat-feed')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('cat-pump')).toHaveCount(0); // pumping is off
  await expect(page.getByTestId('kind-feed_left').locator('bdi')).toHaveText('שמאל');
  await expect(page.getByTestId('kind-wet')).toHaveCount(0);
  // sleep is one choice: the tile chooses it, no second row
  await page.getByTestId('cat-sleep').click();
  await expect(page.getByTestId('cat-options')).toHaveCount(0);
  await expect(page.getByTestId('moment-start')).toBeVisible();
  // a category with several options: none chosen, and save asks for one
  await page.getByTestId('cat-diaper').click();
  await expect(page.getByTestId('cat-options').locator('[aria-checked="true"]')).toHaveCount(0);
  await page.getByTestId('save').click();
  await expect(page.getByTestId('event-form')).toBeVisible();
  await expect(page.getByTestId('form-error')).toContainText('נשאר לבחור: פיפי / קקי / פיפי + קקי');
  expect((await serverEvents(request)).length).toBe(0);
  await page.getByTestId('kind-poop').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await serverEvents(request)).map((e) => `${e.type}:${e.detail}`)).toEqual(['diaper:poop']);
});

test("editing opens on the entry's category and options: fixing the side is one tap", async ({ page, request }) => {
  await resetServer(request);
  await seed(request, [{ id: 'f', type: 'feed', detail: 'left', start: nowLocal(-30), user: 'Parent One' }]);
  await install(page);
  await page.getByTestId('recent-row').first().click();
  await expect(page.getByTestId('cat-feed')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('kind-feed_left')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('kind-feed_right').click();
  await page.getByTestId('save').click();
  await expect.poll(async () => (await serverEvents(request)).find((e) => e.id === 'f')!.detail).toBe('right');
});

// (owner, 18 Dec: "the edit window scrolls sideways on a regular iPhone") a long medicine name (the 30 letters Settings allow)
// pushed its option past the window; every option now wraps inside its own button
for (const width of [360, 393]) {
  test(`the edit form never reaches past the window: long options wrap inside their buttons (width ${width})`, async ({ page, request }) => {
    await resetServer(request);
    await page.setViewportSize({ width, height: 852 });
    await api(request, { action: 'settings', set: { medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' }, { id: 'm1', name: 'טיפות ברזל פעמיים ביום אחרי ה', icon: '💊', schedule: 'daily' }] } });
    await api(request, { action: 'settings', set: { feeding: { breast: true, expressed: true, formula: true, expressedMl: 60, formulaMl: 90, pump: true } } });
    await install(page);
    await page.getByTestId('add-late').click();
    for (const cat of ['feed', 'diaper', 'pump', 'meds']) {
      await page.getByTestId(`cat-${cat}`).click();
      await expect(page.getByTestId('cat-options')).toBeVisible();
      const out = await page.locator('.sheet').evaluate((sheet) => {
        const s = sheet.getBoundingClientRect();
        const bad: string[] = [];
        // the ink of every text in the window lies inside it
        const walk = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (!n.textContent!.trim()) continue;
          const r = document.createRange();
          r.selectNodeContents(n);
          for (const b of r.getClientRects()) if (b.width > 0 && (b.left < s.left - 0.5 || b.right > s.right + 0.5)) bad.push(n.textContent!.trim());
        }
        for (const b of sheet.querySelectorAll('.catopts button')) if (b.scrollWidth > b.clientWidth + 1) bad.push(`button ${b.textContent}`);
        return bad;
      });
      expect(out, cat).toEqual([]);
    }
  });
}

// (owner, 18 Dec: after adding a pump after the fact the whole app stayed zoomed in, cut on the right) iOS zooms the page into
// any field under 16px when it is tapped and keeps the zoom after the window closes: every field of the form, in every
// category and option, is at least 16px
test('every field of the add form is at least 16px, so an iPhone never zooms into it', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { feeding: { breast: true, expressed: true, formula: true, expressedMl: 60, formulaMl: 90, pump: true } } });
  await install(page);
  await page.getByTestId('add-late').click();
  const small: string[] = [];
  for (const cat of ['feed', 'diaper', 'pump', 'meds', 'sleep', 'tummy']) {
    const c = page.getByTestId(`cat-${cat}`);
    if (!(await c.count())) continue;
    await c.click();
    const opts = page.getByTestId('cat-options').locator('button');
    const n = await opts.count();
    for (let i = 0; i < Math.max(1, n); i++) {
      if (n) await opts.nth(i).click();
      small.push(...(await page.locator('.sheet').evaluate((s, where) =>
        [...s.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea')]
          .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
          .map((e) => `${where} ${(e as HTMLElement).dataset.testid ?? e.tagName} ${getComputedStyle(e).fontSize}`), `${cat}${i}`)));
    }
  }
  expect(small).toEqual([]);
});
