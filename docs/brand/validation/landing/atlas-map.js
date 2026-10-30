/* Print Shop Atlas — live map for the landing + /explore validation designs (ES module).
   Progressive enhancement (CONSISTENCY-AUDIT K-04): the server-rendered static plate, list, search form and city links
   work without JS. On idle or first interaction this loads MapLibre GL JS 4.7.1 (pinned, SRI) and hydrates the live map.
   Contract with atlas.css: map container inside .atlas-map; AttributionControl({compact:false}); HTML markers are the
   .marker/.cluster buttons themselves, and MapLibre (not our CSS) writes their transform.
   Data: Natural Earth (public domain) everywhere, an OpenStreetMap extract (ODbL) for Ghent street detail, and labelled demo
   fixtures. No tile server, no glyph server (labels are DOM). */
import { PRECISION_NOTE, esc, own, prov, km, rank, viewCenter, isApprox, whereLine, distLabel, cardHtml } from './atlas-shared.mjs';

const MAPLIBRE = {
  js: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'],
  css: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', 'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'],
};
const COMBINING_MARKS = /[̀-ͯ]/g;   // accents left after NFD, so "liege" finds "Liège"
// osm-ghent extract (data/osm-ghent/README.md): inside it the coarse Natural Earth roads, rivers and rail step aside.
const OSM_BOX = { type: 'Polygon', coordinates: [[[3.620, 50.995], [3.830, 50.995], [3.830, 51.120], [3.620, 51.120], [3.620, 50.995]]] };
const OSM_EDGE = [[3.620, 50.995], [3.620, 51.120], [3.830, 51.120], [3.830, 50.995], [3.620, 50.995]];   // clockwise: a hole
const ATTRIBUTION = '<span class="lp-attr-ne">Natural Earth · </span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · demo data';

const root = document.querySelector('[data-atlas]');
const page = root && root.getAttribute('data-atlas');          // 'landing' | 'explore'
const params = new URLSearchParams(location.search);
// The shell comes from landing.css (--shell, set by its media queries), so CSS and JS never disagree: phone (bottom sheet),
// phone-compact (narrow or short portrait: controls in the switch row), land (D-031 landscape side panel) or desktop.
// It is re-read on resize; a change re-lays the shell out.
let shell = 'desktop';
const readShell = () => (shell = getComputedStyle(document.documentElement).getPropertyValue('--shell').trim() || 'desktop');
const phoneShell = () => shell.startsWith('phone');
const landShell = () => shell === 'land';
const mapFirst = () => shell !== 'desktop';   // phone or landscape shell: cards instead of popovers, framing in the unobstructed box
const coarse = window.matchMedia('(pointer: coarse)');   // one-finger pan for touch; a mouse keeps cooperative gestures, so the wheel scrolls the page
// Test hook (D-031 refinement 7): ?insets=L,R,B emulates safe-area insets in px; landing.css reads --inset-l, -r and -b.
const insets = /^(\d{1,3}),(\d{1,3}),(\d{1,3})$/.exec(params.get('insets') || '');
if (insets) ['l', 'r', 'b'].forEach((k, i) => document.documentElement.style.setProperty('--inset-' + k, insets[i + 1] + 'px'));
readShell();
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(COMBINING_MARKS, '').trim();
const SPRITE = esc((root && root.getAttribute('data-sprite')) || '../../system/icons.svg');
const store = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } } };

const state = { cfg: null, shops: [], byId: new Map(), num: new Map(), km: new Map(), hidden: new Set(), cramped: false, autoMap: false, selected: null, place: null, processes: new Set(), inhouse: false, live: false };
let map = null, maplibregl = null, popup = null, suppressClose = false, lastList = null, syncGuard = () => {};   // null so a first empty result still re-renders
const markers = new Map();
const mapRoot = $('.lp-map');
const listEl = $('#results-list'), countEl = $('#results-count'), resultsEl = $('.lp-results'), statusEl = $('#map-status');
const input = $('#q'), field = $('#q-field'), sugg = $('#q-suggest'), form = input && input.form;
let active = -1, options = [];

/* ---------- data ---------- */
const getJSON = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
const ready = !root ? Promise.resolve() : Promise.all([getJSON('data/view.json'), getJSON('data/shops-demo.geojson')])
  .then(([cfg, data]) => {
    state.cfg = cfg;
    state.shops = data.features.map((f) => ({ ...f.properties, c: f.geometry.coordinates }));
    state.shops.forEach((s) => state.byId.set(s.id, s));
    readParams();
    enhanceIntro();
    setupSearch();
    setupFilters();
    setupResults();
    setupSheetGestures();
    const city = state.place || (page === 'explore' ? 'ghent' : null);
    if (city) setPlace(city, { move: false }); else syncUrl();
    refresh();
    fitSnaps();
    setDetent(resultsEl ? resultsEl.getAttribute('data-detent') : 'half');
    scheduleHydration();
  })
  .catch(() => fail('data'));

// D-026 (decided 2026-10-30): phones open map-first with the results sheet at half height. The Map | List switch changes the
// view; `view=` (or the legacy `mode=list`) in the URL wins, otherwise the session remembers the last view (COMPONENT-STATES §3a).
if (root && resultsEl) {
  const v = params.get('view') || (params.get('mode') === 'list' ? 'list' : null) || store.get('psa-view');
  resultsEl.setAttribute('data-detent', v === 'list' ? 'full' : 'half');
}

// FR-008: malformed params fail gracefully. Valid values are kept; anything unknown is dropped with one notice (COPY §5).
function readParams() {
  let skipped = false;
  const known = new Set(state.shops.flatMap((s) => s.caps.map((c) => c[0])));
  for (const p of (params.get('process') || '').split(',').filter(Boolean)) { if (known.has(p)) state.processes.add(p); else skipped = true; }
  const city = params.get('city'), sel = params.get('select'), ih = params.get('inhouse'), view = params.get('view');
  if (city) { if (own(state.cfg.cities, city)) state.place = city; else skipped = true; }
  if (sel && !state.byId.has(sel)) skipped = true;
  if (ih) { if (ih === '1') state.inhouse = true; else skipped = true; }
  if (view && view !== 'map' && view !== 'list') skipped = true;
  const notice = $('.lp-notice');
  if (notice) notice.hidden = !skipped;
}

