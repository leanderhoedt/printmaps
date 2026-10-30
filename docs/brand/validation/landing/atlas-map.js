/* Print Shop Atlas — live map for the landing + /explore validation designs (ES module).
   Progressive enhancement (CONSISTENCY-AUDIT K-04): the server-rendered static plate, list, search form and city links
   work without JS. On idle or first interaction this loads MapLibre GL JS 4.7.1 (pinned, SRI) and hydrates the live map.
   Contract with atlas.css: map container inside .atlas-map; AttributionControl({compact:false}); HTML markers are the
   .marker/.cluster buttons themselves, and MapLibre (not our CSS) writes their transform.
   Data: Natural Earth (public domain) + labelled demo fixtures. No tile server, no glyph server (labels are DOM). */
import { PRECISION_NOTE, esc, own, prov, rank, viewCenter, isApprox, whereLine, cardHtml } from './atlas-shared.mjs';

const MAPLIBRE = {
  js: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha384-SYKAG6cglRMN0RVvhNeBY0r3FYKNOJtznwA0v7B5Vp9tr31xAHsZC0DqkQ/pZDmj'],
  css: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', 'sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V'],
};
const COMBINING_MARKS = /[̀-ͯ]/g;   // accents left after NFD, so "liege" finds "Liège"
const APPROX_RADIUS_KM = 2;                   // dashed approximate area of a location_precision=city shop (FR-014)
const SHEET_HALF = 0.56;                      // landing.css: .lp-results[data-detent="half"] { height: 56% }

const root = document.querySelector('[data-atlas]');
const page = root && root.getAttribute('data-atlas');          // 'landing' | 'explore'
const params = new URLSearchParams(location.search);
const phone = window.matchMedia('(max-width: 767px)');
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(COMBINING_MARKS, '').trim();
const SPRITE = esc((root && root.getAttribute('data-sprite')) || '../../system/icons.svg');

const state = { cfg: null, shops: [], byId: new Map(), num: new Map(), selected: null, place: null, processes: new Set(), inhouse: false, live: false };
let map = null, maplibregl = null, popup = null, suppressClose = false, lastList = null; // null so a first empty result still re-renders
const markers = new Map();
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
    const city = state.place || (page === 'explore' ? 'ghent' : null);
    if (city) setPlace(city, { move: false }); else syncUrl();
    refresh();
    scheduleHydration();
  })
  .catch(() => fail('data'));

// D-026 (decided 2026-10-30): phones open the landing and /explore map-first with the results sheet at half height.
// /explore?mode=list keeps the list-first layout (List | Map switch; `view=map` reopens it on the map).
if (root) {
  if (page === 'explore') root.setAttribute('data-mode', params.get('mode') === 'list' ? 'list' : 'map');
  setDetent(root.getAttribute('data-mode') === 'list' ? (params.get('view') === 'map' ? 'peek' : 'full') : 'half');
}

// FR-008: malformed params fail gracefully. Valid values are kept; anything unknown is dropped with one notice (COPY §5).
function readParams() {
  let skipped = false;
  const known = new Set(state.shops.flatMap((s) => s.caps.map((c) => c[0])));
  for (const p of (params.get('process') || '').split(',').filter(Boolean)) { if (known.has(p)) state.processes.add(p); else skipped = true; }
  const city = params.get('city'), sel = params.get('select'), ih = params.get('inhouse');
  if (city) { if (own(state.cfg.cities, city)) state.place = city; else skipped = true; }
  if (sel && !state.byId.has(sel)) skipped = true;
  if (ih) { if (ih === '1') state.inhouse = true; else skipped = true; }
  const notice = $('.lp-notice');
  if (notice) notice.hidden = !skipped;
}

