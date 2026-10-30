// Render the favicon comparison: each variant at 16 CSS px with DPR 1/1.25/1.5/2, light and dark colour schemes,
// then compose the board. Headless Chrome can't capture native tab UI, so tabs are simulated (favicon-compare.html).
// Run: PW_DIR=<dir containing node_modules/playwright-core> node docs/brand/logo/favicon-compare.mjs
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(path.join(process.env.PW_DIR ?? '.', 'x.js'))('playwright-core');
const here = path.dirname(fileURLToPath(import.meta.url));
const page = 'file://' + path.join(here, 'favicon-compare.html');
const out = path.join(here, '../screenshots/logo/compare');
mkdirSync(out, { recursive: true });
const size = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const browser = await chromium.launch({ channel: 'chrome' });
let bad = 0;
for (const scheme of ['light', 'dark']) {
  for (const dpr of [1, 1.25, 1.5, 2]) {
    const ctx = await browser.newContext({ deviceScaleFactor: dpr, colorScheme: scheme, viewport: { width: 760, height: 80 } });
    const p = await ctx.newPage();
    await p.goto(`${page}?mode=strip&theme=${scheme}`); await p.waitForTimeout(300);
    await p.locator('.strip').screenshot({ path: path.join(out, `strip-${scheme}-${dpr}x.png`) });
    for (const v of ['ticked', 'tickless', 'png']) {
      await p.goto(`${page}?mode=icon&v=${v}&theme=${scheme}`); await p.waitForTimeout(200);
      const f = path.join(out, `icon-${v}-${scheme}-${dpr}x.png`);
      await p.locator('#icon').screenshot({ path: f });
      const [w, h] = size(f), want = Math.round(16 * dpr);
      if (w !== want || h !== want) { bad++; console.log(`FAIL ${f}: ${w}x${h}, want ${want}`); }
    }
    await ctx.close();
  }
}
const ctx = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 1600, height: 900 } });
const p = await ctx.newPage();
await p.goto(`${page}?mode=board`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
await p.locator('.board').screenshot({ path: path.join(here, '../screenshots/logo/favicon-compare-board.png') });
await browser.close();
console.log(bad ? `${bad} icon captures had the wrong size` : 'all 24 icon captures are 16/20/24/32 device px; board written');
process.exit(bad ? 1 : 0);