/* ---------- geometry of the phone shell ---------- */
const cityCenter = (key) => { const c = state.cfg.cities[key]; return c.center || [(c.bounds[0][0] + c.bounds[1][0]) / 2, (c.bounds[0][1] + c.bounds[1][1]) / 2]; };
const cssPx = (el, n) => parseFloat(getComputedStyle(el).getPropertyValue(n)) || 0;
// Part of the map covered from the top: the landing's H1 + search overlay on phones (explore's bar sits above the map).
function topReserve() {
  if (!phoneShell() || page !== 'landing' || !mapRoot || !form) return 0;
  return Math.max(0, Math.round(form.getBoundingClientRect().bottom - mapRoot.getBoundingClientRect().top));
}
// Landscape: the results panel starts below the overlay in the panel column (landing search + H1, or the explore bar).
function panelTop() {
  if (!landShell() || !mapRoot) return 0;
  const els = (page === 'landing' ? [form, $('.lp-h1')] : [$('.ex-bar')]).filter(Boolean), top = mapRoot.getBoundingClientRect().top;
  return Math.max(0, ...els.map((e) => Math.round(e.getBoundingClientRect().bottom - top)));
}
const inset = (k) => cssPx(document.documentElement, '--inset-' + k);
const colW = () => cssPx(mapRoot, '--panel-w') + inset('l');   // landscape: the panel column, notch inset included
function snaps() {   // sheet heights in px for peek / half / near-full
  return { peek: cssPx(mapRoot, '--sheet-peek'), half: cssPx(mapRoot, '--sheet-half'), full: mapRoot.clientHeight - topReserve() - cssPx(mapRoot, '--sheet-gap') };
}
const sheetHeight = () => (phoneShell() && resultsEl ? snaps()[resultsEl.getAttribute('data-detent')] || 0 : 0);
// "This view" on phones is the map view's geometry (the sheet at half), whatever the current snap: switching Map ↔ List or
// dragging the sheet keeps the same shops, order and map position.
const viewSheet = () => (phoneShell() ? snaps().half : 0);
// The unobstructed map in container px. Desktop: right of the floating panel. Map-first shells, in the map-view geometry:
// below the Map | List row, above the attribution, left of the zoom/locate column (measured: the locate group is its
// rightmost item in every layout; in the compact phone shell those controls sit in the switch row instead). Phones measure the
// attribution on the sheet edge at half; landscape is right of the panel column (or the notch inset when the panels can't
// share the screen). A marker's body stands 28px above its point and 14px to each side, so the box keeps that much clear.
// Framing (pads) and "in this view" both use it.
function visibleBox() {
  const w = mapRoot.clientWidth, h = mapRoot.clientHeight, m = mapRoot.getBoundingClientRect();
  if (mapFirst()) {
    const sw = $('.lp-switch'), at = $('.maplibregl-ctrl-attrib', mapRoot), loc = $('.maplibregl-ctrl-top-right > .maplibregl-ctrl-group:last-child', mapRoot);
    const top = (sw && sw.offsetHeight ? sw.offsetTop + sw.offsetHeight : topReserve()) + 28;
    const right = shell === 'phone-compact' || !loc || !loc.offsetWidth ? w - inset('r') : loc.getBoundingClientRect().left - m.left - 14;
    if (landShell()) return { left: state.cramped ? inset('l') : colW(), top, right, bottom: (at && at.offsetHeight ? at.getBoundingClientRect().top - m.top : h - 20 - inset('b')) - 4 };
    return { left: 0, top, right, bottom: h - viewSheet() - (at ? at.offsetHeight : 20) - 4 };
  }
  const panel = resultsEl && !resultsEl.classList.contains('is-collapsed') ? resultsEl.getBoundingClientRect().right - mapRoot.getBoundingClientRect().left : 0;
  return { left: Math.max(0, panel), top: 0, right: w, bottom: h };
}
// Map padding = where framing happens (map.setPadding): the visible box minus breathing room and the controls.
function pads() {
  if (mapFirst()) {
    const b = visibleBox();
    return { top: b.top + 8, right: Math.max(16, mapRoot.clientWidth - b.right + 8), bottom: mapRoot.clientHeight - b.bottom + 8, left: b.left + 16 };
  }
  const p = { top: cssPx(mapRoot, '--pad-top') || 64, right: cssPx(mapRoot, '--pad-right') || 76, bottom: cssPx(mapRoot, '--pad-bottom') || 64, left: cssPx(mapRoot, '--pad-left') || 364 };
  if (resultsEl && resultsEl.classList.contains('is-collapsed')) p.left = 16;
  return p;
}
function syncPadding(duration) { if (map) map.easeTo({ padding: pads(), duration: duration || 0 }); }
// Snap heights scale with the screen (COMPONENT-STATES §3a). Half shows one full card (P1) but leaves at least 44% of the
// screen to the map band; on short screens it shrinks to the count + the first card's title row. Peek is the count + that
// title row, or just the card's top edge when half is already that small. All include the safe-area inset.
function fitSnaps() {
  if (landShell() && resultsEl && mapRoot) return fitLandscape();
  if (!phoneShell() || !resultsEl || !mapRoot) return;
  const card = listEl && listEl.querySelector('.shop-card'), top = resultsEl.getBoundingClientRect().top, inset = parseFloat(getComputedStyle(resultsEl).paddingBottom) || 0;
  const head = $('.lp-results__head', resultsEl).getBoundingClientRect().bottom - top, cardTop = card ? card.getBoundingClientRect().top - top : head + 8;
  const want = (card ? card.getBoundingClientRect().bottom - top : head + 132) + 12 + inset, title = cardTop + 40 + inset;
  const half = Math.round(Math.max(title, Math.min(want, mapRoot.clientHeight - topReserve() - 0.44 * innerHeight)));
  mapRoot.style.setProperty('--sheet-half', half + 'px');
  mapRoot.style.setProperty('--sheet-peek', Math.round(Math.max(cardTop + 14 + inset, Math.min(title, half - 48))) + 'px');
}
// D-031 refinement 10: the two panels share the screen only while the panel shows the count plus the first card down to its
// capability and provision (the evidence label may need a scroll) and the map keeps ≥ 150px of unobstructed height. Below
// that (browser chrome, small phones) landscape opens on the full map and Map | List switches between full views. Heights are
// measured in the split panel and remembered for the other views.
const dims = { head: 46, card: 100 };
function fitLandscape() {
  const head = $('.lp-results__head', resultsEl), card = listEl && listEl.querySelector('.shop-card'), prov = card && $('.cap-line .prov', card);
  if (resultsEl.getAttribute('data-detent') === 'half') {
    if (head && head.offsetHeight) dims.head = head.offsetHeight;
    if (card && card.offsetHeight) dims.card = prov ? Math.round(prov.getBoundingClientRect().bottom - card.getBoundingClientRect().top) + 8 : card.offsetHeight;
  }
  const sw = $('.lp-switch'), at = $('.maplibregl-ctrl-attrib', mapRoot), h = mapRoot.clientHeight;
  const mapBox = h - (sw && sw.offsetHeight ? sw.offsetTop + sw.offsetHeight : 54) - 28 - (at && at.offsetHeight ? at.offsetHeight : 20) - inset('b') - 4;
  const was = state.cramped;
  state.cramped = h - panelTop() - dims.head - 16 - inset('b') < dims.card || mapBox < 150;
  mapRoot.toggleAttribute('data-cramped', state.cramped);   // landing.css: compact cards in the full list too
  const d = resultsEl.getAttribute('data-detent');
  if (state.cramped && d === 'half') { state.autoMap = true; setDetent('peek'); }
  else if (!state.cramped && was && state.autoMap && d === 'peek') setDetent('half');
}
function syncSheet(duration) {
  if (!mapRoot) return;
  mapRoot.style.setProperty('--sheet-h', sheetHeight() + 'px');
  mapRoot.style.setProperty('--sheet-top-reserve', topReserve() + 'px');
  mapRoot.style.setProperty('--panel-top', panelTop() + 'px');
  const at = $('.maplibregl-ctrl-attrib', mapRoot);
  if (at) mapRoot.style.setProperty('--attr-h', at.offsetHeight + 'px');   // the zoom/locate stack sits on top of it
  syncPadding(duration);
}

