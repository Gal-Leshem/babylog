import { expect, test, type Locator, type Page } from '@playwright/test';
import { install, nowLocal, openSettings, resetServer, seed } from './helpers';

// (owner, 25 Dec 2026) A long press marked the text of the screen, as on a web page. Nothing is selectable now, except the
// fields and the texts worth copying. A double click selects a word by the same rule (`user-select`) as iOS's long press.
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const picked = async (page: Page, at: Locator) => {
  await page.evaluate(() => getSelection()?.removeAllRanges());
  await at.dblclick();
  return page.evaluate(() => getSelection()?.toString().trim() ?? '');
};
/** The rule itself, for texts where a click does something (a row that opens). */
const rule = (at: Locator) => at.evaluate((el) => getComputedStyle(el).userSelect);

test('the screen\'s own text is not selected: headings, tabs, buttons, rows', async ({ page, request }) => {
  await seed(request, [{ type: 'feed', detail: 'left', start: nowLocal(-30), end: nowLocal(-15), note: 'NOTE' }]);
  await install(page);
  expect(await rule(page.getByTestId('tab-summary'))).toBe('none');
  await page.getByTestId('tab-history').click();
  const row = page.getByTestId('history-row').first();
  expect(await rule(row)).toBe('none');
  expect(await rule(row.locator('.hl'))).toBe('none');
  expect(await rule(row.locator('.note'))).toBe('text'); // a note is the parents' own words
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-visit').click();
  expect(await picked(page, page.getByTestId('visit-empty'))).toBe('');
});

test('text worth copying is still selected: a typed field, a question for the doctor, an invitation\'s code', async ({ page }) => {
  await install(page);
  await page.getByTestId('tab-summary').click();
  await page.getByTestId('view-visit').click();
  await page.getByTestId('visit-text').fill('Question');
  await page.getByTestId('visit-text').dblclick();
  expect(await page.getByTestId('visit-text').evaluate((el) => (el as HTMLTextAreaElement).selectionEnd - (el as HTMLTextAreaElement).selectionStart)).toBe(8);
  expect(await rule(page.getByTestId('visit-text'))).toBe('text');
  await page.getByTestId('visit-add').click();
  const q = page.getByTestId('visit-q').first();
  expect(await picked(page, q.locator('.vt > span'))).toBe('Question');
  expect(await rule(q.locator('small'))).toBe('none');
  await openSettings(page, 'family');
  await page.getByTestId('people-add-open').click();
  await page.getByTestId('people-submit').click();
  expect(await picked(page, page.getByTestId('people-code-text'))).not.toBe('');
  expect(await rule(page.getByTestId('people-copy'))).toBe('none');
});

test('an error, a feedback and the privacy texts are still selected, a button inside them is not', async ({ page }) => {
  await install(page);
  const rules = await page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = '<p class="err">x<button>y</button></p><div class="fbbody"><bdi>x</bdi></div><div class="privacy"><p>x</p></div><div class="psum"><p>x</p><button>y</button></div><article class="pdoc"><p>x</p></article>';
    document.body.append(box);
    const of = (s: string) => getComputedStyle(box.querySelector(s)!).userSelect;
    const r = ['.err', '.fbbody bdi', '.privacy p', '.psum p', '.pdoc p', '.err button', '.psum button'].map(of);
    box.remove();
    return r;
  });
  expect(rules).toEqual(['text', 'text', 'text', 'text', 'text', 'none', 'none']);
});

test('iOS reads only the -webkit- name: it is in the built styles', async ({ page, request }) => {
  await install(page);
  const href = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="stylesheet"]')!.href);
  const css = await (await request.get(href)).text();
  expect(css).toMatch(/body[^{}]*\{[^}]*-webkit-user-select:\s*none/);
  expect(css).toMatch(/textarea[^{}]*\{[^}]*-webkit-user-select:\s*text/);
});
