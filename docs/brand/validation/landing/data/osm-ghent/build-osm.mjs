// Ghent basemap extract (OpenStreetMap, ODbL 1.0) → small, simplified GeoJSON layers for the live map, plus the static
// street-level city plate ../plate-ghent.svg (geography only, map tokens, OSM credit inside).
// Input is the osmtogeojson output of ONE Overpass query (see README.md); downloads stay outside the repo.
// Run: node docs/brand/validation/landing/data/osm-ghent/build-osm.mjs <path/to/ghent.geojson>
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2];
if (!src) { console.error('usage: build-osm.mjs <osmtogeojson output>'); process.exit(2); }
const CLIP = { w: 3.620, s: 50.995, e: 3.830, n: 51.120 };   // kept area for the live map = the query bbox
const CORE = { w: 3.640, s: 51.003, e: 3.810, n: 51.110 };   // minor streets only inside the city core (keeps it small)
const FRAME = { w: 3.630, s: 51.003, e: 3.810, n: 51.112 };  // plate-ghent.svg frame (fixed: profile and social builders place points on it)
const LAT0 = 51.06, MX = 111320 * Math.cos((LAT0 * Math.PI) / 180), MY = 110540;   // metres per degree near Ghent

/* ---------- geometry helpers (degrees in, degrees out) ---------- */
const inBox = (b) => ([x, y]) => x >= b.w && x <= b.e && y >= b.s && y <= b.n;
function dp(pts, tolM) {   // Douglas–Peucker in local metres
  if (pts.length < 3) return pts;
  const P = pts.map(([x, y]) => [x * MX, y * MY]), keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = P[a], [bx, by] = P[b], len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let best = -1, idx = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((by - ay) * P[i][0] - (bx - ax) * P[i][1] + bx * ay - by * ax) / len; if (d > best) { best = d; idx = i; } }
    if (best > tolM) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// Closed rings start and end on the same point, so split at the vertex farthest from the start and simplify both halves.
function dpRing(ring, tolM) {
  const [x0, y0] = ring[0];
  let k = 0, best = -1;
  ring.forEach(([x, y], i) => { const d = ((x - x0) * MX) ** 2 + ((y - y0) * MY) ** 2; if (d > best) { best = d; k = i; } });
  return [...dp(ring.slice(0, k + 1), tolM).slice(0, -1), ...dp(ring.slice(k), tolM)];
}
// Cohen–Sutherland: split a line into the parts inside the box.
function clipLine(line, b) {
  const code = ([x, y]) => (x < b.w ? 1 : x > b.e ? 2 : 0) | (y < b.s ? 4 : y > b.n ? 8 : 0);
  const parts = []; let cur = [];
  for (let i = 0; i < line.length - 1; i++) {
    let [p, q] = [line[i], line[i + 1]], [c1, c2] = [code(p), code(q)], ok = false;
    for (;;) {
      if (!(c1 | c2)) { ok = true; break; }
      if (c1 & c2) break;
      const c = c1 || c2; let x, y;
      if (c & 8) { x = p[0] + (q[0] - p[0]) * (b.n - p[1]) / (q[1] - p[1]); y = b.n; }
      else if (c & 4) { x = p[0] + (q[0] - p[0]) * (b.s - p[1]) / (q[1] - p[1]); y = b.s; }
      else if (c & 2) { y = p[1] + (q[1] - p[1]) * (b.e - p[0]) / (q[0] - p[0]); x = b.e; }
      else { y = p[1] + (q[1] - p[1]) * (b.w - p[0]) / (q[0] - p[0]); x = b.w; }
      if (c === c1) { p = [x, y]; c1 = code(p); } else { q = [x, y]; c2 = code(q); }
    }
    if (!ok) { if (cur.length > 1) parts.push(cur); cur = []; continue; }
    if (!cur.length || cur[cur.length - 1][0] !== p[0] || cur[cur.length - 1][1] !== p[1]) { if (cur.length > 1) parts.push(cur); cur = [p]; }
    cur.push(q);
  }
  if (cur.length > 1) parts.push(cur);
  return parts;
}
// Sutherland–Hodgman ring clip against the box.
function clipRing(ring, b) {
  const edges = [[(p) => p[0] >= b.w, (p, q) => [b.w, p[1] + (q[1] - p[1]) * (b.w - p[0]) / (q[0] - p[0])]], [(p) => p[0] <= b.e, (p, q) => [b.e, p[1] + (q[1] - p[1]) * (b.e - p[0]) / (q[0] - p[0])]],
    [(p) => p[1] >= b.s, (p, q) => [p[0] + (q[0] - p[0]) * (b.s - p[1]) / (q[1] - p[1]), b.s]], [(p) => p[1] <= b.n, (p, q) => [p[0] + (q[0] - p[0]) * (b.n - p[1]) / (q[1] - p[1]), b.n]]];
  let out = ring.slice(0, -1);
  for (const [inside, cut] of edges) {
    const pts = out; out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (inside(q)) { if (!inside(p)) out.push(cut(p, q)); out.push(q); } else if (inside(p)) out.push(cut(p, q));
    }
    if (!out.length) return null;
  }
  return out.length > 2 ? [...out, out[0]] : null;
}
const areaM2 = (ring) => { let s = 0; for (let i = 0; i < ring.length - 1; i++) s += ring[i][0] * MX * ring[i + 1][1] * MY - ring[i + 1][0] * MX * ring[i][1] * MY; return Math.abs(s / 2); };
const r5 = (p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];
const lines = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);