/* ---------- helpers ---------- */
const cityCenter = (key) => { const c = state.cfg.cities[key]; return c.center || [(c.bounds[0][0] + c.bounds[1][0]) / 2, (c.bounds[0][1] + c.bounds[1][1]) / 2]; };
function pads() {
  const cs = getComputedStyle($('.lp-map') || root);
  const px = (n) => parseFloat(cs.getPropertyValue(n)) || 16;
  const p = { top: px('--pad-top'), right: px('--pad-right'), bottom: px('--pad-bottom'), left: px('--pad-left') };
  if (resultsEl && resultsEl.classList.contains('is-collapsed') && !phone.matches) p.left = 16;
  if (resultsEl && phone.matches && resultsEl.getAttribute('data-detent') === 'half') p.bottom = Math.round(resultsEl.parentNode.clientHeight * SHEET_HALF) + 16;
  return p;
}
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
function circle([lon, lat], km, n = 64) {
  const dy = km / 111.32, dx = dy / Math.cos((lat * Math.PI) / 180), ring = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; ring.push([lon + dx * Math.cos(a), lat + dy * Math.sin(a)]); }
  return ring;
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
    opener.addEventListener('click', () => { dlg.showModal(); opener.setAttribute('aria-expanded', 'true'); });
    $$('[data-filters-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
    dlg.addEventListener('close', () => { opener.setAttribute('aria-expanded', 'false'); opener.focus(); });
  }
  syncFilterUI();
}
function filtersChanged() {
  if (state.selected && !matches(state.byId.get(state.selected))) clearSelection();
  if (map && map.getSource('shops')) { map.getSource('shops').setData(fc()); map.getSource('approx').setData(approxFc()); }
  syncFilterUI();
  syncUrl();
  refresh();
}
function syncFilterUI() {
  $$('[data-process]').forEach((b) => b.setAttribute('aria-pressed', String(state.processes.has(b.getAttribute('data-process')))));
  $$('[data-inhouse]').forEach((el) => { el.checked = state.inhouse; });
  const n = state.processes.size + (state.inhouse ? 1 : 0), badge = $('[data-filters-open] .count-badge');
  if (badge) { badge.textContent = n; badge.hidden = !n; }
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
// FR-006 as written: places (with NL/FR aliases and postal codes) and shop names. Processes need AM-16 (pending).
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
  const cap = $('.plate-caption__title');   // S3: the plate caption names what is framed (city-level coordinates)
  if (cap) {
    const plates = { ghent: '02', antwerp: '03', brussels: '04', liege: '05' }, ctr = c && cityCenter(state.place);
    cap.textContent = c ? `Plate ${plates[state.place]} — ${c.label.toUpperCase()} · ${ctr[1].toFixed(2)}° N ${ctr[0].toFixed(2)}° E` : 'Plate 01 — Belgium · 50.50° N 4.47° E';
  }
  syncUrl();
  if (!opts || opts.move !== false) frame();
  if (!map) refresh();
}
// Cameras are computed with cameraForBounds (padding → offset centre) and applied without `padding`, so the
// results panel / sheet never hides what we frame and the static plate (same padded box) lines up exactly.
const camFor = (b, maxZoom) => map.cameraForBounds(b, { padding: pads(), maxZoom: maxZoom || 13.2 });
const moveTo = (cam, duration) => { if (cam) map.easeTo({ center: cam.center, zoom: cam.zoom, duration }); };
function frame(animate) {
  if (!map) return;
  const c = state.place && state.cfg.cities[state.place], d = animate === false ? 0 : 700, v = state.cfg.view;
  if (c && c.bounds) moveTo(camFor(c.bounds, 12), d);   // city framing keeps some surroundings in view
  else if (c) moveTo(camFor([c.center, c.center], 11.6), d);
  else moveTo(camFor([[v.w, v.s], [v.e, v.n]]), d);
}
function syncUrl() {
  if (!state.cfg) return;
  const q = new URLSearchParams(location.search);
  ['city', 'select', 'process', 'inhouse', 'view'].forEach((k) => q.delete(k));
  if (state.place) q.set('city', state.place);
  if (state.selected) q.set('select', state.selected);
  if (state.processes.size) q.set('process', Array.from(state.processes).join(','));
  if (state.inhouse) q.set('inhouse', '1');
  if (root.getAttribute('data-mode') === 'list' && resultsEl && resultsEl.getAttribute('data-detent') !== 'full') q.set('view', 'map');
  const s = q.toString();
  history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
}

