// Interaction checks for the landing + /explore validation designs (live MapLibre map). Exits 1 on any failed check.
//
// Run (no repo dependencies yet; uses the installed Google Chrome, WebGL via SwiftShader):
//   npm i --prefix "$TMPDIR/pw" playwright-core@1.56.1
//   PW_CORE="$TMPDIR/pw/node_modules/playwright-core/index.mjs" node docs/brand/tools/landing-interaction-check.mjs
// Serves docs/brand itself (`python3 -m http.server`, port 8794 or $PORT). Needs network for MapLibre GL JS 4.7.1 (unpkg),
// Google Fonts and axe-core 4.10.2 (cdnjs), which runs on the live states the static axe-check.mjs pass cannot reach.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = await import(process.env.PW_CORE || 'playwright-core');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const PORT = Number(process.env.PORT || 8794);
const BASE = `http://127.0.0.1:${PORT}/validation/landing/`;
const AXE = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const MALFORMED = 'Some filters in this link weren’t recognised and were skipped.';   // COPY §5

const srv = spawn('python3', ['-I', '-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', path.join(repo, 'docs/brand')], { stdio: 'ignore' });
for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + 'index.html')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

const results = [], pageErrors = [];
async function check(name, fn) {
  try { const note = await fn(); results.push([true, name, note || '']); }
  catch (e) { results.push([false, name, String(e && e.message || e).split('\n')[0]]); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
async function open(url, width, height, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: opts.js !== false });
  if (opts.blockMapLibre) await ctx.route(/unpkg\.com\/maplibre-gl/, (r) => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(`${url} @${width}: ${e.message}`));
  await page.goto(BASE + url, { waitUntil: 'load' });
  if (opts.live !== false && opts.js !== false && !opts.blockMapLibre) {
    await page.waitForSelector('.lp-map.is-live', { timeout: 30000 });
    await idle(page);
  }
  return page;
}
const idle = (page) => page.evaluate(() => new Promise((res) => { const m = window.__psa.map; m.once('idle', res); m.triggerRepaint(); }));
const zoom = (page) => page.evaluate(() => window.__psa.map.getZoom());
const count = (page) => page.evaluate(() => document.querySelector('#results-count').textContent.trim());
// Centre of the first element matching `sel` that is really on top at its centre (not covered by the panel or another marker).
const hittable = (page, sel) => page.evaluate((s) => {
  for (const el of document.querySelectorAll(s)) {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (r.width && el.contains(document.elementFromPoint(x, y))) return { x, y, id: el.getAttribute('data-shop') };
  }
  return null;
}, sel);
const selectedState = (page, id) => page.evaluate((i) => ({
  current: document.querySelector(`#results-list [data-shop="${i}"]`)?.getAttribute('aria-current'),
  popup: document.querySelector('.maplibregl-popup')?.textContent || '',
  name: window.__psa.state.byId.get(i)?.name,
}), id);
const focusedShop = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return { id: a?.closest('[data-shop]')?.getAttribute('data-shop') || null, inList: !!a?.closest('#results-list'), marker: !!a?.matches('#map .marker') };
});
// The board embeds two copies of explore.html, so its iframes are excluded (they would only repeat each other's
// landmarks); both explore modes get their own pass below.
async function axeOn(page, label, skipFrames) {
  await page.addScriptTag({ url: AXE });
  const r = await page.evaluate(([t, skip]) => axe.run(skip ? { exclude: [['iframe']] } : document, { runOnly: { type: 'tag', values: t } }), [TAGS, skipFrames]);
  assert(!r.violations.length, `${label}: ${r.violations.map((v) => `${v.id} (${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')})`).join('; ')}`);
  return `${label}: 0 violations, ${r.passes.length} rules passed`;
}

// 1–3: desktop map — canvas renders, cluster click zooms in, marker click opens the popover and marks the list item.
await check('canvas renders, MapLibre loaded with SRI (1440)', async () => {
  const page = await open('index.html', 1440, 900);
  const s = await page.evaluate(() => {
    const c = document.querySelector('#map canvas.maplibregl-canvas');
    return { w: c?.width || 0, h: c?.height || 0, feats: window.__psa.map.queryRenderedFeatures().length, markers: document.querySelectorAll('#map .marker, #map .cluster').length,
      sri: [...document.querySelectorAll('script[src*="maplibre-gl"], link[href*="maplibre-gl"]')].map((e) => e.integrity.slice(0, 7) + (e.crossOrigin === 'anonymous' ? '+cors' : '')) };
  });
  await page.context().close();
  assert(s.w > 0 && s.h > 0, 'canvas has no size');
  assert(s.feats > 0, 'no rendered features (nothing drawn)');
  assert(s.markers > 0, 'no markers or clusters');
  assert(s.sri.length === 2 && s.sri.every((x) => x === 'sha384-+cors'), `SRI missing: ${s.sri}`);
  return `canvas ${s.w}×${s.h}, ${s.feats} rendered features, ${s.markers} markers/clusters, js+css integrity sha384 + crossorigin`;
});

await check('cluster click increases zoom; marker click → popover + aria-current list item (1440)', async () => {
  const page = await open('index.html', 1440, 900);
  const z0 = await zoom(page);
  const c = await hittable(page, '#map button.cluster');
  assert(c, 'no clickable cluster');
  await page.mouse.click(c.x, c.y);
  await page.waitForFunction((z) => window.__psa.map.getZoom() > z + 0.5 && !window.__psa.map.isMoving(), z0, { timeout: 8000 });
  await idle(page);
  const z1 = await zoom(page);
  const m = await hittable(page, '#map button.marker:not(.marker--approx)');
  assert(m, 'no clickable marker after zooming in');
  await page.mouse.click(m.x, m.y);
  await page.waitForSelector('.maplibregl-popup', { timeout: 5000 });
  const s = await selectedState(page, m.id);
  await page.context().close();
  assert(s.current === 'true', `list item ${m.id} lacks aria-current`);
  assert(s.popup.includes(s.name), `popover does not name ${s.name}`);
  return `zoom ${z0.toFixed(2)} → ${z1.toFixed(2)}; ${m.id} selected, popover “${s.name}”`;
});

// 4: keyboard — Tab from the search box reaches a marker, Enter selects it; Esc in the popover returns focus to it.
await check('Tab reaches a marker, Enter selects it; Esc in the popover returns focus to the marker (1440)', async () => {
  const page = await open('index.html?city=ghent', 1440, 900);
  await page.focus('#q');
  let id = null, tabs = 0;
  for (; tabs < 120 && !id; tabs++) {
    await page.keyboard.press('Tab');
    id = await page.evaluate(() => document.activeElement?.matches('button.marker') ? document.activeElement.getAttribute('data-shop') : null);
  }
  assert(id, 'no marker reached within 120 Tab presses');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.maplibregl-popup', { timeout: 5000 });
  const s = await selectedState(page, id);
  assert(s.current === 'true', `list item ${id} lacks aria-current`);
  assert(s.popup.includes(s.name), 'popover missing');
  await page.focus('.maplibregl-popup .btn');             // move focus into the popover, then Esc
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.maplibregl-popup'), null, { timeout: 3000 });
  const f = await focusedShop(page);
  await page.context().close();
  assert(f.marker && f.id === id, `focus after Esc: ${JSON.stringify(f)}`);
  return `${tabs} Tabs to marker ${id}; Enter → popover + aria-current; Esc in popover → focus back on marker ${f.id}`;
});

await check('Enter on a list card keeps focus on that card (1440)', async () => {
  const page = await open('index.html?city=ghent', 1440, 900);
  const link = page.locator('#results-list [data-shop] .shop-card__title a').nth(2);
  const id = await link.evaluate((a) => a.closest('[data-shop]').getAttribute('data-shop'));
  await link.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction((i) => document.querySelector(`#results-list [data-shop="${i}"]`)?.getAttribute('aria-current') === 'true' && document.querySelector('.maplibregl-popup'), id, { timeout: 6000 });
  await idle(page);
  const f = await focusedShop(page);
  await page.context().close();
  assert(f.inList && f.id === id, `focus after Enter: ${JSON.stringify(f)}`);
  return `card ${id}: Enter → selected + popover, focus still on its card link`;
});

// 5: no JS — the static plate, H1, search form and city links still work.
await check('no-JS: H1, search form, city links, static plate, static list', async () => {
  const page = await open('index.html', 1440, 900, { js: false });
  const s = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent.trim(),
    form: !!document.querySelector('form[role="search"][action] input[name="q"]'),
    cities: [...document.querySelectorAll('.lp-cities a[href*="city="]')].map((a) => a.textContent.trim().split(/\s/)[0]),
    plate: (() => { const r = document.querySelector('.lp-static svg.static-plate')?.getBoundingClientRect(); return r ? Math.round(r.width) : 0; })(),
    list: document.querySelectorAll('#results-list article.shop-card').length,
  }));
  await page.context().close();
  assert(s.h1, 'no H1');
  assert(s.form, 'no GET search form with input[name=q]');
  assert(s.cities.length >= 4, `only ${s.cities.length} city links`);
  assert(s.plate > 0, 'static plate not rendered');
  assert(s.list === 13, `static list has ${s.list} items`);
  return `H1 “${s.h1}”; form ok; cities ${s.cities.join(', ')}; plate ${s.plate}px wide; ${s.list} list items`;
});