/* ---------- classify + clip + simplify ---------- */
const MAJOR = /^(motorway|trunk|primary)(_link)?$/, MID = /^(secondary|tertiary)(_link)?$/, MINOR = /^(residential|unclassified|living_street|pedestrian)$/;
const GREEN = (p) => (p.leisure === 'park' || p.leisure === 'nature_reserve' || p.landuse === 'recreation_ground' || p.landuse === 'village_green' ? 'park'
  : p.landuse === 'forest' || p.natural === 'wood' ? 'wood' : p.landuse === 'cemetery' ? 'cemetery' : p.landuse === 'grass' || p.landuse === 'meadow' || p.leisure === 'garden' ? 'grass' : null);
const out = { roads: [], waterways: [], water: [], green: [], rail: [], places: [] };
const lenM = (l) => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot((l[i][0] - l[i - 1][0]) * MX, (l[i][1] - l[i - 1][1]) * MY); return s; };
const addLines = (bucket, g, tol, props, box = CLIP, minLen = 0) => {
  for (const l of lines(g)) for (const part of clipLine(l.map((p) => [+p[0], +p[1]]), box)) {
    if (minLen && lenM(part) < minLen) continue;
    const s = dp(part, tol).map(r5);
    if (s.length > 1) bucket.push({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: s } });
  }
};
const addPolys = (bucket, g, tol, minArea, props) => {
  for (const poly of polys(g)) {
    const rings = [];
    for (const [i, ring] of poly.entries()) {
      const c = clipRing(ring.map((p) => [+p[0], +p[1]]), CLIP);
      if (!c) { if (i === 0) break; continue; }
      if (i === 0 && areaM2(c) < minArea) break;
      const s = dpRing(c, tol);
      if (s.length > 3) rings.push(s.map(r5)); else if (i === 0) break;
    }
    if (rings.length) bucket.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: rings } });
  }
};
const fc = JSON.parse(readFileSync(src, 'utf8'));
for (const f of fc.features) {
  const p = f.properties || {}, g = f.geometry;
  if (!g) continue;
  if (p.highway && /LineString/.test(g.type)) {
    if (MAJOR.test(p.highway)) addLines(out.roads, g, 3, { c: 'major' });
    else if (MID.test(p.highway)) addLines(out.roads, g, 3, { c: 'mid' });
    else if (MINOR.test(p.highway)) addLines(out.roads, g, 6, { c: 'minor' }, CORE, 25);
  } else if ((p.waterway === 'river' || p.waterway === 'canal') && /LineString/.test(g.type)) addLines(out.waterways, g, 3, { k: p.waterway });
  else if (p.natural === 'water' && /Polygon/.test(g.type)) addPolys(out.water, g, 3, 800, {});
  else if (p.railway === 'rail' && /LineString/.test(g.type)) addLines(out.rail, g, 4, {});
  else if (p.place && g.type === 'Point' && p.name && inBox(CLIP)(g.coordinates.map(Number))) out.places.push({ type: 'Feature', properties: { name: p.name, place: p.place }, geometry: { type: 'Point', coordinates: r5(g.coordinates.map(Number)) } });
  else if (GREEN(p) && /Polygon/.test(g.type)) addPolys(out.green, g, 6, GREEN(p) === 'grass' ? 20000 : 8000, { k: GREEN(p) });
}
// One Multi* feature per class: the per-feature JSON overhead was most of the file size.
const merge = (feats, key) => {
  const groups = new Map();
  for (const f of feats) { const k = key ? f.properties[key] : ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  return [...groups].map(([k, fs]) => fs[0].geometry.type === 'Point' ? fs : [{ type: 'Feature', properties: key ? { [key]: k } : {},
    geometry: fs[0].geometry.type === 'Polygon' ? { type: 'MultiPolygon', coordinates: fs.map((f) => f.geometry.coordinates) } : { type: 'MultiLineString', coordinates: fs.map((f) => f.geometry.coordinates) } }]).flat();
};
const KEYS = { roads: 'c', waterways: 'k', green: 'k', water: null, rail: null, places: null };
const sizes = {};
for (const [name, feats] of Object.entries(out)) {
  const file = path.join(here, `osm-${name}.geojson`);
  writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', attribution: '© OpenStreetMap contributors, ODbL 1.0', features: merge(feats, KEYS[name]) }));
  sizes[name] = `${feats.length} features, ${Math.round(statSync(file).size / 1024)} KB`;
}
console.log(sizes);

/* ---------- static street-level plate (geography only) ---------- */
const W = 720, mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const H = Math.round(W * (mercY(FRAME.n) - mercY(FRAME.s)) / ((FRAME.e - FRAME.w) * Math.PI / 180) * 10) / 10;
const X = (lon) => ((lon - FRAME.w) / (FRAME.e - FRAME.w)) * W, Y = (lat) => ((mercY(FRAME.n) - mercY(lat)) / (mercY(FRAME.n) - mercY(FRAME.s))) * H;
const f1 = (n) => Math.round(n * 10) / 10;
function dpXY(pts, tol) {   // plate-scale simplification in viewBox units
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let best = -1, idx = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((by - ay) * pts[i][0] - (bx - ax) * pts[i][1] + bx * ay - by * ax) / len; if (d > best) { best = d; idx = i; } }
    if (best > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
// The plate only draws what lies inside its frame.
const inFrameLines = (feats) => feats.flatMap((f) => clipLine(f.geometry.coordinates, FRAME).map((c) => ({ geometry: { coordinates: c } })));
const inFramePolys = (feats) => feats.map((f) => ({ geometry: { coordinates: f.geometry.coordinates.map((r) => clipRing(r, FRAME)).filter(Boolean) } })).filter((f) => f.geometry.coordinates.length);
const lineD = (feats, tol, minLen = 0, fmt = f1) => inFrameLines(feats).map((f) => {
  const q = dpXY(f.geometry.coordinates.map(([x, y]) => [X(x), Y(y)]), tol);
  let len = 0; for (let i = 1; i < q.length; i++) len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]);
  return q.length > 1 && len >= minLen ? 'M' + q.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L') : '';
}).join('');
const i1 = (n) => Math.round(n);   // 1 unit ≈ 17 m: enough for hairline streets and park outlines
const dpRingXY = (q, tol) => { let k = 0, best = -1; q.forEach(([x, y], i) => { const d = (x - q[0][0]) ** 2 + (y - q[0][1]) ** 2; if (d > best) { best = d; k = i; } }); return [...dpXY(q.slice(0, k + 1), tol).slice(0, -1), ...dpXY(q.slice(k), tol)]; };
const polyD = (feats, tol, fmt = f1) => inFramePolys(feats).map((f) => f.geometry.coordinates.map((ring) => {
  const q = dpRingXY(ring.map(([x, y]) => [X(x), Y(y)]), tol);
  return q.length > 3 ? 'M' + q.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L') + 'Z' : '';
}).join('')).join('');
// Neighbourhood labels, greedy collision-free (≈ 0.62 em per uppercase mono character).
const placed = [], labels = [];
for (const f of [...out.places].sort((a, b) => (a.properties.place === 'suburb' ? -1 : 0) - (b.properties.place === 'suburb' ? -1 : 0))) {
  const t = f.properties.name.toUpperCase(), x = X(f.geometry.coordinates[0]), y = Y(f.geometry.coordinates[1]);
  const w = t.length * 13.5 * 0.62 + (t.length - 1) * 13.5 * 0.12, box = [x - w / 2 - 4, y - 12, x + w / 2 + 4, y + 6];
  if (box[0] < 4 || box[2] > W - 4 || box[1] < 4 || box[3] > H - 22) continue;
  if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
  placed.push(box);
  labels.push(`<text class="pg-label" x="${f1(x)}" y="${f1(y)}" text-anchor="middle">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`);
}
const svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" class="city-plate" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="pg-title" data-frame="${FRAME.w},${FRAME.s},${FRAME.e},${FRAME.n}" data-projection="web-mercator">`,
  '<title id="pg-title">Street-level plate of Ghent (OpenStreetMap data, © OpenStreetMap contributors, ODbL 1.0). Geography only, no shop data.</title>',
  '<style>.pg-land{fill:var(--map-land,#F1ECE2)}.pg-green{fill:var(--map-park,#DCE6DD)}.pg-water{fill:var(--map-water,#CFDCEB)}'
    + '.pg-waterway{fill:none;stroke:var(--map-water,#CFDCEB);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}'
    + '.pg-rail{fill:none;stroke:var(--map-rail,#9AA1A5);stroke-width:.9;stroke-dasharray:3 2.4}'
    + '.pg-minor{fill:none;stroke:color-mix(in srgb,var(--ink,#192126) 16%,var(--map-land,#F1ECE2));stroke-width:.55;stroke-linecap:round;stroke-linejoin:round}'
    + '.pg-mid{fill:none;stroke:color-mix(in srgb,var(--ink,#192126) 32%,var(--map-land,#F1ECE2));stroke-width:1.1;stroke-linecap:round;stroke-linejoin:round}'
    + '.pg-major-case{fill:none;stroke:color-mix(in srgb,var(--ink,#192126) 48%,var(--map-land,#F1ECE2));stroke-width:2.8;stroke-linecap:round;stroke-linejoin:round}'
    + '.pg-major{fill:none;stroke:var(--map-arterial,#E9E1D1);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}'
    + ".pg-label{font:500 13.5px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.12em;fill:var(--map-label,#59636A);paint-order:stroke;stroke:var(--map-land,#F1ECE2);stroke-width:3.5px;stroke-linejoin:round}"
    + ".pg-credit{font:400 12px 'IBM Plex Sans',system-ui,sans-serif;fill:var(--map-label,#59636A)}</style>",
  `<rect class="pg-land" width="${W}" height="${H}"/>`,
  `<path class="pg-green" d="${polyD(out.green, 0.8, i1)}"/>`,
  `<path class="pg-water" d="${polyD(out.water, 0.5, i1)}"/>`,
  `<path class="pg-waterway" d="${lineD(out.waterways, 0.5, 0, i1)}"/>`,
  `<path class="pg-minor" d="${lineD(out.roads.filter((f) => f.properties.c === 'minor'), 0.8, 4, i1)}"/>`,
  `<path class="pg-rail" d="${lineD(out.rail, 0.5, 0, i1)}"/>`,
  `<path class="pg-mid" d="${lineD(out.roads.filter((f) => f.properties.c === 'mid'), 0.5, 0, i1)}"/>`,
  `<defs><path id="pg-maj" d="${lineD(out.roads.filter((f) => f.properties.c === 'major'), 0.5, 0, i1)}"/></defs>`,
  '<use href="#pg-maj" class="pg-major-case"/><use href="#pg-maj" class="pg-major"/>',
  `<g class="pg-labels">${labels.join('')}</g>`,
  `<text class="pg-credit" x="${W - 6}" y="${f1(H - 6)}" text-anchor="end">© OpenStreetMap contributors</text>`,
  '</svg>',
].join('');
const plate = path.join(here, '..', 'plate-ghent.svg');
writeFileSync(plate, svg + '\n');
console.log(`plate-ghent.svg: ${W}×${H} units, ${labels.length} labels, ${Math.round(statSync(plate).size / 1024)} KB`);
