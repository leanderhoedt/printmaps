// Interaction checks for the landing + /explore validation designs (live MapLibre map). Exits 1 on any failed check.
//
// Run (no repo dependencies yet; uses the installed Google Chrome, WebGL via SwiftShader):
//   npm i --prefix "$TMPDIR/pw" playwright-core@1.56.1
//   PW_CORE="$TMPDIR/pw/node_modules/playwright-core/index.mjs" node docs/brand/tools/landing-interaction-check.mjs
// Serves docs/brand itself (`python3 -m http.server`, port 8794 or $PORT). Needs network for MapLibre GL JS 4.7.1 (unpkg),
// Google Fonts and axe-core 4.10.2 (cdnjs), which runs on the live states the static axe-check.mjs pass cannot reach.
// Touch contexts grow the real browser window by 120px: headless Chrome sizes the window to the viewport but keeps ~88px of
// browser UI in it, so CDP touch input in the bottom ~88px of the emulated viewport falls outside the real view and scrolls
// the page instead of hitting the element under the finger (Input.synthesizeScrollGesture says "Position out of bounds").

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
  const ctx = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: opts.js !== false, hasTouch: !!opts.touch });
  if (opts.blockMapLibre) await ctx.route(/unpkg\.com\/maplibre-gl/, (r) => r.abort());
  const page = await ctx.newPage();
  if (opts.touch) { const cdp = await ctx.newCDPSession(page), { windowId } = await cdp.send('Browser.getWindowForTarget'); await cdp.send('Browser.setWindowBounds', { windowId, bounds: { height: height + 120 } }); }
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
      return { onTop: el.contains(hit), inView: r.top >= 0 && r.bottom <= innerHeight, text: el.textContent.trim(), osm: el.querySelector('a[href="https://www.openstreetmap.org/copyright"]')?.textContent.trim() };
    });
    const credit = page.locator('.lp-facts .attribution');
    await credit.scrollIntoViewIfNeeded();
    const prepta = (await credit.isVisible()) ? (await credit.textContent()).trim() : '';
    await page.context().close();
    assert(map.onTop && map.inView, `map attribution covered or off-screen (${JSON.stringify(map)})`);
    assert(map.text.includes('Natural Earth') && map.osm === '© OpenStreetMap contributors', `map attribution: ${map.text} (OSM link: ${map.osm})`);
    assert(prepta.startsWith('A project by PREPTA'), 'PREPTA credit not visible');
    return `“${map.text}” on top, OSM credit links the licence; “${prepta.slice(0, 19)}” visible`;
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
  assert(before.startsWith('10 shops match in this view') && after.startsWith('8 shops match in this view'), `${before} → ${after}`);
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

// ---------- Phone shell (D-025 P1 round, COMPONENT-STATES §3a): map-first, snaps, Map | List switch, controls, D-028 ----------
const detent = (page) => page.evaluate(() => document.querySelector('.lp-results').getAttribute('data-detent'));
const settle = (page) => page.waitForTimeout(450);   // 250ms snap + the map padding ease
const listed = (page) => page.evaluate(() => [...document.querySelectorAll('#results-list [data-shop]')].map((e) => e.getAttribute('data-shop')));
// Geometry at the current snap. Map share = rows between the landing overlay (or the explore bar) and the sheet's top edge.
const shell = (page) => page.evaluate(() => {
  const r = (e) => e.getBoundingClientRect();
  const on = (el) => { const b = r(el); return b.width > 0 && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); };
  const sheet = r(document.querySelector('.lp-results'));
  const top = document.querySelector('.lp-hero') ? r(document.querySelector('.lp-search')).bottom : r(document.querySelector('.lp-map')).top;
  const card = document.querySelector('#results-list .shop-card'), cb = card && r(card), count = r(document.querySelector('#results-count'));
  const ctrls = [...document.querySelectorAll('#map .maplibregl-ctrl-group, #map .maplibregl-ctrl-attrib')];
  return {
    share: (sheet.top - top) / innerHeight,
    card: cb && { top: Math.round(cb.top), bottom: Math.round(cb.bottom), full: cb.top >= sheet.top && cb.bottom <= Math.min(sheet.bottom, innerHeight), row: cb.top + 36 <= Math.min(sheet.bottom, innerHeight), edge: cb.top + 4 <= Math.min(sheet.bottom, innerHeight) },
    countOk: count.top >= sheet.top && count.bottom <= innerHeight,
    ctrls: ctrls.map((c) => ({ name: c.classList.contains('maplibregl-ctrl-attrib') ? 'attribution' : c.querySelector('.maplibregl-ctrl-geolocate') ? 'locate' : 'zoom', ok: r(c).bottom <= sheet.top + 0.5 && on(c) })),
    switchOk: on(document.querySelector('.lp-switch')),
    field: r(document.querySelector('#q-field')).height,
    hscroll: document.documentElement.scrollWidth > innerWidth,
  };
});

// P1 #2: both phone pages open on the live map, sheet at half; at 375×812 the map is ≥ 45% of the screen and one card is whole.
for (const url of ['index.html', 'explore.html']) {
  await check(`phone default ${url} (375×812): map-first at half, map ≥ 45% of the screen, one full card`, async () => {
    const page = await open(url, 375, 812, { touch: true });
    const d = await detent(page), g = await shell(page);
    await page.context().close();
    assert(d === 'half', `detent ${d}`);
    assert(g.share >= 0.45, `map share ${(g.share * 100).toFixed(1)}%`);
    assert(g.card && g.card.full, `first card ${JSON.stringify(g.card)}`);
    return `half; map ${(g.share * 100).toFixed(1)}% of the screen; first card ${g.card.top}–${g.card.bottom}px whole`;
  });
}

// P1 #2/#3 at every phone size: one-row search, and at peek / half / near-full the switch, the count, the first card row,
// zoom, locate and attribution all stay visible above the sheet's edge (never covered).
for (const [w, h] of [[320, 640], [375, 812], [390, 844], [430, 932], [375, 560]]) {
  await check(`phone shell ${w}×${h}: one-row search; switch, count, controls visible at peek/half/near-full; first card row at half and near-full`, async () => {
    const notes = [];
    for (const url of ['index.html', 'explore.html']) {
      const page = await open(url, w, h, { touch: true });
      const g0 = await shell(page);
      assert(g0.field <= 64, `${url}: search field wraps (${Math.round(g0.field)}px tall)`);
      assert(!g0.hscroll, `${url}: horizontal scroll`);
      const shares = [];
      for (const d of ['peek', 'half', 'full']) {
        await page.evaluate((x) => window.__psa.setDetent(x), d);
        await settle(page);
        const g = await shell(page);
        const bad = g.ctrls.filter((c) => !c.ok).map((c) => c.name);
        assert(g.ctrls.length === 3 && !bad.length, `${url} @${d}: covered or below the sheet edge: ${bad.join(', ') || g.ctrls.length + ' controls'}`);
        assert(g.switchOk, `${url} @${d}: Map | List switch covered`);
        assert(g.countOk && g.card && (d === 'peek' ? g.card.edge : g.card.row), `${url} @${d}: count or first card ${d === 'peek' ? 'edge' : 'row'} hidden (${JSON.stringify(g.card)})`);
        shares.push(Math.round(g.share * 100));
      }
      await page.context().close();
      notes.push(`${url.replace('.html', '')} map ${shares.join('/')}%`);
    }
    return notes.join('; ') + ' (peek/half/near-full)';
  });
}

// P1 #3: drag or swipe the sheet header with velocity snapping; the handle also works as a button and with arrow keys.
await check('sheet: slow drag → nearest snap, flick → next snap, handle tap cycles (mouse pointer, 375)', async () => {
  const page = await open('explore.html', 375, 812, { touch: true });
  const s = await page.evaluate(() => window.__psa.snaps());
  const grab = async () => { const b = await page.locator('.lp-results__head').boundingBox(); return [b.x + 40, b.y + b.height / 2]; };
  let [x, y] = await grab();
  const dy = (s.full - s.half) * 0.7;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) { await page.mouse.move(x, y - (dy * i) / 20); await page.waitForTimeout(50); }   // ≈ 0.2 px/ms
  await page.waitForTimeout(80);
  await page.mouse.up();
  await settle(page);
  const a = await detent(page);
  const flick = async () => { [x, y] = await grab(); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 70, { steps: 3 }); await page.mouse.up(); await settle(page); return detent(page); };
  const b = await flick(), c = await flick();
  await page.click('.lp-results .sheet__handle');
  await settle(page);
  const d = await detent(page);
  await page.context().close();
  assert(a === 'full' && b === 'half' && c === 'peek' && d === 'half', `slow drag → ${a}, flick → ${b}, flick → ${c}, tap → ${d}`);
  return `slow drag up (${Math.round(dy)}px) → near-full; flick down → half; flick down → peek; handle tap → half`;
});
await check('sheet handle keyboard: ArrowUp/ArrowDown move between snaps, Enter cycles (375)', async () => {
  const page = await open('index.html', 375, 812, { touch: true });
  await page.focus('.lp-results .sheet__handle');
  const seq = [];
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter']) { await page.keyboard.press(k); await settle(page); seq.push(await detent(page)); }
  const exp = await page.evaluate(() => document.querySelector('.lp-results .sheet__handle').getAttribute('aria-expanded'));
  await page.context().close();
  assert(seq.join() === 'full,half,peek,peek,half', seq.join());
  return `ArrowUp → full, ArrowDown → half → peek (stays at peek), Enter → half; aria-expanded=${exp}`;
});