// 6: map failure — MapLibre CDN blocked keeps the static plate and shows the banner; the list still works.
await check('CDN blocked: static plate + “Map unavailable right now…” banner', async () => {
  const page = await open('index.html', 1440, 900, { blockMapLibre: true });
  await page.waitForSelector('.lp-map.is-failed', { timeout: 15000 });
  const s = await page.evaluate(() => {
    const b = document.querySelector('.lp-banner'), p = document.querySelector('.lp-static svg');
    return { banner: b && getComputedStyle(b).display !== 'none' ? b.textContent.trim() : '', plate: p ? getComputedStyle(p.parentNode).visibility : '',
      reason: document.querySelector('[data-atlas]').getAttribute('data-map-failure'), list: document.querySelectorAll('#results-list article.shop-card').length };
  });
  await page.context().close();
  assert(s.banner.startsWith('Map unavailable right now.'), `banner text: “${s.banner}”`);
  assert(s.plate === 'visible', 'static plate hidden');
  assert(s.list === 13, `list has ${s.list} items`);
  return `reason=${s.reason}; banner “${s.banner}”; plate visible; ${s.list} list items`;
});

// FR-008: malformed params keep the valid ones, drop the rest with one notice, and never break the map.
await check('malformed params: notice, valid filters kept, no false “Map unavailable” (1440)', async () => {
  const page = await open('index.html?process=bogus,digital&city=constructor&select=__proto__&inhouse=maybe', 1440, 900);
  const s = await page.evaluate(() => ({ notice: document.querySelector('.lp-notice:not([hidden])')?.textContent.trim() || '', digital: document.querySelector('[data-process="digital"]').getAttribute('aria-pressed'),
    failure: document.querySelector('[data-atlas]').getAttribute('data-map-failure'), url: location.search }));
  const c = await count(page);
  await page.context().close();
  assert(s.notice === MALFORMED, `notice: “${s.notice}”`);
  assert(s.digital === 'true', 'valid process filter dropped');
  assert(!s.failure, `map failure: ${s.failure}`);
  assert(!/bogus|constructor|__proto__|maybe/.test(s.url), `URL keeps bad values: ${s.url}`);
  return `notice shown; digital kept; map live; URL now “${s.url}”; “${c}”`;
});
await check('?city=constructor on explore: no false “Map unavailable”', async () => {
  const page = await open('explore.html?city=constructor', 1440, 900);
  const s = await page.evaluate(() => ({ failure: document.querySelector('[data-atlas]').getAttribute('data-map-failure'), notice: !document.querySelector('.lp-notice').hidden }));
  const c = await count(page);
  await page.context().close();
  assert(!s.failure && s.notice, JSON.stringify(s));
  return `map live, notice shown, falls back to the default place: “${c}”`;
});

