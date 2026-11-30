// Loopback server and screenshot runner for the ticket 09 and 10 validation designs (../globe/capture.mjs, ./capture.mjs).
// Serves only what the pages need from the repository: docs/brand (pages, atlas.css, icons, map data), the app's font
// files and MapLibre's dist folder. Nothing else (no .env, no source) is reachable. Chromium renders WebGL with
// SwiftShader, as docs/brand/review/capture.mjs does.
import http from 'node:http';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const ALLOW = ['docs/brand/', 'node_modules/maplibre-gl/dist/', 'app/fonts/'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/geo+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

export function serve(port = 0) {
  const server = http.createServer((req, res) => {
    const rel = path.posix.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
    const file = path.join(ROOT, rel);
    const ok = ALLOW.some((p) => rel.startsWith(p)) && !rel.split('/').some((s) => s.startsWith('.')) && TYPES[path.extname(rel)];
    try { if (!ok || !statSync(file).isFile()) throw 0; } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(rel)], 'cache-control': 'no-store' });
    createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ base: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}

export const VIEWPORTS = [['1440x900', 1440, 900], ['390x844', 390, 844], ['844x390', 844, 390]];

/** Screenshots page?view=V for every view, viewport and theme into outDir as V-WxH-theme.png. Returns the error list. */
export async function capture({ page: pagePath, views, outDir, only }) {
  const { chromium } = await import('@playwright/test');
  const { base, close } = await serve();
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [], files = [];
  for (const view of views) for (const [vp, width, height] of VIEWPORTS) for (const theme of ['light', 'dark']) {
    const name = `${view}-${vp}-${theme}.png`;
    if (only && !name.includes(only)) continue;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
    await page.goto(`${base}${pagePath}?view=${view}`, { waitUntil: 'load' });
    await page.waitForSelector('html[data-ready]', { timeout: 60000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outDir, name), animations: 'disabled' });
    files.push(name);
    await ctx.close();
  }
  await browser.close();
  close();
  return { errors, files };
}
