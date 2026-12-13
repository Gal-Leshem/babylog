import { expect, test, type Page } from '@playwright/test';
import { api, install, nowLocal, resetServer, seed, openSettings } from './helpers';

// F24 (owner, 5 Dec): the soft look by day. (owner, 7 Dec) Night has the same look; only its colours are the night's
// (before, night kept its old look: the tests below that said so now check the same shapes in the night's colours).

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

async function theme(page: Page, mode: 'never' | 'always') {
  await openSettings(page, 'behaviour');
  await page.getByTestId(`night-${mode}`).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', mode === 'never' ? 'day' : 'night');
  await page.getByTestId('tab-home').click();
}

/** For every big button: its tint, its icon circle, whether the icon sits above the label, and whether the next tag covers it. */
const buttons = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.home .big')].map((b) => {
      const ico = b.querySelector('.ico');
      const lbl = b.querySelector('.lbl')!;
      const tag = b.querySelector('.nexttag');
      const r = b.getBoundingClientRect();
      const i = ico?.getBoundingClientRect();
      const l = lbl.getBoundingClientRect();
      const t = tag?.getBoundingClientRect();
      return {
        id: b.getAttribute('data-testid'),
        h: r.height,
        bg: getComputedStyle(b).backgroundColor,
        circle: ico ? getComputedStyle(ico).backgroundColor : null,
        wide: i ? i.width / i.height : 0,
        above: i ? i.bottom <= l.top + 1 : true,
        inside: [i, l, t].every((x) => !x || (x.top >= r.top - 1 && x.bottom <= r.bottom + 1)),
        tagClear: !t || !i || t.bottom <= i.top + 1,
      };
    }),
  );

test('by day every button has its colour, the icon in a circle above the label, at every height; two icons make a pill', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' }, { id: 'm1', name: 'ברזל', icon: '🍓', schedule: 'daily', dose: '10', doseUnit: 'טיפות' }] } });
  await install(page);
  await theme(page, 'never');
  // two nursing buttons (their short row used to put the icon beside the label), then with the bottle: three in the row
  for (const bottle of [false, true]) for (const [w, h] of [[393, 852], [375, 667], [360, 560]] as const) {
    if (bottle && w === 393) {
      await openSettings(page, 'feeding');
      await page.getByTestId('feeding-formula').click();
      await page.getByTestId('tab-home').click();
    }
    await page.setViewportSize({ width: w, height: h });
    const all = await buttons(page);
    expect(all.length).toBe(bottle ? 8 : 7);
    for (const b of all) {
      expect.soft(b.h, `${b.id} at ${h}`).toBeGreaterThanOrEqual(56);
      expect.soft(b.above, `${b.id} icon above the label at ${h}`).toBe(true);
      expect.soft(b.inside, `${b.id} fits at ${h}`).toBe(true);
      expect.soft(b.tagClear, `${b.id} tag clear of the icon at ${h}`).toBe(true);
      expect.soft(b.bg, `${b.id} tinted`).not.toBe('rgb(255, 255, 255)');
      expect.soft(b.circle, `${b.id} circle`).not.toBe('rgba(0, 0, 0, 0)');
    }
    const by = Object.fromEntries(all.map((b) => [b.id, b]));
    expect(by['btn-feed_left']!.bg).toBe(by['btn-feed_right']!.bg); // both sides one colour
    expect(new Set([by['btn-feed_left']!.bg, by['btn-wet']!.bg, by['btn-poop']!.bg, by['btn-both']!.bg, by['btn-sleep']!.bg, by['btn-meds']!.bg]).size).toBe(6);
    if (bottle) expect(by['btn-bottle']!.bg).not.toBe(by['btn-feed_left']!.bg);
    expect(by['btn-both']!.wide).toBeGreaterThan(1.3); // two icons: a longer pill
    expect(by['btn-meds']!.wide).toBeGreaterThan(1.3);
    expect(by['btn-wet']!.wide).toBeLessThan(1.05); // one icon: a circle
  }
  expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('600 16px Rubik', 'שלום')))).toBe(true);
});

