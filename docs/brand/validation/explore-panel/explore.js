/* Ticket 10 validation design: the Explore panel's area heading and richer cards, over the Printed Atlas map of Ghent.
   ?view=results | cards | selected | empty | headings   (?theme=dark|light optional)
   Every shop is a labelled synthetic fixture ("Demo …", positions invented, websites .example); logos are drawn here and
   the two "photographs" are drawn stand-ins (media/README in ../explore-panel/README.md). Order = distance from the Ghent
   centre, then name, the same with or without media: nothing here ranks by imagery, ownership or affiliation. */
import { Map, Marker, chrome, params, $, esc, icon, tokens, mix, idle, ready, shell, area, TAG } from './shell.js';

const VIEW = ['results', 'cards', 'selected', 'empty', 'headings'].includes(params.get('view')) ? params.get('view') : 'results';
const SHELL = shell();
const GHENT = [3.725, 51.054];
const MEAN_KM = 4.7; // D-028: mean distance across the municipality (156 km²) for a city-level listing

const ev = { owner: 'Owner reported', editor: 'Editor checked', imported: 'Imported from Demo Register' };
const pv = { in: ['In-house', 'prov--in'], out: ['Outsourced', 'prov--out'], unknown: ['Not confirmed', 'prov--unknown'] };
const SHOPS = [
  { name: 'Demo Lettergieterij Noord', postal: '9000', c: [3.7312, 51.0575], media: ['logo', 'logo-noord.svg'],
    desc: 'Letterpress and foil for wedding stationery, business cards and small editions.',
    caps: [['Letterpress', 'in', 'owner', '12 Oct 2026'], ['Foil', 'in', 'editor', '03 Sep 2026'], ['Digital', 'out', 'owner', '12 Oct 2026']] },
  { name: 'Demo Riso Kollektief', postal: '9000', c: [3.7108, 51.0498], media: ['photo', 'photo-riso.svg'],
    desc: 'Risograph printing for artists, zines and small publishers, with in-house stapling.',
    caps: [['Risograph', 'in', 'editor', '03 Sep 2026'], ['Binding', 'out', 'owner', '28 Sep 2026']] },
  { name: 'Demo Grafisch Atelier De Werf', postal: '9000', c: [3.7390, 51.0635], media: null, desc: '',
    caps: [['Offset (sheetfed)', 'in', 'imported', '01 Aug 2026'], ['Die cutting', 'unknown', 'imported', '01 Aug 2026'], ['Digital', 'in', 'owner', '20 Oct 2026']] },
  { name: 'Demo Offset, Bindery & Finishing Cooperative of the Lower Scheldt Valley (Workshop No. 2)', postal: '9000', c: [3.7085, 51.0665], media: ['logo', 'logo-coop.svg'],
    desc: 'Sheetfed offset, perfect binding and hot foil for publishers and agencies.',
    caps: [['Offset (sheetfed)', 'in', 'editor', '14 Sep 2026'], ['Binding', 'in', 'owner', '02 Oct 2026'], ['Foil', 'unknown', 'imported', '01 Aug 2026']] },
  { name: 'Demo Kopiecentrum Zuid', postal: '9000', c: [3.7500, 51.0480], media: null, desc: '', caps: [] },
  { name: 'Demo Packaging Lab', postal: '9000', c: [3.6990, 51.0420], media: ['photo', 'photo-pack.svg'],
    desc: 'Short-run folding cartons and sample boxes, cut and creased on site.',
    caps: [['Die cutting', 'in', 'owner', '09 Oct 2026'], ['Digital', 'in', 'owner', '09 Oct 2026'], ['Foil', 'out', 'owner', '09 Oct 2026']] },
  { name: 'Demo Screen Print Dok', postal: '9000', c: [3.7590, 51.0660], media: ['logo', 'logo-dok.svg'],
    desc: 'Screen printing on paper and textiles, from posters to tote bags.',
    caps: [['Screen printing', 'in', 'editor', '21 Sep 2026'], ['Digital', 'out', 'owner', '21 Sep 2026']] },
  { name: 'Demo Drukkerij Brugse Poort', postal: '9000', c: [3.7160, 51.0290], media: null,
    desc: 'Neighbourhood print shop: flyers, posters and copies while you wait.',
    caps: [['Digital', 'in', 'owner', '30 Sep 2026']] },
  { name: 'Demo Wide Format Haven', postal: '9000', c: GHENT, precision: 'city', media: ['logo', 'logo-haven.svg'],
    desc: 'Large-format banners, signage and vehicle graphics.',
    caps: [['Large format', 'in', 'owner', '17 Oct 2026'], ['Lamination', 'in', 'owner', '17 Oct 2026']] },
];
// Three more shops within the searched scope but outside the map view (Drongen, Merelbeke, Lochristi): counted, not listed.
const OUTSIDE = 3;

