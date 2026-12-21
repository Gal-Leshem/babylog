import { type Browser, type Page, expect, test } from '@playwright/test';
import { startMockServer } from '../scripts/mock-server';
import { encodeAdminCode, encodeSetupCode } from '../src/app/config';
import { addDaysLocal, api, control, install, MOCK, resetServer, todayLocal, openSettings } from './helpers';

// Owner (family servers): two other families and the owner, side by side, each phone with its own server, as in real life
// (each family's server is its own sheet + script). Nothing of one family may show up at another; the families only send
// feedback; the owner reads both families' feedback with their admin codes.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

type Fam = { server: ReturnType<typeof startMockServer>; url: string; key: string; admin: string };
async function family(name: string): Promise<Fam> {
  const key = `${name}-family-key`;
  const admin = `${name}-admin-key`;
  const server = startMockServer(0, key, admin);
  await server.listen();
  const url = `http://127.0.0.1:${server.port()}/`;
  await fetch(`${url}__control?family=1`);
  return { server, url, key, admin };
}

/** A phone of its own (own storage), set up with a family's code. The first parent fills the names; (F27) the second only says who it is. */
async function phone(browser: Browser, baseURL: string, f: Fam, names: [string, string, string] | null, who: 1 | 2): Promise<Page> {
  const page = await (await browser.newContext({ baseURL, viewport: { width: 393, height: 852 } })).newPage();
  await page.goto('/');
  await page.getByTestId('setup-code').fill(encodeSetupCode(f.url, f.key));
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('install-step2')).toBeVisible();
  if (names) {
    await page.getByTestId('name-1').fill(names[0]);
    await page.getByTestId('name-2').fill(names[1]);
    await page.getByTestId('name-baby').fill(names[2]);
    await page.getByTestId('ob-sex-girl').click(); // (F27) required for a new family
  }
  await page.getByTestId(`me-${who}`).click();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  return page;
}

const sendFeedback = async (page: Page, text: string) => {
  await openSettings(page, 'feedback');
  await page.getByTestId('fb-kind-idea').click();
  await page.getByTestId('fb-text').fill(text);
  await page.getByTestId('fb-send').click();
  await expect(page.getByTestId('fb-msg')).toHaveText('נשלח, תודה');
  await expect(page.getByTestId('fb-item')).toHaveCount(0); // a family sees no list
  await expect(page.getByTestId('fam-section')).toHaveCount(0);
};

test('two families and the owner side by side: each sees only its own log; both families\' feedback reaches the owner only', async ({ page, browser, request }, info) => {
  test.setTimeout(90_000);
  const baseURL = String(info.project.use.baseURL);
  const a = await family('a');
  const b = await family('b');
  try {
    // the owner's phone, on the owner's own server (as today)
    await install(page);
    // family A: two parents on two phones; family B: one phone
    const a1 = await phone(browser, baseURL, a, ['A Mom', 'A Dad', 'Baby A'], 1);
    const a2 = await phone(browser, baseURL, a, null, 2);
    const b1 = await phone(browser, baseURL, b, ['B Mom', 'B Dad', 'Baby B'], 1);

    await a1.getByTestId('btn-feed_left').click();
    await b1.getByTestId('btn-wet').click();
    await page.getByTestId('btn-poop').click();

    // A's other phone gets A's entry by itself, and only it
    await expect(a2.getByTestId('recent-row')).toHaveCount(1, { timeout: 20_000 });
    await expect(a2.getByTestId('recent-row').first()).toContainText('A Mom');
    // each server holds exactly its own family's entry and names
    await expect.poll(() => a.server.store.all().map((e) => `${e.type}:${e.detail}:${e.user}`)).toEqual(['feed:left:A Mom']);
    await expect.poll(() => b.server.store.all().map((e) => `${e.type}:${e.detail}:${e.user}`)).toEqual(['diaper:wet:B Mom']);
    const own = await (await request.post(`${MOCK}/`, { data: JSON.stringify({ key: 'test-key', action: 'list', from: '2000-01-01', to: '2100-01-01' }) })).json();
    expect(own.events.map((e: { type: string; detail: string }) => `${e.type}:${e.detail}`)).toEqual(['diaper:poop']);
    expect(a.server.store.getSettings().parents).toEqual(['A Mom', 'A Dad']);
    expect(b.server.store.getSettings().parents).toEqual(['B Mom', 'B Dad']);
    for (const p of [b1, page]) await expect(p.getByTestId('recent-row')).toHaveCount(1);

    // a family's code opens only its own server; an admin code only its own family's feedback
    const post = (url: string, body: Record<string, unknown>) => fetch(url, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json());
    expect((await post(b.url, { key: a.key, action: 'ping' })).error).toBe('unauthorized');
    expect((await post(b.url, { key: a.admin, action: 'feedbackList' })).error).toBe('unauthorized');
    expect((await post(a.url, { key: a.admin, action: 'list', from: '2000-01-01', to: '2100-01-01' })).error).toBe('unauthorized');

    // feedback: the families only send; it reaches the owner, each under its own name
    await sendFeedback(a1, 'רעיון ממשפחה א');
    await sendFeedback(b1, 'רעיון ממשפחה ב');
    await openSettings(page, 'feedback');
    await expect(page.getByTestId('fb-item')).toHaveCount(0); // the owner's own list: nothing from the families mixed in
    for (const [label, f] of [['משפחה א', a], ['משפחה ב', b]] as const) {
      await page.getByTestId('fam-add-open').click();
      await page.getByTestId('fam-label').fill(label);
      await page.getByTestId('fam-code').fill(encodeAdminCode(f.url, f.admin));
      await page.getByTestId('fam-add').click();
    }
    const src = (label: string) => page.locator(`[data-testid="fam-source"][data-label="${label}"]`);
    await expect(src('משפחה א').getByTestId('fam-item')).toHaveCount(1);
    await expect(src('משפחה א').getByTestId('fam-item')).toContainText('רעיון ממשפחה א');
    await expect(src('משפחה ב').getByTestId('fam-item')).toHaveCount(1);
    await expect(src('משפחה ב').getByTestId('fam-item')).toContainText('רעיון ממשפחה ב');
  } finally {
    await a.server.close();
    await b.server.close();
  }
});