/* ---------- filters ---------- */
// FR-007 / AM-01: OR within the process facet; "in-house only" drops outsourced and unconfirmed. With processes selected,
// at least one selected process must be in-house; with none selected, the shop needs any in-house capability.
function matches(s) {
  const hit = state.processes.size ? s.caps.filter((c) => state.processes.has(c[0])) : s.caps;
  if (state.processes.size && !hit.length) return false;
  return !state.inhouse || hit.some((c) => c[2] === 'in');
}
const filtered = () => state.shops.filter(matches);
const setStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };
function mix(a, b, t) {
  const h = (x) => { x = x.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.substr(i, 2), 16)); };
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/* ---------- intro, filters, search ---------- */
function enhanceIntro() {
  $$('[data-contour]').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (window.psaSignatures) el.innerHTML = window.psaSignatures.contour(el.getAttribute('data-contour'), { width: Math.round(r.width) || 600, height: Math.round(r.height) || 360 });
  });
}
function setupFilters() {
  $$('[data-process]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-process');
    if (state.processes.has(id)) state.processes.delete(id); else state.processes.add(id);
    filtersChanged();
  }));
  $$('[data-inhouse]').forEach((el) => el.addEventListener('change', () => { state.inhouse = el.checked; filtersChanged(); }));
  $$('[data-clear-filters]').forEach((b) => b.addEventListener('click', () => { state.processes.clear(); state.inhouse = false; filtersChanged(); }));
  // Phone filter sheet: a native modal <dialog> traps focus, closes on Esc and hands focus back to the trigger.
  const dlg = $('#ex-filters'), opener = $('[data-filters-open]');
  if (dlg && opener) {
    $$('[data-filters-open]').forEach((o) => o.addEventListener('click', () => { dlg.showModal(); o.setAttribute('aria-expanded', 'true'); dlg.opener = o; }));
    $$('[data-filters-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
    dlg.addEventListener('close', () => { const o = dlg.opener || opener; o.setAttribute('aria-expanded', 'false'); o.focus(); });
  }
  syncFilterUI();
}
function filtersChanged() {
  if (state.selected && !matches(state.byId.get(state.selected))) clearSelection();
  if (map && map.getSource('shops')) map.getSource('shops').setData(fc());
  syncFilterUI();
  syncUrl();
  refresh();
}
function syncFilterUI() {
  $$('[data-process]').forEach((b) => b.setAttribute('aria-pressed', String(state.processes.has(b.getAttribute('data-process')))));
  $$('[data-inhouse]').forEach((el) => { el.checked = state.inhouse; });
  const n = state.processes.size + (state.inhouse ? 1 : 0);
  $$('[data-filters-open] .count-badge').forEach((badge) => { badge.textContent = n; badge.hidden = !n; });
}
function setupSearch() {
  if (!input) return;
  let t;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(suggest, 250); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!options.length) suggest(); move(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Escape') closeSuggest();
    else if (e.key === 'Backspace' && !input.value && state.place) setPlace(null);
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); if (active >= 0) choose(options[active]); else resolveQuery(input.value); });
  sugg.addEventListener('mousedown', (e) => { const o = e.target.closest('[role="option"]'); if (o) { e.preventDefault(); choose(options[+o.getAttribute('data-i')]); } });
  document.addEventListener('click', (e) => { if (!form.contains(e.target)) closeSuggest(); });
}
// Places (with NL/FR aliases and postal codes) and shop names. Process/finish terms (AM-16) are not parsed by this prototype.
function candidates(q) {
  const n = norm(q), out = [];
  if (!n) return out;
  for (const [k, c] of Object.entries(state.cfg.cities)) {
    if (c.aliases.some((a) => norm(a).startsWith(n))) out.push({ kind: 'place', key: k, label: c.label, meta: `Place · ${state.shops.filter((s) => norm(s.city) === norm(c.label)).length} demo` });
  }
  state.shops.forEach((s) => { if (norm(s.name).includes(n) || norm(s.postal) === n) out.push({ kind: 'shop', key: s.id, label: s.name, meta: `Shop · ${s.city}` }); });
  return out.slice(0, 7);
}
const NO_MATCH = '<p class="suggestions__empty">No match. <a href="#add">Add a shop?</a></p>';
function suggest() {
  options = candidates(input.value);
  active = -1;
  if (!input.value.trim()) return closeSuggest();
  sugg.innerHTML = options.map((o, i) => `<div class="suggestion" role="option" id="q-opt-${i}" data-i="${i}" aria-selected="false"><svg class="icon" aria-hidden="true"><use href="${SPRITE}${o.kind === 'place' ? '#geo-point' : '#ui-arrow-right'}"/></svg><span>${esc(o.label)}</span><span class="suggestion__meta">${esc(o.meta)}</span></div>`).join('') || NO_MATCH;
  sugg.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  input.removeAttribute('aria-activedescendant');
}
function move(d) {
  if (!options.length) return;
  active = (active + d + options.length) % options.length;
  $$('[role="option"]', sugg).forEach((o, i) => o.setAttribute('aria-selected', String(i === active)));
  input.setAttribute('aria-activedescendant', 'q-opt-' + active);
}
function closeSuggest() { if (!sugg) return; sugg.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); options = []; active = -1; }
function choose(o) { closeSuggest(); input.value = ''; if (o.kind === 'place') setPlace(o.key); else focusShop(o.key); }
function resolveQuery(q) {
  const c = candidates(q);
  const exact = c.find((o) => o.kind === 'place' && state.cfg.cities[o.key].aliases.some((a) => norm(a) === norm(q)));
  if (exact || c.length) return choose(exact || c[0]);
  options = []; sugg.innerHTML = NO_MATCH; sugg.hidden = false;
}
function setPlace(key, opts) {
  state.place = key && own(state.cfg.cities, key) ? key : null;
  const old = field && $('.query-chip', field);
  if (old) old.remove();
  const c = state.place && state.cfg.cities[state.place];
  if (c && field) {
    const chip = document.createElement('span');
    chip.className = 'query-chip';
    chip.innerHTML = `<span class="query-chip__kind">Place</span>${esc(c.label)}<button type="button" aria-label="Remove place ${esc(c.label)}"><svg class="icon" aria-hidden="true"><use href="${SPRITE}#ui-close"/></svg></button>`;
    chip.querySelector('button').addEventListener('click', () => { setPlace(null); input.focus(); });
    field.insertBefore(chip, input);
  }
  if (input) input.placeholder = c ? 'Add a shop name' : 'Ghent, risograph, foil…';   // COPY §3 (AM-16 approved)
  const plates = { ghent: '02', antwerp: '03', brussels: '04', liege: '05' }, ctr = c && cityCenter(state.place);
  // S3: the plate caption (and the map's caption chip) names what is framed, with city-level coordinates.
  $$('.plate-caption__title').forEach((cap) => { cap.textContent = c ? `Plate ${plates[state.place]} — ${c.label.toUpperCase()} · ${ctr[1].toFixed(2)}° N ${ctr[0].toFixed(2)}° E` : 'Plate 01 — Belgium · 50.50° N 4.47° E'; });
  $$('.lp-plate-chip .plate-caption__title').forEach((cap) => { cap.textContent = c ? `Plate ${plates[state.place]} — ${c.label}` : 'Plate 01 — Belgium'; });   // the chip stays short
  syncUrl();
  if (!opts || opts.move !== false) frame();
  if (!map) refresh();
}
// Cameras: cameraForBounds honours the map padding (set from the sheet / panel), so framing lands in the visible box.
// Phones: the box already clears a marker's body at the top; the sides and bottom keep room for a cluster's radius (24px).
const camFor = (b, maxZoom) => map.cameraForBounds(b, { padding: mapFirst() ? { top: 4, right: 24, bottom: 24, left: 24 } : 12, maxZoom: maxZoom || 13.2 });
// City framing keeps some surroundings in view, and never goes below zoom 9.5 (where the street plate starts): on short phones
// a few outlying shops then start outside the view, and the count says so.
const cityCam = (c) => { const cam = camFor(c.bounds, 12.4); if (cam) cam.zoom = Math.min(Math.max(cam.zoom, 9.5), includeZoom(c, cam.center)); return cam; };
// D-028, owner clarification 1: city-level shops stay discoverable in search results at any zoom; the 25% rule only shapes
// viewport results. So searches, deep links and picks never frame closer than the zoom at which the unobstructed box covers
// 25% of the land area of the place's matching city-level listings (512px tiles: 78271.5 m/px at z0 on the equator).
function includeZoom(place, center) {
  const lat = center ? (Array.isArray(center) ? center[1] : center.lat) : map.getCenter().lat;
  const area = Math.max(0, ...filtered().filter((s) => s.precision === 'city' && placeOf(s) === place).map((s) => place.area_km2 || 0));
  if (!area) return Infinity;
  const b = visibleBox(), mpp = Math.sqrt((0.25 * area * 1e6) / ((b.right - b.left) * (b.bottom - b.top)));
  return Math.log2((78271.5 * Math.cos((lat * Math.PI) / 180)) / mpp) - 0.02;
}
const bboxOf = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]]; };
const placeOf = (s) => Object.values(state.cfg.cities).find((c) => c.label === s.city);
const inPlace = (s) => !state.place || norm(s.city) === norm(state.cfg.cities[state.place].label);
const moveTo = (cam, duration) => { if (cam) map.easeTo({ center: cam.center, zoom: cam.zoom, padding: pads(), duration }); };
function frame(animate) {
  if (!map) return;
  const c = state.place && state.cfg.cities[state.place], d = animate === false ? 0 : 700, v = state.cfg.view;
  if (c && c.bounds) moveTo(cityCam(c), d);
  else if (c) moveTo(camFor([c.center, c.center], 11.6), d);
  else if (mapFirst() && filtered().length) moveTo(camFor(bboxOf(filtered().map((s) => s.c)), 8), d);   // phones: the shops, clear of the controls
  else moveTo(camFor([[v.w, v.s], [v.e, v.n]]), d);
}
function syncUrl() {
  if (!state.cfg) return;
  const q = new URLSearchParams(location.search);
  ['city', 'select', 'process', 'inhouse', 'view', 'mode'].forEach((k) => q.delete(k));
  if (state.place) q.set('city', state.place);
  if (state.selected) q.set('select', state.selected);
  if (state.processes.size) q.set('process', Array.from(state.processes).join(','));
  if (state.inhouse) q.set('inhouse', '1');
  if (resultsEl && resultsEl.getAttribute('data-detent') === 'full') q.set('view', 'list');
  const s = q.toString(), url = location.pathname + (s ? '?' + s : '') + location.hash;
  // resize runs this too: skip no-op replaces (Safari throws after 100 replaceState calls in 10 s)
  if (url !== location.pathname + location.search + location.hash) history.replaceState(null, '', url);
}