const hav = (a, b) => { const r = Math.PI / 180, s = Math.sin((b[1] - a[1]) * r / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin((b[0] - a[0]) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
SHOPS.forEach((s) => { s.km = s.precision === 'city' ? MEAN_KM : hav(GHENT, s.c); s.slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); });
SHOPS.sort((a, b) => a.km - b.km || a.name.localeCompare(b.name));
SHOPS.forEach((s, i) => { s.n = String(i + 1).padStart(2, '0'); });
const SELECTED = VIEW === 'selected' ? SHOPS[1] : null;

/* ---------- S6 contour field, seeded (DESIGN-TOKENS §5): the placeholder's fingerprint and the empty state ---------- */
function seeded(text) { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
export function contours(seed, w, h, rings, cx = 0.5, cy = 0.5) {
  const rnd = seeded(seed), ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], N = 28, out = [];
  for (let k = 1; k <= rings; k++) {
    const r = (Math.min(w, h) * 0.62 * k) / rings, pts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, f = 1 + 0.16 * Math.sin(2 * a + ph[0]) + 0.09 * Math.sin(3 * a + ph[1] + k * 0.35) + 0.05 * Math.sin(5 * a + ph[2]);
      pts.push([w * cx + Math.cos(a) * r * f * 1.15, h * cy + Math.sin(a) * r * f * 0.92]);
    }
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < N; i++) { // Catmull-Rom through the closed ring
      const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N];
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    out.push(`<path d="${d}Z"/>`);
  }
  return out.join('');
}

/* ---------- cards ---------- */
const km = (v) => new Intl.NumberFormat('en', { maximumFractionDigits: v < 10 ? 1 : 0 }).format(v);
function media(s) {
  if (!s.media) return `<figure class="media media--none" role="img" aria-label="No image yet"><svg viewBox="0 0 72 72" aria-hidden="true">${contours(s.slug, 72, 72, 4, 0.56, 0.46)}<circle cx="41" cy="33" r="4"/></svg></figure>`;
  const [kind, file] = s.media;
  const alt = kind === 'logo' ? `Logo of ${s.name}` : `Photograph supplied by ${s.name}`;
  return `<figure class="media media--${kind}"><img src="media/${file}" alt="${esc(alt)}" width="72" height="72" loading="lazy" decoding="async"></figure>`;
}
function capsHtml(s) {
  if (!s.caps.length) return '<p class="caps-missing">Not provided</p>';
  return `<ul class="shop-card__caps">${s.caps.slice(0, 3).map(([name, p, e, date]) => `<li><span class="cap"><span class="cap__name">${esc(name)}</span><span class="prov ${pv[p][1]}">${pv[p][0]}</span></span><span class="evidence${e === 'editor' ? ' evidence--editor' : ''}">${ev[e]} · ${date}</span></li>`).join('')}</ul>`;
}
function card(s) {
  const city = s.precision === 'city';
  return `<li class="shop-card" data-n="${s.n}"${s === SELECTED ? ' aria-current="true"' : ''}>
    <span class="marker${city ? ' marker--approx' : ''}" aria-hidden="true">${s.n}</span>
    <div>
      <div class="card__top"><div class="card__id">
        <h3 class="shop-card__title"><a href="#">${esc(s.name)}</a></h3>
        <p class="shop-card__where">Ghent · ${s.postal} · demo position</p>
        ${city ? '<p class="shop-card__precision">Shown at city level. The exact address isn’t public.</p>' : ''}
        <p class="shop-card__dist">${city ? `≈ ${km(s.km)} km · approximate (city-level location)` : `${km(s.km)} km`}</p>
      </div>${media(s)}</div>
      ${s.desc ? `<p class="card__desc">${esc(s.desc)}</p>` : ''}
      ${capsHtml(s)}
      <p class="shop-card__actions"><a href="#">View profile ${icon('ui-arrow-right', 'icon--16')}</a><a href="#">Website ${icon('ui-external', 'icon--16')}<span class="sr-only"> of ${esc(s.name)}</span></a></p>
    </div></li>`;
}

const sortRow = `<div class="sort"><label for="sort">Sort</label><span class="sort__sel"><select id="sort"><option>Relevance</option><option>Distance</option><option>Name</option></select></span>
  <button class="sort__info" type="button" aria-label="How results are sorted">${icon('ui-info')}</button>
  <p>Sorted by relevance, then distance from Ghent centre and name, never by payment. City-level shops use the average distance across their municipality. <a href="#">How sorting works</a></p></div>`;