// P1 #2: the Map | List switch keeps query text, place chip, filters, selection and map position, with the same map instance.
await check('Map | List switch keeps query, filters, selection and map position; same map instance; session memory (375)', async () => {
  const page = await open('explore.html?city=ghent', 375, 812, { touch: true });
  await page.evaluate(() => { window.__psa.map.__probe = 'first-instance'; });
  await page.click('[data-filters-open]');
  await page.waitForSelector('#ex-filters[open]');
  await page.click('#ex-filters [data-process="digital"]');
  await page.click('#ex-filters [data-filters-apply]');
  await page.waitForFunction(() => !document.querySelector('#ex-filters').open && document.activeElement?.hasAttribute('data-filters-open'));   // focus back on Filters first
  await page.evaluate(() => { document.querySelector('#q').value = 'Demo'; });   // unsubmitted query text (no suggestions open)
  await page.click('[data-view-set="list"]');
  await settle(page);
  const id = (await listed(page))[1];
  const where = await page.locator(`#results-list [data-shop="${id}"] .shop-card__where`).boundingBox();
  await page.touchscreen.tap(where.x + 20, where.y + where.height / 2);   // a tap on the card body: the whole card is the target
  await page.waitForFunction((i) => document.querySelector(`#results-list [data-shop="${i}"]`)?.getAttribute('aria-current') === 'true', id, { timeout: 5000 });
  await page.waitForFunction(() => !window.__psa.map.isMoving());
  await idle(page);
  const snap = () => page.evaluate(() => {
    const m = window.__psa.map, c = m.getCenter();
    return { probe: m.__probe, camera: `${c.lng.toFixed(5)},${c.lat.toFixed(5)} z${m.getZoom().toFixed(3)}`, selected: window.__psa.state.selected,
      chip: document.querySelector('#q-field .query-chip')?.textContent.trim(), q: document.querySelector('#q').value, digital: document.querySelector('#ex-filters [data-process="digital"]').getAttribute('aria-pressed'),
      badge: document.querySelector('[data-filters-open] .count-badge').textContent, count: document.querySelector('#results-count').textContent,
      detent: document.querySelector('.lp-results').getAttribute('data-detent'), view: new URLSearchParams(location.search).get('view'), pressed: document.querySelector('[data-view-set="list"]').getAttribute('aria-pressed') };
  });
  const list1 = await snap();
  await page.click('[data-view-set="map"]');
  await settle(page);
  const map1 = await snap();
  await page.click('[data-view-set="list"]');
  await settle(page);
  const list2 = await snap();
  await page.goto(BASE + 'explore.html?city=ghent', { waitUntil: 'load' });   // no view= in the URL: the session remembers List
  await page.waitForSelector('.lp-map.is-live', { timeout: 30000 });
  const remembered = await detent(page);
  await page.goto(BASE + 'explore.html?city=ghent&view=map', { waitUntil: 'load' });   // the URL wins over the session
  await page.waitForSelector('.lp-map.is-live', { timeout: 30000 });
  const urlWins = await detent(page);
  await page.context().close();
  assert(list1.detent === 'full' && list1.view === 'list' && list1.pressed === 'true', `List: ${JSON.stringify(list1)}`);
  assert(map1.detent === 'half' && map1.view === null && map1.pressed === 'false', `Map: ${JSON.stringify(map1)}`);
  for (const k of ['probe', 'camera', 'selected', 'chip', 'q', 'digital', 'badge', 'count']) assert(list1[k] === map1[k] && map1[k] === list2[k], `${k}: ${list1[k]} → ${map1[k]} → ${list2[k]}`);
  assert(list1.selected === id && list1.digital === 'true' && list1.q === 'Demo', JSON.stringify(list1));
  assert(remembered === 'full' && urlWins === 'half', `session memory ${remembered}, ?view=map ${urlWins}`);
  return `List ↔ Map ↔ List: same map instance, camera ${map1.camera}, ${id} selected, chip “${map1.chip}”, “Demo” typed, Digital on, “${map1.count}”; reload → List (session), ?view=map → Map`;
});

// P1 #3: zooming with + / − never produces a false empty list; the viewport empty state offers Zoom out / Show all.
await check('+/− zoom never shows a false empty state (explore Ghent, 375)', async () => {
  const page = await open('explore.html?city=ghent', 375, 812, { touch: true });
  const steps = [];
  for (const sel of ['in', 'in', 'in', 'out', 'out', 'out', 'out']) {
    await page.click(`.maplibregl-ctrl-zoom-${sel}`);
    await page.waitForFunction(() => !window.__psa.map.isMoving(), null, { timeout: 5000 });
    await idle(page);
    const s = await page.evaluate(() => {
      const o = document.querySelector('.lp-map').getBoundingClientRect(), v = window.__psa.visibleBox();
      const seen = [...document.querySelectorAll('#map .marker, #map .cluster')].filter((m) => { const b = m.getBoundingClientRect(), x = (b.left + b.right) / 2, y = m.classList.contains('cluster') ? (b.top + b.bottom) / 2 : b.bottom + 6; return b.width && x > o.left + v.left && x < o.left + v.right && y > o.top + v.top && y < o.top + v.bottom; }).length;
      return { n: document.querySelectorAll('#results-list [data-shop]').length, seen, vempty: !document.querySelector('.lp-vempty').hidden, note: !!document.querySelector('#results-list .lp-citynote'), empty: !document.querySelector('.lp-empty').hidden, z: window.__psa.map.getZoom() };
    });
    assert(!s.empty, `“No perfect match.” shown at z${s.z.toFixed(2)}`);
    assert(!(s.seen > 0 && s.n === 0), `false empty at z${s.z.toFixed(2)}: ${s.seen} markers on screen, list empty`);
    assert((s.n === 0) === (s.vempty || s.note) && !(s.vempty && s.note), `viewport empty ${s.vempty}, city-level note ${s.note}, with ${s.n} listed`);   // one empty message: the note replaces it
    steps.push(`${sel === 'in' ? '+' : '−'} z${s.z.toFixed(1)}: ${s.n} listed/${s.seen} on map`);
  }
  await page.context().close();
  return steps.join(', ');
});
await check('viewport empty state: “No shops in this view”, Zoom out and Show all {n} (explore Ghent, 375)', async () => {
  const page = await open('explore.html?city=ghent', 375, 812, { touch: true });
  await page.evaluate(() => window.__psa.map.jumpTo({ center: [3.66, 51.108], zoom: 14.5 }));   // north-west corner of the extract: no demo shop
  await page.waitForFunction(() => !document.querySelector('.lp-vempty').hidden, null, { timeout: 5000 });
  const a = await page.evaluate(() => ({ text: document.querySelector('.lp-vempty b').textContent, all: document.querySelector('.lp-vempty [data-show-all]').textContent.trim(), n: document.querySelectorAll('#results-list [data-shop]').length,
    count: document.querySelector('#results-count').textContent, empty: !document.querySelector('.lp-empty').hidden }));
  const z0 = await zoom(page);
  await page.click('.lp-vempty [data-zoom-out]');
  await page.waitForFunction((z) => window.__psa.map.getZoom() < z - 0.5 && !window.__psa.map.isMoving(), z0, { timeout: 5000 });
  const z1 = await zoom(page);
  await page.evaluate(() => window.__psa.map.jumpTo({ center: [3.66, 51.108], zoom: 14.5 }));
  await page.waitForFunction(() => !document.querySelector('.lp-vempty').hidden, null, { timeout: 5000 });
  await page.click('.lp-vempty [data-show-all]');
  await page.waitForFunction(() => document.querySelector('.lp-vempty').hidden && !window.__psa.map.isMoving(), null, { timeout: 6000 });
  const n2 = (await listed(page)).length;
  await page.context().close();
  assert(a.text === 'No shops in this view' && a.n === 0 && !a.empty && /^0 shops match in this view/.test(a.count), JSON.stringify(a));
  assert(a.all === 'Show all 10', `button: “${a.all}”`);   // the current search: the Ghent shops that match the filters
  assert(n2 === 10, `Show all → ${n2} listed`);
  return `“${a.text}” (“${a.count}”), Zoom out z${z0.toFixed(1)} → z${z1.toFixed(1)}, “${a.all}” → ${n2} listed`;
});