/* ---------- results: floating panel (desktop) / sheet with Map | List switch (phones) ---------- */
function setupResults() {
  const toggle = $('.lp-results__toggle'), handle = $('.lp-results .sheet__handle');
  if (toggle) toggle.addEventListener('click', () => {   // desktop: collapse the floating panel
    const collapsed = resultsEl.classList.toggle('is-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'Show list' : 'Hide list';
    syncPadding(300);
  });
  if (handle) {
    handle.addEventListener('click', () => { const order = ['peek', 'half', 'full'], cur = resultsEl.getAttribute('data-detent') || 'half'; setDetent(order[(order.indexOf(cur) + 1) % 3]); });
    handle.addEventListener('keydown', (e) => {   // arrow keys move between snaps
      const order = ['peek', 'half', 'full'], i = order.indexOf(resultsEl.getAttribute('data-detent'));
      if (e.key === 'ArrowUp' && i < 2) { e.preventDefault(); setDetent(order[i + 1]); }
      else if (e.key === 'ArrowDown' && i > 0) { e.preventDefault(); setDetent(order[i - 1]); }
    });
  }
  $$('.lp-sortinfo').forEach((d) => d.addEventListener('toggle', () => {   // the note must be readable in full: raise the sheet if it would be clipped
    if (!d.open || !phoneShell()) return;
    const p = $('p', d).getBoundingClientRect(), sheet = resultsEl.getBoundingClientRect();
    if (p.bottom > sheet.bottom - 4) setDetent('full');
  }));
  $$('[data-view-set]').forEach((b) => b.addEventListener('click', () => {
    const list = b.getAttribute('data-view-set') === 'list', d = resultsEl.getAttribute('data-detent');
    // Landscape with room for both: expand one side, or return to both. Otherwise Map shows the map (sheet at half, or the
    // full map in a cramped landscape) and List the list.
    const next = landShell() && !state.cramped ? (list ? (d === 'full' ? 'half' : 'full') : (d === 'peek' ? 'half' : 'peek')) : list ? 'full' : 'half';
    store.set('psa-view', next === 'full' ? 'list' : 'map');   // the session keeps what is shown, so returning to both drops "list"
    state.autoMap = false;
    setDetent(next);
  }));
  $$('[data-zoom-out]').forEach((b) => b.addEventListener('click', () => map && map.zoomOut({ duration: 400 })));
  $$('[data-show-all]').forEach((b) => b.addEventListener('click', () => {
    const pts = filtered().filter(inPlace).map((s) => s.c);   // the current search: place + filters
    if (map && pts.length) moveTo(camFor(bboxOf(pts), 12.4), 600);
  }));
  if (listEl) listEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-zoom-out]')) { if (map) map.easeTo({ zoom: state.noteZoom == null ? map.getZoom() - 1 : state.noteZoom, duration: 400 }); return; }   // the city-level note row
    const a = e.target.closest('.shop-card__title a');
    if (!a) return;
    e.preventDefault();
    focusShop(a.closest('[data-shop]').getAttribute('data-shop'));
  });
  // Rotation keeps the same map instance, camera, selection, filters and query: only the shell geometry changes.
  window.addEventListener('resize', () => {
    const was = shell;
    readShell();
    if (map) map.resize();
    if (was !== shell) {
      if (map) map.cooperativeGestures[mapFirst() && coarse.matches ? 'disable' : 'enable']();
      if (was === 'land' && resultsEl.getAttribute('data-detent') === 'peek' && state.autoMap) resultsEl.setAttribute('data-detent', 'half');   // the auto full map was landscape-only
      state.cramped = false;
      mapRoot.removeAttribute('data-cramped');
    }
    fitSnaps();
    setDetent(resultsEl.getAttribute('data-detent') || 'half');
  });
}
function setDetent(d) {
  if (!resultsEl) return;
  if (landShell() && state.cramped && d === 'half') d = 'peek';   // no room for both panels: Map is the full map
  resultsEl.setAttribute('data-detent', d);
  const h = $('.lp-results .sheet__handle');
  if (h) h.setAttribute('aria-expanded', String(d === 'full'));
  const both = landShell() && !state.cramped;   // landscape split: Map and List each expand one side
  $$('[data-view-set]').forEach((b) => { const list = b.getAttribute('data-view-set') === 'list'; b.setAttribute('aria-pressed', String(list ? d === 'full' : both ? d === 'peek' : d !== 'full')); });
  syncSheet(200);   // COMPONENT-STATES §3a: 200ms snaps; MapLibre skips non-essential easing under reduced motion
  syncUrl();   // the Map | List choice is part of the URL (`view=`)
}
// Drag or swipe the handle / header between snaps; a fast flick goes to the next snap in its direction.
function setupSheetGestures() {
  const zones = [$('.lp-results .sheet__handle'), $('.lp-results__head')].filter(Boolean);
  let drag = null, swallowClick = false;
  const begin = (e) => {
    if (!phoneShell() || e.button > 0 || e.target.closest('.lp-switch, .lp-sortinfo, .lp-results__toggle, a')) return;
    drag = { id: e.pointerId, y0: e.clientY, h0: resultsEl.getBoundingClientRect().height, samples: [[e.timeStamp, e.clientY]], moved: false, zone: e.currentTarget };
  };
  const moveDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y0;
    if (!drag.moved) { if (Math.abs(dy) < 6) return; drag.moved = true; drag.zone.setPointerCapture(e.pointerId); resultsEl.classList.add('is-dragging'); mapRoot.classList.add('is-dragging'); }
    const s = snaps(), hNow = Math.max(s.peek, Math.min(s.full, drag.h0 - dy));
    resultsEl.style.height = hNow + 'px';
    mapRoot.style.setProperty('--sheet-h', hNow + 'px');
    drag.samples.push([e.timeStamp, e.clientY]);
    if (drag.samples.length > 6) drag.samples.shift();
  };
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;   // a tap: the handle's click cycles snaps
    swallowClick = true;
    requestAnimationFrame(() => { swallowClick = false; });
    const [t0, y0] = d.samples[0], [t1, y1] = d.samples[d.samples.length - 1], v = (y1 - y0) / Math.max(1, t1 - t0);   // px/ms, + = down
    const s = snaps(), hNow = resultsEl.getBoundingClientRect().height, order = ['peek', 'half', 'full'];
    const target = Math.abs(v) > 0.45
      ? (v < 0 ? order.find((k) => s[k] > hNow + 4) || 'full' : [...order].reverse().find((k) => s[k] < hNow - 4) || 'peek')
      : order.reduce((a, k) => (Math.abs(s[k] - hNow) < Math.abs(s[a] - hNow) ? k : a), 'peek');
    resultsEl.classList.remove('is-dragging');
    mapRoot.classList.remove('is-dragging');
    resultsEl.style.height = '';
    setDetent(target);
  };
  zones.forEach((z) => { z.addEventListener('pointerdown', begin); z.addEventListener('pointermove', moveDrag); z.addEventListener('pointerup', endDrag); z.addEventListener('pointercancel', endDrag); });
  // A drag on the sheet never scrolls the page or the map: the list scrolls (overscroll-behavior: contain) and the handle and
  // header move the sheet. Where nothing can scroll, a non-passive guard stops the gesture: always on the notice, and on the
  // whole sheet only while the list can't scroll (short or empty list), so a scrolling list stays on the compositor.
  const stop = (e) => { if (mapFirst() && e.cancelable) e.preventDefault(); };
  $$('.lp-notice', resultsEl).forEach((el) => el.addEventListener('touchmove', stop, { passive: false }));
  let guarded = false;
  syncGuard = () => {
    const need = !(listEl && listEl.scrollHeight > listEl.clientHeight);
    if (need !== guarded) { resultsEl[need ? 'addEventListener' : 'removeEventListener']('touchmove', stop, { passive: false }); guarded = need; }
  };
  resultsEl.addEventListener('transitionend', () => syncGuard());
  document.addEventListener('click', (e) => { if (swallowClick && resultsEl.contains(e.target)) { e.preventDefault(); e.stopPropagation(); swallowClick = false; } }, true);
}
// The list follows the map: shops whose point lies in the unobstructed box (or in the chosen place before the map is up, and
// when it fails, FR-010), ranked by FR-011 + D-028 from the place reference point or the centre of that box.
// City-level shops (ADR-0005 §5, proposal) count only while the box covers ≥ 25% of their municipality's land area; closer in,
// their reference point would pose as an address, so they leave the map and the count and a note row offers to zoom out.
function refresh() {
  if (!state.cfg) return;
  const all = filtered();
  let pool = all, anchor, hidden = [];
  if (map) {
    const b = visibleBox(), sw = map.unproject([b.left, b.bottom]), ne = map.unproject([b.right, b.top]);
    const boxKm2 = km([sw.lng, sw.lat], [ne.lng, sw.lat]) * km([sw.lng, sw.lat], [sw.lng, ne.lat]);
    pool = all.filter((s) => s.c[0] >= sw.lng && s.c[0] <= ne.lng && s.c[1] >= sw.lat && s.c[1] <= ne.lat);
    hidden = pool.filter((s) => s.precision === 'city' && boxKm2 < 0.25 * ((placeOf(s) || {}).area_km2 || 0));
    // The note's Zoom out goes straight to the zoom where the box covers 25% of the largest municipality left out (area ×4 per level).
    state.noteZoom = hidden.length ? map.getZoom() - 0.5 * Math.log2(Math.max(...hidden.map((s) => 0.25 * placeOf(s).area_km2)) / boxKm2) - 0.05 : null;
    pool = pool.filter((s) => !hidden.includes(s));
    const mid = map.unproject([(b.left + b.right) / 2, (b.top + b.bottom) / 2]);
    anchor = state.place ? cityCenter(state.place) : [mid.lng, mid.lat];
  } else {
    if (state.place) pool = all.filter((s) => norm(s.city) === norm(state.cfg.cities[state.place].label));
    anchor = state.place ? cityCenter(state.place) : viewCenter(state.cfg.view);
  }
  state.hidden = new Set(hidden.map((s) => s.id));
  if (state.selected && state.hidden.has(state.selected)) { state.selected = null; closePopup(); syncUrl(); }
  const ranked = rank(pool, anchor, state.cfg.cities), n = ranked.length;
  state.num = new Map(ranked.map((s, i) => [s.id, String(i + 1).padStart(2, '0')]));
  state.km = new Map(ranked.map((s) => [s.id, s.km]));
  if (listEl) {
    const byPlace = new Map();
    hidden.forEach((s) => byPlace.set(s.city, (byPlace.get(s.city) || 0) + 1));
    const notes = Array.from(byPlace, ([city, k]) => `<li class="lp-citynote"><p>${k === 1 ? `1 more shop in ${esc(city)} is listed at city level. Zoom out to include it.` : `${k} more shops in ${esc(city)} are listed at city level. Zoom out to include them.`}</p><button class="btn btn--secondary btn--sm" type="button" data-zoom-out>Zoom out</button></li>`);
    const html = ranked.map((s) => cardHtml(s, state.num.get(s.id), { selected: s.id === state.selected, first: Array.from(state.processes), showKm: !!state.place })).join('') + notes.join('');
    if (html !== lastList) {
      // Keep keyboard focus on the card it was on (Enter on a card must not drop focus to <body>).
      const focusId = listEl.contains(document.activeElement) && document.activeElement.closest('[data-shop]') ? document.activeElement.closest('[data-shop]').getAttribute('data-shop') : null;
      listEl.innerHTML = lastList = html;
      const again = focusId && listEl.querySelector(`[data-shop="${CSS.escape(focusId)}"] .shop-card__title a`);
      if (again) again.focus({ preventScroll: true });
    }
  }
  // Two different empties: nothing matches the filters at all, or nothing in this part of the map.
  const empty = $('.lp-empty'), vempty = $('.lp-vempty');
  if (empty) empty.hidden = all.length > 0;
  if (vempty) { vempty.hidden = !(n === 0 && all.length > 0 && !hidden.length); $$('[data-show-all] .lp-vempty__n', vempty).forEach((el) => { el.textContent = all.filter(inPlace).length; }); }
  // The sort note names the real anchor (E): the place's reference point, or the centre of the unobstructed map view.
  $$('.lp-sortinfo__text').forEach((el) => { el.textContent = `Sorted by relevance, then distance from ${state.place ? state.cfg.cities[state.place].label + ' centre' : 'the centre of the map view'} and name, never by payment. City-level shops use the average distance across their municipality.`; });
  const count = `${n} ${n === 1 ? 'shop matches' : 'shops match'} in this view · demo data`;
  if (countEl && countEl.textContent !== count) countEl.textContent = count;   // role=status: announce once per settle
  $$('[data-filters-apply]').forEach((b) => { b.textContent = `Show ${n} ${n === 1 ? 'shop' : 'shops'}`; });
  syncGuard();
  updateMarkers(true);
}