const ghentArea = area({
  src: 'Searched place', srcIcon: 'ui-search', name: 'Ghent',
  rows: [[SHOPS.length + OUTSIDE, 'print shops in Ghent', TAG.total], [SHOPS.length, `in the map view · <a href="#">Show all ${SHOPS.length + OUTSIDE}</a>`, TAG.view]],
});

function headingsBoard() {
  const cases = [
    [{ src: 'Searched place', srcIcon: 'ui-search', name: 'Ghent', rows: [[12, 'print shops in Ghent', TAG.total], [9, 'in the map view · <a href="#">Show all 12</a>', TAG.view]] },
      '<b>From the search.</b> A place was searched: its name, the total within its search radius, and how many of them the map shows.'],
    [{ src: 'Map view', srcIcon: 'ui-map', name: 'Flemish Region', rows: [[58, 'print shops in this view', TAG.view]] },
      '<b>From the map.</b> The visible area lies inside one region: its name, and the count in view only. No total is implied.'],
    [{ src: 'Searched place', srcIcon: 'ui-search', name: 'Belgium', rows: [[38, 'print shops in Belgium', TAG.total], [38, 'all in the map view', TAG.view]] },
      '<b>From the search.</b> A country was searched and the map shows all of it: both lines agree.'],
    [{ src: 'Map view', srcIcon: 'ui-map', name: 'Belgium and Netherlands', rows: [[59, 'print shops in this view', TAG.view]] },
      '<b>From the map.</b> The view spans two countries: both are named. Three or more fall back to “In this view”.'],
    [{ src: 'Map view', srcIcon: 'ui-map', name: 'In this view', rows: [[7, 'print shops in this view', TAG.view]] },
      '<b>Neutral.</b> No area can be named reliably (a coast, several regions, open sea): the plain label, never a guess.'],
    [{ src: 'Searched place · 2 filters', srcIcon: 'ui-filter', name: 'Ghent', rows: [[4, 'match Foil and Risograph', TAG.filter], [12, 'print shops in Ghent without filters', TAG.total, 'is-muted']] },
      '<b>Filtered.</b> The filtered count leads; the unfiltered total stays visible and is labelled as such.'],
  ];
  return `<section class="board"><h2 class="board__title">Area heading: six cases</h2>
    <p class="board__lede">The heading names the searched place or the area the map shows, never the first page of results. The ledger keeps the total for the searched scope apart from the count limited to the map view. Counts are synthetic.</p>
    <div class="specimens">${cases.map(([a, rule]) => `<article class="specimen">${area(a).replace('id="area-h"', '').replace(' aria-labelledby="area-h"', '')}<p class="specimen__rule">${rule}</p></article>`).join('')}</div></section>`;
}

/* ---------- page ---------- */
const empty = VIEW === 'empty';
const parts = chrome({
  bar: SHELL === 'phone' ? 'Synthetic shops · design review' : 'Illustrative · synthetic shops, logos and images for design review',
  filters: empty ? 3 : 0, pills: empty ? ['Foil', 'Risograph', 'In-house only'] : [],
});
document.documentElement.dataset.view = VIEW;
if (VIEW === 'headings') {
  $('.stage').insertAdjacentHTML('afterbegin', headingsBoard());
} else if (empty) {
  parts.side.innerHTML = area({ src: 'Searched place · 3 filters', srcIcon: 'ui-filter', name: 'Ghent', rows: [[0, 'match Foil, Risograph and In-house only', TAG.filter], [12, 'print shops in Ghent without filters', TAG.total, 'is-muted']] })
    + `<div class="empty-state"><div class="contour-field" aria-hidden="true"><svg viewBox="0 0 440 240" preserveAspectRatio="xMidYMid slice">${contours('ghent', 440, 240, 8, 0.78, 0.55)}</svg></div>
      <h3 class="empty-state__title">No perfect match.</h3><p class="empty-state__text">Try fewer filters, or suggest a printer we’ve missed.</p>
      <div class="empty-state__actions"><button class="btn btn--primary btn--sm" type="button">Clear filters</button><a class="btn btn--secondary btn--sm" href="#">Add a shop</a></div></div>`;
} else {
  const list = VIEW === 'cards' && SHELL === 'land';
  if (list) document.documentElement.dataset.list = '';
  if (SHELL === 'land' && !list) parts.side.classList.add('compact');
  parts.side.innerHTML = ghentArea + sortRow + `<ol class="cards" aria-label="Results">${SHOPS.map(card).join('')}</ol>`;
}

