// Builds the static atlas plate (inline SVG, the LCP + no-JS + map-failure state) and contours.geojson
// from the processed Natural Earth layers, the demo fixtures and the S6 contour generator.
// Run: node docs/brand/validation/landing/data/build-plate.mjs   (then it splices the SVG + list into ../index.html and ../explore.html)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, rank, viewCenter, cardHtml } from '../atlas-shared.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(path.join(here, f), 'utf8'));
createRequire(import.meta.url)(path.join(here, '../../../system/signatures.js')); // sets globalThis.psaSignatures
const cfg = read('view.json');
const V = cfg.view;

// Web Mercator at the zoom where the view is `plateWidth` units wide.
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const world = (cfg.plateWidth * 360) / (V.e - V.w);
const X = (lon) => ((lon - V.w) / 360) * world;
const Y = (lat) => ((mercY(V.n) - mercY(lat)) / (2 * Math.PI)) * world;
const W = X(V.e), H = Y(V.s);
const f1 = (n) => Math.round(n * 10) / 10;
const pt = ([lon, lat]) => `${f1(X(lon))} ${f1(Y(lat))}`;
const unX = (x) => V.w + (x / world) * 360;
const unY = (y) => (2 * Math.atan(Math.exp(mercY(V.n) - (y / world) * 2 * Math.PI)) - Math.PI / 2) * (180 / Math.PI);

const ringsOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
// Plate-scale Douglas-Peucker in projected units (keeps the inline SVG small; 1 unit ≈ 1 CSS px on desktop).
function dp(pts, tol = 0.45) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); const [ax, ay] = pts[a], [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9; let best = -1, idx = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((by - ay) * pts[i][0] - (bx - ax) * pts[i][1] + bx * ay - by * ax) / len; if (d > best) { best = d; idx = i; } }
    if (best > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const proj = (l) => l.map(([lon, lat]) => [X(lon), Y(lat)]);
const P = (pts) => pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join('L');
const ringD = (r, minSize, tol) => {
  const q = proj(r); const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  if (Math.max(...xs) - Math.min(...xs) < minSize && Math.max(...ys) - Math.min(...ys) < minSize) return '';
  const k = q.reduce((m, p, i) => ((p[0] - q[0][0]) ** 2 + (p[1] - q[0][1]) ** 2 > (q[m][0] - q[0][0]) ** 2 + (q[m][1] - q[0][1]) ** 2 ? i : m), 0);
  const s = [...dp(q.slice(0, k + 1), tol).slice(0, -1), ...dp(q.slice(k), tol)];
  return s.length > 2 ? 'M' + P(s) + 'Z' : '';
};
const polyD = (g, minSize = 0, tol = 0.45) => ringsOf(g).flat().map((r) => ringD(r, minSize, tol)).join('');
const lineD = (g, tol = 0.45) => linesOf(g).map((l) => { const s = dp(proj(l), tol); return s.length > 1 ? 'M' + P(s) : ''; }).join('');
// Only draw what can appear in the plate's letterbox (view ± 60%), so the inline SVG stays small.
const EXT = { w: V.w - (V.e - V.w) * 0.6, e: V.e + (V.e - V.w) * 0.6, s: V.s - (V.n - V.s) * 0.6, n: V.n + (V.n - V.s) * 0.6 };
const bboxOf = (g) => { const xs = [], ys = []; JSON.stringify(g.coordinates).replace(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g, (_, x, y) => { xs.push(+x); ys.push(+y); }); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
const inExt = (f) => { if (!f.geometry || f.geometry.type === 'Point') return true; const b = bboxOf(f.geometry); return b[2] >= EXT.w && b[0] <= EXT.e && b[3] >= EXT.s && b[1] <= EXT.n; };
const layer = (file, filter = () => true) => read(file).features.filter((f) => filter(f) && inExt(f));

// Same ranking as the live list (atlas-shared.mjs, FR-011): distance to the view centre, then name, then id.
const allShops = layer('shops-demo.geojson').map((f) => ({ ...f.properties, c: f.geometry.coordinates }));
const shops = rank(allShops, viewCenter(V), cfg.cities);
shops.forEach((s, i) => (s.n = String(i + 1).padStart(2, '0')));

// Greedy screen-space clustering (50 units ≈ the live map's 50px cluster radius at this zoom).
const groups = [];
for (const s of shops) {
  const p = [X(s.c[0]), Y(s.c[1])];
  const g = groups.find((g) => Math.hypot(g.p[0] - p[0], g.p[1] - p[1]) < 50);
  if (g) { g.items.push(s); g.p = [(g.p[0] * (g.items.length - 1) + p[0]) / g.items.length, (g.p[1] * (g.items.length - 1) + p[1]) / g.items.length]; }
  else groups.push({ p, items: [s] });
}

// S6 contour field, seeded by slug, drawn under the land so it only shows at sea; also exported for the live map.
const contourSvg = psaSignatures.contour(cfg.contourSlug, { width: Math.round(W), height: Math.round(H), points: 36 });
const contourD = contourSvg.match(/ d="([^"]+)"/)[1];
const rings = contourD.split('M').filter(Boolean).map((seg) => {
  const nums = seg.replace(/[CZ]/g, ' ').trim().split(/\s+/).map(Number);
  const anchors = [[nums[0], nums[1]]];
  for (let i = 2; i + 5 < nums.length; i += 6) anchors.push([nums[i + 4], nums[i + 5]]);
  return anchors.map(([x, y]) => [Math.round(unX(x) * 1e4) / 1e4, Math.round(unY(y) * 1e4) / 1e4]);
});
writeFileSync(path.join(here, 'contours.geojson'), JSON.stringify({ type: 'FeatureCollection', note: 'S6 contour field, slug "belgium" (generated by build-plate.mjs; not Natural Earth data)',
  features: rings.map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [...r, r[0]] } })) }));