/* ---------- hydration ---------- */
function scheduleHydration() {
  const go = () => hydrate();
  if (params.get('static') === '1') return;
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
  if (mapRoot) ['pointerenter', 'focusin', 'touchstart'].forEach((ev) => mapRoot.addEventListener(ev, go, { once: true, passive: true }));
}
let hydrating = false;
function hydrate() {
  if (hydrating) return;
  hydrating = true;
  setStatus('Loading map…');
  document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: MAPLIBRE.css[0], integrity: MAPLIBRE.css[1], crossOrigin: 'anonymous' }));
  const s = Object.assign(document.createElement('script'), { src: MAPLIBRE.js[0], integrity: MAPLIBRE.js[1], crossOrigin: 'anonymous' });
  s.onload = () => { try { createMap(); } catch (e) { fail('webgl'); } };
  s.onerror = () => fail('cdn');   // also fires when the SRI hash does not match
  document.head.appendChild(s);
  setTimeout(() => { if (!state.live) fail('timeout'); }, 20000);
}
function fail(reason) {
  if (state.live || !root) return;
  if (mapRoot) mapRoot.classList.add('is-failed');
  setStatus('');
  root.setAttribute('data-map-failure', reason);
}

function style() {
  const cs = getComputedStyle(document.documentElement), g = (n) => cs.getPropertyValue(n).trim();
  const T = { land: g('--map-land'), water: g('--map-water'), park: g('--map-park'), arterial: g('--map-arterial'), rail: g('--map-rail'), boundary: g('--map-boundary'), ink: g('--ink'), line: g('--line') };
  const src = (f) => ({ type: 'geojson', data: new URL('data/' + f + '.geojson', location.href).href });
  const grat = (step) => {
    const feats = [], mb = state.cfg.maxBounds, x0 = Math.ceil(mb[0][0] / step) * step, y0 = Math.ceil(mb[0][1] / step) * step;
    for (let x = x0; x <= mb[1][0] + 1e-9; x += step) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[x, mb[0][1]], [x, mb[1][1]]] } });
    for (let y = y0; y <= mb[1][1] + 1e-9; y += step) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[mb[0][0], y], [mb[1][0], y]] } });
    return { type: 'geojson', data: { type: 'FeatureCollection', features: feats } };
  };
  const mb0 = (i) => state.cfg.maxBounds[0][i], mb1 = (i) => state.cfg.maxBounds[1][i];
  const BEL = ['==', ['get', 'iso'], 'BEL'], outsideOsm = ['!', ['within', OSM_BOX]], round = { 'line-join': 'round', 'line-cap': 'round' };
  const zw = (a, b) => ['interpolate', ['linear'], ['zoom'], 10, a, 14, b];
  return {
    version: 8,
    sources: { countries: src('countries'), borders: src('borders'), rivers: src('rivers'), urban: src('urban'), roads: src('roads'), rail: src('rail'), contours: src('contours'),
      osmGreen: src('osm-ghent/osm-green'), osmWater: src('osm-ghent/osm-water'), osmWaterways: src('osm-ghent/osm-waterways'), osmRoads: src('osm-ghent/osm-roads'), osmRail: src('osm-ghent/osm-rail'),
      grat: grat(0.5), gratFine: grat(0.05),
      // Outside the extract at city zoom: a paper wash and a neatline, so where street detail ends reads as a plate edge.
      osmOutside: { type: 'geojson', data: { type: 'Polygon', coordinates: [[[mb0(0), mb0(1)], [mb1(0), mb0(1)], [mb1(0), mb1(1)], [mb0(0), mb1(1)], [mb0(0), mb0(1)]], OSM_EDGE] } },
      shops: { type: 'geojson', data: fc(), cluster: true, clusterRadius: 38, clusterMaxZoom: 9 } },   // below z10 (short phones, overviews) nearby markers merge: no overlapping targets
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': T.water } },
      { id: 'contours', type: 'line', source: 'contours', paint: { 'line-color': mix(T.water, T.ink, 0.2), 'line-width': 0.9 } },
      { id: 'land', type: 'fill', source: 'countries', filter: ['!', BEL], paint: { 'fill-color': mix(T.land, T.water, 0.22) } },
      { id: 'land-be', type: 'fill', source: 'countries', filter: BEL, paint: { 'fill-color': T.land } },
      { id: 'urban', type: 'fill', source: 'urban', paint: { 'fill-color': mix(T.land, T.ink, 0.07), 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1, 12, 0.35] } },
      // Ghent street detail (OpenStreetMap extract): editorial hairlines in the map tokens, not provider styling.
      { id: 'osm-green', type: 'fill', source: 'osmGreen', minzoom: 9.5, paint: { 'fill-color': T.park, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 0, 11, 1] } },
      { id: 'osm-water', type: 'fill', source: 'osmWater', minzoom: 9.5, paint: { 'fill-color': T.water } },
      { id: 'osm-waterways', type: 'line', source: 'osmWaterways', minzoom: 9.5, layout: round, paint: { 'line-color': T.water, 'line-width': zw(1, 3.6) } },
      { id: 'grat', type: 'line', source: 'grat', maxzoom: 9, paint: { 'line-color': T.ink, 'line-opacity': 0.09, 'line-width': 0.8 } },
      { id: 'grat-fine', type: 'line', source: 'gratFine', minzoom: 9, paint: { 'line-color': T.ink, 'line-opacity': 0.06, 'line-width': 0.8 } },
      { id: 'rail', type: 'line', source: 'rail', minzoom: 8, filter: outsideOsm, paint: { 'line-color': T.rail, 'line-width': 1, 'line-dasharray': [3, 3] } },
      { id: 'roads-casing', type: 'line', source: 'roads', minzoom: 6.5, filter: ['all', ['==', ['get', 'major'], true], outsideOsm], layout: round, paint: { 'line-color': mix(T.line, T.ink, 0.15), 'line-width': ['interpolate', ['linear'], ['zoom'], 6.5, 1.2, 12, 5.5] } },
      { id: 'roads', type: 'line', source: 'roads', minzoom: 6.5, filter: outsideOsm, layout: round, paint: { 'line-color': T.arterial, 'line-width': ['interpolate', ['linear'], ['zoom'], 6.5, 0.5, 12, 3.6] } },
      { id: 'rivers', type: 'line', source: 'rivers', filter: outsideOsm, layout: round, paint: { 'line-color': mix(T.water, T.ink, 0.1), 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 12, 4] } },
      { id: 'osm-minor', type: 'line', source: 'osmRoads', minzoom: 11.4, filter: ['==', ['get', 'c'], 'minor'], layout: round, paint: { 'line-color': mix(T.land, T.ink, 0.16), 'line-width': zw(0.4, 1.1), 'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.4, 0, 12, 1] } },
      { id: 'osm-rail', type: 'line', source: 'osmRail', minzoom: 10, paint: { 'line-color': T.rail, 'line-width': 1, 'line-dasharray': [3, 2.4] } },
      { id: 'osm-mid', type: 'line', source: 'osmRoads', minzoom: 10, filter: ['==', ['get', 'c'], 'mid'], layout: round, paint: { 'line-color': mix(T.land, T.ink, 0.32), 'line-width': zw(0.6, 2) } },
      { id: 'osm-major-case', type: 'line', source: 'osmRoads', minzoom: 9.5, filter: ['==', ['get', 'c'], 'major'], layout: round, paint: { 'line-color': mix(T.land, T.ink, 0.48), 'line-width': zw(1.6, 5.6) } },   // road tones = plate-ghent.svg (16/32/48% ink)
      { id: 'osm-major', type: 'line', source: 'osmRoads', minzoom: 9.5, filter: ['==', ['get', 'c'], 'major'], layout: round, paint: { 'line-color': T.arterial, 'line-width': zw(0.8, 3.6) } },
      { id: 'osm-outside', type: 'fill', source: 'osmOutside', minzoom: 9.5, paint: { 'fill-color': T.land, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 0, 11, 0.55] } },
      { id: 'osm-neatline', type: 'line', source: 'osmOutside', minzoom: 9.5, paint: { 'line-color': T.ink, 'line-width': 1, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 0, 11, 0.35] } },
      { id: 'borders', type: 'line', source: 'borders', layout: { 'line-cap': 'round' }, paint: { 'line-color': T.boundary, 'line-width': 1.4, 'line-dasharray': [0.6, 2.4] } },
      { id: 'be-outline', type: 'line', source: 'countries', filter: BEL, paint: { 'line-color': T.ink, 'line-opacity': 0.38, 'line-width': 1 } },
      { id: 'shops-anchor', type: 'circle', source: 'shops', paint: { 'circle-radius': 1, 'circle-opacity': 0 } }
    ]
  };
}
const fc = () => ({ type: 'FeatureCollection', features: filtered().map((s) => ({ type: 'Feature', properties: { id: s.id, precision: s.precision }, geometry: { type: 'Point', coordinates: s.c } })) });

