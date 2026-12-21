import { type APIRequestContext, type BrowserContext, type Locator, type Page, expect } from '@playwright/test';
import { encodeSetupCode } from '../src/app/config';
import { addDays, formatLocal, localDate, parseLocal } from '../src/shared/tz';
import { type BabyEvent, isNewFamily } from '../src/shared/types';

/**
 * Every Playwright worker talks to its own mock server (port 8787 + its parallel index), so tests running at the same time
 * never reset or count each other's data. The servers are started by playwright.config.ts.
 */
export const MOCK_PORT = 8787 + Number(process.env.TEST_PARALLEL_INDEX ?? 0);
export const MOCK = `http://127.0.0.1:${MOCK_PORT}`;
export const KEY = 'test-key';
export const CODE = encodeSetupCode(`${MOCK}/`, KEY);

export const nowLocal = (offsetMin = 0): string => formatLocal(Date.now() + offsetMin * 60_000);
export const todayLocal = (): string => localDate(Date.now());
export const addDaysLocal = addDays;

/**
 * For tests that seed or type times early in the day ("00:05", "00:40"): the page's day is yesterday, starting at 12:00, so
 * those times are always in the past. The real today would not do: just after midnight its 00:30 is still in the future,
 * which the app and the server refuse. Yesterday (not a fixed date) keeps the mock server, which runs on the real time,
 * accepting them, and keeps them inside the last two days that `serverEvents` / `allServerRows` read.
 */
export const pinnedDay = (day = addDays(todayLocal(), -1)): { day: string; noon: number } => ({ day, noon: parseLocal(`${day} 12:00`) });

/** Sets the page's clock to 12:00 on `pinnedDay()` (the clock keeps running, timers stay real) and returns that day. Call before `install`. */
export async function pinPageDay(page: Page, day?: string): Promise<string> {
  const p = pinnedDay(day);
  await page.clock.setSystemTime(p.noon);
  return p.day;
}

export async function resetServer(request: APIRequestContext): Promise<void> {
  await request.get(`${MOCK}/__control?reset=1`);
}

export async function control(request: APIRequestContext, query: string): Promise<void> {
  await request.get(`${MOCK}/__control?${query}`);
}

export async function seed(request: APIRequestContext, events: Partial<BabyEvent>[]): Promise<void> {
  const full = events.map((e, i) => ({
    id: `seed-${Date.now()}-${i}`,
    type: 'feed',
    detail: '',
    start: '',
    end: '',
    user: 'Parent 2',
    source: 'app',
    note: '',
    created: e.start ?? '',
    edited: '',
    deleted: false,
    ...e,
  }));
  await request.post(`${MOCK}/__seed`, { data: JSON.stringify(full) });
}

export async function api<T = any>(request: APIRequestContext, body: Record<string, unknown>): Promise<T> {
  // (7 Dec) a call made after the test's own connection sat idle while a toast went once ended "socket hang up" in CI (a
  // connection dropped before the request was read): retried, as the phone would (Playwright retries only that reset)
  const res = await request.post(`${MOCK}/`, { data: JSON.stringify({ key: KEY, ...body }), headers: { 'Content-Type': 'text/plain' }, maxRetries: 2 });
  return (await res.json()) as T;
}

/** (F15) The usage rows the phones sent to this worker's mock server. */
export async function usageRows(request: APIRequestContext): Promise<{ date: string; user: string; install: string; version: string; counts: Record<string, number> }[]> {
  return (await request.get(`${MOCK}/__usage`)).json();
}

/** (F34) Turns the consent feature on for this page or browser (it ships off until the owner turns it on). */
export async function consentFlag(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript(() => localStorage.setItem('bl.flag.consent', 'on'));
}

/** (F34) Ticks the required consent box when the screen shows it (flag on); nothing when the flag is off. */
export async function agreeIfAsked(page: Page): Promise<void> {
  const box = page.getByTestId('consent-agree');
  if (await box.count()) await box.check();
}

/** (F34) The agreements the phones recorded on this worker's mock server ("הסכמות" tab). */
export async function consentRows(request: APIRequestContext): Promise<{ id: string; user: string; role: string; install: string; version: number; usage: boolean }[]> {
  return (await request.get(`${MOCK}/__consents`)).json();
}

/** All (non-deleted) events on the server for the last two days. */
export async function serverEvents(request: APIRequestContext): Promise<BabyEvent[]> {
  const r = await api(request, { action: 'list', from: localDate(Date.now() - 2 * 86_400_000), to: todayLocal() });
  return r.events;
}

/** Every row including deleted ones, straight from the mock's store. */
export async function allServerRows(request: APIRequestContext): Promise<BabyEvent[]> {
  const r = await api(request, { action: 'list', from: localDate(Date.now() - 2 * 86_400_000), to: todayLocal() });
  return r.events;
}

/** Walks through first-run setup on a fresh browser profile. */
export async function install(page: Page, who: 1 | 2 = 1): Promise<void> {
  // (F27) a test that set settings first (feeding, sex, date of birth...) gets the joining screen, which saves nothing: save
  // the names the old install screen saved, then only say who this phone is
  const before = (await api(page.request, { action: 'settings' })).settings;
  if (!isNewFamily(before)) {
    await api(page.request, { action: 'settings', set: { parents: ['Parent One', 'Parent Two'], babyName: 'Baby' } });
    await installExisting(page, who);
    return;
  }
  await page.goto('/');
  await page.getByTestId('setup-code').fill(CODE);
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('install-step2')).toBeVisible();
  await page.getByTestId('name-1').fill('Parent One');
  await page.getByTestId('name-2').fill('Parent Two');
  await page.getByTestId('name-baby').fill('Baby');
  await page.getByTestId('ob-sex-boy').click(); // (F27) required for a new family
  await page.getByTestId(`me-${who}`).click();
  await agreeIfAsked(page); // (F34) with the consent flag on, the box is required before "סיום"
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await firstSyncDone(page); // first-run syncing is done
}