// Graticule every 0.5°.
let grat = '';
const [[BW, BS], [BE, BN]] = cfg.maxBounds;
for (let lon = Math.ceil(BW * 2) / 2; lon <= BE; lon += 0.5) grat += `M${f1(X(lon))} ${f1(Y(BN))}V${f1(Y(BS))}`;
for (let lat = Math.ceil(BS * 2) / 2; lat <= BN; lat += 0.5) grat += `M${f1(X(BW))} ${f1(Y(lat))}H${f1(X(BE))}`;

const countries = layer('countries.geojson');
const places = layer('places.geojson', (f) => f.properties.rank <= 2);
const svg = [
  `<svg class="static-plate" viewBox="0 0 ${f1(W)} ${f1(H)}" preserveAspectRatio="xMidYMid meet" role="img" aria-labelledby="plate-title" focusable="false">`,
  `<title id="plate-title">Static map of Belgium: ${shops.length} demo print shops — ${groups.map((g) => (g.items.length > 1 ? `${g.items.length} in ${g.items[0].city}` : `1 in ${g.items[0].city}`)).join(', ')}. Natural Earth (public domain), demo data.</title>`,
  `<rect class="pl-sea" x="${f1(X(BW))}" y="${f1(Y(BN))}" width="${f1(X(BE) - X(BW))}" height="${f1(Y(BS) - Y(BN))}"/>`,
  `<path class="pl-contour" d="${contourD}"/>`,
  `<path class="pl-land" d="${countries.filter((f) => f.properties.iso !== 'BEL').map((f) => polyD(f.geometry, 1.5, 0.7)).join('')}"/>`,
  `<path class="pl-land-be" d="${countries.filter((f) => f.properties.iso === 'BEL').map((f) => polyD(f.geometry)).join('')}"/>`,
  `<path class="pl-urban" d="${layer('urban.geojson').map((f) => polyD(f.geometry, 8, 1.1)).join('')}"/>`,
  `<path class="pl-grat" d="${grat}"/>`,
  `<path class="pl-road" d="${layer('roads.geojson', (f) => f.properties.major).map((f) => lineD(f.geometry, 0.7)).join('')}"/>`,
  `<path class="pl-river" d="${layer('rivers.geojson', (f) => f.properties.rank <= 9).map((f) => lineD(f.geometry, 0.6)).join('')}"/>`,
  `<path class="pl-border" d="${layer('borders.geojson').map((f) => lineD(f.geometry, 0.6)).join('')}"/>`,
  `<path class="pl-be" d="${countries.filter((f) => f.properties.iso === 'BEL').map((f) => polyD(f.geometry)).join('')}"/>`,
  ...cfg.labels.map((l) => `<text class="${l.kind === 'water' ? 'pl-water' : 'pl-country'}${l.small ? ' is-small' : ''}" x="${f1(X(l.at[0]))}" y="${f1(Y(l.at[1]))}" text-anchor="middle">${esc(l.text)}</text>`),
  ...places.map((f) => {
    const [x, y] = [X(f.geometry.coordinates[0]), Y(f.geometry.coordinates[1])];
    const { side, gap = 5, rank: placeRank } = f.properties;
    const [tx, ty, anchor] = side === 'below' ? [x, y + 2.5 + gap + 12, 'middle'] : side === 'left' ? [x - 6, y + 4.5, 'end'] : [x + 6, y + 4.5, 'start'];
    // Skip labels that would hang off the plate frame (≈ 7.6 units per character at 13.5–14 units).
    const w = f.properties.name.length * 7.6, x0 = anchor === 'end' ? tx - w : anchor === 'middle' ? tx - w / 2 : tx;
    if (x0 < -40 || x0 + w > W + 40 || ty - 10 < -80 || ty > H + 60) return '';
    return `<circle class="pl-dot" cx="${f1(x)}" cy="${f1(y)}" r="2.2"/><text class="pl-place${placeRank === 1 ? ' is-major' : ''}" x="${f1(tx)}" y="${f1(ty)}" text-anchor="${anchor}">${esc(f.properties.name)}</text>`;
  }),
  ...groups.map((g) => {
    const [x, y] = g.p;
    const n = g.items.length;
    if (n > 1) return `<g class="pl-cl"><circle cx="${f1(x)}" cy="${f1(y)}" r="${n < 4 ? 16 : n < 10 ? 20 : 24}"/><text x="${f1(x)}" y="${f1(y + 5)}" text-anchor="middle">${n}</text></g>`;
    const s = g.items[0];   // S1: 30×22 label, 4px radius, 6px notch whose tip is the point
    return `<g class="pl-mk"><path d="M${f1(x - 11)} ${f1(y - 28)}h22a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4h-6l-5 6-5-6h-6a4 4 0 0 1-4-4v-14a4 4 0 0 1 4-4z"/><text x="${f1(x)}" y="${f1(y - 12.2)}" text-anchor="middle">${s.n}</text></g>`;
  }),
  '</svg>',
].join('');
writeFileSync(path.join(here, 'plate-belgium.svg'), svg + '\n');

