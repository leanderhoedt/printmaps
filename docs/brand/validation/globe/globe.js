/* Ticket 09 validation design: Explore zoomed out to a world globe, drawn as the Printed Atlas.
   ?view=world | region | country | transition   (?theme=dark|light optional)
   MapLibre GL JS 6.15 globe ("vertical-perspective") easing into the flat Mercator map between zoom 4.5 and 6.5;
   atmosphere off; the space around the globe is the page's paper. World sheet: Natural Earth 1:110m (data/), and the
   1:10m Benelux layers of ../landing/data from zoom 5. Every count here is SYNTHETIC, for design review only. */
import { Map, chrome, params, $, esc, icon, tokens, mix, idle, ready, shell, area, TAG } from '../explore-panel/shell.js';

const VIEW = ['world', 'region', 'country', 'transition'].includes(params.get('view')) ? params.get('view') : 'world';
const SHELL = shell();

/* ---------- synthetic counts (published listings only, by country; f = with the Foil filter) ---------- */
const C = {
  USA: { name: 'United States', n: 64, at: [-98.5, 39.5] },
  BEL: { name: 'Belgium', n: 38, f: 14, at: [4.65, 50.62] },
  NLD: { name: 'Netherlands', n: 21, f: 6, at: [5.6, 52.3] },
  GBR: { name: 'United Kingdom', n: 17, f: 5, at: [-1.6, 52.7] },
  FRA: { name: 'France', n: 12, f: 4, at: [2.4, 46.8] },
  CAN: { name: 'Canada', n: 11, at: [-104, 56.5] },
  DEU: { name: 'Germany', n: 9, f: 3, at: [10.3, 51.1] },
  ESP: { name: 'Spain', n: 6, f: 2, at: [-3.6, 40.2] },
  ITA: { name: 'Italy', n: 4, f: 1, at: [12.4, 43.0] },
  LUX: { name: 'Luxembourg', n: 4, f: 1, at: [6.12, 49.75] },
  IRL: { name: 'Ireland', n: 3, f: 0, at: [-8.0, 53.2] },
  MEX: { name: 'Mexico', n: 3, at: [-102.3, 23.6] },
  BRA: { name: 'Brazil', n: 2, at: [-51.5, -10.5] },
  ARG: { name: 'Argentina', n: 1, at: [-64.5, -34.5] },
};
const ISOS = Object.keys(C);
const EUROPE = ['IRL', 'GBR', 'NLD', 'BEL', 'LUX', 'DEU', 'FRA', 'ESP', 'ITA'];
const TOTAL = ISOS.reduce((s, i) => s + C[i].n, 0);
// Belgium: city clusters and single markers (the country view), and its three regions (the panel's aggregates).
const CITIES = [['Ghent', 'Gent', [3.725, 51.054], 12], ['Antwerp', 'Antwerpen', [4.404, 51.212], 9], ['Brussels', 'Bruxelles - Brussel', [4.353, 50.845], 6],
  ['Liège', '', [5.573, 50.642], 4], ['Leuven', '', [4.70, 50.88], 2], ['Bruges', 'Brugge', [3.225, 51.209], 2],
  ['Hasselt', '', [5.338, 50.93], 1, '01'], ['Namur', '', [4.867, 50.467], 1, '27'], ['Mons', '', [3.952, 50.454], 1, '24']];
const REGIONS = [['Flemish Region', 26], ['Brussels-Capital Region', 6], ['Walloon Region', 6]];
const NEIGHBOURS = { NLD: [5.08, 51.6], FRA: [3.05, 49.78], DEU: [6.7, 50.62], LUX: [6.14, 49.68], GBR: [1.75, 51.28] };
// Ghent's nine synthetic shops in view (the same fixtures as ../explore-panel), for the last transition frame.
const GHENT_SHOPS = [[3.7312, 51.0575], [3.7108, 51.0498], [3.7390, 51.0635], [3.7085, 51.0665], [3.7500, 51.0480], [3.6990, 51.0420], [3.7590, 51.0660], [3.7160, 51.0290]];