// Phone: half by default (D-026); the list view raises the sheet to near-full. Map | List shows which.
if (SHELL === 'phone') {
  // Near-full leaves a strip of map under the search row with the switch, zoom and the credit in it (COMPONENT-STATES §3a).
  const stageH = $('.stage').clientHeight, toolsH = $('.tools').offsetHeight;
  document.documentElement.style.setProperty('--sheet-h', VIEW === 'cards' ? `${stageH - toolsH - 76}px` : '300px');
  document.documentElement.dataset.detent = VIEW === 'cards' ? 'full' : 'half';
}
if (SHELL !== 'desktop') {
  const listOn = VIEW === 'cards';
  parts.seg.querySelector('[data-v=map]').setAttribute('aria-pressed', String(!listOn && SHELL === 'phone'));
  parts.seg.querySelector('[data-v=list]').setAttribute('aria-pressed', String(listOn));
}
parts.attr.innerHTML = SHELL === 'phone' ? '<a href="#">© OpenStreetMap</a> · Natural Earth · synthetic shops' : 'Natural Earth · <a href="#">© OpenStreetMap contributors</a> · synthetic shops';
if (SHELL === 'desktop') parts.tl.insertAdjacentHTML('afterbegin', '<label class="map-toggle"><input type="checkbox" checked> Update results when the map moves</label>');

/* ---------- map ---------- */
const OSM_BOX = [[3.620, 50.995], [3.830, 50.995], [3.830, 51.120], [3.620, 51.120], [3.620, 50.995]];
function style() {
  const T = tokens(), src = (f) => ({ type: 'geojson', data: new URL('../landing/data/' + f + '.geojson', location.href).href });
  const BEL = ['==', ['get', 'iso'], 'BEL'], outside = ['!', ['within', { type: 'Polygon', coordinates: [OSM_BOX] }]], round = { 'line-join': 'round', 'line-cap': 'round' };
  const zw = (a, b) => ['interpolate', ['linear'], ['zoom'], 10, a, 14, b];
  return {
    version: 8,
    sources: { countries: src('countries'), borders: src('borders'), rivers: src('rivers'), urban: src('urban'), roads: src('roads'),
      green: src('osm-ghent/osm-green'), water: src('osm-ghent/osm-water'), waterways: src('osm-ghent/osm-waterways'), oroads: src('osm-ghent/osm-roads'), orail: src('osm-ghent/osm-rail') },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': T.water } },
      { id: 'land', type: 'fill', source: 'countries', filter: ['!', BEL], paint: { 'fill-color': mix(T.land, T.water, 0.22) } },
      { id: 'land-be', type: 'fill', source: 'countries', filter: BEL, paint: { 'fill-color': T.land } },
      { id: 'urban', type: 'fill', source: 'urban', paint: { 'fill-color': mix(T.land, T.ink, 0.05) } },
      { id: 'green', type: 'fill', source: 'green', paint: { 'fill-color': T.park } },
      { id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': T.water } },
      { id: 'waterways', type: 'line', source: 'waterways', layout: round, paint: { 'line-color': T.water, 'line-width': zw(1, 3.6) } },
      { id: 'rivers', type: 'line', source: 'rivers', filter: outside, layout: round, paint: { 'line-color': mix(T.water, T.ink, 0.1), 'line-width': 2 } },
      { id: 'roads', type: 'line', source: 'roads', filter: outside, layout: round, paint: { 'line-color': T.arterial, 'line-width': 2 } },
      { id: 'o-minor', type: 'line', source: 'oroads', minzoom: 11.4, filter: ['==', ['get', 'c'], 'minor'], layout: round, paint: { 'line-color': mix(T.land, T.ink, 0.14), 'line-width': zw(0.4, 1.1) } },
      { id: 'o-rail', type: 'line', source: 'orail', paint: { 'line-color': T.rail, 'line-width': 1, 'line-dasharray': [3, 2.4] } },
      { id: 'o-mid', type: 'line', source: 'oroads', filter: ['==', ['get', 'c'], 'mid'], layout: round, paint: { 'line-color': mix(T.land, T.ink, 0.28), 'line-width': zw(0.6, 2) } },
      { id: 'o-major-case', type: 'line', source: 'oroads', filter: ['==', ['get', 'c'], 'major'], layout: round, paint: { 'line-color': mix(T.land, T.ink, 0.42), 'line-width': zw(1.6, 5.6) } },
      { id: 'o-major', type: 'line', source: 'oroads', filter: ['==', ['get', 'c'], 'major'], layout: round, paint: { 'line-color': T.arterial, 'line-width': zw(0.8, 3.6) } },
      { id: 'borders', type: 'line', source: 'borders', layout: { 'line-cap': 'round' }, paint: { 'line-color': T.boundary, 'line-width': 1.4, 'line-dasharray': [0.6, 2.4] } },
    ],
  };
}
const HOODS = [['Patershol', 3.72263, 51.05792], ['Zuid', 3.73054, 51.04932], ['Rabot', 3.71229, 51.06264], ['Ekkergem', 3.70466, 51.05111], ['Brugse Poort', 3.70368, 51.0597], ['Ledeberg', 3.74141, 51.03721], ['Muide', 3.7307, 51.07586], ['Sint-Amandsberg', 3.7555, 51.0585], ['Gentbrugge', 3.7615, 51.0405], ['Stationsbuurt', 3.7155, 51.0388]];