/** Sets up a device that is already installed against a server whose family is set up: (F27) it only says who it is. */
export async function installExisting(page: Page, who: 1 | 2 = 2): Promise<void> {
  await page.goto('/');
  await page.getByTestId('setup-code').fill(CODE);
  await page.getByTestId('connect').click();
  await expect(page.getByTestId('install-step2')).toBeVisible();
  await page.getByTestId(`me-${who}`).click();
  await agreeIfAsked(page); // (F34) with the consent flag on, the box is required before "סיום"
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await firstSyncDone(page);
}

/**
 * The first sync after setup has landed (the engine saved its time). (F27) The joining screen sends nothing, so the sync
 * banner may not have come up yet when Home shows: waiting for it to be hidden passed at once and a test went on before the
 * data was there (slow mock in CI).
 */
export async function firstSyncDone(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    try {
      localStorage.setItem('bl.probe', '1'); // a phone that keeps nothing (a test blocks storage) has nothing to wait for
      localStorage.removeItem('bl.probe');
    } catch {
      return true;
    }
    return JSON.parse(localStorage.getItem('bl.state.v1') ?? '{}').lastSync != null;
  });
  await expect(page.getByTestId('banner-sync')).toBeHidden();
}

/** Forgets the requests seen so far (the data stays). */
export async function resetCalls(request: APIRequestContext): Promise<void> {
  await request.get(`${MOCK}/__control?forget=1`);
}

/**
 * What the mock server received since the last reset, in order: the action; a `sync` also says how many operations it carried
 * and whether the answer carried the list or only the changes ("sync", "sync:2", "sync+list", "sync:1+list", "sync+changes").
 */
export async function actionsSeen(request: APIRequestContext): Promise<string[]> {
  return (await (await request.get(`${MOCK}/__calls`)).json()) as string[];
}

/** Chooses a day the way the phone's own date picker would: by setting the date input's value. */
export async function pickDate(page: Page, testId: string, date: string): Promise<void> {
  await page.getByTestId(testId).fill(date);
}

/** (owner, F24, 6 Dec) Settings is a list of categories: open the tab, go back to the list if a category is open, open this one. */
export async function openSettings(page: Page, cat: 'family' | 'feeding' | 'activity' | 'medicines' | 'behaviour' | 'feedback' | 'advanced'): Promise<void> {
  // already in Settings: go through the list, as a parent would (tapping the tab again would start the screen over and lose
  // unsaved edits and messages)
  const inSettings = (await page.getByTestId('settings-menu').isVisible()) || (await page.getByTestId('settings-back').isVisible());
  if (!inSettings) await page.getByTestId('tab-settings').click();
  const back = page.getByTestId('settings-back');
  if (await back.isVisible()) await back.click();
  await page.getByTestId(`set-${cat}`).click();
  // (owner, 6 Dec) the medicines category is the medicines screen itself
  // (owner, 7 Dec) and the feedback category is the feedback screen itself
  await page.getByTestId(cat === 'medicines' ? 'medicines' : cat === 'feedback' ? 'feedback' : `sect-${cat}`).waitFor();
}

/** (F24) Where an arrow's ink sits: a mark pointing right has its middle row further right than its top and bottom. An RTL
 * line mirrors ‹ and ›, so arrows are tested by their ink in an element screenshot, never by their text. */
export async function pointsRight(page: Page, b: Locator): Promise<boolean> {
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
}

/** (feedback #14) `install` saves the name "Baby"; for tests of the words without a name, the default name ("התינוק") again. */
export async function forgetBabyName(page: Page, request: APIRequestContext): Promise<void> {
  await api(request, { action: 'settings', set: { babyName: 'התינוק' } });
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('banner-sync')).toBeHidden();
}

/** (F32) the edit form's category of each kind; a medicine (`vitamin_d`, `med-<id>`) is under 'meds' */
const KIND_CAT: Record<string, string> = { feed_left: 'feed', feed_right: 'feed', bottle_expressed: 'feed', bottle_formula: 'feed', wet: 'diaper', poop: 'diaper', both: 'diaper', sleep: 'sleep', pump_left: 'pump', pump_right: 'pump', pump_both: 'pump', tummy: 'tummy' };
/** categories with one option: the tile itself chooses it (no `kind-<kind>` button) */
const SINGLE = ['sleep', 'tummy'];

/** (F32) Chooses a kind in the edit form: its category tile (when another is on), then its option (`kind-<kind>`). */
export async function pickKind(page: Page, kind: string): Promise<void> {
  const cat = KIND_CAT[kind] ?? 'meds';
  const tile = page.getByTestId(`cat-${cat}`);
  if ((await tile.getAttribute('aria-checked')) !== 'true') await tile.click();
  await expect(tile).toHaveAttribute('aria-checked', 'true');
  if (!SINGLE.includes(cat)) await page.getByTestId(`kind-${kind}`).click();
}