/* ---------- style ---------- */
const PROJECTION = ['interpolate', ['linear'], ['zoom'], 4.5, 'vertical-perspective', 6.5, 'mercator'];
function graticule(step) {
  const f = [], line = (pts) => f.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } });
  for (let x = -180; x < 180; x += step) { const p = []; for (let y = -84; y <= 84; y += 3) p.push([x, y]); line(p); }
  for (let y = -75; y <= 75; y += step) { const p = []; for (let x = -180; x <= 180; x += 3) p.push([x, y]); line(p); }
  return { type: 'geojson', data: { type: 'FeatureCollection', features: f } };
}
function style({ focus } = {}) {
  const T = tokens(), url = (f) => new URL(f, location.href).href;
  const IN = ['in', ['get', 'iso'], ['literal', ISOS]];
  const fadeOut = (a, b, v) => ['interpolate', ['linear'], ['zoom'], a, v, b, 0], fadeIn = (a, b, v) => ['interpolate', ['linear'], ['zoom'], a, 0, b, v];
  const muted = mix(T.land, T.water, 0.3);
  return {
    version: 8,
    projection: { type: PROJECTION },
    sky: { 'atmosphere-blend': 0 }, // no glowing atmosphere (owner, §10)
    sources: {
      world: { type: 'geojson', data: url('data/world-countries.geojson') },
      wborders: { type: 'geojson', data: url('data/world-borders.geojson') },
      grat: graticule(15),
      ne10: { type: 'geojson', data: url('../landing/data/countries.geojson') },
      b10: { type: 'geojson', data: url('../landing/data/borders.geojson') },
      r10: { type: 'geojson', data: url('../landing/data/rivers.geojson') },
      u10: { type: 'geojson', data: url('../landing/data/urban.geojson') },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': T.water } },
      { id: 'grat', type: 'line', source: 'grat', paint: { 'line-color': T.ink, 'line-opacity': fadeOut(5, 6.5, 0.16), 'line-width': 0.8 } },
      // Countries with published shops are land in front; the rest of the world is a quieter land.
      { id: 'w-other', type: 'fill', source: 'world', filter: ['!', IN], paint: { 'fill-color': muted, 'fill-opacity': fadeOut(5, 5.6, 1) } },
      { id: 'w-in', type: 'fill', source: 'world', filter: IN, paint: { 'fill-color': T.land, 'fill-opacity': fadeOut(5, 5.6, 1) } },
      { id: 'w-edge', type: 'line', source: 'world', paint: { 'line-color': mix(T.water, T.ink, 0.35), 'line-width': 0.7, 'line-opacity': fadeOut(5, 5.6, 1) } },
      { id: 'n10-land', type: 'fill', source: 'ne10', paint: { 'fill-color': T.land, 'fill-opacity': fadeIn(5, 5.6, 1) } },
      { id: 'n10-urban', type: 'fill', source: 'u10', minzoom: 5, paint: { 'fill-color': mix(T.land, T.ink, 0.07) } },
      { id: 'n10-rivers', type: 'line', source: 'r10', minzoom: 5, paint: { 'line-color': mix(T.water, T.ink, 0.1), 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1, 11, 3] } },
      { id: 'w-borders', type: 'line', source: 'wborders', layout: { 'line-cap': 'round' }, paint: { 'line-color': T.boundary, 'line-width': 1.2, 'line-dasharray': [0.6, 2.4], 'line-opacity': fadeOut(5, 5.6, 1) } },
      { id: 'n10-borders', type: 'line', source: 'b10', layout: { 'line-cap': 'round' }, paint: { 'line-color': T.boundary, 'line-width': 1.4, 'line-dasharray': [0.6, 2.4], 'line-opacity': fadeIn(5, 5.6, 1) } },
      // The country in focus (hovered, focused or opened): an ink outline, never a fill colour alone.
      ...(focus ? [
        { id: 'focus-w', type: 'line', source: 'world', filter: ['==', ['get', 'iso'], focus], paint: { 'line-color': T.ink, 'line-width': 2, 'line-opacity': fadeOut(5, 5.6, 1) } },
        { id: 'focus-10', type: 'line', source: 'ne10', filter: ['==', ['get', 'iso'], focus], paint: { 'line-color': T.ink, 'line-width': 1.6, 'line-opacity': fadeIn(5, 5.6, 0.7) } },
      ] : []),
    ],
  };
}