// P1 #4 (D-028, ADR-0005): city-precision shops rank by the expected distance R·f(d/R), and the card shows that same number.
await check('D-028: Ghent order from the reference point, shown distance = ranking distance, D10 “≈ … approximate” (explore 1440)', async () => {
  const page = await open('explore.html?city=ghent', 1440, 900);
  const s = await page.evaluate(() => ({
    ids: [...document.querySelectorAll('#results-list [data-shop]')].map((e) => e.getAttribute('data-shop')),
    dist: [...document.querySelectorAll('#results-list [data-shop]')].map((e) => e.querySelector('.shop-card__dist')?.textContent || ''),
    approxMarker: !!document.querySelector('#map .marker--approx[data-shop="D10"]'),
    circle: !!document.querySelector('.approx-area') || window.__psa.map.getStyle().layers.some((l) => /approx|area|circle/.test(l.id)),
  }));
  await page.evaluate(() => window.__psa.focusShop('D10'));
  await page.waitForSelector('.maplibregl-popup .lp-pop__dist', { timeout: 6000 });
  const pop = await page.locator('.maplibregl-popup .lp-pop__dist').textContent();
  await page.context().close();
  const km = s.dist.map((t) => parseFloat(t.replace('≈ ', '')));
  const d10 = s.dist[s.ids.indexOf('D10')];
  assert(s.ids.join() === 'D01,D07,D09,D02,D08,D03,D05,D10,D04,D06', `order ${s.ids.join()}`);
  assert(km.every((v, i) => i === 0 || v >= km[i - 1]), `shown distances not ascending: ${s.dist.join(' | ')}`);
  assert(/^≈ \d+\.\d km · approximate \(city-level location\)$/.test(d10) && pop === d10, `D10 card “${d10}”, popover “${pop}”`);
  assert(s.dist.filter((t, i) => s.ids[i] !== 'D10').every((t) => /^\d+\.\d km$/.test(t)), `exact labels: ${s.dist.join(' | ')}`);
  assert(s.approxMarker && !s.circle, `approx marker ${s.approxMarker}, area circle ${s.circle}`);
  return `${s.ids.join(' ')}; ${s.dist.join(' · ')}; popover “${pop}”; dashed marker, no area circle`;
});

// P1 #3: one-finger pan on phones (no cooperative-gesture overlay); dragging the list never moves the map.
await check('phones: one-finger touch pan moves the map, no gesture overlay; list drag leaves the map still (375)', async () => {
  const page = await open('explore.html', 375, 812, { touch: true });
  const cdp = await page.context().newCDPSession(page);
  const swipe = async ([x0, y0], [x1, y1]) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8 }] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(600);
  };
  const center = () => page.evaluate(() => window.__psa.map.getCenter().toArray().map((v) => +v.toFixed(5)).join());
  // a point on bare map: between the switch row and the sheet, not on a marker or control
  const p = await page.evaluate(() => {
    const top = document.querySelector('.lp-switch').getBoundingClientRect().bottom + 16, bottom = document.querySelector('.lp-results').getBoundingClientRect().top - 90;
    for (let y = top; y < bottom; y += 12) for (let x = 24; x < innerWidth - 120; x += 12) if (document.elementFromPoint(x, y)?.matches('canvas.maplibregl-canvas')) return [x, y];
    return null;
  });
  assert(p, 'no bare map point found');
  const c0 = await center();
  await swipe(p, [p[0] + 70, p[1] + 50]);
  const c1 = await center();
  const coop = await page.evaluate(() => ({ enabled: window.__psa.map.cooperativeGestures.isEnabled(), overlay: !!document.querySelector('.maplibregl-cooperative-gesture-screen.maplibregl-show') }));
  await page.evaluate(() => window.__psa.setDetent('full'));
  await settle(page);
  const lb = await page.locator('#results-list').boundingBox();
  const c2 = await center();
  await swipe([lb.x + lb.width / 2, lb.y + lb.height - 40], [lb.x + lb.width / 2, lb.y + 60]);
  const c3 = await center();
  const over = await page.evaluate(() => getComputedStyle(document.querySelector('#results-list')).overscrollBehaviorY);
  await page.context().close();
  assert(c1 !== c0, 'one-finger swipe did not pan the map');
  assert(!coop.enabled && !coop.overlay, `cooperative gestures ${JSON.stringify(coop)}`);
  assert(c3 === c2 && over === 'contain', `list drag moved the map (${c2} → ${c3}) or overscroll ${over}`);
  return `swipe pans ${c0} → ${c1}; no cooperative overlay; list swipe keeps ${c3}; overscroll-behavior ${over}`;
});

// 44px marker hit areas on phones, the whole card is tappable, and keyboard order follows COMPONENT-STATES §3a.
await check('phone markers: 44×44 hit area around the 28×22 label; tap at the edge selects (explore Ghent, 375)', async () => {
  const page = await open('explore.html?city=ghent', 375, 812, { touch: true });
  const m = await page.evaluate(() => {
    for (const el of document.querySelectorAll('#map .marker')) {
      const b = el.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const pts = [[cx - 20, cy], [cx + 20, cy], [cx, cy - 20], [cx, cy + 20]];
      if (pts.every(([x, y]) => el.contains(document.elementFromPoint(x, y)))) return { id: el.getAttribute('data-shop'), w: Math.round(b.width), h: Math.round(b.height), x: cx + 19, y: cy };
    }
    return null;
  });
  assert(m, 'no marker answers taps 20px from its centre on all four sides');
  await page.touchscreen.tap(m.x, m.y);
  await page.waitForFunction((i) => document.querySelector(`#results-list [data-shop="${i}"]`)?.getAttribute('aria-current') === 'true', m.id, { timeout: 5000 });
  await page.context().close();
  return `${m.id}: ${m.w}×${m.h} label, taps ±20px all hit it; a tap 19px right of centre selected it`;
});
for (const url of ['index.html', 'explore.html']) {
  await check(`phone focus order ${url} (375): search → filters → view switch → sheet → list → map`, async () => {
    const page = await open(url, 375, 812, { touch: true });
    await page.focus('#q');
    const stops = [];
    for (let i = 0; i < 40 && !stops.includes('map'); i++) {
      await page.keyboard.press('Tab');
      stops.push(await page.evaluate(() => {
        const a = document.activeElement;
        if (a.matches('[data-filters-open]')) return 'filters';
        if (a.matches('[data-view-set]')) return 'switch';
        if (a.matches('.sheet__handle')) return 'handle';
        if (a.matches('.lp-sortinfo summary')) return 'sort-info';
        if (a.closest('#results-list')) return 'list';
        if (a.closest('#map')) return 'map';
        return a.tagName.toLowerCase() + '.' + String(a.className).split(' ')[0];
      }));
    }
    await page.context().close();
    const seq = stops.filter((k, i) => k !== stops[i - 1]);
    assert(seq.join() === 'filters,switch,handle,sort-info,list,map', `order: ${seq.join(' → ')}`);
    return `#q → ${seq.join(' → ')} (${stops.length} Tabs)`;
  });
}
await check('Esc closes the phone menu and returns focus to Menu (375)', async () => {
  const page = await open('explore.html', 375, 812, { live: false });
  await page.click('.site-header__menu');
  const opened = await page.evaluate(() => document.getElementById('top-header').classList.contains('is-open'));
  await page.keyboard.press('Escape');
  const s = await page.evaluate(() => ({ open: document.getElementById('top-header').classList.contains('is-open'), focus: !!document.activeElement?.matches('.site-header__menu'), expanded: document.querySelector('.site-header__menu').getAttribute('aria-expanded') }));
  await page.context().close();
  assert(opened && !s.open && s.focus && s.expanded === 'false', `opened ${opened}, after Esc ${JSON.stringify(s)}`);
  return 'Menu opens; Esc closes it, aria-expanded=false, focus on Menu';
});
await check('D-026 board: both phone frames go live (Option 1 map at half, Option 2 list)', async () => {
  const page = await open('d026-board.html', 1440, 1200, { live: false });
  const frames = page.frames().slice(1);
  for (const f of frames) await f.waitForSelector('.lp-map.is-live', { timeout: 30000 });
  const snapsNow = await Promise.all(frames.map((f) => f.evaluate(() => document.querySelector('.lp-results').getAttribute('data-detent'))));
  await page.context().close();
  assert(frames.length === 2 && snapsNow.join() === 'half,full', `frames ${frames.length}, snaps ${snapsNow}`);
  return `2 live frames: ${snapsNow.join(' | ')}`;
});

