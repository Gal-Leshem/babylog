import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

/**
 * (F25) Makes the app's icon files from the drawn sources: every `docs/design/icons/<batch>/<id>.png` (512 px, cut and
 * cleaned from the image chat's sheets) becomes `src/app/icons/<id>.webp`, 120 px (the largest icon on screen is about 36 px,
 * so three times that, a little over). A new drawn icon: put its PNG in a batch folder, run `npx tsx scripts/icons-build.ts`,
 * add its emoji to `EMOJI_ICON` in `src/app/icons.ts` and take it off the missing list in `docs/design/icons/INVENTORY.md`.
 */
const SIZE = 120;
const QUALITY = 0.88;
const DIRS = readdirSync('docs/design/icons', { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^batch/.test(d.name))
  .map((d) => `docs/design/icons/${d.name}`);

const browser = await chromium.launch();
const page = await browser.newPage();
let n = 0;
for (const dir of DIRS) {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.png'))) {
    const src = `data:image/png;base64,${readFileSync(`${dir}/${f}`).toString('base64')}`;
    const data = await page.evaluate(
      async ({ src, size, quality }) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d')!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, size, size);
        return c.toDataURL('image/webp', quality);
      },
      { src, size: SIZE, quality: QUALITY },
    );
    writeFileSync(`src/app/icons/${f.replace(/\.png$/, '.webp')}`, Buffer.from(data.split(',')[1]!, 'base64'));
    n++;
  }
}
await browser.close();
console.log(`${n} icons written`);