/* ---------- map overlay: tags, aggregates, clusters, markers, labels ---------- */
const angle = (a, b) => { const r = Math.PI / 180; return Math.acos(Math.min(1, Math.sin(a[1] * r) * Math.sin(b[1] * r) + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.cos((a[0] - b[0]) * r))) / r; };
function tagHtml(iso, o = {}) {
  const { filtered, mini } = o;
  const c = C[iso], n = filtered ? c.f : c.n;
  const label = filtered ? `${c.name}: ${n} of ${c.n} print shops with Foil. Open ${c.name}` : `${c.name}: ${c.n} print shops. Open ${c.name}`;
  return `<button type="button" class="ctag${o.left ? ' ctag--left' : ''}${mini ? ' ctag--mini' : ''}${filtered && n === 0 ? ' is-zero' : ''}" aria-label="${esc(label)}" data-iso="${iso}"><span class="ctag__n">${n}</span>${filtered ? `<span class="ctag__of">/${c.n}</span>` : ''}${mini ? '' : `<span class="ctag__name">${esc(c.name)}</span>`}</button>`;
}
/** Places items over the map. item: { at, html, off?:[dx,dy], dot?, leader? }. Hidden behind the globe or off-canvas. */
function place(map, layer, items) {
  const c = map.getCenter().toArray(), w = layer.clientWidth, h = layer.clientHeight, back = horizon(map).deg - 2;
  let svg = '', html = '';
  for (const it of items) {
    if (angle(c, it.at) > back) continue;
    const p = map.project(it.at), off = it.off || [0, 0];
    if (p.x < -40 || p.y < -40 || p.x > w + 40 || p.y > h + 40) continue;
    const x = p.x + off[0], y = p.y + off[1];
    if (it.leader) { const k = it.left ? -1 : 1; svg += `<path d="M${p.x} ${p.y}L${x - 12 * k} ${y}L${x - 2 * k} ${y}"/>`; }
    if (it.dot) svg += `<circle cx="${p.x}" cy="${p.y}" r="3.5"/>`;
    html += `<div class="mk" style="left:${x}px;top:${y}px">${it.html}</div>`;
  }
  layer.innerHTML = `<svg class="leaders" aria-hidden="true">${svg}</svg>${html}`;
  // Unwrap: the wrapper only carries the position.
  layer.querySelectorAll('.mk').forEach((m) => { const el = m.firstElementChild; el.style.position = 'absolute'; el.style.left = m.style.left; el.style.top = m.style.top; m.replaceWith(el); });
}
/** Where a bearing (deg) and angular distance (deg) from c lead on the sphere. */
function dest([lng, lat], brg, d) {
  const r = Math.PI / 180, f1 = lat * r, l1 = lng * r, b = brg * r, a = d * r;
  const f2 = Math.asin(Math.sin(f1) * Math.cos(a) + Math.cos(f1) * Math.sin(a) * Math.cos(b));
  return [(l1 + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(f1), Math.cos(a) - Math.sin(f1) * Math.sin(f2))) / r, f2 / r];
}
/** The visible disc of the globe (MapLibre's vertical-perspective camera shows less than a hemisphere): its centre in
    px, radius in px and the angular distance of the horizon. Measured, not assumed. */
function horizon(map) {
  const c = map.getCenter().toArray(), p = map.project(c);
  let best = { r: 0, deg: 90 };
  for (let d = 30; d <= 90; d += 0.25) { const q = map.project(dest(c, 90, d)), r = Math.hypot(q.x - p.x, q.y - p.y); if (r > best.r) best = { r, deg: d }; }
  return { x: p.x, y: p.y, ...best };
}
/** The globe's neatline: a hairline circle on the limb, as a printed globe plate (world view only). */
function limb(map, layer) {
  const h = horizon(map);
  layer.querySelector('svg.leaders').insertAdjacentHTML('afterbegin', `<circle class="limb" cx="${h.x}" cy="${h.y}" r="${h.r}"/>`);
}
const tagItems = (isos, o = {}) => isos.map((iso) => { const left = (o.left || []).includes(iso), off = (o.offs && o.offs[iso]) || [left ? -8 : 8, 0]; return { at: C[iso].at, html: tagHtml(iso, { ...o, left }), off, dot: true, left, leader: Math.hypot(off[0] - (left ? -8 : 8), off[1]) > 1 }; });
/** Europe's countries in a column of callouts beside the globe, ordered by latitude, with leaders (world view). */
function column(map, isos, gap, o) {
  const hz = horizon(map), colX = hz.x + hz.r + 22, pts = isos.map((iso) => ({ iso, p: map.project(C[iso].at) }));
  const mean = pts.reduce((s, q) => s + q.p.y, 0) / pts.length;
  pts.sort((m, n) => Math.atan2(m.p.y - mean, colX - m.p.x) - Math.atan2(n.p.y - mean, colX - n.p.x));
  const y0 = Math.max(o.top || 0, mean - ((pts.length - 1) * gap) / 2);
  return pts.map((q, k) => ({ at: C[q.iso].at, html: tagHtml(q.iso, o), off: [colX - q.p.x, y0 + k * gap - q.p.y], dot: true, leader: true }));
}
const clusterHtml = (n, name, mini) => `<button type="button" class="cluster ${mini ? 'cluster--32' : n >= 10 ? 'cluster--48' : n >= 4 ? '' : 'cluster--32'}" aria-label="${n} print shops in ${esc(name)}. Zoom in">${n}</button>`;
const markerHtml = (num, name) => `<button type="button" class="marker" aria-label="${num}. ${esc(name)}">${num}</button>`;
const cityLabel = (name, own) => `<span class="map-label" aria-hidden="true">${esc(name)}${own ? `<small>${esc(own)}</small>` : ''}</span>`;
/** City totals for the country view, merged where their circles would touch on this screen (the live map clusters
    the same way), then the neighbours' totals. */