// 7: attribution — the map credit is on top (not covered) and the PREPTA credit is visible, at 390 and 1440.
for (const [w, h] of [[1440, 900], [390, 844]]) {
  await check(`attribution visible (${w})`, async () => {
    const page = await open('index.html', w, h);
    await page.locator('.maplibregl-ctrl-attrib').scrollIntoViewIfNeeded();
    const map = await page.evaluate(() => {
      const el = document.querySelector('.maplibregl-ctrl-attrib'), r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { onTop: el.contains(hit), inView: r.top >= 0 && r.bottom <= innerHeight, text: el.textContent.trim() };
    });
    const credit = page.locator('.lp-facts .attribution');
    await credit.scrollIntoViewIfNeeded();
    const prepta = (await credit.isVisible()) ? (await credit.textContent()).trim() : '';
    await page.context().close();
    assert(map.onTop && map.inView, `map attribution covered or off-screen (${JSON.stringify(map)})`);
    assert(map.text.includes('Natural Earth (public domain)'), `map attribution text: ${map.text}`);
    assert(prepta.startsWith('A project by PREPTA'), 'PREPTA credit not visible');
    return `“${map.text}” on top; “${prepta.slice(0, 19)}” visible`;
  });
}

// FR-007 / AM-01 on the demo data, desktop switch and the phone filter sheet.
await check('in-house switch changes the count (explore 1440)', async () => {
  const page = await open('explore.html?city=ghent', 1440, 900);
  const before = await count(page);
  await page.locator('.ex-inhouse .switch').click();
  await page.waitForFunction((b) => document.querySelector('#results-count').textContent.trim() !== b, before, { timeout: 5000 });
  const after = await count(page);
  const s = await page.evaluate(() => ({ checked: document.querySelector('.ex-inhouse input').checked, url: location.search, d10: !!document.querySelector('#results-list [data-shop="D10"]') }));
  await page.context().close();
  assert(before.startsWith('10 shops match in Ghent') && after.startsWith('8 shops match in Ghent'), `${before} → ${after}`);
  assert(s.checked && s.url.includes('inhouse=1') && !s.d10, JSON.stringify(s));
  return `“${before}” → “${after}” (D03 outsourced, D10 not confirmed hidden); URL inhouse=1`;
});
await check('phone filter sheet: live “Show {n} shops”, Esc returns focus to Filters (390)', async () => {
  const page = await open('explore.html?city=ghent', 390, 844);
  await page.click('[data-filters-open]');
  await page.waitForSelector('#ex-filters[open]');
  await page.locator('#ex-filters .switch').click();
  const apply = (await page.locator('#ex-filters [data-filters-apply]').textContent()).trim();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#ex-filters').open, null, { timeout: 3000 });
  const s = await page.evaluate(() => ({ focus: document.activeElement?.hasAttribute('data-filters-open'), badge: document.querySelector('[data-filters-open] .count-badge').textContent, hidden: document.querySelector('[data-filters-open] .count-badge').hidden }));
  await page.context().close();
  assert(apply === 'Show 8 shops', `apply button: “${apply}”`);
  assert(s.focus && s.badge === '1' && !s.hidden, JSON.stringify(s));
  return `“${apply}”; Esc closed the sheet, focus back on Filters (badge 1)`;
});