/* ---------- results (panel on desktop, sheet on phones) ---------- */
function setupResults() {
  const toggle = $('.lp-results__toggle'), handle = $('.lp-results .sheet__handle');
  if (toggle) toggle.addEventListener('click', () => {
    if (phone.matches) return setDetent(resultsEl.getAttribute('data-detent') === 'peek' ? 'half' : 'peek');
    const collapsed = resultsEl.classList.toggle('is-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.textContent = collapsed ? 'Show list' : 'Hide list';
  });
  if (handle) handle.addEventListener('click', () => {
    const order = ['peek', 'half', 'full'], cur = resultsEl.getAttribute('data-detent') || 'peek';
    setDetent(order[(order.indexOf(cur) + 1) % 3]);
  });
  $$('[data-detent-set]').forEach((b) => b.addEventListener('click', () => setDetent(b.getAttribute('data-detent-set'))));
  if (listEl) listEl.addEventListener('click', (e) => {
    const a = e.target.closest('.shop-card__title a');
    if (!a) return;
    e.preventDefault();
    focusShop(a.closest('[data-shop]').getAttribute('data-shop'));
  });
}
function setDetent(d) {
  if (!resultsEl) return;
  resultsEl.setAttribute('data-detent', d);
  const t = $('.lp-results__toggle'), h = $('.lp-results .sheet__handle');
  if (phone.matches && t) { t.textContent = d === 'peek' ? 'Show list' : 'Show map'; t.setAttribute('aria-expanded', String(d !== 'peek')); }
  if (h) h.setAttribute('aria-expanded', String(d === 'full'));
  $$('[data-detent-set]').forEach((b) => b.setAttribute('aria-pressed', String((b.getAttribute('data-detent-set') === 'full') === (d === 'full'))));   // List | Map
  syncUrl();   // the List | Map choice is part of the URL (`view=`)
}
// The list follows the map: shops in view (or in the chosen place before the map is up, and when it fails, FR-010),
// ranked by FR-011 from the place centroid or the map centre.
function refresh() {
  if (!state.cfg) return;
  let pool = filtered(), anchor;
  if (map) {
    const b = map.getBounds(), p = pads(), w = map.getContainer().clientWidth, h = map.getContainer().clientHeight;
    const f = map.unproject([p.left + (w - p.left - p.right) / 2, p.top + (h - p.top - p.bottom) / 2]);
    pool = pool.filter((s) => b.contains(s.c));
    anchor = state.place ? cityCenter(state.place) : [f.lng, f.lat];
  } else {
    if (state.place) pool = pool.filter((s) => norm(s.city) === norm(state.cfg.cities[state.place].label));
    anchor = state.place ? cityCenter(state.place) : viewCenter(state.cfg.view);
  }
  const ranked = rank(pool, anchor), n = ranked.length;
  state.num = new Map(ranked.map((s, i) => [s.id, String(i + 1).padStart(2, '0')]));
  if (listEl) {
    const html = ranked.map((s) => cardHtml(s, state.num.get(s.id), { selected: s.id === state.selected, first: Array.from(state.processes) })).join('');
    if (html !== lastList) {
      // Keep keyboard focus on the card it was on (Enter on a card must not drop focus to <body>).
      const focusId = listEl.contains(document.activeElement) && document.activeElement.closest('[data-shop]') ? document.activeElement.closest('[data-shop]').getAttribute('data-shop') : null;
      listEl.innerHTML = lastList = html;
      const again = focusId && listEl.querySelector(`[data-shop="${CSS.escape(focusId)}"] .shop-card__title a`);
      if (again) again.focus({ preventScroll: true });
    }
    const empty = $('.lp-empty');
    if (empty) empty.hidden = n > 0;
  }
  const count = `${n} ${n === 1 ? 'shop matches' : 'shops match'} in ${state.place ? state.cfg.cities[state.place].label : 'this view'} · demo data`;
  if (countEl && countEl.textContent !== count) countEl.textContent = count;   // role=status: announce once per settle
  $$('[data-filters-apply]').forEach((b) => { b.textContent = `Show ${n} ${n === 1 ? 'shop' : 'shops'}`; });
  updateMarkers(true);
}

/* ---------- hydration ---------- */
function scheduleHydration() {
  const go = () => hydrate(), mapRoot = $('.lp-map');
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
  const m = $('.lp-map');
  if (m) m.classList.add('is-failed');
  setStatus('');
  root.setAttribute('data-map-failure', reason);
}

function style() {
  const cs = getComputedStyle(document.documentElement), g = (n) => cs.getPropertyValue(n).trim();
  const T = { land: g('--map-land'), water: g('--map-water'), arterial: g('--map-arterial'), rail: g('--map-rail'), boundary: g('--map-boundary'), ink: g('--ink'), line: g('--line') };
  const src = (f) => ({ type: 'geojson', data: new URL('data/' + f + '.geojson', location.href).href });
  const grat = (step) => {
    const feats = [], mb = state.cfg.maxBounds, x0 = Math.ceil(mb[0][0] / step) * step, y0 = Math.ceil(mb[0][1] / step) * step;
    for (let x = x0; x <= mb[1][0] + 1e-9; x += step) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[x, mb[0][1]], [x, mb[1][1]]] } });
    for (let y = y0; y <= mb[1][1] + 1e-9; y += step) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[mb[0][0], y], [mb[1][0], y]] } });
    return { type: 'geojson', data: { type: 'FeatureCollection', features: feats } };
  };
  const BEL = ['==', ['get', 'iso'], 'BEL'];
  return {
    version: 8,
    sources: { countries: src('countries'), borders: src('borders'), rivers: src('rivers'), urban: src('urban'), roads: src('roads'), rail: src('rail'), contours: src('contours'),
      grat: grat(0.5), gratFine: grat(0.05), approx: { type: 'geojson', data: approxFc() }, shops: { type: 'geojson', data: fc(), cluster: true, clusterRadius: 40, clusterMaxZoom: 9 } },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': T.water } },
      { id: 'contours', type: 'line', source: 'contours', paint: { 'line-color': mix(T.water, T.ink, 0.2), 'line-width': 0.9 } },
      { id: 'land', type: 'fill', source: 'countries', filter: ['!', BEL], paint: { 'fill-color': mix(T.land, T.water, 0.22) } },
      { id: 'land-be', type: 'fill', source: 'countries', filter: BEL, paint: { 'fill-color': T.land } },
      { id: 'urban', type: 'fill', source: 'urban', paint: { 'fill-color': mix(T.land, T.ink, 0.07), 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1] } },
      { id: 'grat', type: 'line', source: 'grat', maxzoom: 9, paint: { 'line-color': T.ink, 'line-opacity': 0.09, 'line-width': 0.8 } },
      { id: 'grat-fine', type: 'line', source: 'gratFine', minzoom: 9, paint: { 'line-color': T.ink, 'line-opacity': 0.08, 'line-width': 0.8 } },
      { id: 'rail', type: 'line', source: 'rail', minzoom: 8, paint: { 'line-color': T.rail, 'line-width': 1, 'line-dasharray': [3, 3] } },
      { id: 'roads-casing', type: 'line', source: 'roads', minzoom: 6.5, filter: ['==', ['get', 'major'], true], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': mix(T.line, T.ink, 0.15), 'line-width': ['interpolate', ['linear'], ['zoom'], 6.5, 1.2, 12, 5.5] } },
      { id: 'roads', type: 'line', source: 'roads', minzoom: 6.5, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': T.arterial, 'line-width': ['interpolate', ['linear'], ['zoom'], 6.5, 0.5, 12, 3.6] } },
      { id: 'rivers', type: 'line', source: 'rivers', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': mix(T.water, T.ink, 0.1), 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 12, 4] } },
      { id: 'borders', type: 'line', source: 'borders', layout: { 'line-cap': 'round' }, paint: { 'line-color': T.boundary, 'line-width': 1.4, 'line-dasharray': [0.6, 2.4] } },
      { id: 'be-outline', type: 'line', source: 'countries', filter: BEL, paint: { 'line-color': T.ink, 'line-opacity': 0.38, 'line-width': 1 } },
      // Approximate area (FR-014): only once the shop has left its cluster (clusterMaxZoom 9).
      { id: 'approx-fill', type: 'fill', source: 'approx', minzoom: 10, paint: { 'fill-color': T.ink, 'fill-opacity': 0.05 } },
      { id: 'approx-line', type: 'line', source: 'approx', minzoom: 10, paint: { 'line-color': T.ink, 'line-opacity': 0.5, 'line-width': 1.5, 'line-dasharray': [2, 2] } },
      { id: 'shops-anchor', type: 'circle', source: 'shops', paint: { 'circle-radius': 1, 'circle-opacity': 0 } }
    ]
  };
}
const fc = () => ({ type: 'FeatureCollection', features: filtered().map((s) => ({ type: 'Feature', properties: { id: s.id, precision: s.precision }, geometry: { type: 'Point', coordinates: s.c } })) });
const approxFc = () => ({ type: 'FeatureCollection', features: filtered().filter(isApprox).map((s) => ({ type: 'Feature', properties: { id: s.id }, geometry: { type: 'Polygon', coordinates: [circle(s.c, APPROX_RADIUS_KM)] } })) });