function countryItems(map, o = {}) {
  const size = (n) => (o.mini ? 16 : n >= 10 ? 24 : n >= 4 ? 20 : n > 1 ? 16 : 12);
  let groups = CITIES.map(([name, own, at, n, num]) => ({ names: [name], own, at, n, num, p: map.project(at) }));
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j];
      if (Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < size(a.n) + size(b.n) + (o.mini ? 2 : 8)) {
        const n = a.n + b.n, at = [(a.at[0] * a.n + b.at[0] * b.n) / n, (a.at[1] * a.n + b.at[1] * b.n) / n];
        groups.splice(j, 1);
        groups[i] = { names: a.n >= b.n ? [...a.names, ...b.names] : [...b.names, ...a.names], own: '', at, n, p: map.project(at) };
        merged = true;
        break outer;
      }
    }
  }
  const items = [];
  for (const g of groups) {
    const name = g.names.length > 2 ? `${g.names[0]} and ${g.names.length - 1} more` : g.names.join(' and ');
    items.push({ at: g.at, html: g.n > 1 ? clusterHtml(g.n, name, o.mini) : markerHtml(g.num, `Demo shop in ${name}`) });
    if (!o.mini && g.names.length === 1) items.push({ at: g.at, html: cityLabel(g.names[0], g.own), off: [0, g.n > 1 ? size(g.n) + 6 : 6] });
  }
  if (!o.mini) for (const [iso, at] of Object.entries(NEIGHBOURS)) {
    if (SHELL !== 'desktop' && (iso === 'DEU' || iso === 'GBR')) continue;
    const left = iso === 'DEU' || iso === 'LUX';
    items.push({ at, html: tagHtml(iso, { left }), off: [left ? -8 : 8, 0], dot: true });
  }
  return items;
}

/* ---------- framing per shell ---------- */
// Zoom for a globe of radius R px (the globe's circumference is 512·2^zoom px).
const zFor = (R) => Math.log2((R * 2 * Math.PI) / 512);
function framing(mapEl) {
  const w = mapEl.clientWidth, h = mapEl.clientHeight;
  if (VIEW === 'world') {
    if (SHELL === 'phone') { const R = Math.min(w, h - 356) * 0.43; return { center: [-34, 30], zoom: zFor(R), padding: { top: 56, bottom: 300, left: 0, right: 0 } }; }
    const right = SHELL === 'land' ? 200 : 230, R = Math.min(w - right, h - (SHELL === 'land' ? 44 : 0)) * (SHELL === 'land' ? 0.43 : 0.45);
    return { center: [-30, 27], zoom: zFor(R), padding: { top: SHELL === 'land' ? 44 : 0, bottom: 0, left: 0, right } };
  }
  if (VIEW === 'region') return { center: SHELL === 'phone' ? [3.2, 49.8] : SHELL === 'land' ? [1.8, 49.6] : [4.6, 49.2], zoom: SHELL === 'desktop' ? 3.8 : SHELL === 'land' ? 3.5 : 3.6, padding: SHELL === 'phone' ? { top: 60, bottom: 300, left: 0, right: 60 } : SHELL === 'land' ? { top: 56, bottom: 0, left: 0, right: 56 } : { top: 0, bottom: 0, left: 0, right: 0 } };
  return null; // country: fitBounds
}