// Owner (the shared daily quota): yesterday's load of every server, from the phones' own counts, on the owner's feedback screen.
test("the owner sees yesterday's load of his server and each family's, and a warning near the shared daily quota", async ({ page, context, request }) => {
  const a = await family('a');
  try {
    const yesterday = addDaysLocal(todayLocal(), -1);
    const usage = (url: string, key: string, counts: Record<string, number>, install: string) =>
      fetch(url, { method: 'POST', body: JSON.stringify({ key, action: 'usage', user: 'P', install, days: [{ date: yesterday, counts }] }) }).then((r) => r.json());
    expect((await usage(a.url, a.key, { 'sync.requests': 30_000, 'sync.ops': 100 }, 'a1')).ok).toBe(true);
    expect((await usage(`${MOCK}/`, 'test-key', { 'sync.requests': 900, 'sync.ops': 30 }, 'o1')).ok).toBe(true);
    await install(page);
    await openSettings(page, 'feedback');
    const row = (label: string) => page.locator(`[data-testid="srv-load-row"][data-label="${label}"]`);
    await expect(row('שלנו')).toContainText('כ-960 פעולות (900 בקשות)'); // 900 + 2 × 30
    await expect(page.getByTestId('srv-load-total')).not.toHaveClass(/err/);
    await page.getByTestId('fam-add-open').click();
    await page.getByTestId('fam-label').fill('משפחה א');
    await page.getByTestId('fam-code').fill(encodeAdminCode(a.url, a.admin));
    await page.getByTestId('fam-add').click();
    await expect(row('משפחה א')).toContainText('כ-30,200 פעולות');
    // 960 + 30,200 = 31,160 of 50,000: 62%, no warning yet; the family's load moves above 75% with more requests
    await expect(page.getByTestId('srv-load-total')).toContainText('(62%)');
    // (owner) the block can be copied as shown, for a chat
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByTestId('srv-load-copy').click();
    await expect(page.getByTestId('srv-load-msg')).toHaveText('הועתק');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      ['עומס על השרתים', 'שלנו: כ-960 פעולות (900 בקשות), אתמול, ממכשיר אחד', 'משפחה א: כ-30,200 פעולות (30,000 בקשות), אתמול, ממכשיר אחד', 'סך הכל: כ-31,160 מתוך 50,000 ביום (62%)'].join('\n'),
    );
    expect((await usage(a.url, a.key, { 'sync.requests': 40_000, 'sync.ops': 100 }, 'a1')).ok).toBe(true);
    await openSettings(page, 'feedback');
    await expect(page.getByTestId('srv-load-total')).toHaveClass(/err/);
    await expect(page.getByTestId('srv-load-total')).toContainText('קרוב למכסה היומית המשותפת');
  } finally {
    await a.server.close();
  }
});