test('by day "התעורר" has the colours of a morning; at night the night\'s filled button', async ({ page }) => {
  await install(page);
  await theme(page, 'never');
  await page.getByTestId('btn-sleep').click();
  await expect(page.getByTestId('btn-sleep')).toContainText('התעורר');
  const look = () => page.getByTestId('btn-sleep').evaluate((b) => ({ img: getComputedStyle(b).backgroundImage, circle: getComputedStyle(b.querySelector('.ico')!).backgroundColor, border: getComputedStyle(b).borderTopColor }));
  const day = await look();
  expect(day.img).toContain('gradient');
  expect(day.circle).toBe('rgb(255, 210, 122)');
  expect(day.border).toBe('rgba(0, 0, 0, 0)'); // only the warm ring, not the night's purple border around it
  await theme(page, 'always');
  const night = await look();
  expect(night.img).toBe('none'); // nothing bright at night
  expect(night.circle).not.toBe('rgba(0, 0, 0, 0)'); // (owner, 7 Dec) the same icon circle, in a shade of the night
});

test('(owner, option 2) tummy time is a button beside the medicines; "הוספה בדיעבד" a white button the width of the screen', async ({ page, request }) => {
  await install(page);
  await theme(page, 'never');
  const late = () =>
    page.getByTestId('add-late').evaluate((l) => {
      const card = l.closest('.lrow')!;
      return { w: l.getBoundingClientRect().width, h: l.getBoundingClientRect().height, cardW: card.getBoundingClientRect().width, bg: getComputedStyle(card).backgroundColor, main: document.querySelector('.home')!.getBoundingClientRect().width };
    });
  let l = await late();
  expect(l.bg).toBe('rgb(255, 255, 255)');
  expect(l.w).toBeGreaterThan(l.cardW - 2);
  expect(l.cardW).toBeGreaterThan(l.main - 2);
  expect(l.h).toBeGreaterThanOrEqual(36);
  await expect(page.getByTestId('open-tummy')).toHaveCount(0);
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 }, medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' }, { id: 'm1', name: 'ברזל', icon: '🍓', schedule: 'daily' }] } });
  await page.reload();
  await expect(page.getByTestId('open-tummy')).toBeVisible();
  for (const [w, h] of [[393, 852], [375, 667], [360, 560]] as const) {
    await page.setViewportSize({ width: w, height: h });
    const all = await buttons(page);
    const by = Object.fromEntries(all.map((b) => [b.id, b]));
    const t = by['open-tummy']!;
    expect.soft(t.h, `tummy at ${h}`).toBeGreaterThanOrEqual(56);
    expect.soft(t.above && t.inside, `tummy icon above the label and inside at ${h}`).toBe(true);
    expect.soft(t.bg).not.toBe('rgb(255, 255, 255)');
    expect.soft(t.circle).not.toBe('rgba(0, 0, 0, 0)');
    expect.soft(new Set(all.map((b) => b.bg)).size, 'its own colour').toBe(new Set(all.filter((b) => b.id !== 'open-tummy').map((b) => b.bg)).size + 1);
    const [m, tb] = [await page.getByTestId('btn-meds').boundingBox(), await page.getByTestId('open-tummy').boundingBox()];
    expect(Math.abs(m!.y - tb!.y), 'one row with the medicines').toBeLessThan(1);
    expect(Math.abs(m!.width - tb!.width), 'half each').toBeLessThan(2);
    expect(m!.x, 'the medicines on the right').toBeGreaterThan(tb!.x);
    const dots = await page.getByTestId('tummy-dots').boundingBox();
    expect(dots!.y, 'the dots inside the button').toBeLessThan(tb!.y + tb!.height);
    l = await late();
    expect(l.w).toBeGreaterThan(l.main - 2);
  }
  await theme(page, 'always');
  expect((await late()).bg).toBe('rgb(20, 16, 11)'); // (owner, 7 Dec) night: the same card, in the night's surface
});