// Server-rendered list in the same order and numbering as the plate (the no-JS / map-failure path; atlas-map.js
// renders the same card template once it runs).
const listHtml = shops.map((s) => cardHtml(s, s.n)).join('');

// /explore opens on Ghent: its static fallback is the OSM street plate (osm-ghent/build-osm.mjs) and the Ghent list in
// D-028 order from the Ghent reference point, with the distances the live list shows.
const ghent = cfg.cities.ghent;
const ghentList = rank(allShops.filter((s) => s.city === ghent.label), ghent.center, cfg.cities).map((s, i) => cardHtml(s, String(i + 1).padStart(2, '0'), { showKm: true })).join('');
const ghentPlate = readFileSync(path.join(here, 'plate-ghent.svg'), 'utf8').trim().replace(' xmlns="http://www.w3.org/2000/svg"', '').replace('class="city-plate"', 'class="static-plate city-plate" preserveAspectRatio="xMidYMid slice"');

// Splice into the landing and explore pages between the markers (single source for the static plates and lists).
console.log(`plate ${f1(W)}×${f1(H)} units, ${Math.round(svg.length / 1024)} KB, ${groups.length} marker groups`);
for (const [name, plateSvg, list] of [['index.html', svg, listHtml], ['explore.html', ghentPlate, ghentList]]) {
  const page = path.join(here, '..', name);
  try {
    const html = readFileSync(page, 'utf8');
    const out = html.replace(/<!-- plate:start -->[\s\S]*?<!-- plate:end -->/, () => `<!-- plate:start -->${plateSvg}<!-- plate:end -->`)
      .replace(/<!-- list:start -->[\s\S]*?<!-- list:end -->/, () => `<!-- list:start -->${list}<!-- list:end -->`);
    if (out !== html) writeFileSync(page, out);
    console.log(`${name}: spliced ${out !== html}`);
  } catch { console.log(`${name} not found; skipped`); }
}
console.log('order:', shops.map((s) => `${s.n}=${s.id}`).join(' '));