/* ---------- panel ---------- */
const crumbs = (levels) => `<ol class="crumbs" aria-label="Map levels">${levels.map((l, i) => i === levels.length - 1 ? `<li aria-current="page">${l}</li>` : `<li><a href="#">${l}</a></li>`).join('')}</ol>`;
const row = (n, name, o = {}) => `<li><button type="button" class="crow${o.hover ? ' is-hover' : ''}" aria-label="${esc(o.label || `${name}: ${n} print shops. Open ${name}`)}"><span class="crow__n">${n}${o.of ? `<small> /${o.of}</small>` : ''}</span><span>${esc(name)}</span>${icon('ui-chevron-right')}</button></li>`;
const tooWide = `<p class="band">${icon('ui-info')}<span>This view is too wide to list shops. Choose a country, or zoom in.</span></p>`;
const foot = '<p class="footnote">Totals count published listings only. A shop shown at city level counts in its town; hidden listings are never counted, and no total reveals a position.</p>';

function panel(inView) {
  if (VIEW === 'world') {
    const order = ISOS.slice().sort((a, b) => C[b].n - C[a].n || C[a].name.localeCompare(C[b].name));
    return crumbs(['World']) + area({ src: 'Map view · the whole globe', srcIcon: 'ui-globe', name: 'The world', rows: [[TOTAL, `print shops in ${ISOS.length} countries · synthetic`, TAG.total]] })
      + tooWide + '<p class="rule-label">Countries</p><ul class="clist">' + order.map((i) => row(C[i].n, C[i].name, { hover: i === 'BEL' && SHELL !== 'phone' })).join('') + '</ul>' + foot;
  }
  if (VIEW === 'region') {
    const isos = inView.slice().sort((a, b) => C[b].f - C[a].f || C[b].n - C[a].n);
    const f = isos.reduce((s, i) => s + C[i].f, 0), n = isos.reduce((s, i) => s + C[i].n, 0);
    return crumbs(['World', 'Europe']) + area({ src: 'Map view · 1 filter', srcIcon: 'ui-filter', name: 'In this view', rows: [[f, 'with Foil · synthetic', TAG.filter], [n, 'published, without filters', TAG.total, 'is-muted']] })
      + `<p class="legend">On the map ${tagHtml('BEL', { filtered: true })} = with Foil / all published</p>`
      + tooWide + '<p class="rule-label">Countries in view</p><ul class="clist">' + isos.map((i) => row(C[i].f, C[i].name, { of: C[i].n, hover: i === 'BEL', label: `${C[i].name}: ${C[i].f} of ${C[i].n} print shops with Foil. Open ${C[i].name}` })).join('') + '</ul>' + foot;
  }
  const cards = [['01', 'Demo Atelier Hasselt', 'Hasselt · 3500', 'Letterpress', 'in', 'Owner reported · 12 Oct 2026'], ['02', 'Demo Binderij Leuven', 'Leuven · 3000', 'Binding', 'in', 'Editor checked · 03 Sep 2026'], ['03', 'Demo Brussels Print 13', 'Brussels · 1000', 'Digital', 'out', 'Imported from Demo Register · 01 Aug 2026']];
  return crumbs(['World', 'Europe', 'Belgium']) + area({ src: 'Country · opened from its total', srcIcon: 'ui-globe', name: 'Belgium', rows: [[38, 'print shops in Belgium · synthetic', TAG.total], [38, 'all in the map view', TAG.view]] })
    + '<p class="rule-label">Regions</p><ul class="clist">' + REGIONS.map(([r, n]) => row(n, r, { label: `${r}: ${n} print shops. Show ${r}` })).join('') + '</ul>'
    + '<p class="rule-label">Shops · sorted by name, never by payment</p><ol class="mini-cards">' + cards.map(([num, name, where, cap, p, e]) => `<li class="shop-card"><span class="marker" aria-hidden="true">${num}</span><div><h3 class="shop-card__title"><a href="#">${esc(name)}</a></h3><p class="shop-card__where">${where} · demo position</p><ul class="shop-card__caps"><li><span class="cap"><span class="cap__name">${cap}</span> <span class="prov prov--${p}">${p === 'in' ? 'In-house' : 'Outsourced'}</span></span><br><span class="evidence">${e}</span></li></ul></div></li>`).join('') + '</ol>';
}