// Owner (22 Dec 2026): just after midnight a family in daily use showed "no data yet", because its phones had not sent yesterday.
test('a server whose devices have not sent yesterday yet shows its last counted day, with the date and how many devices', async ({ page }) => {
  const a = await family('a');
  try {
    const dayAgo = (n: number) => addDaysLocal(todayLocal(), -n);
    const usage = (url: string, key: string, date: string, install: string, requests: number) =>
      fetch(url, { method: 'POST', body: JSON.stringify({ key, action: 'usage', user: 'P', install, days: [{ date, counts: { 'sync.requests': requests } }] }) }).then((r) => r.json());
    expect((await usage(a.url, a.key, dayAgo(3), 'a1', 300)).ok).toBe(true);
    expect((await usage(a.url, a.key, dayAgo(3), 'a2', 200)).ok).toBe(true);
    expect((await usage(`${MOCK}/`, 'test-key', dayAgo(1), 'o1', 900)).ok).toBe(true);
    await install(page);
    await openSettings(page, 'feedback');
    const row = (label: string) => page.locator(`[data-testid="srv-load-row"][data-label="${label}"]`);
    await expect(row('שלנו')).toHaveText('שלנו: כ-900 פעולות (900 בקשות), אתמול, ממכשיר אחד');
    await expect(page.getByTestId('srv-load-older')).toHaveCount(0);
    await page.getByTestId('fam-add-open').click();
    await page.getByTestId('fam-label').fill('משפחה א');
    await page.getByTestId('fam-code').fill(encodeAdminCode(a.url, a.admin));
    await page.getByTestId('fam-add').click();
    const [, m, d] = dayAgo(3).split('-').map(Number);
    await expect(row('משפחה א')).toHaveText(`משפחה א: כ-500 פעולות (500 בקשות), ב-${d}.${m}, מ-2 מכשירים`);
    await expect(page.getByTestId('srv-load-older')).toBeVisible();
  } finally {
    await a.server.close();
  }
});

// Owner (F15 option B, 27 Nov 2026): the owner copies every server's usage of the last 14 days at once, parents as "הורה 1" / "הורה 2".
test('the owner copies the usage days of his server and each family\'s at once, with no names', async ({ page, context, request }) => {
  const a = await family('a');
  try {
    const today = addDaysLocal(todayLocal(), -1); // the phones send whole past days; the copy covers the 14 ending yesterday
    const post = (url: string, body: object) => fetch(url, { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json());
    expect((await post(a.url, { key: a.key, action: 'settings', set: { parents: ['Parent A', 'Parent B'] } })).ok).toBe(true);
    expect((await post(a.url, { key: a.key, action: 'usage', user: 'Parent B', install: 'a-phone', version: 'v9', days: [{ date: today, counts: { 'log.wet': 4 }, states: { gaps: 'off' } }] })).ok).toBe(true);
    await control(request, 'sheet=1'); // the owner's server sends its sheet link
    await install(page);
    expect((await post(`${MOCK}/`, { key: 'test-key', action: 'usage', user: 'Parent One', install: 'o-phone', version: 'v9', days: [{ date: today, counts: { 'log.feed_left': 2 } }] })).ok).toBe(true);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openSettings(page, 'feedback');
    await page.getByTestId('fam-add-open').click();
    await page.getByTestId('fam-label').fill('משפחה א');
    await page.getByTestId('fam-code').fill(encodeAdminCode(a.url, a.admin));
    await page.getByTestId('fam-add').click();
    // (owner, 6 Dec) the button moved to Settings > מתקדם > סנכרון
    await expect(page.getByTestId('usage-copy')).toHaveCount(0);
    await openSettings(page, 'advanced');
    await page.getByTestId('usage-copy').click();
    await expect(page.getByTestId('usage-msg')).toHaveText('נתוני השימוש הועתקו (14 ימים)');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain(`== שלנו ==\n${today} · הורה 1 · מכשיר 1 · גרסה v9\nרישום: הנקה שמאל 2`);
    expect(copied).toContain(`== משפחה א ==\n${today} · הורה 2 · מכשיר 1 · גרסה v9\nרישום: פיפי 4\nשאלות: כל כמה זמן מאכילים: כובתה ידנית`);
    expect(copied).not.toMatch(/Parent A|Parent B|Parent One|a-phone|o-phone/);
  } finally {
    await a.server.close();
  }
});

// (owner, 6 Dec 2026) the usage copy is in Settings > מתקדם > סנכרון, on the owner's server only: a family's phone never sees
// it (nor the other families' feedback: see feedback.spec.ts), and its server refuses the read anyway
test("the usage copy shows on the owner's server only, never on a family's phone", async ({ page, request }) => {
  await control(request, 'family=1');
  await install(page);
  await openSettings(page, 'advanced');
  await expect(page.getByTestId('sync-now')).toBeVisible();
  await expect(page.getByTestId('usage-copy')).toHaveCount(0);
  expect((await api(request, { action: 'usageDays' })).error).toBe('send_only');
  await control(request, 'family=0');
  await control(request, 'sheet=1');
  await page.getByTestId('sync-now').click();
  await expect(page.getByTestId('usage-copy')).toBeVisible();
});
