// Renders the Vinyl Mode icon (a black record with a lavender label) to PNG at
// every size the add-on and the web app need. Run: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <radialGradient id="g" cx="50%" cy="50%" r="50%">
      <stop offset="0.36" stop-color="#151518"/><stop offset="0.37" stop-color="#0c0c0e"/>
      <stop offset="0.96" stop-color="#141417"/><stop offset="1" stop-color="#0a0a0c"/>
    </radialGradient>
    <linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8b0f7"/><stop offset="1" stop-color="#6f64e6"/></linearGradient>
  </defs>
  <circle cx="64" cy="64" r="62" fill="url(#g)"/>
  <circle cx="64" cy="64" r="50" fill="none" stroke="#fff" stroke-opacity="0.07" stroke-width="1.5"/>
  <circle cx="64" cy="64" r="38" fill="none" stroke="#fff" stroke-opacity="0.07" stroke-width="1.5"/>
  <path d="M64 6 A58 58 0 0 1 116 40" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="5" stroke-linecap="round"/>
  <circle cx="64" cy="64" r="22" fill="url(#l)"/>
  <circle cx="64" cy="64" r="3.2" fill="#0c0c0e"/>
</svg>`;

const out = [
  ...[16, 32, 48, 128].map((s) => [s, `extension/icons/icon-${s}.png`]),
  [180, 'public/apple-touch-icon.png'],
  [192, 'public/icon-192.png'],
  [512, 'public/icon-512.png'],
];

const browser = await chromium.launch();
for (const [size, path] of out) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path, omitBackground: true });
  await page.close();
  console.log(path);
}
await browser.close();