// ---------- Follow-up fix pass (independent review 2): A–H ----------
// CDP touch drag (real gesture pipeline): returns where the scroll went.
async function touchDrag(page, x, y0, dy) {
  const cdp = await page.context().newCDPSession(page);
  const t = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await page.evaluate(() => { scrollTo(0, 0); const l = document.querySelector('#results-list'); if (l) l.scrollTop = 0; });
  await page.waitForTimeout(250);
  await t('touchStart', y0);
  for (let i = 1; i <= 8; i++) { await page.waitForTimeout(16); await t('touchMove', y0 + (dy * i) / 8); }
  await t('touchEnd', y0 + dy);
  await page.waitForTimeout(500);
  return page.evaluate(() => ({ page: Math.round(scrollY), list: Math.round(document.querySelector('#results-list')?.scrollTop || 0) }));
}

// A: a drag anywhere on the sheet scrolls the list (never the page), including from the bottom 90px, at half and near-full;
// where nothing can scroll (the viewport empty state) the page stays put too.
await check('A · sheet drags from the bottom zone scroll the list, never the page (375×812 half + near-full, empty state)', async () => {
  const page = await open('explore.html', 375, 812, { touch: true });
  const out = [];
  for (const d of ['half', 'full']) {
    await page.evaluate((x) => window.__psa.setDetent(x), d);
    await settle(page);
    for (const y0 of [812 - 70, 812 - 20]) {
      const r = await touchDrag(page, 150, y0, -80);
      assert(r.page === 0 && r.list > 0, `${d}, drag from y=${y0}: page ${r.page}px, list ${r.list}px`);
      out.push(`${d}@${y0}: list ${r.list}px`);
    }
  }
  await page.evaluate(() => { window.__psa.setDetent('half'); window.__psa.map.jumpTo({ center: [3.66, 51.108], zoom: 14.5 }); });
  await page.waitForFunction(() => !document.querySelector('.lp-vempty').hidden, null, { timeout: 5000 });
  await settle(page);
  const vb = await page.locator('.lp-vempty').boundingBox();
  const e = await touchDrag(page, vb.x + 40, vb.y + vb.height / 2, -80);
  await page.context().close();
  assert(e.page === 0, `drag on the empty state scrolled the page by ${e.page}px`);
  return out.join(', ') + '; empty state: page 0px';
});

// B + C: at the five phone sizes, the map band (overlay → sheet top) and the unobstructed share (canvas on top, sampled every
// 4px over the whole screen), and no marker or cluster under the switch, plate chip, controls or attribution.
for (const [w, h, band, unob] of [[320, 568, 40, 30], [375, 560, 40, 30], [375, 812, 45, 37], [390, 844, 45, 37], [430, 932, 45, 37]]) {
  await check(`B+C · ${w}×${h}: map band ≥ ${band}%, unobstructed ≥ ${unob}%, no marker under the switch or controls (landing + explore)`, async () => {
    const notes = [];
    for (const url of ['index.html', 'explore.html']) {
      const page = await open(url, w, h, { touch: true });
      const m = await page.evaluate(() => {
        let tot = 0, hit = 0;
        for (let y = 2; y < innerHeight; y += 4) for (let x = 2; x < innerWidth; x += 4) { tot++; const el = document.elementFromPoint(x, y); if (el && (el.classList.contains('maplibregl-canvas') || el.closest('.maplibregl-canvas-container'))) hit++; }
        const sheet = document.querySelector('.lp-results').getBoundingClientRect();
        const top = document.querySelector('.lp-hero') ? document.querySelector('.lp-search').getBoundingClientRect().bottom : document.querySelector('.lp-map').getBoundingClientRect().top;
        const obst = [...document.querySelectorAll('.lp-switch, .lp-plate-chip, #map .maplibregl-ctrl-group, #map .maplibregl-ctrl-attrib')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
        const under = [...document.querySelectorAll('#map .marker, #map .cluster')].filter((el) => { const r = el.getBoundingClientRect(); return r.width && obst.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top); }).map((el) => el.textContent);
        return { band: (100 * (sheet.top - top)) / innerHeight, unob: (100 * hit) / tot, under };
      });
      await page.context().close();
      assert(m.band >= band && m.unob >= unob, `${url}: band ${m.band.toFixed(1)}%, unobstructed ${m.unob.toFixed(1)}%`);
      assert(!m.under.length, `${url}: markers under the switch or controls: ${m.under.join(', ')}`);
      notes.push(`${url.replace('.html', '')} ${m.band.toFixed(1)} / ${m.unob.toFixed(1)}%`);
    }
    return notes.join('; ') + ' (band / unobstructed); no marker under an overlay';
  });
}

// D: clusters keep their own accessible name (MapLibre writes "Map marker" into aria-label on creation).
await check('D · clusters are named “Cluster of {n} shops. Zoom in”, never “Map marker” (landing 1440 + 375)', async () => {
  const names = [];
  for (const [w, h] of [[1440, 900], [375, 812]]) {
    const page = await open('index.html', w, h, { touch: w < 768 });
    names.push(...(await page.evaluate(() => [...document.querySelectorAll('#map .cluster, #map .marker')].map((e) => e.getAttribute('aria-label')))));
    await page.context().close();
  }
  const clusters = names.filter((n) => /^Cluster/.test(n || ''));
  assert(clusters.length && clusters.every((n) => /^Cluster of \d+ shops\. Zoom in$/.test(n)), `cluster names: ${clusters.join(' | ')}`);
  assert(!names.some((n) => !n || n === 'Map marker'), `unnamed or “Map marker”: ${names.filter((n) => !n || n === 'Map marker').length}`);
  return `${clusters.length} clusters, e.g. “${clusters[0]}”; ${names.length - clusters.length} markers named “{n}. {shop}, {city}”`;
});

// E + F: the sort note names the real anchor; D10 (city level) counts at the default city zoom and leaves the map, the count
// and the list at street zoom, where one note row offers to zoom out (ADR-0005 §5 proposal).
await check('E+F · sort note names the anchor; D10 in view at the city zoom, replaced by the city-level note at z13+ (explore 375)', async () => {
  const page = await open('explore.html', 375, 812, { touch: true });
  const state = () => page.evaluate(() => ({ list: [...document.querySelectorAll('#results-list [data-shop]')].map((e) => e.getAttribute('data-shop')), marker: (() => { const m = document.querySelector('#map .marker[data-shop="D10"]'); return !!m && m.getBoundingClientRect().width > 0; })(),
    note: document.querySelector('#results-list .lp-citynote p')?.textContent || '', btn: !!document.querySelector('#results-list .lp-citynote [data-zoom-out]'), count: document.querySelector('#results-count').textContent, z: window.__psa.map.getZoom(),
    sort: document.querySelector('.lp-sortinfo__text').textContent }));
  const a = await state();
  await page.evaluate(() => window.__psa.map.jumpTo({ center: [3.7245, 51.0545], zoom: 13.2 }));   // the Ghent reference point (old town)
  await page.waitForFunction(() => !!document.querySelector('#results-list .lp-citynote'), null, { timeout: 5000 });
  const b = await state();
  const sheetUi = await page.evaluate(() => {
    const sheet = document.querySelector('.lp-results').getBoundingClientRect(), p = document.querySelector('#results-list .lp-citynote p').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.lp-results [data-zoom-out]')].filter((e) => e.getBoundingClientRect().width > 0).length;
    return { buttons, textVisible: p.top >= sheet.top && p.bottom <= Math.min(sheet.bottom, innerHeight) };
  });
  await page.click('#results-list .lp-citynote [data-zoom-out]');   // one tap: straight to a zoom that includes D10
  await page.waitForFunction(() => !window.__psa.map.isMoving() && !!document.querySelector('#results-list [data-shop="D10"]'), null, { timeout: 6000 });
  const zAfter = await zoom(page);
  const back = await state();
  await page.goto(BASE + 'index.html', { waitUntil: 'load' });
  await page.waitForSelector('.lp-map.is-live', { timeout: 30000 });
  const landingSort = await page.locator('.lp-sortinfo__text').textContent();
  await page.context().close();
  assert(a.list.includes('D10') && a.marker && !a.note, `city zoom z${a.z.toFixed(1)}: ${JSON.stringify(a)}`);
  assert(!b.list.includes('D10') && !b.marker && b.btn && b.note === '1 more shop in Ghent is listed at city level. Zoom out to include it.', `z13.2: ${JSON.stringify(b)}`);
  assert(sheetUi.buttons === 1 && sheetUi.textVisible, `z13.2 sheet: ${JSON.stringify(sheetUi)}`);
  assert(back.list.includes('D10') && back.marker && !back.note, `after one Zoom out (z${zAfter.toFixed(1)}): ${JSON.stringify(back)}`);
  assert(/^Sorted by relevance, then distance from Ghent centre and name, never by payment\. City-level shops use the average distance across their municipality\.$/.test(a.sort), `explore note: ${a.sort}`);
  assert(landingSort.includes('distance from the centre of the map view'), `landing note: ${landingSort}`);
  return `z${a.z.toFixed(1)}: D10 listed + drawn; z13.2: “${b.note}”, one Zoom out, text fully visible; one tap → z${zAfter.toFixed(1)}, D10 back; notes name Ghent centre / the map view centre`;
});

