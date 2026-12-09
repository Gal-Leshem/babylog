import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

/**
 * (F25, owner 9 Dec) Renders the app icon (the sleepy moon cradling a swaddled baby, drawn with an image model) from its
 * source `docs/design/icons/appicon/appicon-1024.png` to the PNG files in public/. The maskable icon (Android crops it to a
 * circle) shrinks the picture into the middle and continues the background: the picture's own left-edge column (its
 * vertical gradient) stretched across the square.
 */
const SOURCE = 'docs/design/icons/appicon/appicon-1024.png';
const src = `data:image/png;base64,${readFileSync(SOURCE).toString('base64')}`;

const jobs: [string, number, number][] = [
  ['public/icon-512.png', 512, 1],
  ['public/icon-192.png', 192, 1],
  ['public/apple-touch-icon.png', 180, 1],
  ['public/icon-maskable-512.png', 512, 0.78],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, scale] of jobs) {
  const data = await page.evaluate(
    async ({ src, size, scale }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 2, 0, 1, img.height, 0, 0, size, size); // the background's gradient, edge to edge
      const s = size * scale;
      if (scale === 1) g.drawImage(img, 0, 0, size, size);
      else {
        // the shrunk picture's edges fade into the stretched background, so no square seam shows inside the circle
        const o = document.createElement('canvas');
        o.width = o.height = s;
        const og = o.getContext('2d')!;
        og.drawImage(img, 0, 0, s, s);
        og.globalCompositeOperation = 'destination-out';
        const f = s * 0.12;
        for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [
          [0, 0, f, 0, 0, 0, f, s], [s, 0, s - f, 0, s - f, 0, f, s], [0, 0, 0, f, 0, 0, s, f], [0, s, 0, s - f, 0, s - f, s, f],
        ] as const) {
          const gr = og.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, 'rgba(0,0,0,1)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          og.fillStyle = gr;
          og.fillRect(rx, ry, rw, rh);
        }
        g.drawImage(o, (size - s) / 2, (size - s) / 2);
      }
      return c.toDataURL('image/png');
    },
    { src, size, scale },
  );
  writeFileSync(file, Buffer.from(data.split(',')[1]!, 'base64'));
}
await browser.close();
console.log('icons written');