function createMap() {
  maplibregl = window.maplibregl;
  const v = state.cfg.view;
  map = new maplibregl.Map({
    container: $('#map'), style: style(), center: [(v.w + v.e) / 2, (v.s + v.n) / 2], zoom: 6.3,
    maxBounds: state.cfg.maxBounds, minZoom: 5.4, maxZoom: 13.5, attributionControl: false, cooperativeGestures: true,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
    locale: { 'GeolocateControl.FindMyLocation': 'Use my location', 'GeolocateControl.LocationNotAvailable': 'Location not available' }   // COPY §5
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false }, trackUserLocation: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: 'metric' }), 'bottom-left');
  map.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: 'Natural Earth (public domain) · demo data' }), 'bottom-right');
  map.on('error', () => { if (!state.live) fail('map'); });
  map.on('load', () => {
    addLabels();
    frame(false);
    map.once('idle', () => {
      state.live = true;
      $('.lp-map').classList.add('is-live');
      $('.lp-map').classList.remove('is-failed');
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
  $('.lp-map').setAttribute('data-z', z < 6 ? 'xlo' : z < 7.2 ? 'lo' : z < 9 ? 'mid' : 'hi');
}
function addLabels() {
  getJSON('data/places.geojson').then((d) => {
    d.features.forEach((f) => {
      const el = document.createElement('span'), side = f.properties.side, left = side === 'left', below = side === 'below';
      el.className = 'lp-label lp-place' + (below ? ' lp-place--below' : '');
      el.setAttribute('data-rank', f.properties.rank);
      el.setAttribute('aria-hidden', 'true');
      if (below) el.style.setProperty('--gap', (f.properties.gap || 5) + 'px');
      el.innerHTML = left ? esc(f.properties.name) + '<i></i>' : '<i></i>' + esc(f.properties.name);
      new maplibregl.Marker({ element: el, anchor: below ? 'top' : left ? 'right' : 'left', offset: below ? [0, -2.5] : [left ? 3 : -3, 0] }).setLngLat(f.geometry.coordinates).addTo(map);
    });
  });
  state.cfg.labels.forEach((l) => {
    const el = document.createElement('span');
    el.className = 'lp-label ' + (l.kind === 'water' ? 'lp-water' : 'lp-country') + (l.small ? ' is-small' : '');
    el.setAttribute('aria-hidden', 'true');
    el.textContent = l.text;
    new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(l.at).addTo(map);
  });
}

// Labels never sit under a marker, cluster, the results panel/sheet or a control, and never hang off the map edge
// (cheap: ~20 obstacles × ~30 labels).
function declutter() {
  if (!map) return;
  const box = map.getContainer().getBoundingClientRect();
  const hits = $$('.marker, .cluster', map.getCanvasContainer()).concat($$('.maplibregl-ctrl', map.getContainer()), $$('.lp-results, .lp-cta'))
    .map((el) => el.getBoundingClientRect()).filter((h) => h.width && h.height);
  $$('.lp-label', map.getCanvasContainer()).forEach((el) => {
    el.classList.remove('is-hidden');
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const off = r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom;
    if (off || hits.some((h) => r.left < h.right + 2 && r.right > h.left - 2 && r.top < h.bottom + 2 && r.bottom > h.top - 2)) el.classList.add('is-hidden');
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
    b.setAttribute('aria-label', `Cluster of ${n} shops. Zoom in`);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      map.getSource('shops').getClusterExpansionZoom(f.properties.cluster_id).then((z) => {
        const c = f.geometry.coordinates;
        moveTo(camFor([c, c], Math.min(z + 0.3, map.getMaxZoom())), 650);
      });
    });
    return new maplibregl.Marker({ element: b, anchor: 'center' }).setLngLat(f.geometry.coordinates).addTo(map);
  }
  // location_precision=city: a dashed label centred on the place centroid, no point pin (COMPONENT-STATES §3).
  const approx = f.properties.precision === 'city';
  b.className = 'marker' + (approx ? ' marker--approx' : '');
  b.setAttribute('data-shop', f.properties.id);
  b.addEventListener('click', (e) => { e.stopPropagation(); select(f.properties.id, { from: 'marker' }); });
  return new maplibregl.Marker({ element: b, anchor: approx ? 'center' : 'bottom', offset: approx ? [0, 0] : [0, -6] }).setLngLat(f.geometry.coordinates).addTo(map);
}

/* ---------- selection: marker ↔ list ↔ popover ---------- */
function focusShop(id, opts) {
  const s = state.byId.get(id);
  if (!s) return;
  if (!matches(s)) { state.processes.clear(); state.inhouse = false; syncFilterUI(); if (map) { map.getSource('shops').setData(fc()); map.getSource('approx').setData(approxFc()); } }
  if (!map) return select(id, opts);
  const pt = map.project(s.c), p = pads(), c = map.getContainer();
  const visible = markers.has(id) && pt.x > p.left && pt.x < c.clientWidth - p.right && pt.y > p.top && pt.y < c.clientHeight - p.bottom;
  if (visible) return select(id, opts);
  map.once('moveend', () => setTimeout(() => { refresh(); select(id, opts); }, 60));
  moveTo(camFor([s.c, s.c], Math.max(map.getZoom(), 11.2)), (opts && opts.from === 'url') ? 0 : 700);   // > clusterMaxZoom + 1, keeps city context
}
function select(id, opts) {
  const s = state.byId.get(id);
  if (!s) return;
  state.selected = id;
  syncUrl();
  refresh();
  const card = listEl && listEl.querySelector(`[data-shop="${CSS.escape(id)}"]`);
  if (card) card.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  if (phone.matches) { setDetent('half'); closePopup(); return; }
  if (!map) return;
  openPopup(s);
  if (opts && opts.from === 'marker') { const m = markers.get(id); if (m) m.getElement().focus({ preventScroll: true }); }
}
function openPopup(s) {
  closePopup();
  const el = document.createElement('div');
  el.className = 'lp-pop';
  el.innerHTML = `<p class="popover__kicker">${esc(state.num.get(s.id) || '··')} · ${esc(whereLine(s))}</p><p class="popover__title">${esc(s.name)}</p>`
    + (isApprox(s) ? `<p class="lp-pop__precision">${PRECISION_NOTE}</p>` : '')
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
  if (e.key !== 'Escape' || !state.selected || !popup || phone.matches) return;
  if (popup.getElement().contains(e.target) || (e.target.closest && e.target.closest('#map .marker'))) clearSelection({ focusMarker: true });
});

window.__psa = { ready, get map() { return map; }, state, select, focusShop };