// D-028, owner clarification 1: city-level shops stay discoverable in search results at any zoom. A place search, a select=
// deep link and a pick from the suggestions frame the map so D10 counts (box ≥ 25% of Ghent's 156 km²); picking it while zoomed
// in zooms out just enough. The note row stays for manual zoom-ins.
await check('D-028 · searches, deep links and picks include the city-level D10 (768 default + select=, 1440 pick at z14, 375 place search at z13)', async () => {
  const boxKm2 = (page) => page.evaluate(() => {
    const m = window.__psa.map, b = window.__psa.visibleBox(), sw = m.unproject([b.left, b.bottom]), ne = m.unproject([b.right, b.top]);
    const km = (a, c) => { const r = Math.PI / 180, h = Math.sin(((c[1] - a[1]) * r) / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(c[1] * r) * Math.sin(((c[0] - a[0]) * r) / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.sqrt(h)); };
    return km([sw.lng, sw.lat], [ne.lng, sw.lat]) * km([sw.lng, sw.lat], [sw.lng, ne.lat]);
  });
  const listed = (page) => page.evaluate(() => [...document.querySelectorAll('#results-list [data-shop]')].map((e) => e.getAttribute('data-shop')));
  const out = [];
  let page = await open('explore.html', 768, 1024);
  assert((await listed(page)).includes('D10'), `768 default: D10 not listed (box ${(await boxKm2(page)).toFixed(0)} km²)`);
  out.push(`768 default: D10 listed, box ${(await boxKm2(page)).toFixed(0)} km²`);
  await page.context().close();
  page = await open('explore.html?select=D10', 768, 1024);
  await page.waitForFunction(() => document.querySelector('#results-list [data-shop="D10"]')?.getAttribute('aria-current') === 'true', null, { timeout: 6000 });
  out.push('768 select=D10: selected + listed');
  await page.context().close();
  page = await open('explore.html', 1440, 900);
  await page.evaluate(() => window.__psa.map.jumpTo({ center: [3.725, 51.054], zoom: 14 }));
  await page.waitForFunction(() => !!document.querySelector('#results-list .lp-citynote'), null, { timeout: 5000 });
  await page.fill('#q', 'Quick Print');
  await page.waitForSelector('#q-suggest [role="option"]', { timeout: 5000 });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('#results-list [data-shop="D10"]')?.getAttribute('aria-current') === 'true' && !window.__psa.map.isMoving(), null, { timeout: 8000 });
  const pick = { z: await zoom(page), area: await boxKm2(page) };
  await page.context().close();
  assert(pick.area >= 39 && pick.area < 50 && pick.z < 14, `1440 pick: z${pick.z.toFixed(2)}, box ${pick.area.toFixed(1)} km²`);
  out.push(`1440 pick at z14 → z${pick.z.toFixed(2)}, box ${pick.area.toFixed(1)} km² (just enough), D10 selected`);
  page = await open('explore.html', 375, 812, { touch: true });
  await page.evaluate(() => window.__psa.map.jumpTo({ center: [3.725, 51.054], zoom: 13.2 }));
  await page.waitForFunction(() => !!document.querySelector('#results-list .lp-citynote'), null, { timeout: 5000 });
  await page.fill('#q', 'Ghent');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.__psa.map.isMoving() && !!document.querySelector('#results-list [data-shop="D10"]'), null, { timeout: 8000 });
  out.push(`375 place search at z13.2 → z${(await zoom(page)).toFixed(2)}, D10 listed`);
  await page.context().close();
  return out.join('; ');
});

// G: labels at the default city zoom, and the greedy pass keeps them off each other and off markers at z12.5.
await check('G · district names at the city zoom; no label overlaps a label or marker at z12.5 (explore 375 + 1440)', async () => {
  const visible = (page) => page.evaluate(() => {
    const els = [...document.querySelectorAll('.lp-hood')].filter((e) => !e.classList.contains('is-hidden') && getComputedStyle(e).display !== 'none'), ls = els.map((e) => e.getBoundingClientRect());
    const far = els.filter((e) => !e.hasAttribute('data-near')).map((e) => e.textContent);
    const ms = [...document.querySelectorAll('#map .marker, #map .cluster')].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return { n: ls.length, far, clash: ls.some((a, i) => ls.some((b, j) => j > i && hit(a, b)) || ms.some((m) => hit(a, m))), z: window.__psa.map.getZoom() };
  });
  const p1 = await open('explore.html', 375, 812, { touch: true });
  const a = await visible(p1);
  await p1.context().close();
  const p2 = await open('explore.html', 1440, 900);
  await p2.evaluate(() => window.__psa.map.jumpTo({ center: [3.7245, 51.0545], zoom: 12.5 }));
  await idle(p2);
  await p2.waitForTimeout(300);
  const b = await visible(p2);
  await p2.context().close();
  assert(a.n >= 3 && !a.clash && !a.far.length, `375 z${a.z.toFixed(1)}: ${a.n} names, clash ${a.clash}, far names ${a.far.join(', ')}`);
  assert(b.n >= 3 && !b.clash, `1440 z12.5: ${b.n} names, clash ${b.clash}`);
  return `375 z${a.z.toFixed(1)}: ${a.n} names, all within 3.5 km of the reference point; 1440 z12.5: ${b.n} names; no overlaps`;
});

// 1: every phone default framing shows the OSM street plate (zoom ≥ 9.5, where its layers start).
const OSM_LAYERS = ['osm-water', 'osm-waterways', 'osm-green', 'osm-major', 'osm-mid', 'osm-rail', 'osm-minor'];
await check('1 · phone default framings show the OSM street plate: zoom ≥ 9.5, water and major roads drawn (explore 320×568, 375×560, 375×812)', async () => {
  const out = [];
  for (const [w, h] of [[320, 568], [375, 560], [375, 812]]) {
    const page = await open('explore.html', w, h, { touch: true });
    const r = await page.evaluate((ids) => ({ z: window.__psa.map.getZoom(), layers: ids.filter((id) => window.__psa.map.queryRenderedFeatures({ layers: [id] }).length),
      names: [...document.querySelectorAll('.lp-hood')].filter((e) => !e.classList.contains('is-hidden') && getComputedStyle(e).display !== 'none').length }), OSM_LAYERS);
    await page.context().close();
    assert(r.z >= 9.5 - 1e-6 && r.layers.includes('osm-water') && r.layers.includes('osm-major'), `${w}×${h}: z${r.z.toFixed(2)}, layers ${r.layers.join(', ')}`);
    out.push(`${w}×${h} z${r.z.toFixed(2)}: ${r.layers.map((l) => l.slice(4)).join('/')}, ${r.names} names`);
  }
  return out.join('; ');
});

// 2: a listed shop's marker never tucks under the switch row, the plate chip, the controls or the attribution (the box keeps
// a marker's 28px body clear), at street zooms too.
await check('2 · listed markers stay clear of the switch and the controls at z10–12 (explore 375×812 z10.5 + z12, 320×568 z10)', async () => {
  const out = [];
  for (const [w, h, zs] of [[375, 812, [10.5, 12]], [320, 568, [10]]]) {
    const page = await open('explore.html', w, h, { touch: true });
    const c = await page.evaluate(() => window.__psa.map.getCenter().toArray());
    for (const z of zs) {
      await page.evaluate(([cc, zz]) => window.__psa.map.jumpTo({ center: cc, zoom: zz }), [c, z]);
      await idle(page);
      const r = await page.evaluate(() => {
        const obst = [...document.querySelectorAll('.lp-switch, .lp-plate-chip, #map .maplibregl-ctrl-group, #map .maplibregl-ctrl-attrib')].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
        const ids = [...document.querySelectorAll('#results-list [data-shop]')].map((e) => e.getAttribute('data-shop'));
        const under = ids.filter((id) => { const m = document.querySelector(`#map .marker[data-shop="${id}"]`), b = m && m.getBoundingClientRect(); return b && b.width && obst.some((o) => b.left < o.right && b.right > o.left && b.top < o.bottom && b.bottom > o.top); });
        return { n: ids.length, under };
      });
      assert(!r.under.length, `${w}×${h} z${z}: listed but under an overlay: ${r.under.join(', ')}`);
      out.push(`${w}×${h} z${z}: ${r.n} listed, all clear`);
    }
    await page.context().close();
  }
  return out.join('; ');
});