test('by day the recent list puts each icon in a light circle of its colour; at night one dark circle for all', async ({ page, request }) => {
  await seed(request, [
    { type: 'diaper', detail: 'wet', start: nowLocal(-30) },
    { type: 'feed', detail: 'left', start: nowLocal(-20) },
  ]);
  await install(page);
  await theme(page, 'never');
  const dots = () => page.locator('.rrow .ri .dot').evaluateAll((xs) => xs.map((x) => [x.className, getComputedStyle(x).backgroundColor]));
  const day = await dots();
  expect(day.map(([c]) => c)).toEqual(['dot t-feed', 'dot t-wet']);
  expect(day[0]![1]).not.toBe(day[1]![1]);
  for (const [, bg] of day) expect(bg).not.toBe('rgba(0, 0, 0, 0)');
  await theme(page, 'always');
  const night = await dots();
  for (const [, bg] of night) expect(bg).not.toBe('rgba(0, 0, 0, 0)'); // (owner, 7 Dec) the same circles at night
  expect(night[0]![1]).toBe(night[1]![1]); // one dark shade: nothing bright in a dark room
});

test('(owner, F24) the status card: "האכלה אחרונה" where there is room; sleep without a title, its sun on top; a dose not yet given in words, no dot', async ({ page, request }) => {
  await seed(request, [
    { type: 'feed', detail: 'right', start: nowLocal(-35), end: nowLocal(-20) },
    { type: 'sleep', start: nowLocal(-200), end: nowLocal(-150) },
  ]);
  await api(request, { action: 'settings', set: { babySex: 'girl' } });
  await install(page);
  await theme(page, 'never');
  const feedTitle = () => page.getByTestId('tile-feed').locator('.tl').innerText();
  expect(await feedTitle()).toBe('האכלה אחרונה');
  const sleep = page.getByTestId('tile-sleep');
  await expect(sleep).not.toContainText('שינה');
  await expect(sleep).toContainText('ערה כבר');
  const [icon, value] = [await page.getByTestId('tile-sleep-icon').boundingBox(), await sleep.locator('.tv').boundingBox()];
  expect(icon!.y + icon!.height, 'the sun above the words').toBeLessThanOrEqual(value!.y + 1);
  await expect(page.getByTestId('tile-sleep-icon')).toHaveText('☀️');
  const meds = page.getByTestId('tile-vitamin');
  await expect(meds).toContainText('עדיין לא קיבלה');
  await expect(meds).toHaveClass(/warn/);
  expect(await meds.locator('.tl').evaluate((t) => getComputedStyle(t, '::before').content)).toBe('none');
  await page.setViewportSize({ width: 320, height: 568 }); // a narrow tile: the short title
  await expect.poll(feedTitle).toBe('האכלה');
  await api(request, { action: 'settings', set: { babySex: 'boy' } });
  await page.reload();
  await expect(page.getByTestId('tile-vitamin')).toContainText('עדיין לא קיבל');
  await expect(page.getByTestId('tile-vitamin')).not.toContainText('קיבלה');
});

