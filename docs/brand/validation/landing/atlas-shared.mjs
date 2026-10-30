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
// Equirectangular distance in degrees: enough to order shops within a city or a country.
export const dist = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180)), a[1] - b[1]);
// Centre of the framed view in Web Mercator (what the map shows in the middle of the padded box).
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
export const viewCenter = (v) => [(v.w + v.e) / 2, (2 * Math.atan(Math.exp((mercY(v.s) + mercY(v.n)) / 2)) - Math.PI / 2) * (180 / Math.PI)];
// FR-011 without text: distance to the anchor (place centroid or map centre), then name, then id. Nothing else.
export const rank = (shops, anchor) => shops.slice().sort((a, b) => dist(a.c, anchor) - dist(b.c, anchor) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

export const isApprox = (s) => s.precision === 'city';
export const whereLine = (s) => `${s.city} · ${s.postal}${isApprox(s) ? '' : ' · demo position'}`;

export function capHtml(c) {
  const p = prov(c[2]), e = evid(c[3]);
  return `<li class="cap-line"><b>${esc(c[1])}</b><span class="prov ${p[0]}">${p[1]}</span><span class="${e[0]}">${esc(e[1])} · <span class="nowrap">${esc(fmtDate(c[4]))}</span></span></li>`;
}

// One result card (COMPONENT-STATES §3). `first`: capability ids to list first (the active process filters).
export function cardHtml(s, num, { selected = false, first = [] } = {}) {
  const caps = s.caps.slice().sort((a, b) => (first.includes(b[0]) ? 1 : 0) - (first.includes(a[0]) ? 1 : 0)).slice(0, 2);
  const id = esc(s.id);
  return `<li><article class="shop-card" data-shop="${id}" aria-labelledby="c-${id}"${selected ? ' aria-current="true"' : ''}>`
    + `<span class="marker${isApprox(s) ? ' marker--approx' : ''}${selected ? ' is-selected' : ''}" aria-hidden="true">${esc(num)}</span><div>`
    + `<div class="shop-card__head"><h3 class="shop-card__title" id="c-${id}"><a href="?select=${encodeURIComponent(s.id)}#atlas">${esc(s.name)}</a></h3></div>`
    + `<p class="shop-card__where">${esc(whereLine(s))}</p>`
    + (isApprox(s) ? `<p class="shop-card__precision">${PRECISION_NOTE}</p>` : '')
    + `<ul class="shop-card__caps">${caps.map(capHtml).join('')}</ul></div></article></li>`;
}
