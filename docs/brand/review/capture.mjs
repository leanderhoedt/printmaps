// D-025 visual review board: captures real browser renders of the validation pages (playwright-core + the installed
// Chrome, WebGL via SwiftShader, pages served over http), crops interactive states and every rendered PREPTA occurrence,
// measures them, and writes docs/brand/review/index.html. It never edits the pages it captures.
//
// Run:
//   npm i --prefix "$TMPDIR/pw" playwright-core@1.56.1
//   PW_CORE="$TMPDIR/pw/node_modules/playwright-core/index.mjs" node docs/brand/review/capture.mjs           # capture + board
//   PW_CORE=… node docs/brand/review/capture.mjs --board                                                     # board only
// The board also renders review/axe-results.txt when present (output of docs/brand/tools/axe-check.mjs).

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const brand = path.resolve(here, '..');
const OUT = path.join(here, 'shots');
const PORT = Number(process.env.PORT || 8796), BASE = `http://127.0.0.1:${PORT}/`;
const boardOnly = process.argv.includes('--board');
const dims = (file) => { const b = readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length }; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!boardOnly) await capture();
writeBoard();

/* ============================== capture ============================== */
async function capture() {
  const { chromium } = await import(process.env.PW_CORE || 'playwright-core');
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const srv = spawn('python3', ['-I', '-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', brand], { stdio: 'ignore' });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + 'validation/landing/index.html')).ok) break; } catch {} await sleep(100); }
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const shots = [], prepta = [], errors = [];

  async function open(url, w, h, o = {}) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    if (o.block) await ctx.route(/unpkg\.com\/maplibre-gl/, (r) => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    if (o.live) { await page.waitForSelector('.lp-map.is-live', { timeout: 30000 }); await idle(page); }
    else if (o.block) await page.waitForSelector('.lp-map.is-failed', { timeout: 15000 });
    else await sleep(500);
    return page;
  }
  const idle = (page) => page.evaluate(() => new Promise((res) => { const m = window.__psa && window.__psa.map; if (!m) return res(); m.once('idle', res); m.triggerRepaint(); }));
  // Scroll an element to just below the sticky header (phones), then let the map settle.
  async function scrollTo(page, sel) {
    await page.evaluate((s) => { const el = document.querySelector(s), hd = document.querySelector('.site-header'); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - (hd ? hd.offsetHeight : 0)); }, sel);
    await sleep(350);
    await idle(page);
  }
  const hittable = (page, sel) => page.evaluate((s) => {
    for (const el of document.querySelectorAll(s)) {
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (r.width && y > 80 && el.contains(document.elementFromPoint(x, y))) return { x, y };
    }
    return null;
  }, sel);
  async function snap(page, file, meta, el) {
    const p = path.join(OUT, file);
    if (el) await (typeof el === 'string' ? page.locator(el).first() : el).screenshot({ path: p, animations: 'disabled' });
    else await page.screenshot({ path: p, animations: 'disabled' });
    const d = dims(p);
    const vp = page.viewportSize();
    if (!el && (d.w !== vp.width || d.h !== vp.height)) errors.push(`${file}: ${d.w}×${d.h} ≠ viewport ${vp.width}×${vp.height}`);
    shots.push({ file, ...d, ...meta });
  }
  async function shoot(file, url, w, h, meta, o = {}) {
    const page = await open(url, w, h, o);
    if (o.prep) await o.prep(page);
    await snap(page, file, { vp: o.el ? `element crop · ${w} wide` : `${w}×${h}`, url, ...meta }, o.el);
    await page.context().close();
  }

  /* ---------- landing ---------- */
  const L = 'validation/landing/';
  const PHONES = [[375, 812, '375'], [390, 844, '390'], [320, 640, '320'], [430, 932, '430'], [375, 560, '375x560']];
  // Sheet snaps through the real handle (keyboard: ↑ near-full, ↓ peek), then let the map settle.
  const handle = (key) => async (p) => { await p.focus('.lp-results .sheet__handle'); await p.keyboard.press(key); await p.evaluate(() => document.activeElement.blur()); await sleep(450); await idle(p); };
  const tapMarker = async (p) => { const m = await hittable(p, '#map button.marker'); if (!m) throw new Error('no tappable marker'); await p.mouse.click(m.x, m.y); await sleep(500); await idle(p); };
  await shoot('landing-1440-initial.png', L + 'index.html', 1440, 900, { group: 'landing', state: 'Initial view, live map (Belgium)' }, { live: true });
  await shoot('landing-1440-ghent-d10.png', L + 'index.html?city=ghent&select=D10', 1440, 900, { group: 'landing', state: 'Ghent, D10 selected: city precision, dashed marker without area circle, list 08 at “≈ 4.7 km · approximate (city-level location)” (D-028)' }, { live: true, prep: (p) => p.waitForSelector('.maplibregl-popup') });
  await shoot('landing-1440-ghent-d01.png', L + 'index.html?city=ghent&select=D01', 1440, 900, { group: 'landing', state: 'Ghent city zoom on the OpenStreetMap extract, D01 selected (list 01, 2.0 km)' }, { live: true, prep: (p) => p.waitForSelector('.maplibregl-popup') });
  await shoot('landing-1440-d10-card.png', L + 'index.html?city=ghent&select=D10', 1440, 900, { group: 'landing', state: 'D10 result card: approximate-location note and the D-028 distance label' }, { live: true, el: '#results-list [data-shop="D10"]', prep: (p) => p.waitForSelector('.maplibregl-popup') });
  for (const [w, h, tag] of PHONES) {
    await shoot(`landing-${tag}-initial.png`, L + 'index.html', w, h, { group: 'mapfirst', state: `First screen: full-bleed live map, H1 + search overlay, sheet at half${h < 600 ? ' (short height)' : ''}` }, { live: true });
  }
  await shoot('landing-375-menu.png', L + 'index.html', 375, 812, { group: 'mobile', state: 'Menu open' }, { live: true, prep: (p) => p.click('.site-header__menu') });
  await shoot('landing-375-sheet-peek.png', L + 'index.html', 375, 812, { group: 'mapfirst', state: 'Sheet at peek (handle, ↓): count + first card row; zoom, locate and attribution ride above the sheet' }, { live: true, prep: handle('ArrowDown') });
  await shoot('landing-375-sheet-full.png', L + 'index.html', 375, 812, { group: 'mapfirst', state: 'Sheet at near-full (handle, ↑): a map strip with the switch, zoom, locate and attribution stays above the sheet' }, { live: true, prep: handle('ArrowUp') });
  await shoot('landing-375-marker-selected.png', L + 'index.html', 375, 812, { group: 'mapfirst', state: 'Marker tapped: sheet at half, its card scrolled into view and highlighted' }, { live: true, prep: tapMarker });
  await shoot('landing-390-dark.png', L + 'index.html?theme=dark', 390, 844, { group: 'mobile', state: 'Dark theme, first screen' }, { live: true });

  /* ---------- explore ---------- */
  await shoot('explore-1440-default.png', L + 'explore.html', 1440, 900, { group: 'mapfirst', state: 'Default: Ghent street plate (OpenStreetMap extract), results with D-028 distances, chips, In-house only' }, { live: true });
  await shoot('explore-1280-default.png', L + 'explore.html', 1280, 800, { group: 'mapfirst', state: 'Default at 1280: the chip row wraps instead of overflowing' }, { live: true });
  await shoot('explore-768-default.png', L + 'explore.html', 768, 1024, { group: 'mapfirst', state: 'Default at 768: the chip row wraps instead of overflowing' }, { live: true });
  for (const [w, h, tag] of PHONES) {
    await shoot(`explore-${tag}-default.png`, L + 'explore.html', w, h, { group: 'mapfirst', state: `Default (map-first): one-row Search + Filters, Map | List switch, sheet at half${h < 600 ? ' (short height)' : ''}` }, { live: true });
  }
  // D-031 landscape side panel (approved 2026-10-30): compact results panel left, map right, one compact header row.
  for (const [w, h] of [[844, 390], [667, 375], [740, 360]]) {
    for (const [file, tag] of [['index.html', 'landing'], ['explore.html', 'explore']]) {
      await shoot(`${tag}-${w}x${h}-landscape.png`, L + file, w, h, { group: 'mapfirst', state: `Landscape ${w}×${h} (D-031 side panel): panel with ${tag === 'landing' ? 'H1, ' : ''}search and results on the left, Filters and Map | List beside the search row, map on the right` }, { live: true });
    }
  }
  await shoot('explore-844x390-landscape-selected.png', L + 'explore.html', 844, 390, { group: 'mapfirst', state: 'Landscape 844×390, marker tapped: its card highlighted in the panel, no popover' }, { live: true, prep: tapMarker });
  await shoot('explore-375-peek.png', L + 'explore.html', 375, 812, { group: 'mapfirst', state: 'Sheet at peek (handle, ↓)' }, { live: true, prep: handle('ArrowDown') });
  await shoot('explore-375-full.png', L + 'explore.html', 375, 812, { group: 'mapfirst', state: 'Sheet at near-full (handle, ↑): switch and controls stay on the map strip' }, { live: true, prep: handle('ArrowUp') });
  for (const [w, h, tag] of [[375, 812, '375'], [320, 640, '320'], [430, 932, '430']]) {
    await shoot(`explore-${tag}-list.png`, L + 'explore.html', w, h, { group: 'mapfirst', state: 'List view from the Map | List switch: same query, filters, selection and map position (sheet near-full, view=list)' }, { live: true, prep: async (p) => { await p.click('[data-view-set="list"]'); await sleep(450); } });
  }
  await shoot('explore-375-selected.png', L + 'explore.html', 375, 812, { group: 'mapfirst', state: 'Marker tapped: its card highlighted in the half sheet' }, { live: true, prep: tapMarker });
  await shoot('explore-375-zoomed.png', L + 'explore.html', 375, 812, { group: 'mapfirst', state: 'After + + : street detail, the list follows the view (“in this view”), no false empty state' }, { live: true, prep: async (p) => { for (let i = 0; i < 2; i++) { await p.click('.maplibregl-ctrl-zoom-in'); await sleep(500); await idle(p); } } });
  await shoot('explore-375-vempty.png', L + 'explore.html', 375, 812, { group: 'mapfirst', state: 'Panned to a part of the map without shops: “No shops in this view” + Zoom out / Show all 13' }, { live: true, prep: async (p) => { await p.evaluate(() => window.__psa.map.jumpTo({ center: [3.66, 51.108], zoom: 14.5 })); await p.waitForFunction(() => !document.querySelector('.lp-vempty').hidden); await idle(p); } });
  await shoot('explore-390-dark.png', L + 'explore.html?theme=dark', 390, 844, { group: 'mobile', state: 'Dark theme: street plate and sheet' }, { live: true });
  await shoot('explore-375-filters.png', L + 'explore.html', 375, 812, { group: 'mobile', state: 'Filter sheet open' }, { live: true, prep: async (p) => { await p.click('[data-filters-open]'); await p.waitForSelector('#ex-filters[open]'); } });
  await shoot('explore-375-inhouse-sheet.png', L + 'explore.html', 375, 812, { group: 'mobile', state: 'Filter sheet: In-house only on → live “Show 8 shops”' }, { live: true, prep: async (p) => { await p.click('[data-filters-open]'); await p.locator('#ex-filters .switch').click(); await sleep(300); } });
  await shoot('explore-375-inhouse-results.png', L + 'explore.html', 375, 812, { group: 'mobile', state: 'After closing: “8 shops match in this view”, Filters badge 1 (was 10)' }, { live: true, prep: async (p) => { await p.click('[data-filters-open]'); await p.locator('#ex-filters .switch').click(); await p.keyboard.press('Escape'); await sleep(400); await idle(p); } });
  await shoot('explore-375-empty.png', L + 'explore.html?city=antwerp', 375, 812, { group: 'mobile', state: 'Empty results: Antwerp, then Letterpress chosen in the filter sheet → “No perfect match.” + Clear filters / Add a shop' }, { live: true, prep: async (p) => { await p.click('[data-filters-open]'); await p.click('#ex-filters [data-process="letterpress"]'); await p.keyboard.press('Escape'); await sleep(400); await idle(p); } });
  await shoot('explore-375-empty-deeplink.png', L + 'explore.html?city=antwerp&process=letterpress', 375, 812, { group: 'mobile', state: 'Empty results opened from a deep link: only the empty state shows' }, { live: true });
  await shoot('explore-375-unavailable.png', L + 'explore.html', 375, 812, { group: 'mobile', state: 'Map unavailable (MapLibre CDN blocked): banner over the static Ghent street plate, list filtered to Ghent' }, { block: true });

  /* ---------- profile (validation/profile) ---------- */
  const P = 'validation/profile/';
  await shoot('profile-claimed-1440.png', P + 'profile-claimed.html', 1440, 900, { group: 'brand', state: 'Claimed profile, top' });
  for (const [w, h] of [[375, 812], [390, 844]]) {
    await shoot(`profile-claimed-${w}-top.png`, P + 'profile-claimed.html', w, h, { group: 'mobile', state: 'Claimed profile, top' });
    await shoot(`profile-claimed-${w}-capabilities.png`, P + 'profile-claimed.html', w, h, { group: 'mobile', state: 'Capability section (stacked rows)' }, { prep: (p) => scrollTo(p, '#caps-title') });
    await shoot(`profile-claimed-${w}-share.png`, P + 'profile-claimed.html', w, h, { group: 'mobile', state: 'Share panel' }, { prep: (p) => scrollTo(p, '#share') });
  }
  await shoot('profile-unclaimed-375.png', P + 'profile-unclaimed.html', 375, 812, { group: 'mobile', state: 'Unclaimed profile, top' });

  /* ---------- claim (validation/claim) ---------- */
  const C = 'validation/claim/claim.html?step=';
  await shoot('claim-entry-1440.png', C + 'entry', 1440, 900, { group: 'brand', state: 'Claim entry (?step=entry)' });
  await shoot('claim-evidence-1440.png', C + 'evidence', 1440, 900, { group: 'brand', state: 'Evidence step, top (?step=evidence)' });
  await shoot('claim-dashboard-1440.png', C + 'dashboard', 1440, 900, { group: 'brand', state: 'Owner dashboard, top (?step=dashboard)' });
  await shoot('claim-evidence-375-errors.png', C + 'evidence', 375, 812, { group: 'mobile', state: 'Evidence step with the error summary and field error' }, { prep: (p) => scrollTo(p, '.error-summary') });
  await shoot('claim-dashboard-375-prepta.png', C + 'dashboard', 375, 812, { group: 'mobile', state: 'Dashboard: “Provided by PREPTA” resource panel' }, { prep: (p) => scrollTo(p, '.resource-panel') });

  /* ---------- logo: nav lockups in context + sprite rasters ---------- */
  for (const [w, h] of [[1440, 900], [390, 844], [375, 812]]) {
    for (const theme of ['light', 'dark']) {
      await shoot(`nav-${w}-${theme}.png`, L + `index.html?static=1&theme=${theme}`, w, h, { group: 'logo', state: `Site header lockup, ${theme}` }, { el: '#top-header' });
    }
  }
  for (const theme of ['light', 'dark']) {
    const page = await open(`review/logo-raster.html?theme=${theme}`, 400, 200);
    for (const n of [16, 32, 64]) await snap(page, `logo-${n}-${theme}.png`, { group: 'logo', vp: `${n}×${n} element`, url: `review/logo-raster.html?theme=${theme}`, state: `Sprite mark at ${n}px, ${theme} page (as the pages render it)` }, `#m${n}`);
    await page.context().close();
  }

  /* ---------- interactive states (design-system gallery) ---------- */
  const G = (label) => (page) => page.locator('.g-spec').filter({ has: page.locator('h3.g-label', { hasText: label }) }).first();
  const states = [
    ['states-buttons', 'Buttons: variant × state (default, hover, focus-visible, pressed, disabled, loading)', G('Variant × state')],
    ['states-chips', 'Filter chips: off, hover, focus, on (pressed), disabled', G('Chips · off')],
    ['states-switch', 'Switch: off, on, focus, disabled', G('Toggle switch')],
    ['states-markers', 'Map markers: default, hover, focus, selected, approximate; clusters', G('Markers · default')],
    ['states-fields', 'Form fields: default, focus, disabled, error', G('Field states')],
    ['states-cards', 'Result cards: default, hover, selected, approximate, loading skeleton', (page) => page.locator('#cards .g-grid').first()],
    ['states-error', 'Error state (search failed)', G('Error (search failed)')],
    ['states-loading', 'Loading list', G('Loading list')],
  ];
  for (const theme of ['light', 'dark']) {
    const page = await open(`system/components.html?theme=${theme}`, 1440, 900);
    await page.addStyleTag({ content: '.site-header{position:relative!important}' });
    for (const [name, state, loc] of states) await snap(page, `${name}-${theme}.png`, { group: 'states', vp: 'element crop · 1440 wide', url: `system/components.html?theme=${theme}`, state: `${state} · ${theme}` }, loc(page));
    await page.context().close();
  }

  /* ---------- PREPTA: every rendered occurrence, measured next to the product name ---------- */
  const scans = [
    ['Landing', L + 'index.html?static=1', 1440, 900],
    ['Explore', L + 'explore.html?static=1', 1440, 900],
    ['Profile, claimed', P + 'profile-claimed.html', 1440, 900],
    ['Profile, claimed · phone menu open', P + 'profile-claimed.html', 375, 812, { menu: true }],
    ['Profile, unclaimed', P + 'profile-unclaimed.html', 1440, 900],
    ['Claim, entry', C + 'entry', 1440, 900],
    ['Claim, entry · phone menu open', C + 'entry', 375, 812, { menu: true }],
    ['Claim, dashboard', C + 'dashboard', 1440, 900],
    ['Logo board', 'logo/logo-board.html', 1440, 900],
    ...['ig-cover', 'ig-feature', 'story', 'story-guides', 'og-home', 'og-city', 'og-shop'].map((a) => [`Social · ${a}`, `validation/social/social.html?asset=${a}`, a.startsWith('og') ? 1200 : 1080, a.startsWith('og') ? 630 : a.startsWith('story') ? 1920 : 1350, { social: true }]),
    ['Design-system gallery', 'system/components.html', 1440, 900],
  ];
  for (const [label, url, w, h, o = {}] of scans) {
    const page = await open(url, w, h);
    if (o.menu) { await page.click('.site-header__menu'); await sleep(200); }
    const found = await page.evaluate(measure, { menuOnly: !!o.menu });
    let i = 0;
    for (const it of found.items) {
      i++;
      await page.evaluate((y) => window.scrollTo(0, y), Math.max(0, it.docY - 200));
      await sleep(80);
      const r = await page.evaluate((sel) => { const el = document.querySelector(sel); const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, it.sel);
      const pad = o.social ? 24 : 16, vp = page.viewportSize();
      const x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
      const clip = { x, y, width: Math.min(vp.width - x, r.w + pad * 2, 560), height: Math.min(vp.height - y, r.h + pad * 2, 320) };   // shown at 1×, never scaled
      const file = `prepta-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${i}.png`;
      await page.screenshot({ path: path.join(OUT, file), clip, animations: 'disabled' });
      prepta.push({ page: label, url, vp: `${w}×${h}`, file, ...dims(path.join(OUT, file)), ...it, brand: found.brand });
    }
    if (!found.items.length) prepta.push({ page: label, url, vp: `${w}×${h}`, none: true, brand: found.brand });
    await page.context().close();
  }

  await browser.close();
  srv.kill();
  writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ captured: new Date().toISOString(), shots, prepta, errors }, null, 1));
  const total = shots.reduce((s, x) => s + x.bytes, 0) + prepta.reduce((s, x) => s + (x.bytes || 0), 0);
  console.log(`${shots.length} shots + ${prepta.filter((p) => p.file).length} PREPTA crops, ${(total / 1048576).toFixed(2)} MB${errors.length ? '\nERRORS:\n  ' + errors.join('\n  ') : ''}`);
  if (errors.length) process.exitCode = 1;
}