function createMap() {
  maplibregl = window.maplibregl;
  const v = state.cfg.view;
  map = new maplibregl.Map({
    container: $('#map'), style: style(), center: [(v.w + v.e) / 2, (v.s + v.n) / 2], zoom: 6.3,
    maxBounds: state.cfg.maxBounds, minZoom: 5.4, maxZoom: 15, attributionControl: false,
    cooperativeGestures: !(mapFirst() && coarse.matches),   // desktop and mice: Ctrl/⌘ + wheel; touch in the map-first shells: one finger
    dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
    locale: { 'GeolocateControl.FindMyLocation': 'Use my location', 'GeolocateControl.LocationNotAvailable': 'Location not available' }   // COPY §5
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false }, trackUserLocation: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: 'metric' }), 'bottom-left');
  map.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: ATTRIBUTION }), 'bottom-right');
  map.on('error', () => { if (!state.live) fail('map'); });
  map.on('load', () => {
    addLabels();
    fitSnaps();   // with the live controls measured (attribution height included)
    syncSheet();
    frame(false);
    map.once('idle', () => {
      state.live = true;
      mapRoot.classList.add('is-live');
      mapRoot.classList.remove('is-failed');
      refresh();
      setStatus('Map ready. ' + (countEl ? countEl.textContent : ''));
      const sel = params.get('select');
      if (sel && state.byId.has(sel)) focusShop(sel, { from: 'url' });
      root.dispatchEvent(new CustomEvent('atlas:ready'));
    });
  });
  map.on('moveend', refresh);
  map.on('idle', declutter);
  map.on('zoom', zoomClass);
  map.on('render', () => updateMarkers(false));
  map.on('click', () => clearSelection());
  zoomClass();
}
function zoomClass() {
  if (!map) return;
  const z = map.getZoom();
  mapRoot.setAttribute('data-z', z < 6 ? 'xlo' : z < 7.2 ? 'lo' : z < 9 ? 'mid' : z < 9.5 ? 'hi' : z < 11.5 ? 'city' : 'street');
}
function addLabels() {
  const label = (f, cls) => {
    const el = document.createElement('span'), side = f.properties.side, left = side === 'left', below = side === 'below';
    el.className = 'lp-label ' + cls + (below ? ' lp-place--below' : '');
    el.setAttribute('data-rank', cls === 'lp-hood' ? ({ suburb: 1, quarter: 2 }[f.properties.place] || 3) : f.properties.rank || 0);
    el.setAttribute('aria-hidden', 'true');
    if (below) el.style.setProperty('--gap', (f.properties.gap || 5) + 'px');
    el.innerHTML = cls === 'lp-hood' ? esc(f.properties.name) : left ? esc(f.properties.name) + '<i></i>' : '<i></i>' + esc(f.properties.name);
    new maplibregl.Marker({ element: el, anchor: cls === 'lp-hood' ? 'center' : below ? 'top' : left ? 'right' : 'left', offset: below ? [0, -2.5] : cls === 'lp-hood' ? [0, 0] : [left ? 3 : -3, 0] }).setLngLat(f.geometry.coordinates).addTo(map);
    return el;
  };
  getJSON('data/places.geojson').then((d) => d.features.forEach((f) => label(f, 'lp-place')));
  // Neighbourhood names: all at street zoom; below z11.5 only those within 3.5 km of the Ghent reference point (data-near).
  const ref = state.cfg.cities.ghent && cityCenter('ghent');
  getJSON('data/osm-ghent/osm-places.geojson').then((d) => d.features.forEach((f) => { const el = label(f, 'lp-hood'); if (ref && km(f.geometry.coordinates, ref) <= 3.5) el.setAttribute('data-near', ''); }));
  state.cfg.labels.forEach((l) => {
    const el = document.createElement('span');
    el.className = 'lp-label ' + (l.kind === 'water' ? 'lp-water' : 'lp-country') + (l.small ? ' is-small' : '');
    el.setAttribute('aria-hidden', 'true');
    el.textContent = l.text;
    new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(l.at).addTo(map);
  });
}