// (owner, F24 stage 2, 6 Dec 2026) Summary by day: the age in a white card and the table as cards by subject, "היום / אתמול"
// once above them, the numbers in the same two columns in every card. (owner, 7 Dec) Night: the same cards, in its colours.
test('the summary table is four cards by subject, by day and (owner, 7 Dec) at night', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 0 }, babyBirth: '2026-10-01' } });
  await seed(request, [{ type: 'diaper', detail: 'wet', start: nowLocal(-30) }]);
  await install(page);
  await theme(page, 'never');
  await page.getByTestId('tab-summary').click();
  await expect(page.getByTestId('day-summary')).toBeVisible();
  const groups = () =>
    page.locator('table.sum tbody').evaluateAll((bs) =>
      bs.map((b) => {
        const h = b.querySelector('.shead');
        const cs = getComputedStyle(b);
        return { title: h?.textContent, shown: !!h && getComputedStyle(h).display !== 'none', bg: cs.backgroundColor, r: cs.borderTopLeftRadius };
      }),
    );
  const day = await groups();
  expect(day.map((g) => g.title)).toEqual(['🍼האכלה', '💧חיתולים', '🌙שינה', '💊תוספים, תרופות ופעילויות']);
  for (const g of day) expect(g).toMatchObject({ shown: true, bg: 'rgb(255, 255, 255)', r: '20px' });
  expect(await page.getByTestId('sum-group-wet').locator('th').evaluate((t) => getComputedStyle(t).color)).toBe('rgb(47, 127, 196)');
  // the two day columns line up under "היום" and "אתמול" in every card
  const col = (sel: string) => page.locator(sel).evaluateAll((cs) => cs.map((c) => Math.round(c.getBoundingClientRect().left)));
  const a = await col('table.sum tbody tr:not(.shead) td:nth-of-type(1)');
  const b = await col('table.sum tbody tr:not(.shead) td:nth-of-type(2)');
  expect(new Set(a).size).toBe(1);
  expect(new Set(b).size).toBe(1);
  expect(Math.abs(a[0]! - (await col('[data-testid="sum-col-a"]'))[0]!)).toBeLessThan(2);
  // (owner, 13 Dec) one start line in every card: the heading's circle and every row's words begin at the same place
  const starts = await page.locator('table.sum tbody').evaluateAll((bs) =>
    bs.map((b) => {
      const circle = b.querySelector('.shead .sc')!.getBoundingClientRect().right;
      return [...b.querySelectorAll('tr:not(.shead) th')].map((th) => {
        const r = document.createRange();
        r.selectNodeContents(th);
        const ink = [...r.getClientRects()].filter((x) => x.width > 0);
        return Math.round(Math.max(...ink.map((x) => x.right)) - circle);
      });
    }),
  );
  expect(starts.flat().length).toBeGreaterThan(5);
  for (const card of starts) for (const d of card) expect(Math.abs(d)).toBeLessThanOrEqual(1);
  const age = await page.getByTestId('summary-age').evaluate((p) => ({ bg: getComputedStyle(p).backgroundColor, circle: getComputedStyle(p.querySelector('.ico')!).backgroundColor }));
  expect(age).toEqual({ bg: 'rgb(255, 255, 255)', circle: 'rgb(217, 240, 220)' });
  // the timeline in a white card; each count card titled in its colour, its bars in its tint
  expect(await page.locator('.tlcard').evaluate((c) => getComputedStyle(c).backgroundColor)).toBe('rgb(255, 255, 255)');
  const cnt = (id: string) => page.getByTestId(`cnt-${id}`).evaluate((c) => [getComputedStyle(c.querySelector('.ie')!).color, getComputedStyle(c.querySelector('.bar .bv')!).backgroundColor]);
  expect(await cnt('wet')).toEqual(['rgb(47, 127, 196)', 'rgb(195, 222, 248)']);
  expect(await cnt('sleep')).toEqual(['rgb(91, 79, 196)', 'rgb(214, 205, 248)']);

  await theme(page, 'always');
  await page.getByTestId('tab-summary').click();
  const night = await groups();
  for (const g of night) expect(g).toMatchObject({ shown: true, bg: 'rgb(20, 16, 11)', r: '20px' });
  expect(await page.locator('.tlcard').evaluate((c) => getComputedStyle(c).backgroundColor)).toBe('rgb(20, 16, 11)');
  expect(await page.locator('table.sum').evaluate((t) => getComputedStyle(t).display)).toBe('block');
});