// 5: the ⓘ sort note opens fully readable, “How sorting works” included, on short phones too.
await check('5 · the ⓘ sort note opens fully inside the sheet and the screen (explore 320×568, 375×560, 375×812)', async () => {
  const out = [];
  for (const [w, h] of [[320, 568], [375, 560], [375, 812]]) {
    const page = await open('explore.html', w, h, { touch: true });
    await page.click('.lp-sortinfo summary');
    await settle(page);
    const r = await page.evaluate(() => {
      const link = document.querySelector('.lp-sortinfo p a'), p = document.querySelector('.lp-sortinfo p').getBoundingClientRect(), a = link.getBoundingClientRect(), f = link.getClientRects()[0], s = document.querySelector('.lp-results').getBoundingClientRect();
      const inside = (b) => b.top >= s.top && b.bottom <= Math.min(s.bottom, innerHeight) && b.left >= 0 && b.right <= innerWidth;
      return { note: inside(p), link: inside(a) && link.contains(document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2)), detent: document.querySelector('.lp-results').getAttribute('data-detent') };   // first line box: the link may wrap
    });
    await page.context().close();
    assert(r.note && r.link, `${w}×${h}: ${JSON.stringify(r)}`);
    out.push(`${w}×${h}: readable at ${r.detent}`);
  }
  return out.join('; ');
});

// H: the icon-only Filters button stays a 44×44 target and keeps its name.
await check('H · Filters is ≥ 44×44 and named “Filters” at 320 (landing + explore)', async () => {
  const out = [];
  for (const url of ['index.html', 'explore.html']) {
    const page = await open(url, 320, 568, { touch: true });
    const b = await page.evaluate(() => { const e = document.querySelector('[data-filters-open]'), r = e.getBoundingClientRect(); return { w: r.width, h: r.height, name: e.textContent.trim() }; });
    await page.context().close();
    assert(b.w >= 44 && b.h >= 44 && b.name.startsWith('Filters'), `${url}: ${JSON.stringify(b)}`);
    out.push(`${url.replace('.html', '')} ${Math.round(b.w)}×${Math.round(b.h)}`);
  }
  return out.join(', ');
});

// ---------- D-031 landscape side panel (COMPONENT-STATES §3a): landscape and ≤ 500px tall, any width ----------
const LAND = [[844, 390], [667, 375], [740, 360]];
// Rects of the shell's furniture; any two that intersect are an overlap (the Filters button and switch sit side by side).
const landGeom = (page) => page.evaluate(() => {
  const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return b.width && getComputedStyle(e).display !== 'none' ? { l: b.left, t: b.top, r: b.right, b: b.bottom } : null; };
  const parts = { header: r('.site-header'), panel: r('.lp-results'), search: r('.ex-bar') || r('.lp-search'), h1: document.querySelector('.lp-hero') ? r('.lp-h1') : null, filters: r('[data-filters-open]'), switch: r('.lp-switch'),
    zoom: r('#map .maplibregl-ctrl-top-right > .maplibregl-ctrl-group:nth-child(1)'), locate: r('#map .maplibregl-ctrl-top-right > .maplibregl-ctrl-group:nth-child(2)'), attribution: r('#map .maplibregl-ctrl-attrib'), chip: r('.lp-plate-chip') };
  const hit = (a, b) => a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5;
  const names = Object.keys(parts).filter((k) => parts[k]), overlaps = [];
  names.forEach((a, i) => names.slice(i + 1).forEach((b) => { if (hit(parts[a], parts[b])) overlaps.push(`${a}×${b}`); }));
  const map = document.querySelector('.lp-map').getBoundingClientRect(), panel = parts.panel;
  return { overlaps, panelW: panel ? Math.round(panel.r - panel.l) : 0, mapPct: panel ? (100 * (map.right - panel.r)) / innerWidth : 0, detent: document.querySelector('.lp-results').getAttribute('data-detent'),
    coop: window.__psa.map.cooperativeGestures.isEnabled(), sheetHandle: getComputedStyle(document.querySelector('.lp-results .sheet__handle')).display };
});
for (const [w, h] of LAND) {
  await check(`D-031 · ${w}×${h} landscape: side panel + map ≥ 60% of the width, no overlaps, panel scroll keeps the map, one-finger pan (explore + landing)`, async () => {
    const notes = [];
    for (const url of ['explore.html', 'index.html']) {
      const page = await open(url, w, h, { touch: true });
      const g = await landGeom(page);
      assert(g.detent === 'half' && g.panelW >= 240 && g.sheetHandle === 'none', `${url}: ${JSON.stringify(g)}`);
      assert(g.mapPct >= 60, `${url}: map ${g.mapPct.toFixed(1)}% of the width`);
      assert(!g.overlaps.length, `${url}: overlaps ${g.overlaps.join(', ')}`);
      assert(!g.coop, `${url}: cooperative gestures still on`);
      // the panel scrolls on its own: the map centre doesn't move
      const center = () => page.evaluate(() => window.__psa.map.getCenter().toArray().map((v) => +v.toFixed(5)).join());
      const c0 = await center(), lb = await page.locator('#results-list').boundingBox();
      const r = await touchDrag(page, lb.x + lb.width / 2, lb.y + lb.height - 30, -90);
      const c1 = await center();
      assert(r.list > 0 && r.page === 0 && c1 === c0, `${url}: panel drag → list ${r.list}px, page ${r.page}px, map ${c0} → ${c1}`);
      // one-finger pan on bare map
      const p = await page.evaluate(() => { const b = window.__psa.visibleBox(), m = document.querySelector('.lp-map').getBoundingClientRect(); for (let y = m.top + b.top + 10; y < m.top + b.bottom - 10; y += 10) for (let x = m.left + b.left + 10; x < m.left + b.right - 10; x += 10) if (document.elementFromPoint(x, y)?.matches('canvas.maplibregl-canvas')) return [x, y]; return null; });
      assert(p, `${url}: no bare map point`);
      await touchDrag(page, p[0], p[1], 60);
      const c2 = await center();
      await page.context().close();
      assert(c2 !== c1, `${url}: one-finger swipe did not pan the map`);
      notes.push(`${url.replace('.html', '')}: panel ${g.panelW}px, map ${g.mapPct.toFixed(1)}%`);
    }
    return notes.join('; ') + '; no overlaps; panel scroll keeps the map; one-finger pan';
  });
}
await check('D-031 · Map | List expands either view and returns to both (explore 844×390)', async () => {
  const page = await open('explore.html', 844, 390, { touch: true });
  const st = () => page.evaluate(() => ({ d: document.querySelector('.lp-results').getAttribute('data-detent'), w: Math.round(document.querySelector('.lp-results').getBoundingClientRect().width), p: [...document.querySelectorAll('[data-view-set]')].map((b) => b.getAttribute('aria-pressed')).join('/'), view: new URLSearchParams(location.search).get('view') }));
  const seq = [await st()];
  for (const v of ['list', 'list', 'map', 'map']) { await page.click(`[data-view-set="${v}"]`); await settle(page); seq.push(await st()); }
  await page.context().close();
  const [split, list, back, map, back2] = seq;
  assert(split.d === 'half' && split.p === 'false/false' && list.d === 'full' && list.w >= 840 && list.p === 'false/true' && list.view === 'list', `List: ${JSON.stringify([split, list])}`);
  assert(back.d === 'half' && map.d === 'peek' && map.w <= 1 && map.p === 'true/false' && back2.d === 'half', `Map: ${JSON.stringify([back, map, back2])}`);   // the panel stays in the a11y tree, visually hidden
  return `split (${split.w}px panel) → List: panel ${list.w}px, view=list → split → Map: panel hidden → split`;
});
await check('D-031 · rotating 390×844 → 844×390 → 390×844 keeps camera, selection, filters, query and the map instance', async () => {
  const page = await open('explore.html', 390, 844, { touch: true });
  await page.evaluate(() => { window.__psa.map.__probe = 'rotation'; });
  await page.click('[data-filters-open]');
  await page.waitForSelector('#ex-filters[open]');
  await page.click('#ex-filters [data-process="digital"]');
  await page.click('#ex-filters [data-filters-apply]');
  await page.waitForFunction(() => !document.querySelector('#ex-filters').open && document.activeElement?.hasAttribute('data-filters-open'));
  await page.evaluate(() => { document.querySelector('#q').value = 'Demo'; window.__psa.select('D01'); });
  await idle(page);
  const snap = () => page.evaluate(() => { const m = window.__psa.map, c = m.getCenter(); return { probe: m.__probe, c: [c.lng, c.lat], z: m.getZoom(), sel: window.__psa.state.selected, digital: document.querySelector('#ex-filters [data-process="digital"]').getAttribute('aria-pressed'), q: document.querySelector('#q').value, panel: !!document.querySelector('.lp-results').getBoundingClientRect().width, w: innerWidth }; });
  const a = await snap();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(700);
  await idle(page);
  const b = await snap();
  const land = await landGeom(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  await idle(page);
  const c = await snap();
  await page.context().close();
  const same = (x, y) => Math.abs(x.c[0] - y.c[0]) < 1e-4 && Math.abs(x.c[1] - y.c[1]) < 1e-4 && Math.abs(x.z - y.z) < 0.01 && x.sel === y.sel && x.digital === y.digital && x.q === y.q && x.probe === y.probe;
  assert(same(a, b) && same(b, c), `portrait ${JSON.stringify(a)} → landscape ${JSON.stringify(b)} → portrait ${JSON.stringify(c)}`);
  assert(land.panelW >= 240 && !land.overlaps.length, `landscape after rotation: ${JSON.stringify(land)}`);
  return `same map instance; camera ${a.c.map((v) => v.toFixed(4)).join(',')} z${a.z.toFixed(2)}, D01 selected, Digital on, “Demo” kept through both rotations; side panel ${land.panelW}px in landscape`;
});

// ---------- Landscape review fixes (pass 3) ----------
// Pixel colours from a screenshot (decoded in the page); WCAG contrast between two hex colours.
const pixels = async (page, pts) => { const png = (await page.screenshot()).toString('base64'); return page.evaluate(async ({ png, pts }) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  return pts.map(([x, y]) => Array.from(g.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3))); }, { png, pts }); };
const contrast = (a, b) => { const L = (c) => { const [r, g, bb] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bb; }; const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// 1: the Map | List focus ring keeps ≥ 3:1 against both neighbours (gap and outside), pressed or not, light and dark.
await check('Focus ring on Map | List: ≥ 3:1 against both sides, pressed and unpressed, light + dark (375×812, 844×390)', async () => {
  const out = [];
  for (const theme of ['light', 'dark']) for (const [w, h] of [[375, 812], [844, 390]]) {
    const page = await open(`explore.html?theme=${theme}`, w, h, { touch: true });
    if (w > h) { await page.click('[data-view-set="list"]'); await settle(page); }   // landscape: List pressed, so Map is the unpressed neighbour
    for (const which of ['pressed', 'unpressed']) {
      const sel = await page.evaluate((wh) => { const b = [...document.querySelectorAll('[data-view-set]')].find((e) => (e.getAttribute('aria-pressed') === 'true') === (wh === 'pressed')); return `[data-view-set="${b.getAttribute('data-view-set')}"]`; }, which);
      await page.keyboard.press('Shift');
      const r = await page.evaluate((s) => { const e = document.querySelector(s); e.focus(); const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, fv: e.matches(':focus-visible') }; }, sel);
      const my = (r.t + r.b) / 2, mx = (r.l + r.r) / 2;
      const px = await pixels(page, [[r.r + 3.5, my], [r.r + 1, my], [r.r + 6.5, my], [r.l - 3.5, my], [r.l - 1, my], [r.l - 6.5, my], [mx, r.t - 3.5], [mx, r.t - 1], [mx, r.t - 6.5], [mx, r.b + 3.5], [mx, r.b + 1], [mx, r.b + 6.5]]);
      let min = Infinity;
      for (let i = 0; i < 12; i += 3) min = Math.min(min, contrast(px[i], px[i + 1]), contrast(px[i], px[i + 2]));
      assert(r.fv && min >= 3, `${theme} ${w}×${h} ${which}: min ${min.toFixed(2)}:1`);
      out.push(`${theme} ${w}×${h} ${which} ${min.toFixed(1)}:1`);
    }
    await page.context().close();
  }
  return 'lowest ring contrast per state: ' + out.join(', ');
});