function scale(map) {
  const z = map.getZoom(), lat = map.getCenter().lat, mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** z);
  const d = [100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((m) => m / mpp <= 96).pop();
  return `<div class="scale"><span>${d >= 1000 ? d / 1000 + ' km' : d + ' m'}</span><i style="width:${Math.round(d / mpp)}px"></i></div>`;
}

await ready();
if (VIEW !== 'headings') {
  const pad = { desktop: { top: 96, bottom: 56, left: 56, right: 88 }, phone: { top: 96, bottom: 340, left: 36, right: 92 }, land: { top: 90, bottom: 34, left: 30, right: 72 } }[SHELL];
  const xs = SHOPS.map((s) => s.c[0]), ys = SHOPS.map((s) => s.c[1]);
  const map = new Map({ container: parts.mapEl, style: style(), bounds: [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], fitBoundsOptions: { padding: pad },
    attributionControl: false, dragRotate: false, pitchWithRotate: false, renderWorldCopies: false, fadeDuration: 0 });
  map.on('load', () => {
    for (const [name, x, y] of HOODS) { const el = document.createElement('span'); el.className = 'map-label map-label--hood'; el.setAttribute('aria-hidden', 'true'); el.textContent = name; new Marker({ element: el }).setLngLat([x, y]).addTo(map); }
    if (!empty) for (const s of SHOPS) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'marker' + (s.precision === 'city' ? ' marker--approx' : '') + (s === SELECTED ? ' is-selected' : '');
      el.textContent = s.n;
      el.setAttribute('aria-label', `${s.n}. ${s.name}, Ghent`);
      if (s === SELECTED) el.setAttribute('aria-pressed', 'true');
      new Marker({ element: el, anchor: s.precision === 'city' ? 'center' : 'bottom', offset: s.precision === 'city' ? [0, 0] : [0, -6] }).setLngLat(s.c).addTo(map);
    }
    if (SELECTED && SHELL === 'desktop') {
      const s = SELECTED, el = document.createElement('div');
      el.className = 'pop';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', s.name);
      el.innerHTML = `<button class="pop__close" type="button" aria-label="Close">${icon('ui-close')}</button><div class="pop__head"><div><h3>${esc(s.name)}</h3><p>Ghent · demo position · ${km(s.km)} km</p></div>${media(s)}</div>
        <ul>${s.caps.slice(0, 2).map(([n, p]) => `<li><span class="cap"><span class="cap__name">${esc(n)}</span><span class="prov ${pv[p][1]}">${pv[p][0]}</span></span></li>`).join('')}</ul>
        <p class="links"><a href="#">View profile</a><a href="#">Website</a></p>`;
      new Marker({ element: el, anchor: 'bottom', offset: [0, -48] }).setLngLat(s.c).addTo(map);
    }
  });
  await idle(map);
  if (SHELL === 'desktop') parts.bl.insertAdjacentHTML('beforeend', scale(map));
  window.__map = map;
}
// Scroll the list to the part each view is about.
const card$ = (n) => document.querySelector(`.shop-card[data-n="${n}"]`), top = (el) => el.offsetTop - parts.side.offsetTop;
const at = (n) => { parts.side.scrollTop = top(card$(n)) - 8; };
// The selected card scrolls into view, keeping as much of the heading as fits (COMPONENT-STATES §3a "Sync").
const reveal = (n) => { const el = card$(n); parts.side.scrollTop = Math.max(0, top(el) + el.offsetHeight - parts.side.clientHeight + 12); };
if (VIEW === 'cards') at(SHELL === 'land' ? '03' : '04');
if (VIEW === 'selected') (SHELL === 'desktop' ? reveal : at)(SELECTED.n);
document.documentElement.dataset.ready = '';
