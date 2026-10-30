// Accessibility (axe-core) + horizontal-overflow check for the brand HTML pages.
// Exits 1 on any axe violation or any page wider than its viewport.
//
// Run (no repo dependencies yet; uses the installed Google Chrome):
//   npm i --prefix "$TMPDIR/pw" playwright-core@1.56.1
//   PW_CORE="$TMPDIR/pw/node_modules/playwright-core/index.mjs" node docs/brand/tools/axe-check.mjs [page.html ...]
// With no arguments it checks both Gate A concept prototypes. Arguments may be repo-relative files or http(s) URLs.
// Pages that load the external icon sprite need http: `python3 -m http.server 8765 -d docs/brand` and pass http://localhost:8765/... URLs.
// axe-core 4.10.2 is injected from cdnjs (network needed), with the WCAG 2.0–2.2 A/AA and best-practice tags.

import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const { chromium } = await import(process.env.PW_CORE || 'playwright-core');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const pages = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ['docs/brand/prototypes/concept-a-printed-atlas.html', 'docs/brand/prototypes/concept-b-workshop-index.html'];
// [query, width, height]: the comps of the Gate A prototypes, light and dark.
const cases = [
  ['comp=home', 1440, 900], ['comp=explore', 1440, 900], ['comp=profile', 1440, 900], ['comp=states', 1440, 900],
  ['comp=ig', 1080, 1350], ['comp=home', 390, 844], ['comp=explore', 390, 844], ['comp=explore&state=map', 390, 844],
  ['comp=profile', 390, 844], ['comp=states', 390, 844], ['comp=home', 360, 780], ['comp=profile', 768, 1024],
  ['comp=explore&theme=dark', 1440, 900], ['comp=profile&theme=dark', 1440, 900], ['comp=states&theme=dark', 1440, 900],
  ['comp=home&theme=dark', 390, 844],
];
// Validation pages ignore the Gate A `comp=` params, so they get 7 distinct views instead (5 widths light, 2 dark).
const genericCases = [['theme=light', 1440, 900], ['theme=light', 1280, 800], ['theme=light', 768, 1024], ['theme=light', 390, 844],
  ['theme=light', 360, 780], ['theme=dark', 1440, 900], ['theme=dark', 390, 844]];
// The social and logo review boards hold fixed-size artboards (1080px) and a 1440px nav mock. They are desktop review sheets,
// not product pages, so they are checked at desktop widths only. The artboards themselves are verified as PNGs at exact size.
const boardCases = [['theme=light', 1440, 900], ['theme=light', 1280, 800], ['theme=dark', 1440, 900]];
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

const browser = await chromium.launch({ channel: 'chrome' });
let failures = 0;
for (const file of pages) {
  const url = /^https?:/.test(file) ? file : pathToFileURL(path.join(repo, file)).href;
  for (const [query, width, height] of (/(logo-board|social)\.html|\/review\//.test(file) ? boardCases : /\/(validation|system|logo)\//.test(file) ? genericCases : cases)) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${url}${url.includes('?') ? '&' : '?'}${query}`);
    await page.waitForTimeout(1200);
    await page.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js' });
    const result = await page.evaluate((t) => axe.run(document, { runOnly: { type: 'tag', values: t } }), tags);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const bad = result.violations.length + (overflow > 0 ? 1 : 0);
    failures += bad;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${path.basename(file)} ?${query} @${width}: ${result.violations.length} axe violations, overflow ${overflow}px`
      + result.violations.map((v) => `\n     - ${v.id} [${v.impact}] ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`).join(''));
    await page.close();
  }
}
await browser.close();
console.log(failures ? `${failures} failing checks` : 'All pages: 0 axe violations, no horizontal overflow.');
process.exit(failures ? 1 : 0);
