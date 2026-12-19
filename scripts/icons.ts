// App-Icons (PNG) aus public/icon.svg erzeugen – nach Aenderungen am Logo: `npm run icons`.
// Nutzt den Chromium von Playwright (lokal ggf. mit E2E_CHROMIUM=<pfad>). Ecken bleiben eckig: iOS/Android runden selbst.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const root = join(import.meta.dirname, '..');
// abgerundete Ecken entfernen (volle Flaeche, „maskable“ verlangt das)
const svg = readFileSync(join(root, 'public/icon.svg'), 'utf8').replace(/ rx="\d+"/, '');
const browser = await chromium.launch(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {});
const page = await browser.newPage();
for (const [file, size] of [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
] as const) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: join(root, 'public', file), omitBackground: false });
  console.log(`✔ public/${file} (${size}×${size})`);
}
await browser.close();