// Greedy label placement at every zoom, most important first (rank, then nearest the view centre): a label never sits under a
// marker, cluster, the results panel/sheet, the overlay or a control, never on another label, and never hangs off the map
// edge. At city zoom labels keep wider gaps, which leaves a district-level subset. (~30 obstacles × ~80 labels: cheap.)
function declutter() {
  if (!map) return;
  const box = map.getContainer().getBoundingClientRect(), gap = mapRoot.getAttribute('data-z') === 'city' ? 28 : 4;
  const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
  const hits = $$('.marker, .cluster', map.getCanvasContainer()).concat($$('.maplibregl-ctrl', map.getContainer()), $$('.lp-results, .lp-cta, .lp-plate-chip, .lp-search, .lp-h1, .lp-switch, .ex-bar, .lp-filters-btn, .ex-tools'))
    .map((el) => el.getBoundingClientRect()).filter((h) => h.width && h.height);
  const clash = (r, h, m) => r.left < h.right + m && r.right > h.left - m && r.top < h.bottom + m && r.bottom > h.top - m;
  const placed = [];
  $$('.lp-label', map.getCanvasContainer())
    .map((el) => { el.classList.remove('is-hidden'); const r = el.getBoundingClientRect(); return { el, r, k: +el.getAttribute('data-rank') || 0, d: Math.hypot((r.left + r.right) / 2 - cx, (r.top + r.bottom) / 2 - cy) }; })
    .filter((l) => l.r.width)
    .sort((a, b) => a.k - b.k || a.d - b.d)
    .forEach(({ el, r }) => {
      const off = r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom;
      if (off || hits.some((h) => clash(r, h, 2)) || placed.some((h) => clash(r, h, gap))) el.classList.add('is-hidden'); else placed.push(r);
    });
}

