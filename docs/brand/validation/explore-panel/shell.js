/* Shared by the Explore panel (ticket 10) and globe (ticket 09) validation designs: page chrome, theme and shell, map
   tokens, and MapLibre GL JS 6.15 from the repository's own node_modules (no CDN, no tile server, no glyph server).
   Serve the repository root over http (see README) so the module, its worker and the fonts load. */
export { Map, Marker } from '../../../../node_modules/maplibre-gl/dist/maplibre-gl.mjs';

export const params = new URLSearchParams(location.search);
export const $ = (s, el = document) => el.querySelector(s);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const icon = (id, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="../../system/icons.svg#${id}"/></svg>`;

// ?theme=dark|light overrides the system preference (atlas.css honours [data-theme]); the capture script uses the
// browser's colour scheme instead.
const theme = params.get('theme');
if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;
export const shell = () => getComputedStyle(document.documentElement).getPropertyValue('--shell').trim() || 'desktop';
document.documentElement.dataset.shell = shell();

/* Mark 1 "Sheet Point", pixel-hinted 32px (docs/brand/logo/psa-mark-32.svg): sheet and ticks follow the theme, the point
   is #C2381F in every theme (LOGO-SPEC §1). */
export const MARK = '<svg class="brand__mark" viewBox="0 0 32 32" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M1 8h5v2H1zM8 1h2v5H8zM26 8h5v2h-5zM22 1h2v5h-2zM1 22h5v2H1zM8 26h2v5H8zM26 22h5v2h-5zM22 26h2v5h-2zM8 8h16v16H8z"/><path fill="var(--logo-point)" d="M17 12h3v1h-3zM16 13h5v3h-5zM17 16h3v1h-3z"/></svg>';

/** Review bar + header + the stage skeleton. Returns the stage's parts. */
export function chrome({ bar, query = 'Ghent', filters = 0, pills = [] }) {
  const app = document.createElement('div');
  app.className = 'app';
  const badge = filters ? ` <span class="count-badge">${filters}</span>` : '';
  app.innerHTML = `
  <p class="review-bar">${esc(bar)}</p>
  <header class="hdr">
    <a class="brand" href="#">${MARK}<span class="brand__word">Print Shop Atlas</span></a>
    <nav aria-label="Main"><ul><li><a href="#" aria-current="page">Explore</a></li><li><a href="#">About</a></li><li><a href="#">Add a shop</a></li></ul></nav>
    <a class="btn btn--secondary btn--sm hdr__cta" href="#">For shop owners</a>
    <button class="btn btn--secondary btn--sm hdr__menu" type="button">${icon('ui-menu', 'icon--20')}Menu</button>
  </header>
  <main class="stage">
    <div class="tools">
      <form class="search-box" role="search" onsubmit="return false"><label for="q">Search</label><input id="q" value="${esc(query)}" autocomplete="off"></form>
      <button class="btn btn--primary search-go" type="button" aria-label="Search">${icon('ui-search')}</button>
      <button class="btn btn--secondary filters-btn" type="button">${icon('ui-filter', 'icon--20')}Filters${badge}</button>
      <ul class="pills">${pills.map((p) => `<li class="pill">${esc(p)}<button type="button" aria-label="Remove ${esc(p)} filter">${icon('ui-close')}</button></li>`).join('')}</ul>
    </div>
    <aside class="side" aria-label="Results"><button class="sheet-handle" type="button" aria-label="Resize results"></button><div class="side__scroll"></div></aside>
    <div class="map-wrap">
      <div class="atlas-map" id="map" role="region" aria-label="Map of these results"></div>
      <div class="mk-layer" id="mk"></div>
      <div class="ovl ovl--tl">
        <button class="btn btn--secondary btn--icon map-filters" type="button" aria-label="Filters${filters ? ` (${filters})` : ''}">${icon('ui-filter', 'icon--20')}${badge}</button>
        <div class="segmented" role="group" aria-label="Show results as"><button type="button" aria-pressed="false" data-v="map">Map</button><button type="button" aria-pressed="false" data-v="list">List</button></div>
      </div>
      <div class="ovl ovl--tr"><div class="map-ctrl"><button type="button" aria-label="Zoom in">${icon('ui-plus', 'icon--20')}</button><button type="button" aria-label="Zoom out">${icon('ui-minus', 'icon--20')}</button></div><div class="map-ctrl"><button type="button" aria-label="Use my location">${icon('ui-locate', 'icon--20')}</button></div></div>
      <div class="ovl ovl--bl"></div>
      <div class="ovl ovl--br"><p class="map-attr"></p></div>
    </div>
  </main>`;
  document.body.prepend(app);
  // The live app shows the Map | List switch on phones and in the landscape split only.
  const seg = $('.segmented', app);
  if (shell() === 'desktop') seg.hidden = true;
  return { app, side: $('.side__scroll', app), sideEl: $('.side', app), mapEl: $('#map', app), mk: $('#mk', app), seg, bl: $('.ovl--bl', app), attr: $('.map-attr', app), tl: $('.ovl--tl', app) };
}

/** The map tokens as the page resolves them (DESIGN-TOKENS "Map tokens"), so dark mode follows. */
export function tokens() {
  const cs = getComputedStyle(document.documentElement), g = (n) => cs.getPropertyValue(n).trim();
  return { land: g('--map-land'), water: g('--map-water'), park: g('--map-park'), street: g('--map-street'), arterial: g('--map-arterial'), rail: g('--map-rail'), boundary: g('--map-boundary'), label: g('--map-label'), ink: g('--ink'), line: g('--line'), paper: g('--paper') };
}
/** Mix two #rrggbb colours (MapLibre takes no color-mix()); t = share of b. */
export function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export const idle = (map) => new Promise((res) => { map.once('idle', res); map.triggerRepaint(); });
export const ready = () => document.fonts.ready;

/* ---------- area heading (§11) ---------- */
export function area({ src, srcIcon, name, rows }) {
  return `<section class="area" aria-labelledby="area-h"><p class="area__src">${srcIcon ? icon(srcIcon) : ''}${esc(src)}</p>
    <h2 class="area__name" id="area-h">${esc(name)}</h2>
    <ul class="ledger" role="status">${rows.map(([n, text, tag, cls = '']) => `<li class="${cls}"><b>${n}</b><span>${text}</span>${tag}</li>`).join('')}</ul></section>`;
}
export const TAG = {
  total: '<span class="tag">Total</span>',
  view: `<span class="tag tag--view">${icon('ui-map')}In view</span>`,
  filter: `<span class="tag tag--filter">${icon('ui-filter')}Filtered</span>`,
};