// Runs in the page: every visible text node containing "PREPTA", with size, weight, colour and contrast, plus the
// product name ("Print Shop Atlas" wordmark) on the same screen.
function measure({ menuOnly }) {
  const parse = (c) => {
    let m = c.match(/^rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    m = c.match(/^color\(srgb ([^)]+)\)/);
    if (m) { const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number); return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 }; }
    return null;
  };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = ({ r, g, b }) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const visible = (el) => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && el.getBoundingClientRect().width > 0;
  const style = (el) => { const cs = getComputedStyle(el), fg = parse(cs.color), bg = bgOf(el); return { size: parseFloat(cs.fontSize), weight: cs.fontWeight, family: cs.fontFamily.split(',')[0].replace(/"/g, ''), fg: fg && hex(fg), bg: hex(bg), contrast: fg ? Math.round(ratio(fg, bg) * 100) / 100 : null }; };
  // First match wins: the most specific place a mention can sit.
  const WHERE = [['.mobile-nav', 'mobile menu'], ['.site-footer__fine', 'footer fine print'], ['footer', 'footer'], ['.resource-panel', 'owner resource panel (dashboard)'],
    ['.v-note', 'validation note'], ['.share-mini, .share-preview', 'share preview'], ['.lp-facts', 'landing intro: attribution line'], ['.lp-method', 'landing: how the atlas works'],
    ['#solo', 'social artboard'], ['.lockup', 'logo lockup'], ['[data-step="entry"]', 'claim entry'], ['[data-step]', 'claim / dashboard content'], ['.g-section', 'design-system specimen'], ['main', 'page content']];
  let n = 0;
  const items = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode;
    if (!/PREPTA/.test(t.nodeValue)) continue;
    const el = t.parentElement;
    if (!visible(el) || (menuOnly && !el.closest('.mobile-nav'))) continue;
    const block = el.closest('p, li, h1, h2, h3, h4, figcaption, a, button, .resource-panel__label, span') || el;
    if (block.hasAttribute('data-prepta-scan')) continue;   // one row per block, even with several mentions
    block.setAttribute('data-prepta-scan', ++n);
    const r = block.getBoundingClientRect();
    const where = (WHERE.find(([s]) => el.closest(s)) || [0, el.tagName.toLowerCase()])[1];
    items.push({ sel: `[data-prepta-scan="${n}"]`, text: block.textContent.replace(/\s+/g, ' ').trim().slice(0, 160), where, docY: r.top + scrollY, ...style(el) });
  }
  const names = [...document.querySelectorAll('.brand__word, h1, span, div, p')].filter((e) => e.children.length === 0 && e.textContent.trim() === 'Print Shop Atlas' && visible(e));
  const top = names.sort((a, b) => parseFloat(getComputedStyle(b).fontSize) - parseFloat(getComputedStyle(a).fontSize))[0];
  return { items, brand: top ? { text: 'Print Shop Atlas', ...style(top) } : null };
}

/* ============================== board ============================== */
function writeBoard() {
  const man = JSON.parse(readFileSync(path.join(OUT, 'manifest.json'), 'utf8'));
  const S = Object.fromEntries(man.shots.map((s) => [s.file, s]));
  const allBytes = man.shots.reduce((t, s) => t + s.bytes, 0) + man.prepta.reduce((t, s) => t + (s.bytes || 0), 0);
  const fileCount = man.shots.length + man.prepta.filter((p) => p.file).length;
  const fig = (file, cls = '', label = '') => {
    const s = S[file];
    if (!s) throw new Error('missing shot ' + file);
    return `<figure class="rv-shot ${cls}"><img src="shots/${esc(file)}" width="${s.w}" height="${s.h}" alt="${esc(label ? label + ': ' : '')}${esc(s.state)}" loading="lazy"><figcaption>${label ? `<b>${esc(label)}</b> · ` : ''}<code>${esc(file)}</code> · ${esc(s.vp)} · ${esc(s.state)}<span class="rv-px">${s.w}×${s.h} px · <code>${esc(s.url)}</code></span></figcaption></figure>`;
  };
  const beforeMan = path.join(here, 'before', 'manifest.json');
  const BF = existsSync(beforeMan) ? Object.fromEntries(JSON.parse(readFileSync(beforeMan, 'utf8')).shots.map((s) => [s.file, s])) : {};
  const before = (file, cls = '') => {
    const s = BF[file];
    if (!s) throw new Error('missing before shot ' + file);
    return `<figure class="rv-shot ${cls}"><img src="before/${esc(file)}" width="${s.w}" height="${s.h}" alt="Before: ${esc(s.state)}" loading="lazy"><figcaption><b>Before</b> · <code>before/${esc(file)}</code> · ${esc(s.vp)} · ${esc(s.state)}<span class="rv-px">${s.w}×${s.h} px · captured before the P1 round</span></figcaption></figure>`;
  };
  // Before (review/before/, read-only) next to after (review/shots/) for the six P1 issues.
  const PAIRS = [
    ['P1 #2 · Landing, phone first screen', 'landing-375-initial.png', 'landing-375-initial.png', 'rv-phone'],
    ['P1 #2 · Landing, phone map', 'landing-375-map.png', 'landing-375-initial.png', 'rv-phone'],
    ['P1 #2/#3 · Explore, phone, sheet at half', 'explore-375-default.png', 'explore-375-default.png', 'rv-phone'],
    ['P1 #3 · Phone, sheet at near-full', 'landing-375-sheet-full.png', 'landing-375-sheet-full.png', 'rv-phone'],
    ['P1 #2 · Map | List switch', 'explore-375-list.png', 'explore-375-list.png', 'rv-phone'],
    ['P1 #1/#5 · City zoom (Ghent), desktop', 'landing-1440-ghent-d01.png', 'landing-1440-ghent-d01.png', 'rv-wide'],
    ['P1 #4 · D10 (city precision) and its distance', 'landing-1440-ghent-01.png', 'landing-1440-ghent-d10.png', 'rv-wide'],
    ['P1 #1/#5/#6 · Explore, desktop', 'explore-1440-default.png', 'explore-1440-default.png', 'rv-wide'],
  ];
  const ext = (src, caption, cls = '') => {
    const d = dims(path.join(brand, src.replace(/^\.\.\//, '')));
    return `<figure class="rv-shot ${cls}"><img src="${esc(src)}" width="${d.w}" height="${d.h}" alt="${esc(caption)}" loading="lazy"><figcaption><code>${esc(src.replace(/^\.\.\//, ''))}</code> · ${esc(caption)}<span class="rv-px">${d.w}×${d.h} px · reused, not re-captured</span></figcaption></figure>`;
  };
  const row = (...figs) => `<div class="rv-row">${figs.join('')}</div>`;
  const pairsHtml = PAIRS.map(([title, b, a, cls]) => `<h3 class="t-label">${esc(title)}</h3>${row(before(b, cls), fig(a, cls, 'After'))}`).join('\n    ');
  // P1 #6 and D-029: the pre-P1 social exports come from gb-local/main (review/before/social/); the after files are the exports.
  const SB = '../review/before/social/', SA = '../screenshots/social/';
  const extraPairsHtml = [
    ['P1 #6 · Instagram cover: a vermilion “01” read as a rank → identical markers', row(ext(SB + 'ig-cover-1080x1350.png', 'Before (main, pre-P1): cover with a vermilion “01” and a cobalt cluster', 'rv-social'), ext(SA + 'ig-cover-1080x1350.png', 'After: identical unnumbered markers, ink clusters', 'rv-social'))],
    ['P1 #6 · Shop-owned share assets (new): before, the shop OG card was the only per-shop asset', row(ext(SB + 'og-shop-1200x630.png', 'Before (main, pre-P1): shop OG card', 'rv-og'), ext(SA + 'share-d01-4x5-1080x1350.png', 'After: “Listed on Print Shop Atlas”, exact shop (D01)', 'rv-social'), ext(SA + 'share-d10-4x5-1080x1350.png', 'After: city-level shop (D10), no pin, no area circle', 'rv-social'))],
    ['D-029 · Mark at 16px: ticks → tickless small variant', row(before('logo-16-light.png'), fig('logo-16-light.png', '', 'After'), before('logo-16-dark.png'), fig('logo-16-dark.png', '', 'After'))],
  ].map(([title, r]) => `<h3 class="t-label">${esc(title)}</h3>${r}`).join('\n    ');

  // Accessibility results: parsed from axe-check.mjs output (validation pages, and this board on its own).
  const PATHS = { 'index.html': 'validation/landing/index.html', 'explore.html': 'validation/landing/explore.html', 'd026-board.html': 'validation/landing/d026-board.html',
    'components.html': 'system/components.html', 'profile-claimed.html': 'validation/profile/profile-claimed.html', 'profile-unclaimed.html': 'validation/profile/profile-unclaimed.html',
    'gone.html': 'validation/profile/gone.html', 'claim.html': 'validation/claim/claim.html', 'social.html': 'validation/social/social.html', 'logo-board.html': 'logo/logo-board.html' };
  const parseAxe = (file, label) => {
    const per = {};
    if (!existsSync(file)) return per;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^(ok  |FAIL) (\S+) \?(\S+) @(\d+): (\d+) axe violations, overflow (-?\d+)px/);
      if (!m) continue;
      const key = label || (PATHS[m[2]] || m[2]) + (m[3].includes('step=') ? '?' + m[3].match(/step=[a-z-]+/)[0] : '');
      const p = (per[key] ||= { views: 0, fail: 0, viol: 0, over: 0, widths: new Set() });
      p.views++; p.widths.add(m[4]); if (m[1] === 'FAIL') p.fail++; p.viol += +m[5]; p.over = Math.max(p.over, +m[6]);
    }
    return per;
  };
  const axeTable = (per, caption) => {
    const rows = Object.entries(per), views = rows.reduce((t, [, p]) => t + p.views, 0), fails = rows.reduce((t, [, p]) => t + p.fail, 0);
    return `<table class="rv-table"><caption>${caption} ${views} views on ${rows.length} pages, ${fails} failing.</caption><thead><tr><th scope="col">Page</th><th scope="col">Views</th><th scope="col">Widths</th><th scope="col">Failing views</th><th scope="col">Violations</th><th scope="col">Max overflow</th></tr></thead><tbody>`
      + rows.map(([k, p]) => `<tr><td><code>${esc(k)}</code></td><td>${p.views}</td><td>${[...p.widths].join(', ')}</td><td>${p.fail}</td><td>${p.viol}</td><td>${p.over}px</td></tr>`).join('') + '</tbody></table>';
  };
  const pages = parseAxe(path.join(here, 'axe-results.txt')), self = parseAxe(path.join(here, 'axe-board.txt'), 'review/index.html');
  const ixFile = path.join(here, 'interaction-results.txt');
  const ixLines = existsSync(ixFile) ? readFileSync(ixFile, 'utf8').split('\n').filter((l) => /^(ok  |FAIL) /.test(l)) : [];
  const ixHtml = ixLines.length ? `<table class="rv-table"><caption><code>node docs/brand/tools/landing-interaction-check.mjs</code> (landing + explore, live MapLibre), run for the D-025 P1 round: ${ixLines.filter((l) => l.startsWith('ok')).length} of ${ixLines.length} pass.</caption><thead><tr><th scope="col">Result</th><th scope="col">Check — observed</th></tr></thead><tbody>`
    + ixLines.map((l) => `<tr><td>${l.startsWith('ok') ? 'ok' : '<strong>FAIL</strong>'}</td><td>${esc(l.slice(5))}</td></tr>`).join('') + '</tbody></table>' : '';
  const axeHtml = (Object.keys(pages).length ? axeTable(pages, 'axe-core 4.10.2 (wcag2a/aa, wcag21a/aa, wcag22aa, best-practice) + horizontal overflow, <code>docs/brand/tools/axe-check.mjs</code> over http:') : '<p class="rv-note">axe results not recorded yet (<code>review/axe-results.txt</code>).</p>')
    + (Object.keys(self).length ? axeTable(self, 'This board (<code>review/index.html</code>), same tool:') : '');
  // Token contrast pairs from docs/brand/tools/contrast.mjs (approved tokens only).
  const contrastOut = spawnSync('node', [path.join(brand, 'tools/contrast.mjs')], { encoding: 'utf8' }).stdout || '';
  const contrastTables = ['light', 'dark'].map((mode) => {
    const block = contrastOut.split(`#### Approved A — final tokens (${mode})`)[1]?.split('####')[0] || '';
    const rows = block.split('\n').filter((l) => l.startsWith('| `'));
    return `<table class="rv-table"><caption>Approved tokens, ${mode} (<code>node docs/brand/tools/contrast.mjs</code>)</caption><thead><tr><th scope="col">Foreground</th><th scope="col">Background</th><th scope="col">Ratio</th><th scope="col">Use</th><th scope="col">Needs</th><th scope="col">Result</th><th scope="col">Note</th></tr></thead><tbody>`
      + rows.map((l) => `<tr>${l.split('|').slice(1, -1).map((c) => `<td>${esc(c.trim().replace(/`/g, ''))}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
  }).join('');

  const preptaRows = man.prepta.map((p) => {
    if (p.none) return `<tr><td>${esc(p.page)}<br><code>${esc(p.url)}</code> · ${esc(p.vp)}</td><td colspan="6">No rendered PREPTA text on this screen.</td></tr>`;
    const b = p.brand, ratioTxt = b ? `${(p.size / b.size).toFixed(2)}×` : '—';
    return `<tr><td>${esc(p.page)}<br><code>${esc(p.url)}</code> · ${esc(p.vp)}</td><td>${esc(p.where)}</td><td>“${esc(p.text)}”</td><td>${p.size}px · ${esc(p.weight)} · ${esc(p.family)}<br>${esc(p.fg || '')} on ${esc(p.bg)} · ${p.contrast ?? '—'}:1</td><td>${b ? `${b.size}px · ${esc(b.weight)} · ${esc(b.family)}` : 'no wordmark on this screen'}</td><td>${ratioTxt}</td><td><img src="shots/${esc(p.file)}" width="${p.w}" height="${p.h}" alt="Crop: ${esc(p.text.slice(0, 80))}" loading="lazy" class="rv-crop"><span class="rv-px"><code>${esc(p.file)}</code> · ${p.w}×${p.h} px at 1×</span></td></tr>`;
  }).join('');

  const R = (status, feature, where, evidence) => `<tr><td><span class="rv-status rv-status--${status.toLowerCase().replace(' ', '-')}">${status}</span></td><td>${feature}</td><td>${where}</td><td>${evidence}</td></tr>`;
  const reality = [
    ['Map and results · landing + explore (<code>validation/landing/atlas-map.js</code>)', [
      R('WORKING', 'Live map: pan and zoom (+/−; Ctrl/⌘ + wheel with the cooperative-gesture hint on desktop; one-finger pan and pinch on phones, no gesture overlay)', 'landing, explore', 'MapLibre GL JS 4.7.1 with SRI; <code>createMap()</code>; checks “canvas renders”, “one-finger touch pan”'),
      R('WORKING', 'Basemap: Natural Earth (public domain) plus, for Ghent, a small OpenStreetMap extract (streets, water, parks, rail, neighbourhood names from zoom 9.5, below 11.5 only those within 3.5 km of the Ghent reference point, placed by a greedy collision pass against labels, markers, the switch and the controls) in the map tokens; outside the extract a paper wash and a neatline mark where street detail ends', 'landing, explore', 'One Overpass query, no tiles; source, licence (ODbL), generation and limits in <code>validation/landing/data/osm-ghent/README.md</code>. Attribution links <code>openstreetmap.org/copyright</code>.'),
      R('NOT BUILT', 'Production basemap (licensed tiles or vector service) and street detail outside Ghent', 'landing, explore', 'Separate decision (DP-16); the extract is prototype data'),
      R('WORKING', 'Cluster click zooms to its expansion zoom; ink clusters with a paper count, announced as “Cluster of {n} shops. Zoom in”', 'landing, explore', '<code>makeMarker()</code> (name set after <code>addTo</code>: MapLibre writes “Map marker”); checks “cluster click …”, “D · …”'),
      R('WORKING', 'Marker → popover + list card <code>aria-current</code> (desktop)', 'landing, explore', '<code>select()</code>, <code>openPopup()</code>'),
      R('WORKING', 'Marker → sheet opens to half, its card scrolled into view and highlighted (phones); 44×44 marker hit area', 'landing, explore', '<code>select()</code>; atlas.css §20; check “44×44 hit area”; shots <code>landing-375-marker-selected.png</code>, <code>explore-375-selected.png</code>'),
      R('WORKING', 'Card → marker: the whole card is the target; selects, recentres only when the marker is off-screen', 'landing, explore', '<code>focusShop()</code>; the switch check taps the card body'),
      R('WORKING', 'Keyboard: Tab reaches markers in list order, Enter selects, Esc in the popover returns focus to the marker, Enter on a card keeps focus; phone order search → Filters → Map | List → sheet → list → map', 'landing, explore', 'interaction checks (desktop and 375)'),
      R('WORKING', 'Static atlas plate first; kept without JS, when the MapLibre CDN fails, on WebGL errors and after a 20 s timeout', 'landing, explore', '<code>hydrate()</code>, <code>fail()</code>; checks “no-JS”, “CDN blocked”'),
      R('WORKING', 'The list and count follow the unobstructed map (“{n} shops match in this view”): below the Map | List row, above the attribution, clear of zoom and locate; <code>map.setPadding()</code> frames into the same box (which keeps a marker’s 28px body clear of the switch row), so default framings keep markers clear; phone city framing never goes below zoom 9.5, so the street plate is always drawn; +/− never shows a false empty list', 'landing, explore', '<code>visibleBox()</code>, <code>pads()</code>; checks “+/− zoom …”, “B+C · …”'),
      R('WORKING', 'Viewport empty state: “No shops in this view” with Zoom out and Show all {n} (n and the framing follow the current search: place + filters)', 'landing, explore', '<code>.lp-vempty</code>; shot <code>explore-375-vempty.png</code>'),
      R('WORKING', 'Approximate marker for <code>location_precision=city</code> (D10): dashed label, no area circle', 'landing, explore', '<code>marker--approx</code> (ADR-0005)'),
      R('WORKING', 'D-028 distance: city-precision shops rank by R·f(d/R) (31-value table, R from the fixture land area); the card and popover show that number as “≈ X km · approximate (city-level location)”; the ⓘ sort note names the anchor (the place centre, or the centre of the map view)', 'landing, explore', '<code>atlas-shared.mjs rankingKm()</code>; check “D-028”: D01 D07 D09 D02 D08 D03 D05 D10 D04 D06. Land areas are fixtures, not a licensed gazetteer; the formula awaits the owner’s confirmation (D-028).'),
      R('WORKING', 'City-level shops at street zoom (ADR-0005 §5 proposal, awaiting the owner): counted and drawn only while the unobstructed view covers ≥ 25% of their municipality’s land area; otherwise a note row “1 more shop in Ghent is listed at city level. Zoom out to include it.” whose single Zoom out goes straight to a zoom that includes it', 'landing, explore', '<code>refresh()</code>; check “E+F · …”'),
      R('WORKING', 'Search suggestions for places (EN/NL/FR aliases), postal codes and shop names; ↑ ↓ Enter Esc', 'landing, explore', '<code>candidates()</code>, <code>suggest()</code>'),
      R('NOT BUILT', 'AM-16 specialty search: processes, finishes and synonyms as chips (e.g. “risograph”, “foil”)', 'landing, explore', 'Typing “risograph” returns “No match. Add a shop?”. The label and placeholder (“Ghent, risograph, foil…”) follow COPY §3.'),
      R('SIMULATED', 'Search form without JavaScript', 'landing, explore', 'Submits <code>GET explore.html?q=…</code>; no server reads <code>q</code>'),
      R('WORKING', 'Process chips (OR within the facet) filter markers, list and count on demo data; on desktop the chip row wraps at 768–1440', 'landing, explore', '<code>matches()</code>; shots <code>explore-768-default.png</code>, <code>explore-1280-default.png</code>'),
      R('SIMULATED', 'Counts shown on the chips', 'landing, explore', 'Static totals in the HTML; they do not follow the live count'),
      R('WORKING', 'In-house only (AM-01: outsourced and not confirmed hidden)', 'explore only', 'desktop switch + phone sheet; check “10 → 8 shops”. Not offered on the landing.'),
      R('WORKING', 'Phone filter sheet: native modal <code>&lt;dialog&gt;</code>, focus trap, Esc returns focus, Reset, live “Show {n} shops”; on phones the process chips and In-house only live here', 'landing, explore', 'Filters apply immediately (no draft state); “Show n shops” closes the sheet'),
      R('WORKING', 'Empty state “Clear filters”; a deep link that matches nothing shows only the empty state', 'landing, explore', 'shots <code>explore-375-empty.png</code>, <code>explore-375-empty-deeplink.png</code>'),
      R('WORKING', 'Malformed-link notice; URL state <code>city</code>, <code>select</code>, <code>process</code>, <code>inhouse</code>, <code>view</code>', 'landing, explore', '<code>readParams()</code>, <code>syncUrl()</code>'),
      R('NOT BUILT', 'Back/forward through filter states', 'landing, explore', 'URL changes use <code>history.replaceState</code> only'),
      R('WORKING', 'Phone shell: fixed 100dvh map, landing H1 + search over the full-bleed map (compact inline “Search” label on narrow or short screens), one-row Search + Filters (≥ 44px), sort note behind ⓘ, safe-area padding', 'landing, explore (phones)', 'landing.css phone block; checks “phone default” and “B+C · …” (map band and unobstructed share at 320×568, 375×560, 375×812, 390×844, 430×932)'),
      R('WORKING', 'Sheet snaps peek / half / near-full: drag or swipe on the handle and header with velocity snapping, handle click / Enter cycles, ArrowUp / ArrowDown; half fits one full card but leaves ≥ 44% of the screen to the map (short screens: count + first title row; peek: count + card edge)', 'landing, explore (phones)', '<code>setupSheetGestures()</code>, <code>fitSnaps()</code>; checks “sheet: slow drag … flick”, “handle keyboard”'),
      R('WORKING', 'Zoom, locate and attribution stay above the sheet’s edge at every snap: attribution on the sheet edge, zoom and locate stacked on the right (in the Map | List row on narrow or short screens and at near-full)', 'landing, explore (phones)', 'check “phone shell” at five sizes'),
      R('WORKING', 'A drag on the sheet scrolls the list (<code>overscroll-behavior: contain</code>) or moves the sheet (handle, header), never the map or the page; where nothing can scroll (short list, empty states) the gesture stops at the sheet', 'phones', 'touch guard in <code>setupSheetGestures()</code> (on the notice, and on the sheet only while the list can’t scroll, so list scrolling stays on the compositor); checks “A · …”, “list drag leaves the map still”. The bottom-90px page scroll in review 2 was a harness artefact (headless window shorter than the emulated viewport); the check grows the window.'),
      R('WORKING', 'Map | List switch on the map: keeps query, place, filters, selection and camera (same map instance); <code>view=</code> in the URL, <code>sessionStorage</code> memory', 'landing, explore (phones)', 'check “Map | List switch …”; shots <code>explore-375-list.png</code>, <code>explore-320-list.png</code>, <code>explore-430-list.png</code>'),
      R('WORKING', 'Plate signatures on the live map: grid-reference rulers, crop corners, “Plate 02 — Ghent” chip (subtle on phones; the chip gives way to the controls on narrow or short screens)', 'landing, explore', 'landing.css; DESIGN-TOKENS S3/S4'),
      R('WORKING', 'Landscape phones (D-031, prototype): landscape and ≤ 500px tall at any width → compact header, results panel left (search, count, list; scrolls on its own), map right with Filters and Map | List beside the search row; Map / List expand one side; rotation keeps camera, selection, filters, query and the map instance', 'landing, explore', 'landing.css landscape block, atlas-map.js <code>land</code>; checks “D-031 · …” at 844×390, 667×375, 740×360; real-device safe areas not tested'),
      R('NOT BUILT', 'Location-denied manual city input', 'phones', 'COMPONENT-STATES §3a'),
      R('NOT BUILT', 'Process chips and In-house only above the map on phones (COMPONENT-STATES §3a); “Update results when the map moves” toggle', 'landing, explore (phones)', 'This round follows the P1 brief (Search + Filters in one row); the chips are in the Filters sheet'),
      R('WORKING', 'Shop share templates (4:5 and 9:16 story, “Listed on Print Shop Atlas”) as artboards with exact-size exports', 'social', '<code>validation/social/social.html?asset=share-d01-4x5</code> and <code>share-d01-story</code>; <code>screenshots/social/share-*.png</code>'),
      R('NOT BUILT', 'Share templates wired into the profile and owner-dashboard share kit; per-shop generation', 'profile, claim dashboard', 'The share kit still links the pre-rendered og-shop PNG; nothing is generated per shop'),
      R('SIMULATED', '"Explore the map" from the landing', 'landing', 'Opens explore without carrying the active filters'),
      R('WORKING', '“Use my location” (MapLibre GeolocateControl, browser permission prompt)', 'landing, explore', 'Not exercised in the automated checks'),
      R('SIMULATED', 'Card titles and the popover “View profile”', 'landing, explore', 'Link to <code>?select=Dxx#atlas</code> on the same page, not to the profile prototype'),
      R('SIMULATED', '“Add a shop”, “For shop owners”, footer links, “How sorting works”', 'landing, explore', 'In-page anchors. There is no nomination form, so the AM-17 optional URL is not shown.'),
      R('WORKING', 'Dark / light theme (OS setting or <code>?theme=</code>); mobile menu (Esc closes it); reduced motion', 'all pages', 'atlas.css zeroes durations; MapLibre <code>easeTo</code> honours reduced motion; check “Esc closes the phone menu”'),
      R('WORKING', 'D-026 decision board: two live <code>explore.html</code> frames (Option 1 default, Option 2 <code>?mode=list</code>)', 'd026-board.html', 'Marked “Decided 2026-10-30: Option 1”'),
    ]],
    ['Shop profile (<code>validation/profile/</code>)', [
      R('WORKING', 'Evidence tooltips on hover and keyboard focus', 'profile', 'CSS only. One tooltip is forced open (<code>is-open</code>) for the screenshots; Esc-to-close is not built.'),
      R('SIMULATED', '“Copy link” and “Share…”', 'profile', 'Buttons without handlers'),
      R('SIMULATED', '“Download share image (PNG)”', 'profile', 'Downloads the pre-rendered <code>screenshots/social/og-shop-1200x630.png</code>; nothing is generated per shop'),
      R('SIMULATED', 'Location mini plate', 'profile', 'Illustrative SVG basemap, no live map'),
      R('SIMULATED', '“Own this shop? Claim it.”, “Suggest a correction”, “Report a problem”', 'profile', 'Claim opens <code>claim.html?step=entry</code>; correction and report are in-page anchors (no form)'),
      R('SIMULATED', 'Gone pages (404 / 410)', 'profile', 'Static pages (<code>gone.html</code>)'),
    ]],
    ['Claim flow and owner dashboard (<code>validation/claim/claim.html</code>)', [
      R('SIMULATED', 'Flow steps entry → sign-in → sent / failed → evidence → submitted / competing / rejected → dashboard', 'claim', 'Each state is a static view chosen with <code>?step=</code>; forms GET the next step'),
      R('SIMULATED', 'Magic-link sign-in', 'claim', 'No email is sent; the button navigates to <code>?step=sent</code>'),
      R('SIMULATED', 'Resend countdown', 'claim', 'Static “0:42”; the button stays disabled'),
      R('SIMULATED', 'Evidence validation (error summary, field error)', 'claim', 'Pre-rendered error state; “Submit claim” navigates without validating'),
      R('SIMULATED', 'Private document upload', 'claim', 'The native file picker opens, but files are not read or uploaded; progress and remove rows are static'),
      R('SIMULATED', 'Dashboard: owned shops, proposal diff, share kit downloads', 'claim', 'Static content; share-kit downloads link to the pre-rendered og-shop PNG'),
      R('SIMULATED', '“Provided by PREPTA” panel configured vs not configured', 'claim', 'Chosen with <code>?step=dashboard</code> / <code>dashboard-unconfigured</code>; “Open PREPTA” goes to <code>prepta.example</code>'),
    ]],
    ['Social, logo, design system, data', [
      R('WORKING', 'Social artboards rendered by the browser from demo fixtures', 'social', '<code>validation/social/social.html?asset=…</code>'),
      R('SIMULATED', 'Social and OG image exports', 'social', 'Pre-rendered PNGs in <code>screenshots/social/</code>; no server-side image generation exists'),
      R('SIMULATED', 'Interactive-state specimens', 'design-system gallery', 'Forced classes (<code>is-hover</code>, <code>is-focus</code>, <code>is-active</code>) on static elements; real hover and focus also work on the same components'),
      R('SIMULATED', 'Shops, capabilities, evidence, claims', 'all pages', '13 fictional demo fixtures (D01–D13; D10 city precision). No database, API or auth.'),
    ]],
  ].map(([title, rows]) => `<tbody><tr><th scope="rowgroup" colspan="4">${title}</th></tr>${rows.join('')}</tbody>`).join('');

  const logoCell = (n, theme) => {
    const f = `logo-${n}-${theme}.png`, s = S[f];
    return `<figure class="rv-logo rv-logo--${theme}"><img src="shots/${f}" width="${s.w}" height="${s.h}" alt="Logo mark ${n}px, ${theme}, 1×"><img class="rv-pixel" src="shots/${f}" width="${s.w * 8}" height="${s.h * 8}" alt="Logo mark ${n}px, ${theme}, 8× pixelated"><figcaption><code>${f}</code> · ${n}×${n} at 1× and 8× (pixelated) · ${theme}</figcaption></figure>`;
  };
  const exportCell = (n) => `<figure class="rv-logo rv-logo--light"><img src="../logo/png/psa-mark-${n}.png" width="${n}" height="${n}" alt="Exported mark ${n}px, 1×"><img class="rv-pixel" src="../logo/png/psa-mark-${n}.png" width="${n * 8}" height="${n * 8}" alt="Exported mark ${n}px, 8× pixelated"><figcaption><code>logo/png/psa-mark-${n}.png</code> · export, 1× and 8× (pixelated) · light</figcaption></figure>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>D-025 review board — Print Shop Atlas</title>
<meta name="description" content="Consolidated visual review board for the owner's D-025 decision: real browser renders of the landing, explore, profile, claim, social and logo validation designs, with a functionality reality table. Generated by review/capture.mjs.">
<script>(function () { var t = new URLSearchParams(location.search).get('theme'); if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t; })();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Space+Grotesk:wght@500;700&display=swap">
<link rel="icon" href="../logo/png/psa-favicon-tile-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="../logo/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../system/atlas.css">
<style>
  /* Board layout only (desktop review sheet). */
  .rv { max-width: 1440px; margin: 0 auto; padding: var(--s-10) var(--margin) var(--s-16); }
  .rv-head { display: grid; gap: var(--s-3); padding-bottom: var(--s-6); border-bottom: var(--bw-section) solid var(--color-border-strong); }
  .rv-head h1 { font: 700 var(--fs-h2)/1.08 var(--font-display); letter-spacing: -.015em; }
  .rv-meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2) var(--s-8); font-size: 15px; color: var(--color-text-secondary); }
  .rv-meta b { color: var(--color-text); }
  .rv-toc { display: flex; flex-wrap: wrap; gap: 8px 20px; margin: 0; padding: 0; list-style: none; font-size: 15px; }
  .rv-section { padding-top: var(--s-10); }
  .rv-section > h2 { font: 700 var(--fs-h3)/1.15 var(--font-display); letter-spacing: -.01em; padding-top: var(--s-4); border-top: var(--bw-hair) solid var(--color-border); }
  .rv-section > h3 { margin-top: var(--s-6); }
  .rv-section > p, .rv-note { margin-top: var(--s-2); max-width: 90ch; font-size: 15px; color: var(--color-text-secondary); }
  .rv-row { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--s-6); margin-top: var(--s-4); }
  .rv-shot { margin: 0; display: grid; gap: 8px; min-width: 0; }
  .rv-shot img { display: block; max-width: 100%; height: auto; border: var(--bw-hair) solid var(--color-border-strong); background: var(--color-surface); }
  .rv-wide img { width: 640px; }
  .rv-natural img { width: auto; }   /* crops at 1×: no rescaling */
  .rv-full img { width: 1296px; }
  .rv-social img { width: 300px; }
  .rv-og img { width: 400px; }
  .rv-shot figcaption, .rv-logo figcaption { max-width: 640px; font-size: 13px; line-height: 1.45; color: var(--color-text-secondary); }
  .rv-phone figcaption { max-width: 390px; }
  .rv-px { display: block; font: 500 12px/1.45 var(--font-mono); }
  .rv-logo { margin: 0; display: grid; gap: 8px; justify-items: start; padding: 16px; border: var(--bw-hair) solid var(--color-border); }
  .rv-logo--dark { background: #151A1D; }
  .rv-logo--dark figcaption { color: #BAC5CB; }
  .rv-pixel { image-rendering: pixelated; }
  .rv-swatch { margin: 0; display: grid; gap: 8px; padding: 24px; border: var(--bw-hair) solid var(--color-border); }
  .rv-swatch figcaption { font-size: 13px; color: var(--color-text-secondary); }
  .rv-swatch--dark { background: #151A1D; }
  .rv-swatch--dark figcaption { color: #BAC5CB; }
  .rv-table { width: 100%; margin-top: var(--s-4); border-collapse: collapse; font-size: 14px; }
  .rv-table caption { caption-side: top; padding-bottom: 8px; text-align: left; font-size: 13px; color: var(--color-text-secondary); }
  .rv-table th, .rv-table td { padding: 8px 10px; border-bottom: var(--bw-hair) solid var(--color-border); text-align: left; vertical-align: top; }
  .rv-table thead th { font: 500 12px/1.3 var(--font-mono); letter-spacing: .06em; text-transform: uppercase; border-bottom: var(--bw-control) solid var(--color-border-strong); }
  .rv-table tbody th { padding-top: 18px; font: 700 16px/1.3 var(--font-display); }
  .rv-crop { display: block; max-width: none; border: var(--bw-hair) solid var(--color-border); }   /* 1×: true visual weight */
  .rv-status { display: inline-block; padding: 3px 8px; border: 1.5px solid; border-radius: var(--r-marker); font: 500 12px/1.2 var(--font-mono); letter-spacing: .04em; white-space: nowrap; }
  .rv-status--working { color: var(--color-text); background: var(--sage); border-color: transparent; }
  .rv-status--simulated { color: var(--color-text); border-style: dashed; }
  .rv-status--not-built, .rv-status--bug { color: var(--color-danger); }
  .rv-status--bug { border-style: double; border-width: 3px; }
  code { font: 500 .9em/1 var(--font-mono); overflow-wrap: anywhere; }
</style>
</head>
<body>
<aside class="demo-ribbon" aria-label="Demo notice" style="margin:0;padding:6px var(--margin);background:var(--ink);color:var(--paper);font:500 12px/1.4 var(--font-mono);letter-spacing:.07em;text-transform:uppercase;text-align:center">Illustrative · demo data · review board for D-025</aside>
<main class="rv">
  <header class="rv-head">
    <p class="t-label">Owner review · D-025 brand validation designs · approved by the owner on 2026-10-30</p>
    <h1>D-025 review board: real browser renders</h1>
    <div class="rv-meta">
      <p><b>Status.</b> D-025 was approved by the owner on 2026-10-30. Also approved (2026-10-30): D-026 map-first (FR-005 v1.2, COMPONENT-STATES §3a), AM-16 unified search (FR-006), AM-17 optional nomination URL (FR-020), D-027 headline + long attribution, D-028 precision-aware distance with the 25% rule and the owner’s clarifications (FR-011, ADR-0005), D-031 landscape side panel.</p>
      <p><b>How this was made.</b> <code>node docs/brand/review/capture.mjs</code> (playwright-core 1.56.1, installed Chrome, WebGL via SwiftShader, <code>python3 -m http.server</code>, reduced motion, device scale 1). Captured ${esc(man.captured.slice(0, 16).replace('T', ' '))} UTC. ${fileCount} PNGs in <code>review/shots/</code>, ${(allBytes / 1048576).toFixed(2)} MB. Social PNGs and logo files are reused from <code>screenshots/social/</code> and <code>logo/</code>.</p>
      <p><b>Viewports.</b> 1440×900, 1280×800 and 768×1024; phones 320×640, 375×812, 390×844, 430×932 and 375×560 (short); landscape 844×390, 667×375 and 740×360 (D-031 side panel). Viewport shots unless captioned as a crop. Captions: file · viewport · state, then the measured PNG size and the page URL. “Before” shots are the read-only renders in <code>review/before/</code>.</p>
      <p><b>Data.</b> Every shop is a fictional demo fixture (D01–D13). The basemap is Natural Earth (public domain) plus, for Ghent, a small OpenStreetMap extract (© OpenStreetMap contributors, ODbL) from one Overpass query. No tile server.</p>
    </div>
    <p class="rv-note"><b>Live pages</b> (same files as the shots): <a href="../validation/landing/index.html">landing</a> · <a href="../validation/landing/explore.html">explore</a> · <a href="../validation/landing/d026-board.html">D-026 board</a> · <a href="../validation/profile/profile-claimed.html">profile (claimed)</a> · <a href="../validation/profile/profile-unclaimed.html">profile (unclaimed)</a> · <a href="../validation/claim/claim.html?step=entry">claim flow</a> · <a href="../validation/social/social.html">social artboards</a> · <a href="../logo/logo-board.html">logo board</a> · <a href="../system/components.html">design-system gallery</a></p>
    <nav aria-label="Board sections"><ul class="rv-toc"><li><a href="#s0">P1 round · before / after</a></li><li><a href="#s1">1 · Brand distinctiveness</a></li><li><a href="#s2">2 · Map-first</a></li><li><a href="#s3">3 · Mobile 375 / 390</a></li><li><a href="#s4">4 · Social</a></li><li><a href="#s5">5 · Logo</a></li><li><a href="#s6">6 · PREPTA attribution</a></li><li><a href="#s7">7 · Accessibility and polish</a></li><li><a href="#s8">Functionality reality</a></li></ul></nav>
  </header>

  <section class="rv-section" id="s0" aria-labelledby="h0s">
    <h2 id="h0s">P1 round · before / after</h2>
    <p>The six P1 issues from the D-025 review: #1 realistic basemap, #2 map-dominant phone shell with a Map | List switch, #3 sheet snaps and controls, #4 D-028 distance, #5 plate signatures and ink clusters, #6 shop-owned share assets and non-ranked markers. Then the small-size mark (D-029). Left: the render from before this round (<code>review/before/</code>, unchanged; the social “before” files are the exports on <code>gb-local/main</code>). Right: the same page now.</p>
    ${pairsHtml}
    ${extraPairsHtml}
  </section>

  <section class="rv-section" id="s1" aria-labelledby="h1s">
    <h2 id="h1s">1 · Brand distinctiveness</h2>
    <p>Desktop renders of the main surfaces at 1440×900 (and the explore chip row at 1280 and 768).</p>
    ${row(fig('landing-1440-initial.png', 'rv-wide'), fig('landing-1440-ghent-d10.png', 'rv-wide'))}
    ${row(fig('landing-1440-ghent-d01.png', 'rv-wide'), fig('explore-1440-default.png', 'rv-wide'))}
    ${row(fig('explore-1280-default.png', 'rv-wide'), fig('explore-768-default.png', 'rv-phone'), fig('landing-1440-d10-card.png', 'rv-natural'))}
    ${row(fig('profile-claimed-1440.png', 'rv-wide'), fig('claim-entry-1440.png', 'rv-wide'))}
    ${row(fig('claim-evidence-1440.png', 'rv-wide'), fig('claim-dashboard-1440.png', 'rv-wide'))}
  </section>

  <section class="rv-section" id="s2" aria-labelledby="h2s">
    <h2 id="h2s">2 · Map-first (D-026)</h2>
    <p>Both phone pages open on the live map with the results sheet at half. The Map | List switch on the map changes the view; <code>?mode=list</code> (D-026 Option 2) still opens the list.</p>
    ${row(fig('landing-375-initial.png', 'rv-phone'), fig('landing-390-initial.png', 'rv-phone'), fig('explore-375-default.png', 'rv-phone'), fig('explore-390-default.png', 'rv-phone'))}
    <h3 class="t-label">Snaps, switch, selection, zoom, viewport empty state</h3>
    ${row(fig('landing-375-sheet-peek.png', 'rv-phone'), fig('landing-375-sheet-full.png', 'rv-phone'), fig('explore-375-peek.png', 'rv-phone'), fig('explore-375-full.png', 'rv-phone'))}
    ${row(fig('explore-375-list.png', 'rv-phone'), fig('landing-375-marker-selected.png', 'rv-phone'), fig('explore-375-selected.png', 'rv-phone'), fig('explore-375-zoomed.png', 'rv-phone'))}
    ${row(fig('explore-375-vempty.png', 'rv-phone'))}
    <h3 class="t-label">320, 430 and short height (375×560)</h3>
    ${row(fig('landing-320-initial.png', 'rv-phone'), fig('explore-320-default.png', 'rv-phone'), fig('explore-320-list.png', 'rv-phone'))}
    ${row(fig('landing-430-initial.png', 'rv-phone'), fig('explore-430-default.png', 'rv-phone'), fig('explore-430-list.png', 'rv-phone'))}
    ${row(fig('landing-375x560-initial.png', 'rv-phone'), fig('explore-375x560-default.png', 'rv-phone'))}
    <h3 class="t-label">Landscape phones (D-031 side panel): 844×390, 667×375, 740×360</h3>
    ${row(fig('landing-844x390-landscape.png', 'rv-og'), fig('explore-844x390-landscape.png', 'rv-og'))}
    ${row(fig('landing-667x375-landscape.png', 'rv-og'), fig('explore-667x375-landscape.png', 'rv-og'))}
    ${row(fig('landing-740x360-landscape.png', 'rv-og'), fig('explore-740x360-landscape.png', 'rv-og'))}
    ${row(fig('explore-844x390-landscape-selected.png', 'rv-og'))}
  </section>

  <section class="rv-section" id="s3" aria-labelledby="h3s">
    <h2 id="h3s">3 · Mobile 375 / 390: navigation, map controls, filtering, shop cards</h2>
    <h3 class="t-label">Landing and navigation</h3>
    ${row(fig('landing-375-menu.png', 'rv-phone'), fig('landing-390-dark.png', 'rv-phone'), fig('explore-390-dark.png', 'rv-phone'))}
    <h3 class="t-label">Explore: filtering, empty, map unavailable</h3>
    ${row(fig('explore-375-filters.png', 'rv-phone'), fig('explore-375-inhouse-sheet.png', 'rv-phone'), fig('explore-375-inhouse-results.png', 'rv-phone'))}
    ${row(fig('explore-375-empty.png', 'rv-phone'), fig('explore-375-empty-deeplink.png', 'rv-phone'), fig('explore-375-unavailable.png', 'rv-phone'))}
    <h3 class="t-label">Shop profile</h3>
    ${row(fig('profile-claimed-375-top.png', 'rv-phone'), fig('profile-claimed-375-capabilities.png', 'rv-phone'), fig('profile-claimed-375-share.png', 'rv-phone'), fig('profile-unclaimed-375.png', 'rv-phone'))}
    ${row(fig('profile-claimed-390-top.png', 'rv-phone'), fig('profile-claimed-390-capabilities.png', 'rv-phone'), fig('profile-claimed-390-share.png', 'rv-phone'))}
    <h3 class="t-label">Claim flow</h3>
    ${row(fig('claim-evidence-375-errors.png', 'rv-phone'), fig('claim-dashboard-375-prepta.png', 'rv-phone'))}
  </section>

  <section class="rv-section" id="s4" aria-labelledby="h4s">
    <h2 id="h4s">4 · Social virality</h2>
    <p>Exact-size exports from <code>screenshots/social/</code>, shown scaled down.</p>
    ${row(ext('../screenshots/social/ig-cover-1080x1350.png', 'Instagram 4:5 cover, 1080×1350', 'rv-social'), ext('../screenshots/social/ig-feature-1080x1350.png', 'Instagram 4:5 feature, 1080×1350', 'rv-social'), ext('../screenshots/social/story-1080x1920.png', 'Story 9:16, 1080×1920', 'rv-social'), ext('../screenshots/social/story-guides-1080x1920.png', 'Story 9:16 with safe-area guides, 1080×1920', 'rv-social'))}
    ${row(ext('../screenshots/social/og-home-1200x630.png', 'Open Graph, home, 1200×630', 'rv-og'), ext('../screenshots/social/og-city-1200x630.png', 'Open Graph, city, 1200×630', 'rv-og'), ext('../screenshots/social/og-shop-1200x630.png', 'Open Graph, shop, 1200×630', 'rv-og'))}
    <h3 class="t-label">Shop-owned share templates: “Listed on Print Shop Atlas” (artboards; not wired into the share kit yet)</h3>
    ${row(ext('../screenshots/social/share-d01-4x5-1080x1350.png', 'Exact shop (D01), 4:5, 1080×1350', 'rv-social'), ext('../screenshots/social/share-d01-story-1080x1920.png', 'Exact shop (D01), story, 1080×1920', 'rv-social'), ext('../screenshots/social/share-d01-story-guides-1080x1920.png', 'Story with safe areas and sticker zone', 'rv-social'), ext('../screenshots/social/share-d10-4x5-1080x1350.png', 'City-level shop (D10), 4:5', 'rv-social'), ext('../screenshots/social/share-d10-story-1080x1920.png', 'City-level shop (D10), story', 'rv-social'))}
  </section>

  <section class="rv-section" id="s5" aria-labelledby="h5s">
    <h2 id="h5s">5 · Logo (Mark 1 “Sheet Point”)</h2>
    <h3 class="t-label">16 / 32 / 64 px · 1× and 8× pixelated</h3>
    <div class="rv-row">${[16, 32, 64].map((n) => exportCell(n)).join('')}</div>
    <div class="rv-row">${[16, 32, 64].map((n) => logoCell(n, 'light')).join('')}</div>
    <div class="rv-row">${[16, 32, 64].map((n) => logoCell(n, 'dark')).join('')}</div>
    <h3 class="t-label">Full size · light and dark</h3>
    <div class="rv-row">
      <figure class="rv-swatch"><img src="../logo/psa-mark.svg" width="256" height="256" alt="Master mark, full colour, on paper"><figcaption><code>logo/psa-mark.svg</code> · master at 256px · light</figcaption></figure>
      <figure class="rv-swatch rv-swatch--dark"><img src="../logo/psa-mark-reversed.svg" width="256" height="256" alt="Reversed master mark on ink"><figcaption><code>logo/psa-mark-reversed.svg</code> · reversed at 256px · dark</figcaption></figure>
      ${ext('../logo/png/psa-lockup-horizontal.png', 'Horizontal lockup export', 'rv-wide')}
    </div>
    <div class="rv-row">${ext('../logo/png/psa-lockup-horizontal-reversed.png', 'Horizontal lockup, reversed', 'rv-wide')}${ext('../logo/png/psa-lockup-stacked.png', 'Stacked lockup with attribution', '')}</div>
    <h3 class="t-label">Navigation lockup in the site header</h3>
    ${row(fig('nav-1440-light.png', 'rv-full'))}
    ${row(fig('nav-1440-dark.png', 'rv-full'))}
    ${row(fig('nav-390-light.png', 'rv-phone'), fig('nav-390-dark.png', 'rv-phone'), fig('nav-375-light.png', 'rv-phone'), fig('nav-375-dark.png', 'rv-phone'))}
  </section>

  <section class="rv-section" id="s6" aria-labelledby="h6s">
    <h2 id="h6s">6 · PREPTA attribution: every rendered occurrence</h2>
    <p>Measured in the browser: every visible text node that contains “PREPTA” on the listed screens, with its computed size, weight, colours and contrast, next to the largest “Print Shop Atlas” wordmark on the same screen. Ratio = PREPTA text size ÷ wordmark size. Validation notes and fine print are included because they render on the page.</p>
    <table class="rv-table"><caption>${man.prepta.filter((p) => !p.none).length} occurrences on ${new Set(man.prepta.map((p) => p.page)).size} screens</caption><thead><tr><th scope="col">Screen</th><th scope="col">Where</th><th scope="col">Text</th><th scope="col">PREPTA text</th><th scope="col">Product name on the screen</th><th scope="col">Ratio</th><th scope="col">Crop</th></tr></thead><tbody>${preptaRows}</tbody></table>
  </section>

  <section class="rv-section" id="s7" aria-labelledby="h7s">
    <h2 id="h7s">7 · Accessibility and polish</h2>
    <h3 class="t-label">Interactive states (design-system gallery, light and dark)</h3>
    <p>Crops at 1× from <code>system/components.html</code>. The hover, focus and pressed specimens are forced with classes.</p>
    ${['states-buttons', 'states-chips', 'states-switch', 'states-markers', 'states-fields', 'states-cards', 'states-error', 'states-loading'].map((n) => row(fig(`${n}-light.png`, 'rv-natural'), fig(`${n}-dark.png`, 'rv-natural'))).join('\n    ')}
    <h3 class="t-label">Automated checks (axe-core and overflow)</h3>
    ${axeHtml}
    <h3 class="t-label">Token contrast</h3>
    ${contrastTables}
  </section>

  <section class="rv-section" id="s8" aria-labelledby="h8s">
    <h2 id="h8s">Functionality reality</h2>
    <p><b>WORKING</b>: genuinely functional in the prototype. <b>SIMULATED</b>: a static state, a button that does not submit, a pre-rendered export or stand-in data. <b>NOT BUILT</b>: required by the approved spec or COMPONENT-STATES but absent from the prototype. <b>BUG</b>: built, but misbehaves in the captured case. Checked against the code on the capture date.</p>
    <table class="rv-table"><caption>Every interactive feature in the validation prototypes</caption><thead><tr><th scope="col">Status</th><th scope="col">Feature</th><th scope="col">Where</th><th scope="col">How / evidence</th></tr></thead>${reality}</table>
    <h3 class="t-label">Automated interaction checks</h3>
    ${ixHtml}
  </section>
</main>
</body>
</html>
`;
  writeFileSync(path.join(here, 'index.html'), html);
  console.log(`board: review/index.html (${fileCount} PNGs, ${(allBytes / 1048576).toFixed(2)} MB)`);
}