/** CIE76 colour distance of two computed colours ("rgb(r, g, b)"): about 2 is just noticeable, 10 and more clearly apart. */
function deltaE(a: string, b: string): number {
  const lab = (c: string) => {
    const [r, g, bl] = c.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => {
      const x = Number(v) / 255;
      return x > 0.04045 ? ((x + 0.055) / 1.055) ** 2.4 : x / 12.92;
    }) as [number, number, number];
    const f = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    const X = f((r * 0.4124 + g * 0.3576 + bl * 0.1805) / 0.95047);
    const Y = f(r * 0.2126 + g * 0.7152 + bl * 0.0722);
    const Z = f((r * 0.0193 + g * 0.1192 + bl * 0.9505) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
}

// (owner, 6 Dec 2026) every tile on Home clearly its own colour (the two greens and feeding / sleep were nearly the same):
// every two kinds differ by a clear distance in both the button's tint and the icon's circle
test('by day every kind on Home has a colour clearly apart from every other', async ({ page, request }) => {
  expect((await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 }, feeding: { breast: true, expressed: false, formula: true, expressedMl: 60, formulaMl: 90 } } })).ok).toBe(true);
  await install(page);
  await theme(page, 'never');
  const all = (await buttons(page)).filter((b) => b.id !== 'btn-feed_right'); // both sides of nursing are one kind
  expect(all.map((b) => b.id).sort()).toEqual(['btn-bottle', 'btn-both', 'btn-feed_left', 'btn-poop', 'btn-sleep', 'btn-vitamin_d', 'btn-wet', 'open-tummy'].sort());
  const close: string[] = [];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const [a, b] = [all[i]!, all[j]!];
      const tint = deltaE(a.bg, b.bg);
      const circle = deltaE(a.circle!, b.circle!);
      if (tint < 6 || circle < 12) close.push(`${a.id} / ${b.id}: tint ${tint.toFixed(1)}, circle ${circle.toFixed(1)}`);
    }
  expect(close).toEqual([]);
});

// (owner, 7 Dec 2026) "at night the old look stayed almost whole": the night has the new look, only its colours change. Every
// piece below has the same shape and size by day and at night, on every screen, and its colours are the night's.
test('at night every screen has the same shapes as by day, in the night\'s colours', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 }, babyBirth: '2026-10-01' } });
  await seed(request, [
    { type: 'diaper', detail: 'wet', start: nowLocal(-30) },
    { type: 'feed', detail: 'left', start: nowLocal(-20) },
  ]);
  await install(page);
  const screens: [string, () => Promise<void>, string[]][] = [
    ['home', async () => void (await page.getByTestId('tab-home').click()), ['.status', '.tile', '.big', '.big .ico', '.lrow', '.recent', '.rrow .dot']],
    ['history', async () => void (await page.getByTestId('tab-history').click()), ['.chips.small .chip', '.hrow', '.hrow .hi']],
    ['summary', async () => {
      await page.getByTestId('tab-summary').click();
      await page.getByTestId('view-day').click();
    }, ['.sage', 'table.sum tbody', '.sum .shead', '.tlcard', '.cnt']],
    ['settings', async () => {
      await page.getByTestId('tab-settings').click();
      await page.getByTestId('tab-settings').click();
    }, ['.smenu', '.srow', '.srow .sic']],
    ['category', async () => void (await openSettings(page, 'behaviour')), ['.sect', '.sect-h .emo', '.sect .chips:not(.icons)', '.sect .chips:not(.icons) .chip']],
  ];
  const shape = (sels: string[]) =>
    page.evaluate((ss) => ss.map((s) => {
      const e = document.querySelector(s);
      if (!e) return [s, 'missing'];
      const r = e.getBoundingClientRect();
      const c = getComputedStyle(e);
      return [s, Math.round(r.width), Math.round(r.height), c.borderTopLeftRadius, c.display];
    }), sels);
  const looks: Record<string, unknown[]> = {};
  await theme(page, 'never');
  for (const [name, open, sels] of screens) {
    await open();
    looks[name] = await shape(sels);
  }
  await theme(page, 'always');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
  for (const [name, open, sels] of screens) {
    await open();
    expect.soft(await shape(sels), name).toEqual(looks[name]);
  }
  // the night's colours: dark cards, no white anywhere
  const whites = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).backgroundColor === 'rgb(255, 255, 255)').length);
  expect(whites).toBe(0);
});