/* ---------- transition board ---------- */
const FRAMES = [
  { k: '01 · World', cap: '<b>Globe.</b> Country totals only; nothing else loads.', center: [-36, 30], zoom: null, items: () => SHELL === 'desktop' ? [...tagItems(['USA', 'CAN', 'MEX', 'BRA'], { mini: true }), { at: [9, 50], html: '<span class="cluster cluster--32">114</span>' }] : [{ at: [-98, 40], html: '<span class="cluster cluster--32">78</span>' }, { at: [-58, -18], html: '<span class="cluster cluster--32">3</span>' }, { at: [9, 50], html: '<span class="cluster cluster--32">114</span>' }] },
  { k: '02 · Europe', cap: '<b>Globe.</b> A total per country; filtered counts labelled apart.', center: [4.5, 48.5], zoom: 2.45, items: () => tagItems(['GBR', 'IRL', 'FRA', 'DEU', 'ESP', 'ITA'], { mini: true }).concat(tagItems(['BEL'], { mini: true, offs: { BEL: [8, -18] } })) },
  { k: '03 · Benelux', cap: '<b>Globe → flat.</b> From zoom 4.5 to 6.5 the projection eases into the flat map.', center: [4.6, 51.0], zoom: 5.4, items: () => ['NLD', 'BEL', 'LUX'].map((iso) => ({ at: iso === 'NLD' ? [5.5, 52.0] : C[iso].at, html: tagHtml(iso, { mini: true }), off: [8, 0], dot: true })) },
  { k: '04 · Belgium', cap: '<b>Flat map.</b> City clusters; the list shows shops again.', center: [4.15, 50.98], zoom: 7.3, items: (map) => countryItems(map, { mini: true }) },
  { k: '05 · Ghent', cap: '<b>Flat map.</b> Single markers. Street tiles start at zoom 11, not before.', center: [3.728, 51.052], zoom: 10.6, fixed: true, items: () => GHENT_SHOPS.map((at, i) => ({ at, html: `<span class="marker">0${i + 1}</span>` })).concat([{ at: [3.725, 51.054], html: '<span class="marker marker--approx">09</span>' }]) },
];
const NOTES = `<ul class="notes">
  <li><h3>Choosing a total</h3><p>A country’s total, on the map or in the list, opens that country in one camera move (about 1.2 s, the brand easing). Zooming out from a city passes the same levels in reverse; the panel follows each level.</p></li>
  <li class="is-rm"><h3>Reduced motion</h3><p>The map jumps straight to the chosen level: no flight, no easing of the projection. The globe never spins on its own, with or without reduced motion.</p></li>
  <li><h3>What loads</h3><p>Below zoom 11 only the world sheet draws: Natural Earth 1:110m (250 KB) and the 1:10m Benelux layers. Street tiles from zoom 11. A view wider than the search limit lists totals, never shops.</p></li>
  <li><h3>Keyboard</h3><p>Every total is a button, on the map and in the panel’s list, in the same order. Enter opens it; the breadcrumb (World › Europe › Belgium) goes back up.</p></li></ul>`;

/* ---------- page ---------- */
const parts = chrome({ bar: SHELL === 'phone' ? 'Synthetic counts · design review' : 'Synthetic counts for design review · not real data', query: VIEW === 'country' ? 'Belgium' : '', filters: VIEW === 'region' ? 1 : 0, pills: VIEW === 'region' ? ['Foil'] : [] });
document.documentElement.dataset.view = VIEW;
parts.attr.textContent = 'Natural Earth (public domain) · synthetic counts';
$('#q').placeholder = 'Ghent, risograph, foil…';
if (SHELL !== 'desktop') parts.seg.querySelector('[data-v=map]').setAttribute('aria-pressed', String(SHELL === 'phone'));
await ready();