// D-026: the two phone /explore defaults, and the board that shows them side by side.
await check('explore ?mode=list (390): list first; Map → sheet peeks, map on top, view=map in URL', async () => {
  const page = await open('explore.html?mode=list', 390, 844);
  const before = await page.evaluate(() => ({ mode: document.querySelector('[data-atlas]').getAttribute('data-mode'), detent: document.querySelector('.lp-results').getAttribute('data-detent'), list: document.querySelector('[data-detent-set="full"]').getAttribute('aria-pressed') }));
  await page.click('[data-detent-set="peek"]');
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const r = document.querySelector('#map').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 3);
    return { detent: document.querySelector('.lp-results').getAttribute('data-detent'), map: document.querySelector('[data-detent-set="peek"]').getAttribute('aria-pressed'), onMap: !!hit?.closest('#map'), url: location.search };
  });
  await page.context().close();
  assert(before.mode === 'list' && before.detent === 'full' && before.list === 'true', `initial ${JSON.stringify(before)}`);
  assert(after.detent === 'peek' && after.map === 'true' && after.onMap && after.url.includes('view=map'), `after Map ${JSON.stringify(after)}`);
  return 'mode=list, full/List → peek/Map, map visible, view=map';
});
await check('explore default (no mode, 390): map first per D-026, sheet at half', async () => {
  const page = await open('explore.html', 390, 844);
  const s = await page.evaluate(() => ({ detent: document.querySelector('.lp-results').getAttribute('data-detent'), seg: getComputedStyle(document.querySelector('.ex-mode')).display, toggle: document.querySelector('.lp-results__toggle').textContent,
    approx: !!document.querySelector('#map .marker--approx[data-shop="D10"]') }));
  await page.context().close();
  assert(s.detent === 'half' && s.seg === 'none' && s.toggle === 'Show map', JSON.stringify(s));
  assert(s.approx, 'D10 not drawn as an approximate marker');
  return `detent=${s.detent}, toggle “${s.toggle}”, D10 approximate marker`;
});
await check('D-026 board: both phone frames go live', async () => {
  const page = await open('d026-board.html', 1440, 1200, { live: false });
  const frames = page.frames().slice(1);
  for (const f of frames) await f.waitForSelector('.lp-map.is-live', { timeout: 30000 });
  const modes = await Promise.all(frames.map((f) => f.evaluate(() => document.querySelector('[data-atlas]').getAttribute('data-mode'))));
  await page.context().close();
  assert(frames.length === 2 && modes.join() === 'map,list', `frames ${frames.length}, modes ${modes}`);
  return `2 live frames: ${modes.join(' | ')}`;
});