// (owner, 7 Dec 2026) the three tiles at the top of Home: their lines in the middle of the tile, across and down
test('the status tiles hold their lines in the middle, across and down, by day and at night', async ({ page, request }) => {
  await seed(request, [{ type: 'feed', detail: 'right', start: nowLocal(-35), end: nowLocal(-20) }]);
  await install(page);
  const centred = () =>
    page.locator('.status .tile').evaluateAll((ts) =>
      ts.map((t) => {
        const box = t.getBoundingClientRect();
        const kids = [...t.children].filter((k) => k.textContent!.trim() && k.getBoundingClientRect().height > 0).map((k) => k.getBoundingClientRect()); // lines with words
        const top = Math.min(...kids.map((k) => k.top));
        const bottom = Math.max(...kids.map((k) => k.bottom));
        const mids = kids.map((k) => (k.left + k.right) / 2);
        return { down: Math.abs(top - box.top - (box.bottom - bottom)), across: Math.max(...mids.map((m) => Math.abs(m - (box.left + box.right) / 2))) };
      }),
    );
  for (const mode of ['never', 'always'] as const) {
    await theme(page, mode);
    const tiles = await centred();
    expect(tiles).toHaveLength(3);
    for (const t of tiles) {
      expect.soft(t.down, `${mode}: as much room above as below`).toBeLessThan(3);
      expect.soft(t.across, `${mode}: centred across`).toBeLessThan(3);
    }
  }
});

// (owner, 7 Dec 2026) the base buttons, nursing, diapers and sleep, are tiles of one size (the nursing row was taller);
// medicines and tummy time may be smaller
test('nursing, diaper and sleep buttons are all one size, at every height; medicines and tummy time no bigger', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 } } });
  await seed(request, Array.from({ length: 12 }, (_, i) => ({ type: 'diaper' as const, detail: 'wet', start: nowLocal(-10 - i * 15) })));
  await install(page);
  for (const mode of ['never', 'always'] as const) {
    await theme(page, mode);
    for (const [w, h] of [[393, 852], [375, 667], [360, 560]] as const) {
      await page.setViewportSize({ width: w, height: h });
      const size = (id: string) => page.getByTestId(id).evaluate((b) => [Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height)]);
      const base = await Promise.all(['btn-feed_left', 'btn-feed_right', 'btn-wet', 'btn-poop', 'btn-sleep', 'btn-both'].map(size));
      for (const [bw, bh] of base) {
        expect.soft(Math.abs(bw! - base[0]![0]!), `${mode} ${h}: one width`).toBeLessThanOrEqual(1);
        expect.soft(Math.abs(bh! - base[0]![1]!), `${mode} ${h}: one height`).toBeLessThanOrEqual(1);
      }
      for (const id of ['btn-vitamin_d', 'open-tummy']) expect.soft((await size(id))[1]!, `${mode} ${h}: ${id}`).toBeLessThanOrEqual(base[0]![1]! + 1);
    }
  }
});