// 2 + 3 + 7: the ⓘ ring has room inside the clipped panel; Map view keeps the live count in the accessibility tree; the first
// compact card is in view down to its capability, with evidence labels and city-level notes kept; the landing's search, Filters
// and switch share one row.
for (const [w, h] of LAND) {
  await check(`D-031 · ${w}×${h}: ⓘ ring not clipped, first compact card in view down to its capability, evidence labels and city-level notes shown, search + Filters + switch in one row, live count kept in Map view`, async () => {
    const notes = [];
    for (const url of ['explore.html', 'index.html']) {
      const page = await open(url, w, h, { touch: true });
      const g = await page.evaluate(() => {
        const R = (e) => e.getBoundingClientRect(), p = R(document.querySelector('.lp-results')), s = R(document.querySelector('.lp-sortinfo summary')), l = R(document.querySelector('#results-list'));
        const whole = [...document.querySelectorAll('#results-list .shop-card')].filter((c) => { const b = R(c); return b.height && b.top >= l.top - 0.5 && b.bottom <= l.bottom + 0.5; }).length;
        const field = R(document.querySelector('#q-field')), f = R(document.querySelector('[data-filters-open]')), sw = R(document.querySelector('.lp-switch'));
        // compact cards keep the first capability's evidence label (FR-006) and the city-level note (D-028 clarification 2)
        const shown = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0, cards = [...document.querySelectorAll('#results-list .shop-card')];
        const evidence = cards.every((c) => shown(c.querySelector('.cap-line .evidence'))), note = cards.filter((c) => c.querySelector('.marker--approx')).every((c) => shown(c.querySelector('.shop-card__precision')));
        const head = cards[0] && R(cards[0]).top >= l.top - 0.5 && R(cards[0].querySelector('.cap-line .prov')).bottom <= l.bottom + 0.5;   // name → capability + provision in view
        return { ring: s.top - 5 >= p.top && s.right + 5 <= p.right, whole, head, row: Math.max(Math.abs(f.top - field.top), Math.abs(sw.top - field.top)) <= 6, evidence, note, cardH: Math.round(R(cards[0]).height) };
      });
      await page.click('[data-view-set="map"]');
      await settle(page);
      const before = await count(page);
      await page.evaluate(() => window.__psa.map.jumpTo({ center: [3.72, 51.06], zoom: 14.5 }));
      await page.waitForFunction((b) => document.querySelector('#results-count').textContent.trim() !== b, before, { timeout: 5000 });
      const live = await page.evaluate(() => { const c = document.querySelector('#results-count'); let e = c, shown = true; for (; e; e = e.parentElement) if (getComputedStyle(e).display === 'none') shown = false; return { shown, role: c.getAttribute('role'), w: c.getBoundingClientRect().width, text: c.textContent.trim() }; });
      await page.context().close();
      assert(g.ring && g.head && g.row && g.evidence && g.note, `${url}: ${JSON.stringify(g)}`);
      assert(live.shown && live.role === 'status' && live.w <= 1, `${url} Map view count: ${JSON.stringify(live)}`);
      notes.push(`${url.replace('.html', '')}: ${g.whole} whole card (${g.cardH}px), first card in view to its capability`);
    }
    return notes.join('; ') + '; ⓘ ring clear; one row; Map view count stays a live region';
  });
}

// 4: CSS is the single source for the shell; where zoom and locate stack on the right, the box stops left of them.
await check('Shell from CSS: --shell drives JS; the count/framing box excludes the measured controls (700×600, 760×560, 720×540)', async () => {
  const out = [];
  for (const [w, h] of [[700, 600], [760, 560], [720, 540]]) {
    const page = await open('explore.html', w, h, { touch: true });
    const r = await page.evaluate(() => {
      const shell = getComputedStyle(document.documentElement).getPropertyValue('--shell').trim(), ctl = document.querySelector('#map .maplibregl-ctrl-top-right');
      const loc = document.querySelector('#map .maplibregl-ctrl-top-right > .maplibregl-ctrl-group:last-child').getBoundingClientRect(), m = document.querySelector('.lp-map').getBoundingClientRect(), b = window.__psa.visibleBox();
      return { shell, col: getComputedStyle(ctl).flexDirection === 'column', right: b.right, locLeft: loc.left - m.left, w: m.width };
    });
    await page.context().close();
    assert(r.shell.startsWith('phone') && (r.col ? r.right <= r.locLeft - 14 + 0.5 : r.right === r.w), `${w}×${h}: ${JSON.stringify(r)}`);
    out.push(`${w}×${h} ${r.shell}: box right ${Math.round(r.right)} (controls at ${Math.round(r.locLeft)})`);
  }
  return out.join('; ');
});