if (VIEW === 'transition') {
  const board = document.createElement('section');
  board.className = 'tboard';
  board.innerHTML = `<header><h2>From the globe to the flat map</h2><p class="tboard__lede">One continuous zoom, shown in five stills. Synthetic counts; zoom levels and timings are proposals for review.</p></header>
    <ol class="frames">${FRAMES.map((f) => `<li class="frame"><p class="frame__k">${f.k}</p><div class="frame__map"><div class="atlas-map"></div><div class="mk-layer"></div></div><p class="frame__cap">${f.cap}</p></li>`).join('')}</ol>${NOTES}`;
  $('.stage').append(board);
  const maps = [];
  for (const [i, f] of FRAMES.entries()) {
    const li = board.querySelectorAll('.frame')[i], el = li.querySelector('.atlas-map');
    const zoom = f.zoom == null ? zFor(Math.min(el.clientWidth, el.clientHeight) * 0.44) : f.zoom + (f.fixed ? 0 : Math.log2(el.clientWidth / 246));
    const map = new Map({ container: el, style: style(), center: f.center, zoom, interactive: false, attributionControl: false, fadeDuration: 0 });
    maps.push(idle(map).then(() => place(map, li.querySelector('.mk-layer'), f.items(map))));
  }
  await Promise.all(maps);
} else {
  const opts = { container: parts.mapEl, style: style({ focus: 'BEL' }), attributionControl: false, dragRotate: false, pitchWithRotate: false, fadeDuration: 0, maxPitch: 0 };
  const fr = framing(parts.mapEl);
  const map = fr ? new Map({ ...opts, center: fr.center, zoom: fr.zoom }) : new Map({ ...opts, bounds: [[2.45, 49.45], [6.5, 51.56]], fitBoundsOptions: { padding: SHELL === 'phone' ? { top: 64, bottom: 316, left: 16, right: 64 } : SHELL === 'land' ? { top: 56, bottom: 24, left: 16, right: 64 } : { top: 56, bottom: 48, left: 56, right: 80 } } });
  if (fr) map.jumpTo({ padding: fr.padding }); // keeps the centre, moves it to the middle of the unobstructed map
  await idle(map);
  const mk = parts.mk;
  let inView = [];
  if (VIEW === 'world') {
    const americas = ['USA', 'CAN', 'MEX', 'BRA', 'ARG'];
    const offs = SHELL === 'phone' ? { MEX: [8, 6], BRA: [8, 0] } : {};
    let items = tagItems(americas, { offs });
    if (SHELL === 'phone') items.push({ at: [9, 49], html: `<button type="button" class="agg is-focus" aria-label="Europe: ${EUROPE.reduce((s, i) => s + C[i].n, 0)} print shops in ${EUROPE.length} countries. Show Europe"><span class="cluster">${EUROPE.reduce((s, i) => s + C[i].n, 0)}</span><span class="agg__label">Europe · ${EUROPE.length} countries</span></button>` });
    else items = items.concat(column(map, EUROPE, SHELL === 'land' ? 27 : 31, { top: SHELL === 'land' ? 64 : 186 }));
    place(map, mk, items);
    limb(map, mk);
    mk.querySelector('[data-iso=BEL]')?.classList.add('is-focus');
  } else if (VIEW === 'region') {
    const w = mk.clientWidth, h = mk.clientHeight;
    inView = EUROPE.filter((i) => { const p = map.project(C[i].at); return p.x > 8 && p.x < w - 150 && p.y > 20 && p.y < h - 40; });
    const offs = SHELL === 'desktop' ? { LUX: [44, 56] } : SHELL === 'phone' ? { LUX: [-16, 40], GBR: [14, -34], IRL: [-8, 0] } : { LUX: [26, 40], GBR: [8, -24], IRL: [-8, 0] };
    const left = SHELL === 'desktop' ? ['GBR'] : SHELL === 'phone' ? ['LUX', 'IRL'] : ['IRL'];
    place(map, mk, tagItems(inView, { filtered: true, offs, left }));
    const be = mk.querySelector('[data-iso=BEL]');
    // Desktop: the pointer rests on Belgium's total (ring + what choosing it does). Touch: Belgium's total just tapped.
    be.classList.add(SHELL === 'desktop' ? 'is-hover' : 'is-active');
    if (SHELL === 'desktop') {
    const r = be.getBoundingClientRect(), lr = mk.getBoundingClientRect();
    mk.insertAdjacentHTML('beforeend', `<div class="tip-ink tip-ink--below" style="position:absolute;left:${r.left - lr.left + r.width / 2}px;top:${r.bottom - lr.top}px">Open <b>Belgium</b> · 14 of 38 with Foil</div>`);
    }
  } else {
    place(map, mk, countryItems(map));
  }
  parts.side.innerHTML = panel(inView);
  const cap = { world: 'The world · globe', region: 'Europe · 50.0° N 4.5° E · globe', country: 'Plate 01 — Belgium · 50.50° N 4.47° E' }[VIEW];
  parts.bl.innerHTML = `<p class="plate-cap">${cap}</p>`;
  window.__map = map;
}
document.documentElement.dataset.ready = '';