/* ---------- markers (S1, approximate) and clusters, as real buttons ---------- */
function updateMarkers(force) {
  if (!map || !map.getSource('shops') || !map.isSourceLoaded('shops')) return;
  const seen = new Set(), want = [];
  map.querySourceFeatures('shops').forEach((f) => {
    const key = f.properties.cluster ? 'c' + f.properties.cluster_id : f.properties.id;
    if (!seen.has(key)) { seen.add(key); want.push({ key, f }); }
  });
  let changed = force;
  markers.forEach((m, key) => { if (!seen.has(key)) { m.remove(); markers.delete(key); changed = true; } });
  want.forEach((w) => { if (!markers.has(w.key)) { markers.set(w.key, makeMarker(w.f)); changed = true; } });
  if (!changed) return;
  const container = map.getCanvasContainer(), sorted = [];
  markers.forEach((m, key) => {
    const el = m.getElement();
    if (key.charAt(0) === 'c') { sorted.push([1000 + (+el.textContent || 0), el]); return; }
    const s = state.byId.get(key), n = state.num.get(key) || '··', sel = key === state.selected;
    el.style.display = state.hidden.has(key) ? 'none' : '';
    el.textContent = n;
    el.setAttribute('aria-label', `${n}. ${s.name}, ${s.city}${isApprox(s) ? ', shown at city level' : ''}${sel ? ' (selected)' : ''}`);
    el.classList.toggle('is-selected', sel);
    if (sel) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    m.setOffset(isApprox(s) ? [0, 0] : [0, sel ? -11 : -6]);
    sorted.push([+n || 999, el]);
  });
  sorted.sort((a, b) => a[0] - b[0]).forEach((x) => container.appendChild(x[1]));   // DOM (= Tab) order follows list numbers
}
function makeMarker(f) {
  const b = document.createElement('button');
  b.type = 'button';
  if (f.properties.cluster) {
    const n = f.properties.point_count;
    b.className = 'cluster' + (n < 4 ? ' cluster--32' : n >= 10 ? ' cluster--48' : '');
    b.textContent = n;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      map.getSource('shops').getClusterExpansionZoom(f.properties.cluster_id).then((z) => {
        const c = f.geometry.coordinates;
        moveTo(camFor([c, c], Math.min(z + 0.3, map.getMaxZoom())), 650);
      });
    });
    const m = new maplibregl.Marker({ element: b, anchor: 'center' }).setLngLat(f.geometry.coordinates).addTo(map);
    b.setAttribute('aria-label', `Cluster of ${n} shops. Zoom in`);   // after addTo: MapLibre sets "Map marker" on creation
    return m;
  }
  // location_precision=city: a dashed label on the place's reference point, no point pin and no area circle (ADR-0005).
  const approx = f.properties.precision === 'city';
  b.className = 'marker' + (approx ? ' marker--approx' : '');
  b.setAttribute('data-shop', f.properties.id);
  b.addEventListener('click', (e) => { e.stopPropagation(); select(f.properties.id, { from: 'marker' }); });
  return new maplibregl.Marker({ element: b, anchor: approx ? 'center' : 'bottom', offset: approx ? [0, 0] : [0, -6] }).setLngLat(f.geometry.coordinates).addTo(map);
}

/* ---------- selection: marker ↔ list ↔ popover / sheet ---------- */
function focusShop(id, opts) {
  const s = state.byId.get(id);
  if (!s) return;
  if (!matches(s)) { state.processes.clear(); state.inhouse = false; syncFilterUI(); if (map) map.getSource('shops').setData(fc()); }
  if (!map) return select(id, opts);
  const pt = map.project(s.c), b = visibleBox(), city = isApprox(s) && placeOf(s), d = (opts && opts.from === 'url') ? 0 : 700;
  const visible = markers.has(id) && !state.hidden.has(id) && pt.x > b.left + 8 && pt.x < b.right - 8 && pt.y > b.top + 8 && pt.y < b.bottom - 8;
  if (visible) return select(id, opts);
  map.once('moveend', () => setTimeout(() => { refresh(); select(id, opts); }, 60));
  if (city) {   // zoom out just enough to include it (D-028); keep the view if its point stays inside, else centre on it
    const z = Math.min(map.getZoom(), includeZoom(city, s.c)), k = 2 ** (z - map.getZoom());
    const inside = Math.abs((pt.x - (b.left + b.right) / 2) * k) < (b.right - b.left) / 2 - 16 && Math.abs((pt.y - (b.top + b.bottom) / 2) * k) < (b.bottom - b.top) / 2 - 16;
    return inside ? map.easeTo({ zoom: z, padding: pads(), duration: d }) : moveTo({ center: s.c, zoom: z }, d);
  }
  moveTo(camFor([s.c, s.c], Math.max(map.getZoom(), 11.2)), d);   // > clusterMaxZoom + 1, keeps city context
}
function select(id, opts) {
  const s = state.byId.get(id);
  if (!s) return;
  state.selected = id;
  syncUrl();
  if (mapFirst() && resultsEl.getAttribute('data-detent') !== 'full') setDetent('half');   // marker → card revealed in the sheet / panel
  refresh();
  const card = listEl && listEl.querySelector(`[data-shop="${CSS.escape(id)}"]`);
  if (card) card.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  if (mapFirst()) { closePopup(); return; }
  if (!map) return;
  openPopup(s);
  if (opts && opts.from === 'marker') { const m = markers.get(id); if (m) m.getElement().focus({ preventScroll: true }); }
}
function openPopup(s) {
  closePopup();
  const el = document.createElement('div'), k = state.km.get(s.id);
  el.className = 'lp-pop';
  el.innerHTML = `<p class="popover__kicker">${esc(state.num.get(s.id) || '··')} · ${esc(whereLine(s))}</p><p class="popover__title">${esc(s.name)}</p>`
    + (isApprox(s) ? `<p class="lp-pop__precision">${PRECISION_NOTE}</p>` : '')
    + (state.place && Number.isFinite(k) ? `<p class="lp-pop__dist">${esc(distLabel({ ...s, km: k }))}</p>` : '')
    + `<ul>${s.caps.slice(0, 2).map((c) => { const p = prov(c[2]); return `<li class="cap-line"><b>${esc(c[1])}</b><span class="prov ${p[0]}">${p[1]}</span></li>`; }).join('')}</ul>`
    + `<a class="btn btn--secondary btn--sm" href="?select=${encodeURIComponent(s.id)}#atlas">View profile</a>`;
  const o = isApprox(s) ? 18 : 42;
  popup = new maplibregl.Popup({ closeButton: true, closeOnClick: false, focusAfterOpen: false, maxWidth: '300px', className: 'lp-popup',
    offset: { top: [0, 8], 'top-left': [0, 8], 'top-right': [0, 8], bottom: [0, -o], 'bottom-left': [0, -o], 'bottom-right': [0, -o], left: [20, -22], right: [-20, -22] } })
    .setLngLat(s.c).setDOMContent(el).addTo(map);
  const btn = popup.getElement().querySelector('.maplibregl-popup-close-button');
  if (btn) btn.setAttribute('aria-label', 'Close ' + s.name);
  popup.on('close', () => { if (!suppressClose) clearSelection({ popupGone: true, focusMarker: true }); });
}
function closePopup() { if (popup) { suppressClose = true; popup.remove(); suppressClose = false; popup = null; } }
function clearSelection(opts) {
  if (!state.selected) return;
  const prev = state.selected;
  state.selected = null;
  if (opts && opts.popupGone) popup = null; else closePopup();
  syncUrl();
  refresh();
  const m = markers.get(prev);
  if (opts && opts.focusMarker && m) m.getElement().focus({ preventScroll: true });
}
// Esc in the popover (or on its marker) closes it and returns focus to the marker (COMPONENT-STATES §3).
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !state.selected || !popup || mapFirst()) return;
  if (popup.getElement().contains(e.target) || (e.target.closest && e.target.closest('#map .marker'))) clearSelection({ focusMarker: true });
});

window.__psa = { ready, get map() { return map; }, state, select, focusShop, snaps, setDetent, visibleBox, dims, panelTop };