// axe-core on the live states (markers, popover, controls, sheet, filter sheet) that the static axe-check.mjs pass may not reach.
for (const [url, w, h, label, prep] of [['index.html?city=ghent&select=D01', 1440, 900, 'landing live + popover @1440'], ['index.html', 390, 844, 'landing live @390'],
  ['explore.html?mode=map', 390, 844, 'explore map-first @390'], ['explore.html?mode=list', 390, 844, 'explore list-first @390'],
  ['explore.html?city=ghent', 390, 844, 'explore filter sheet open @390', async (p) => { await p.click('[data-filters-open]'); await p.waitForSelector('#ex-filters[open]'); }],
  ['index.html?theme=dark&city=ghent&select=D01', 1440, 900, 'landing live dark @1440'], ['explore.html?city=ghent&select=D10', 1440, 900, 'explore + approximate popover @1440'],
  ['d026-board.html', 1440, 1200, 'D-026 board (frames tested above)']]) {
  await check(`axe live: ${label}`, async () => {
    const board = url.startsWith('d026');
    const page = await open(url, w, h, { live: !board });
    if (board) for (const f of page.frames().slice(1)) await f.waitForSelector('.lp-map.is-live', { timeout: 30000 });
    if (url.includes('select=')) await page.waitForSelector('.maplibregl-popup', { timeout: 5000 });
    if (prep) await prep(page);
    const note = await axeOn(page, label, board);
    await page.context().close();
    return note;
  });
}

await check('no uncaught page errors', async () => { assert(!pageErrors.length, pageErrors.join(' | ')); });

await browser.close();
srv.kill();
const failed = results.filter((r) => !r[0]);
for (const [ok, name, note] of results) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? ` — ${note}` : ''}`);
console.log(failed.length ? `${failed.length} of ${results.length} checks failed` : `All ${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
