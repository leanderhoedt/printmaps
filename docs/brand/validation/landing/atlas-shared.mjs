/* Print Shop Atlas — helpers shared by the live map (atlas-map.js, browser) and the static build (data/build-plate.mjs,
   Node): provision/evidence labels (COPY §6), escaping, dates, distance, ranking (FR-011) and the result card. No DOM and
   no Node APIs here. Every data value that reaches HTML goes through esc(). */

export const PROV = { in: ['prov--in', 'In-house'], out: ['prov--out', 'Outsourced'], unknown: ['prov--unknown', 'Not confirmed'] };
export const EVID = { editor: ['evidence evidence--editor', 'Editor checked'], owner: ['evidence', 'Owner reported'], imported: ['evidence', 'Imported from demo fixture'] };
export const PRECISION_NOTE = 'Shown at city level. The exact address isn’t public.';   // COPY §7, FR-014

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
// Own keys only: `?city=constructor` must never reach Object.prototype.
export const own = (o, k) => o != null && typeof k === 'string' && Object.hasOwn(o, k);
// Unknown keys degrade to the most cautious label instead of throwing.
export const prov = (k) => (own(PROV, k) ? PROV[k] : PROV.unknown);
export const evid = (k) => (own(EVID, k) ? EVID[k] : ['evidence', 'Source not recorded']);
export const fmtDate = (iso) => {
  const m = ISO_DATE.exec(iso || '');
  return m && +m[2] >= 1 && +m[2] <= 12 ? `${m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : 'date not recorded';
};
// Great-circle distance in km.
export const km = (a, b) => {
  const r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(h));
};
// D-028 / ADR-0005: mean distance from the anchor to a point uniform over the municipality disc, R·f(d/R).
// f(u) tabulated at u = 0, 0.1 … 3 by docs/review/tools/expected-distance.py (f(0) = 2/3, f(1) = 32/(9π)); u > 3 → u + 1/(8u).
const F = [0.66667, 0.67166, 0.68662, 0.71141, 0.74586, 0.78967, 0.84248, 0.90381, 0.97305, 1.04939, 1.13177, 1.21841, 1.30770, 1.39885, 1.49140, 1.58503,
  1.67950, 1.77467, 1.87039, 1.96659, 2.06318, 2.16011, 2.25733, 2.35479, 2.45247, 2.55034, 2.64838, 2.74657, 2.84489, 2.94332, 3.04186];
export const f = (u) => { if (u > 3) return u + 1 / (8 * u); const i = Math.min(29, Math.floor(u * 10)), t = u * 10 - i; return F[i] + (F[i + 1] - F[i]) * t; };
// Ranking distance (km): exact listings use their published point; city-level ones use their place's reference point and land area.
export const rankingKm = (s, anchor, cities) => {
  const d = km(anchor, s.c);
  if (s.precision !== 'city') return d;
  const place = Object.values(cities || {}).find((c) => c.label === s.city);
  if (!place || !(place.area_km2 > 0)) return d;
  const R = Math.sqrt(place.area_km2 / Math.PI);
  return R * f(d / R);
};
// Centre of the framed view in Web Mercator (what the map shows in the middle of the padded box).
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
export const viewCenter = (v) => [(v.w + v.e) / 2, (2 * Math.atan(Math.exp((mercY(v.s) + mercY(v.n)) / 2)) - Math.PI / 2) * (180 / Math.PI)];
// FR-011 without text: ranking distance to the anchor (place reference point or map centre), then name, then id. Nothing else.
// Returns copies with `km` set, so the shown distance is the ranking distance (ADR-0005 §4).
export const rank = (shops, anchor, cities) => shops.map((s) => ({ ...s, km: rankingKm(s, anchor, cities) }))
  .sort((a, b) => a.km - b.km || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
export const distLabel = (s) => (s.precision === 'city' ? `≈ ${s.km.toFixed(1)} km · approximate (city-level location)` : `${s.km.toFixed(1)} km`);

export const isApprox = (s) => s.precision === 'city';
export const whereLine = (s) => `${s.city} · ${s.postal}${isApprox(s) ? '' : ' · demo position'}`;

export function capHtml(c) {
  const p = prov(c[2]), e = evid(c[3]);
  return `<li class="cap-line"><b>${esc(c[1])}</b><span class="prov ${p[0]}">${p[1]}</span><span class="${e[0]}">${esc(e[1])} · <span class="nowrap">${esc(fmtDate(c[4]))}</span></span></li>`;
}

// One result card (COMPONENT-STATES §3). `first`: capability ids to list first (the active process filters);
// `showKm`: print the ranking distance (only when the anchor is a named place).
export function cardHtml(s, num, { selected = false, first = [], showKm = false } = {}) {
  const caps = s.caps.slice().sort((a, b) => (first.includes(b[0]) ? 1 : 0) - (first.includes(a[0]) ? 1 : 0)).slice(0, 2);
  const id = esc(s.id);
  return `<li><article class="shop-card" data-shop="${id}" aria-labelledby="c-${id}"${selected ? ' aria-current="true"' : ''}>`
    + `<span class="marker${isApprox(s) ? ' marker--approx' : ''}${selected ? ' is-selected' : ''}" aria-hidden="true">${esc(num)}</span><div>`
    + `<div class="shop-card__head"><h3 class="shop-card__title" id="c-${id}"><a href="?select=${encodeURIComponent(s.id)}#atlas">${esc(s.name)}</a></h3></div>`
    + `<p class="shop-card__where">${esc(whereLine(s))}</p>`
    + (isApprox(s) ? `<p class="shop-card__precision">${PRECISION_NOTE}</p>` : '')
    + (showKm && Number.isFinite(s.km) ? `<p class="shop-card__dist">${esc(distLabel(s))}</p>` : '')
    + `<ul class="shop-card__caps">${caps.map(capHtml).join('')}</ul></div></article></li>`;
}