// (visual QA, 13 Dec 2026; the owner left the small heights to its recommendation) a tile's own extra (the "הנקה הבאה" tag,
// tummy time's dots) moved its icon 6 to 10 px off the icons beside it, as each tile centres its own contents
test('the icons of one button row stand on one line: the next tag and the tummy dots move no icon, at every height', async ({ page, request }) => {
  await api(request, { action: 'settings', set: { tummy: { on: true, goal: 3 }, feeding: { breast: true, expressed: true, formula: true, expressedMl: 60, formulaMl: 90 },
    medicines: [{ id: 'vitamin_d', name: 'ויטמין D', icon: '☀️', schedule: 'daily' }, { id: 'm1', name: 'ברזל', icon: '🍓', schedule: 'daily' }] } });
  await seed(request, [{ type: 'feed', detail: 'left', start: nowLocal(-40), end: nowLocal(-25) }, { type: 'activity', detail: 'tummy:5', start: nowLocal(-60) }]);
  await install(page);
  await expect(page.getByTestId('next-tag')).toBeVisible();
  await expect(page.getByTestId('tummy-dots')).toBeVisible();
  const box = (sel: string) => page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, m: (r.top + r.bottom) / 2 }; });
  for (const mode of ['never', 'always'] as const) {
    await theme(page, mode);
    for (const [w, h] of [[393, 852], [393, 700], [375, 667], [393, 560], [360, 560]] as const) {
      await page.setViewportSize({ width: w, height: h });
      const at = `${mode} ${w}x${h}`;
      const icons = await Promise.all(['btn-bottle', 'btn-feed_left', 'btn-feed_right'].map((id) => box(`[data-testid=${id}] .ico`)));
      for (const i of icons) expect.soft(Math.abs(i.m - icons[0]!.m), `${at}: the feed row's icons on one line`).toBeLessThan(1);
      const [meds, tummy] = [await box('[data-testid=btn-meds-icons]'), await box('[data-testid=open-tummy] .ico')];
      expect.soft(Math.abs(meds.m - tummy.m), `${at}: the medicines and tummy icons on one line`).toBeLessThan(1);
      const [tile, tag, ico] = [await box('[data-testid=btn-feed_right]'), await box('[data-testid=next-tag]'), icons[2]!];
      expect.soft(tag.t >= tile.t && tag.b <= ico.t + 0.5, `${at}: the tag inside its button, above the icon`).toBe(true);
      const [tt, dots, lbl] = [await box('[data-testid=open-tummy]'), await box('[data-testid=tummy-dots]'), await box('[data-testid=open-tummy] .lbl')];
      expect.soft(dots.t >= lbl.b - 0.5 && dots.b <= tt.b, `${at}: the dots under the label, inside the button`).toBe(true);
    }
  }
});

// (owner, 7 Dec 2026) "הנקה הבאה" must be easy to see at a glance: the side to nurse next stands out from the other side
test('the side to nurse next stands out at a glance: a stronger shade, a thick ring, a filled tag, by day and at night', async ({ page, request }) => {
  await seed(request, [{ type: 'feed', detail: 'right', start: nowLocal(-40) }]);
  await install(page);
  for (const mode of ['never', 'always'] as const) {
    await theme(page, mode);
    const look = (id: string) =>
      page.getByTestId(id).evaluate((b) => {
        const t = b.querySelector('.nexttag');
        return { bg: getComputedStyle(b).backgroundColor, ring: getComputedStyle(b).boxShadow, tag: t && { bg: getComputedStyle(t).backgroundColor, fg: getComputedStyle(t).color, size: parseFloat(getComputedStyle(t).fontSize) } };
      });
    const [next, other] = [await look('btn-feed_left'), await look('btn-feed_right')];
    expect(next.tag, mode).not.toBeNull();
    expect(other.tag).toBeNull();
    expect(next.bg, `${mode}: the next side in another shade`).not.toBe(other.bg);
    expect(next.ring, `${mode}: a thick ring`).toMatch(/inset 0px 0px 0px 3px|0px 0px 0px 3px .*inset/);
    expect(next.ring).toContain(next.tag!.bg); // the tag is filled in the ring's colour
    expect(deltaE(next.tag!.bg, next.tag!.fg), `${mode}: the tag's words stand out on it`).toBeGreaterThan(40);
    expect(next.tag!.size).toBeGreaterThanOrEqual(12);
  }
});
