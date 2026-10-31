// Export logo PNGs from logo-board.html (?view=export) with real transparency, then verify them.
// Run: PW_DIR=<dir containing node_modules/playwright-core> node docs/brand/logo/export-png.mjs [part of a file name]
// With an argument, only the matching files are exported (`4x` for the press lockups).
// Uses the installed Google Chrome (channel "chrome"); no browser download.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(path.join(process.env.PW_DIR ?? '.', 'x.js'))('playwright-core');
const here = path.dirname(fileURLToPath(import.meta.url));
const board = 'file://' + path.join(here, 'logo-board.html');
const out = (f) => path.join(here, 'png', f);

// [what, size, file, transparent, pixel ratio]; size = px for marks/icons, font-size for lockups
const jobs = [
  // <= 24px: small tickless mark (full-bleed sheet, so these are opaque by design)
  ['mark', 16, 'psa-mark-16.png', false],
  ['mark', 24, 'psa-mark-24.png', false],
  // >= 32px: mark with crop marks (hinted 32/48, master from 64), transparent
  ...[32, 48, 64, 180, 192, 512].map((n) => ['mark', n, `psa-mark-${n}.png`, true]),
  ['reversed', 64, 'psa-mark-reversed-64.png', true],
  ['reversed', 512, 'psa-mark-reversed-512.png', true],
  ['mono-ink', 512, 'psa-mark-mono-ink-512.png', true],
  // favicon PNG fallbacks on opaque paper tiles (visible on light and dark tabs): 16 and 32 (the 2× tab icon) small, 48 with crop marks
  ...[16, 32, 48].map((n) => ['fav-tile', n, `psa-favicon-tile-${n}.png`, false]),
  // Apple touch icon (180) and PWA icons (192/512): opaque paper tiles
  ...[180, 192, 512].map((n) => ['app-icon', n, `psa-app-icon-${n}.png`, false]),
  ['avatar', 512, 'psa-social-avatar-512.png', false],
  ['lockup-h', 48, 'psa-lockup-horizontal.png', true],
  ['lockup-h-rev', 48, 'psa-lockup-horizontal-reversed.png', true],
  ['lockup-s', 48, 'psa-lockup-stacked.png', true],
  // The same lockups at 4× pixel density, for print and press (ticket 46)
  ['lockup-h', 48, 'psa-lockup-horizontal-4x.png', true, 4],
  ['lockup-h-rev', 48, 'psa-lockup-horizontal-reversed-4x.png', true, 4],
  ['lockup-s', 48, 'psa-lockup-stacked-4x.png', true, 4],
];

// PNG facts: size, colour type, and alpha of pixel (0,0). For the first pixel every filter type reduces to the raw bytes.
function inspect(file) {
  const b = readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), colourType = b[25];
  const idat = [];
  for (let o = 8; o < b.length; ) {
    const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8);
    if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  return { w, h, colourType, cornerAlpha: colourType === 6 ? raw[4] : 255 };
}

const browser = await chromium.launch({ channel: 'chrome' });
const pages = {};
const pageAt = async (ratio) =>
  (pages[ratio] ??= await browser.newPage({ deviceScaleFactor: ratio, viewport: { width: 1600, height: 1200 } }));
let bad = 0;
for (const [what, size, file, transparent, ratio = 1] of jobs.filter(([, , file]) => file.includes(process.argv[2] ?? ''))) {
  const page = await pageAt(ratio);
  await page.goto(`${board}?view=export&what=${what}&size=${size}`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#export').screenshot({ path: out(file), omitBackground: transparent });
  const r = inspect(out(file));
  const sizeOk = what.startsWith('lockup') || (r.w === size && r.h === size);
  const alphaOk = !transparent || (r.colourType === 6 && r.cornerAlpha === 0);
  if (!sizeOk || !alphaOk) bad++;
  console.log(`${file.padEnd(36)} ${r.w}x${r.h} colourType=${r.colourType} cornerAlpha=${r.cornerAlpha} ${sizeOk && alphaOk ? 'ok' : 'FAIL'}`);
}
await browser.close();
console.log(bad ? `${bad} failed` : 'all exports verified');
process.exit(bad ? 1 : 0);