// 5: safe areas through the ?insets=L,R,B hook (47/47/21 at 844×390).
await check('D-031 · insets 47/47/21 at 844×390: box excludes the controls, rulers clear of zoom/attribution, logo and Filters dialog inside the insets', async () => {
  const notes = [];
  for (const url of ['explore.html?insets=47,47,21', 'index.html?insets=47,47,21']) {
    const page = await open(url, 844, 390, { touch: true });
    const r = await page.evaluate(() => {
      const R = (e) => e && e.getBoundingClientRect(), m = R(document.querySelector('.lp-map')), b = window.__psa.visibleBox();
      const zoom = R(document.querySelector('#map .maplibregl-ctrl-top-right > .maplibregl-ctrl-group:first-child')), loc = R(document.querySelector('#map .maplibregl-ctrl-top-right > .maplibregl-ctrl-group:last-child')), at = R(document.querySelector('#map .maplibregl-ctrl-attrib'));
      const hit = (a, c) => a && c && a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top;
      const rulers = [...document.querySelectorAll('.lp-ruler')].map(R).filter((x) => x.width);
      return { boxOk: m.left + b.right <= loc.left - 14 + 0.5 && m.top + b.bottom <= at.top + 0.5, rulerHits: rulers.filter((x) => hit(x, zoom) || hit(x, loc) || hit(x, at)).length, ctlRight: Math.round(innerWidth - loc.right), attrRight: Math.round(innerWidth - at.right), attrBottom: Math.round(innerHeight - at.bottom), logo: Math.round(R(document.querySelector('.site-header .brand')).left) };
    });
    await page.click('[data-filters-open]');
    await page.waitForSelector('#ex-filters[open]');
    const d = await page.evaluate(() => { const rs = [...document.querySelectorAll('#ex-filters .chip, #ex-filters [data-filters-close], #ex-filters .switch')].map((e) => e.getBoundingClientRect()).filter((x) => x.width); return { minL: Math.round(Math.min(...rs.map((x) => x.left))), maxR: Math.round(Math.max(...rs.map((x) => x.right))) }; });
    await page.context().close();
    assert(r.boxOk && !r.rulerHits && r.ctlRight >= 47 && r.attrRight >= 47 && r.attrBottom >= 21 && r.logo >= 47 && d.minL >= 47 && d.maxR <= 844 - 47, `${url}: ${JSON.stringify(r)} dialog ${JSON.stringify(d)}`);
    notes.push(`${url.split('?')[0].replace('.html', '')}: logo x${r.logo}, controls ${r.ctlRight}px from the right, attribution ${r.attrRight}/${r.attrBottom}px in, dialog ${d.minL}–${d.maxR}`);
  }
  return notes.join('; ') + '; box clear of controls; rulers clear';
});

// 6: where both panels can't stay usable (browser chrome, small phones) landscape opens on the full map; List gives the
// full list and Map returns, with the camera kept; no "0 shops" at open and no marker under the switch or controls.
for (const [w, h] of [[844, 340], [667, 325], [740, 304], [568, 270]]) {
  await check(`D-031 · ${w}×${h}: split only while the panel shows the count + the first card to its capability and the map ≥ 150px, else full views`, async () => {
    const notes = [];
    for (const url of ['explore.html', 'index.html']) {
      const page = await open(url, w, h, { touch: true });
      const st = () => page.evaluate(() => {
        const R = (e) => e.getBoundingClientRect(), l = R(document.querySelector('#results-list')), sheet = document.querySelector('.lp-results');
        const whole = [...document.querySelectorAll('#results-list .shop-card')].filter((c) => { const b = R(c); return b.height && b.top >= l.top - 0.5 && b.bottom <= l.bottom + 0.5; }).length;
        const obst = [...document.querySelectorAll('.lp-switch, .lp-plate-chip, [data-filters-open], #map .maplibregl-ctrl-group, #map .maplibregl-ctrl-attrib')].map(R).filter((b) => b.width);
        const b = window.__psa.visibleBox(), c = window.__psa.map.getCenter(), m = R(document.querySelector('.lp-map'));
        // markers whose point is in the counted box (listed shops and their clusters); unlisted "··" markers outside it may sit under the overlays
        const inBox = (e) => { const r = R(e), x = (r.left + r.right) / 2 - m.left, y = (e.classList.contains('cluster') ? (r.top + r.bottom) / 2 : r.bottom + 6) - m.top; return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
        const under = [...document.querySelectorAll('#map .marker, #map .cluster')].filter((e) => { const r = R(e); return r.width && inBox(e) && obst.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top); }).length;
        const first = document.querySelector('#results-list .shop-card'), row = !!first && R(first).top + 36 <= l.bottom + 0.5 && R(document.querySelector('#results-count')).bottom <= innerHeight;
        const head = !!first && R(first).top >= l.top - 0.5 && R(first.querySelector('.cap-line .prov')).bottom <= l.bottom + 0.5;   // name → capability + provision in view
        return { d: sheet.getAttribute('data-detent'), whole, head, row, n: document.querySelectorAll('#results-list [data-shop]').length, mapBoxH: Math.round(b.bottom - b.top), under, cam: `${c.lng.toFixed(4)},${c.lat.toFixed(4)}`, pressed: [...document.querySelectorAll('[data-view-set]')].map((e) => e.getAttribute('aria-pressed')).join('/') };
      });
      const a = await st();
      assert(a.n > 0 && !a.under, `${url} at open: ${JSON.stringify(a)}`);
      if (a.d === 'half') {
        assert(a.head && a.mapBoxH >= 150, `${url} split: ${JSON.stringify(a)}`);
        notes.push(`${url.replace('.html', '')}: split (first card in view to its capability, ${a.whole} whole, map box ${a.mapBoxH}px)`);
      } else {
        assert(a.d === 'peek' && a.pressed === 'true/false', `${url} full map: ${JSON.stringify(a)}`);
        await page.click('[data-view-set="list"]'); await settle(page);
        const b = await st();
        await page.click('[data-view-set="map"]'); await settle(page);
        const c = await st();
        assert(b.d === 'full' && b.row && b.pressed === 'false/true' && c.d === 'peek' && c.cam === a.cam, `${url} full views: ${JSON.stringify([b, c])}`);
        notes.push(`${url.replace('.html', '')}: full map (${a.n} shops) ↔ full list (count + first title row, ${b.whole} whole cards), camera kept`);
      }
      await page.context().close();
    }
    return notes.join('; ');
  });
}

// 8 + 9 + 10: map failure without overlaps; returning to both views drops the session's "list"; no-JS keeps the count visible.
await check('D-031 · 667×375: “Map unavailable” banner clear of Filters and the switch; List twice → session back to map; no-JS count below the search', async () => {
  const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const notes = [];
  for (const url of ['index.html', 'explore.html']) {
    const page = await open(url, 667, 375, { blockMapLibre: true, touch: true });
    await page.waitForSelector('.lp-map.is-failed', { timeout: 15000 });
    const r = await page.evaluate(() => ['.lp-banner', '[data-filters-open]', '.lp-switch'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, w: b.width }; }));
    await page.context().close();
    assert(r[0].w && !hit(r[0], r[1]) && !hit(r[0], r[2]), `${url} failure: banner ${JSON.stringify(r)}`);
  }
  notes.push('banner clear (landing, explore)');
  let page = await open('explore.html', 844, 390, { touch: true });
  await page.click('[data-view-set="list"]'); await settle(page);
  await page.click('[data-view-set="list"]'); await settle(page);
  const stored = await page.evaluate(() => sessionStorage.getItem('psa-view'));
  await page.goto(BASE + 'explore.html?city=ghent', { waitUntil: 'load' });
  await page.waitForSelector('.lp-map.is-live', { timeout: 30000 });
  const after = await page.evaluate(() => ({ d: document.querySelector('.lp-results').getAttribute('data-detent'), view: new URLSearchParams(location.search).get('view') }));
  await page.context().close();
  assert(stored === 'map' && after.d === 'half' && after.view === null, `session ${stored}, reload ${JSON.stringify(after)}`);
  notes.push('List twice → session “map”, reload opens both, no view=list');
  for (const url of ['index.html', 'explore.html']) {
    page = await open(url, 667, 375, { js: false });
    const r = await page.evaluate(() => { const c = document.querySelector('#results-count').getBoundingClientRect(), over = [document.querySelector('.ex-bar') || document.querySelector('.lp-search'), document.querySelector('.lp-hero') ? document.querySelector('.lp-h1') : null].filter(Boolean).map((e) => e.getBoundingClientRect().bottom); return { top: c.top, h: c.height, overlay: Math.max(...over), hit: document.elementFromPoint(c.left + 4, c.top + c.height / 2) === document.querySelector('#results-count') }; });
    await page.context().close();
    assert(r.h && r.top >= r.overlay - 0.5 && r.hit, `${url} no-JS: ${JSON.stringify(r)}`);
  }
  notes.push('no-JS count below the search (landing, explore)');
  return notes.join('; ');
});

// axe-core on the live states (markers, popover, controls, sheet, filter sheet) that the static axe-check.mjs pass may not reach.
for (const [url, w, h, label, prep] of [['index.html?city=ghent&select=D01', 1440, 900, 'landing live + popover @1440'], ['index.html', 375, 812, 'landing phone shell @375'],
  ['explore.html', 390, 844, 'explore map-first @390'], ['explore.html?view=list', 390, 844, 'explore list view @390'], ['explore.html', 320, 640, 'explore phone shell @320'],
  ['explore.html', 844, 390, 'explore landscape side panel @844×390'], ['index.html', 667, 375, 'landing landscape side panel @667×375'],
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
