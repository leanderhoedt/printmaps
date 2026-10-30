/* Print Shop Atlas — live map for the landing + phone /explore validation designs.
   Progressive enhancement (CONSISTENCY-AUDIT K-04): the server-rendered static plate, list, search form and city links
   work without JS. On idle or first interaction this loads MapLibre GL JS 4.7.1 (pinned) and hydrates the live map.
   Contract with atlas.css: map container inside .atlas-map; AttributionControl({compact:false}); HTML markers are the
   .marker/.cluster buttons themselves, and MapLibre (not our CSS) writes their transform.
   Data: Natural Earth (public domain) + labelled demo fixtures. No tile server, no glyph server (labels are DOM). */
(function () {
  'use strict';
  var MAPLIBRE = { js: 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', css: 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css' };
  var root = document.querySelector('[data-atlas]');
  if (!root) return;
  var page = root.getAttribute('data-atlas');                 // 'landing' | 'explore'
  var params = new URLSearchParams(location.search);
  var phone = window.matchMedia('(max-width: 767px)');
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var norm = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var fmtDate = function (iso) { var p = iso.split('-'); return p[2] + ' ' + MONTHS[+p[1] - 1] + ' ' + p[0]; };
  var PROV = { in: ['prov--in', 'In-house'], out: ['prov--out', 'Outsourced'], unknown: ['prov--unknown', 'Not confirmed'] };
  var EVID = { editor: ['evidence evidence--editor', 'Editor checked'], owner: ['evidence', 'Owner reported'], imported: ['evidence', 'Imported from demo fixture'] };
  var SPRITE = root.getAttribute('data-sprite') || '../../system/icons.svg';

  var state = { cfg: null, shops: [], byId: {}, order: [], num: {}, selected: null, place: null,
    processes: new Set((params.get('process') || '').split(',').filter(Boolean)), live: false };
  var map = null, maplibregl = null, popup = null, markers = new Map(), suppressClose = false;
  var listEl = $('#results-list'), countEl = $('#results-count'), resultsEl = $('.lp-results'), statusEl = $('#map-status');
  // Phone sheet default is D-026 (pending): half height is the proposal (landing and /explore ?mode=map);
  // /explore ?mode=list renders the current list-first default.
  if (page === 'explore') root.setAttribute('data-mode', params.get('mode') === 'list' ? 'list' : 'map');
  if (resultsEl) setDetent(root.getAttribute('data-mode') === 'list' ? 'full' : 'half');

  /* ---------- data ---------- */
  var ready = Promise.all([fetch('data/view.json').then(function (r) { return r.json(); }), fetch('data/shops-demo.geojson').then(function (r) { return r.json(); })])
    .then(function (res) {
      state.cfg = res[0];
      state.shops = res[1].features.map(function (f) { var p = f.properties; p.c = f.geometry.coordinates; return p; });
      state.shops.forEach(function (s) { state.byId[s.id] = s; });
      enhanceIntro();
      setupSearch();
      setupChips();
      setupResults();
      var city = params.get('city') || (page === 'explore' ? 'ghent' : null);
      if (city && state.cfg.cities[city]) setPlace(city, { move: false });
      scheduleHydration();
    })
    .catch(function () { fail('data'); });

  /* ---------- helpers ---------- */
  function dist(a, b) { return Math.hypot((a[0] - b[0]) * Math.cos(((a[1] + b[1]) / 2) * Math.PI / 180), a[1] - b[1]); }
  function pads() {
    var cs = getComputedStyle($('.lp-map') || root);
    var px = function (n) { return parseFloat(cs.getPropertyValue(n)) || 16; };
    var p = { top: px('--pad-top'), right: px('--pad-right'), bottom: px('--pad-bottom'), left: px('--pad-left') };
    if (resultsEl && resultsEl.classList.contains('is-collapsed') && !phone.matches) p.left = 16;
    if (resultsEl && phone.matches && resultsEl.getAttribute('data-detent') === 'half') p.bottom = Math.round(resultsEl.parentNode.clientHeight * 0.56) + 16;   // landing.css: half = 56%
    return p;
  }
  function matches(s) { return !state.processes.size || s.caps.some(function (c) { return state.processes.has(c[0]); }); }
  function filtered() { return state.shops.filter(matches); }
  function setStatus(msg) { if (statusEl) statusEl.textContent = msg; }
  function mix(a, b, t) {
    var h = function (x) { x = x.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(x.substr(i, 2), 16); }); };
    var A = h(a), B = h(b);
    return '#' + A.map(function (v, i) { return Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0'); }).join('');
  }

  /* ---------- intro, chips, search ---------- */
  function enhanceIntro() {
    document.querySelectorAll('[data-contour]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (window.psaSignatures) el.innerHTML = window.psaSignatures.contour(el.getAttribute('data-contour'), { width: Math.round(r.width) || 600, height: Math.round(r.height) || 360 });
    });
  }
  function setupChips() {
    document.querySelectorAll('[data-process]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(state.processes.has(b.getAttribute('data-process'))));
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-process');
        if (state.processes.has(id)) state.processes.delete(id); else state.processes.add(id);
        b.setAttribute('aria-pressed', String(state.processes.has(id)));
        if (state.selected && !matches(state.byId[state.selected])) clearSelection();
        if (map && map.getSource('shops')) map.getSource('shops').setData(fc());
        syncUrl();
        refresh();
      });
    });
  }
  var input = $('#q'), field = $('#q-field'), sugg = $('#q-suggest'), form = input && input.form, active = -1, options = [];
  function setupSearch() {
    if (!input) return;
    var t;
    input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(suggest, 120); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!options.length) suggest(); move(e.key === 'ArrowDown' ? 1 : -1); }
      else if (e.key === 'Escape') closeSuggest();
      else if (e.key === 'Backspace' && !input.value && state.place) setPlace(null);
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); if (active >= 0) choose(options[active]); else resolveQuery(input.value); });
    sugg.addEventListener('mousedown', function (e) { var o = e.target.closest('[role="option"]'); if (o) { e.preventDefault(); choose(options[+o.getAttribute('data-i')]); } });
    document.addEventListener('click', function (e) { if (!form.contains(e.target)) closeSuggest(); });
  }
  function candidates(q) {
    var n = norm(q), out = [];
    if (!n) return out;
    Object.keys(state.cfg.cities).forEach(function (k) {
      var c = state.cfg.cities[k];
      if (c.aliases.some(function (a) { return norm(a).indexOf(n) === 0; })) out.push({ kind: 'place', key: k, label: c.label, meta: 'Place · ' + state.shops.filter(function (s) { return norm(s.city) === norm(c.label); }).length + ' demo' });
    });
    state.shops.forEach(function (s) { if (norm(s.name).indexOf(n) >= 0 || norm(s.postal) === n) out.push({ kind: 'shop', key: s.id, label: s.name, meta: 'Shop · ' + s.city }); });
    return out.slice(0, 7);
  }
  function suggest() {
    options = candidates(input.value);
    active = -1;
    if (!input.value.trim()) return closeSuggest();
    var html = options.map(function (o, i) {
      return '<div class="suggestion" role="option" id="q-opt-' + i + '" data-i="' + i + '" aria-selected="false"><svg class="icon" aria-hidden="true"><use href="' + SPRITE + (o.kind === 'place' ? '#geo-point' : '#ui-arrow-right') + '"/></svg><span>' + esc(o.label) + '</span><span class="suggestion__meta">' + esc(o.meta) + '</span></div>';
    }).join('');
    sugg.innerHTML = html || '<p class="suggestions__empty">No match. <a href="#add">Add a shop?</a></p>';
    sugg.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
  }
  function move(d) {
    if (!options.length) return;
    active = (active + d + options.length) % options.length;
    sugg.querySelectorAll('[role="option"]').forEach(function (o, i) { o.setAttribute('aria-selected', String(i === active)); });
    input.setAttribute('aria-activedescendant', 'q-opt-' + active);
  }
  function closeSuggest() { if (!sugg) return; sugg.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); options = []; active = -1; }
  function choose(o) { closeSuggest(); input.value = ''; if (o.kind === 'place') setPlace(o.key); else focusShop(o.key); }
  function resolveQuery(q) {
    var c = candidates(q);
    var exact = c.find(function (o) { return o.kind === 'place' && state.cfg.cities[o.key].aliases.some(function (a) { return norm(a) === norm(q); }); });
    if (exact || c.length) return choose(exact || c[0]);
    options = []; sugg.innerHTML = '<p class="suggestions__empty">No match. <a href="#add">Add a shop?</a></p>'; sugg.hidden = false;
  }
  function setPlace(key, opts) {
    state.place = key;
    var chip = $('.query-chip', field);
    if (chip) chip.remove();
    if (key) {
      var c = state.cfg.cities[key];
      chip = document.createElement('span');
      chip.className = 'query-chip';
      chip.innerHTML = '<span class="query-chip__kind">Place</span>' + esc(c.label) + '<button type="button" aria-label="Remove place ' + esc(c.label) + '"><svg class="icon" aria-hidden="true"><use href="' + SPRITE + '#ui-close"/></svg></button>';
      chip.querySelector('button').addEventListener('click', function () { setPlace(null); input.focus(); });
      field.insertBefore(chip, input);
    }
    input.placeholder = key ? 'Add a shop name' : 'Ghent, 9000 or a shop name';
    var cap = $('.plate-caption__title');   // S3: the plate caption names what is framed (city-level coordinates)
    if (cap) {
      var plates = { ghent: '02', antwerp: '03', brussels: '04', liege: '05' }, cc = key && state.cfg.cities[key];
      var ctr = cc ? (cc.center || [(cc.bounds[0][0] + cc.bounds[1][0]) / 2, (cc.bounds[0][1] + cc.bounds[1][1]) / 2]) : null;
      cap.textContent = cc ? 'Plate ' + plates[key] + ' — ' + cc.label.toUpperCase() + ' · ' + ctr[1].toFixed(2) + '° N ' + ctr[0].toFixed(2) + '° E' : 'Plate 01 — Belgium · 50.50° N 4.47° E';
    }
    syncUrl();
    if (!opts || opts.move !== false) frame();
  }
  // Cameras are computed with cameraForBounds (padding → offset centre) and applied without `padding`, so the
  // results panel / sheet never hides what we frame and the static plate (same padded box) lines up exactly.
  function camFor(b, maxZoom) { return map.cameraForBounds(b, { padding: pads(), maxZoom: maxZoom || 13.2 }); }
  function moveTo(cam, duration) { if (cam) map.easeTo({ center: cam.center, zoom: cam.zoom, duration: duration }); }
  function frame(animate) {
    if (!map) return;
    var c = state.place && state.cfg.cities[state.place], d = animate === false ? 0 : 700, v = state.cfg.view;
    if (c && c.bounds) moveTo(camFor(c.bounds, 12), d);   // city framing keeps some surroundings in view
    else if (c) moveTo(camFor([c.center, c.center], 11.6), d);
    else moveTo(camFor([[v.w, v.s], [v.e, v.n]]), d);
  }
  function syncUrl() {
    var q = new URLSearchParams(location.search);
    ['city', 'select', 'process'].forEach(function (k) { q.delete(k); });
    if (state.place) q.set('city', state.place);
    if (state.selected) q.set('select', state.selected);
    if (state.processes.size) q.set('process', Array.from(state.processes).join(','));
    var s = q.toString();
    history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
  }

  /* ---------- results (panel on desktop, sheet on phones) ---------- */
  function setupResults() {
    var toggle = $('.lp-results__toggle'), handle = $('.lp-results .sheet__handle');
    if (toggle) toggle.addEventListener('click', function () {
      if (phone.matches) return setDetent(resultsEl.getAttribute('data-detent') === 'peek' ? 'half' : 'peek');
      var collapsed = resultsEl.classList.toggle('is-collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.textContent = collapsed ? 'Show list' : 'Hide list';
    });
    if (handle) handle.addEventListener('click', function () {
      var order = ['peek', 'half', 'full'], cur = resultsEl.getAttribute('data-detent') || 'peek';
      setDetent(order[(order.indexOf(cur) + 1) % 3]);
    });
    document.querySelectorAll('[data-detent-set]').forEach(function (b) { b.addEventListener('click', function () { setDetent(b.getAttribute('data-detent-set')); }); });
    if (listEl) listEl.addEventListener('click', function (e) {
      var a = e.target.closest('.shop-card__title a');
      if (!a || !map) return;
      e.preventDefault();
      focusShop(a.closest('[data-shop]').getAttribute('data-shop'));
    });
  }
  function setDetent(d) {
    if (!resultsEl) return;
    resultsEl.setAttribute('data-detent', d);
    var t = $('.lp-results__toggle'), h = $('.lp-results .sheet__handle');
    if (phone.matches && t) { t.textContent = d === 'peek' ? 'Show list' : 'Show map'; t.setAttribute('aria-expanded', String(d !== 'peek')); }
    if (h) h.setAttribute('aria-expanded', String(d === 'full'));
    document.querySelectorAll('[data-detent-set]').forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-detent-set') === 'full') === (d === 'full'))); });   // List | Map
  }
  function cardHtml(s) {
    var caps = s.caps.slice().sort(function (a, b) { return (state.processes.has(b[0]) ? 1 : 0) - (state.processes.has(a[0]) ? 1 : 0); }).slice(0, 2);
    var sel = s.id === state.selected;
    return '<li><article class="shop-card" data-shop="' + s.id + '" aria-labelledby="c-' + s.id + '"' + (sel ? ' aria-current="true"' : '') + '>' +
      '<span class="marker' + (sel ? ' is-selected' : '') + '" aria-hidden="true">' + state.num[s.id] + '</span><div>' +
      '<div class="shop-card__head"><h3 class="shop-card__title" id="c-' + s.id + '"><a href="?select=' + s.id + '#atlas">' + esc(s.name) + '</a></h3></div>' +
      '<p class="shop-card__where">' + esc(s.city) + ' · ' + esc(s.postal) + ' · city-level</p><ul class="shop-card__caps">' +
      caps.map(function (c) { return '<li class="cap-line"><b>' + esc(c[1]) + '</b><span class="prov ' + PROV[c[2]][0] + '">' + PROV[c[2]][1] + '</span><span class="' + EVID[c[3]][0] + '">' + EVID[c[3]][1] + ' · <span class="nowrap">' + fmtDate(c[4]) + '</span></span></li>'; }).join('') +
      '</ul></div></article></li>';
  }
  function refresh() {
    if (!map) return;
    var b = map.getBounds(), p = pads(), w = map.getContainer().clientWidth, h = map.getContainer().clientHeight;
    var focus = map.unproject([p.left + (w - p.left - p.right) / 2, p.top + (h - p.top - p.bottom) / 2]);
    var f = [focus.lng, focus.lat];
    var inView = filtered().filter(function (s) { return b.contains(s.c); });
    inView.sort(function (a, c) { return dist(a.c, f) - dist(c.c, f) || a.name.localeCompare(c.name) || a.id.localeCompare(c.id); });
    state.order = inView.map(function (s) { return s.id; });
    state.num = {};
    inView.forEach(function (s, i) { state.num[s.id] = String(i + 1).padStart(2, '0'); });
    if (listEl) {
      listEl.innerHTML = inView.map(cardHtml).join('');
      var empty = $('.lp-empty');
      if (empty) empty.hidden = inView.length > 0;
    }
    var where = state.place ? state.cfg.cities[state.place].label : 'this view';
    if (countEl) countEl.textContent = inView.length + (inView.length === 1 ? ' shop' : ' shops') + ' in ' + where + ' · demo data';
    updateMarkers(true);
  }

  /* ---------- hydration ---------- */
  function scheduleHydration() {
    var go = function () { hydrate(); };
    var mapRoot = $('.lp-map');
    if (params.get('static') === '1') return;
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
    if (mapRoot) ['pointerenter', 'focusin', 'touchstart'].forEach(function (ev) { mapRoot.addEventListener(ev, go, { once: true, passive: true }); });
  }
  var hydrating = false;
  function hydrate() {
    if (hydrating) return;
    hydrating = true;
    setStatus('Loading map…');
    var css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = MAPLIBRE.css; document.head.appendChild(css);
    var s = document.createElement('script');
    s.src = MAPLIBRE.js;
    s.onload = function () { try { createMap(); } catch (e) { fail('webgl'); } };
    s.onerror = function () { fail('cdn'); };
    document.head.appendChild(s);
    setTimeout(function () { if (!state.live) fail('timeout'); }, 20000);
  }
  function fail(reason) {
    if (state.live) return;
    var m = $('.lp-map');
    if (m) m.classList.add('is-failed');
    setStatus('');
    root.setAttribute('data-map-failure', reason);
  }

  function style() {
    var cs = getComputedStyle(document.documentElement), g = function (n) { return cs.getPropertyValue(n).trim(); };
    var T = { land: g('--map-land'), water: g('--map-water'), arterial: g('--map-arterial'), rail: g('--map-rail'), boundary: g('--map-boundary'), ink: g('--ink'), line: g('--line') };
    var src = function (f) { return { type: 'geojson', data: new URL('data/' + f + '.geojson', location.href).href }; };
    var grat = function (step, minzoom) {
      var feats = [];
      var mb = state.cfg.maxBounds, x0 = Math.ceil(mb[0][0] / step) * step, y0 = Math.ceil(mb[0][1] / step) * step;
      for (var x = x0; x <= mb[1][0] + 1e-9; x += step) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[x, mb[0][1]], [x, mb[1][1]]] } });
      for (var y = y0; y <= mb[1][1] + 1e-9; y += step) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[mb[0][0], y], [mb[1][0], y]] } });
      return { type: 'geojson', data: { type: 'FeatureCollection', features: feats } };
    };
    var BEL = ['==', ['get', 'iso'], 'BEL'];
    return {
      version: 8,
      sources: { countries: src('countries'), borders: src('borders'), rivers: src('rivers'), urban: src('urban'), roads: src('roads'), rail: src('rail'), contours: src('contours'),
        grat: grat(0.5), gratFine: grat(0.05), shops: { type: 'geojson', data: fc(), cluster: true, clusterRadius: 40, clusterMaxZoom: 9 } },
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
        { id: 'shops-anchor', type: 'circle', source: 'shops', paint: { 'circle-radius': 1, 'circle-opacity': 0 } }
      ]
    };
  }
  function fc() { return { type: 'FeatureCollection', features: filtered().map(function (s) { return { type: 'Feature', properties: { id: s.id }, geometry: { type: 'Point', coordinates: s.c } }; }) }; }

  function createMap() {
    maplibregl = window.maplibregl;
    var v = state.cfg.view;
    map = new maplibregl.Map({
      container: $('#map'), style: style(), center: [(v.w + v.e) / 2, (v.s + v.n) / 2], zoom: 6.3,
      maxBounds: state.cfg.maxBounds, minZoom: 5.4, maxZoom: 13.5, attributionControl: false, cooperativeGestures: true,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: false }, trackUserLocation: false }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: 'metric' }), 'bottom-left');
    map.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: 'Natural Earth (public domain) · demo data' }), 'bottom-right');
    map.on('error', function () { if (!state.live) fail('map'); });
    map.on('load', function () {
      addLabels();
      frame(false);
      map.once('idle', function () {
        state.live = true;
        $('.lp-map').classList.add('is-live');
        $('.lp-map').classList.remove('is-failed');
        setStatus('Map ready. ' + (countEl ? countEl.textContent : ''));
        refresh();
        var sel = params.get('select');
        if (sel && state.byId[sel]) focusShop(sel, { from: 'url' });
        root.dispatchEvent(new CustomEvent('atlas:ready'));
      });
    });
    map.on('moveend', refresh);
    map.on('idle', declutter);
    map.on('zoom', zoomClass);
    map.on('render', function () { updateMarkers(false); });
    map.on('click', function () { clearSelection(); });
    zoomClass();
  }
  function zoomClass() {
    if (!map) return;
    var z = map.getZoom();
    $('.lp-map').setAttribute('data-z', z < 6 ? 'xlo' : z < 7.2 ? 'lo' : z < 9 ? 'mid' : 'hi');
  }
  function addLabels() {
    fetch('data/places.geojson').then(function (r) { return r.json(); }).then(function (d) {
      d.features.forEach(function (f) {
        var el = document.createElement('span'), side = f.properties.side, left = side === 'left', below = side === 'below';
        el.className = 'lp-label lp-place' + (below ? ' lp-place--below' : '');
        el.setAttribute('data-rank', f.properties.rank);
        el.setAttribute('aria-hidden', 'true');
        if (below) el.style.setProperty('--gap', (f.properties.gap || 5) + 'px');
        el.innerHTML = left ? esc(f.properties.name) + '<i></i>' : '<i></i>' + esc(f.properties.name);
        new maplibregl.Marker({ element: el, anchor: below ? 'top' : left ? 'right' : 'left', offset: below ? [0, -2.5] : [left ? 3 : -3, 0] }).setLngLat(f.geometry.coordinates).addTo(map);
      });
    });
    state.cfg.labels.forEach(function (l) {
      var el = document.createElement('span');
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
    var box = map.getContainer().getBoundingClientRect(), list = function (q, el) { return Array.prototype.slice.call(el.querySelectorAll(q)); };
    var hits = list('.marker, .cluster', map.getCanvasContainer()).concat(list('.maplibregl-ctrl', map.getContainer()), list('.lp-results, .lp-cta', document))
      .map(function (el) { return el.getBoundingClientRect(); }).filter(function (h) { return h.width && h.height; });
    list('.lp-label', map.getCanvasContainer()).forEach(function (el) {
      el.classList.remove('is-hidden');
      var r = el.getBoundingClientRect();
      if (!r.width) return;
      var off = r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom;
      if (off || hits.some(function (h) { return r.left < h.right + 2 && r.right > h.left - 2 && r.top < h.bottom + 2 && r.bottom > h.top - 2; })) el.classList.add('is-hidden');
    });
  }

  /* ---------- markers (S1) and clusters, as real buttons ---------- */
  function updateMarkers(force) {
    if (!map || !map.getSource('shops') || !map.isSourceLoaded('shops')) return;
    var feats = map.querySourceFeatures('shops'), seen = {}, want = [];
    feats.forEach(function (f) {
      var key = f.properties.cluster ? 'c' + f.properties.cluster_id : f.properties.id;
      if (!seen[key]) { seen[key] = 1; want.push({ key: key, f: f }); }
    });
    var changed = force;
    markers.forEach(function (m, key) { if (!seen[key]) { m.remove(); markers.delete(key); changed = true; } });
    want.forEach(function (w) {
      if (!markers.has(w.key)) { markers.set(w.key, makeMarker(w.f)); changed = true; }
    });
    if (!changed) return;
    var container = map.getCanvasContainer(), sorted = [];
    markers.forEach(function (m, key) {
      var el = m.getElement();
      if (key.charAt(0) === 'c') { sorted.push([1000 + (+el.textContent || 0), el]); return; }
      var s = state.byId[key], n = state.num[key] || '··', sel = key === state.selected;
      el.textContent = n;
      el.setAttribute('aria-label', n + '. ' + s.name + ', ' + s.city + (sel ? ' (selected)' : ''));
      el.classList.toggle('is-selected', sel);
      if (sel) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
      m.setOffset([0, sel ? -11 : -6]);
      sorted.push([+n || 999, el]);
    });
    sorted.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (x) { container.appendChild(x[1]); }); // DOM (= Tab) order follows list numbers
  }
  function makeMarker(f) {
    var b = document.createElement('button');
    b.type = 'button';
    if (f.properties.cluster) {
      var n = f.properties.point_count;
      b.className = 'cluster' + (n < 4 ? ' cluster--32' : n >= 10 ? ' cluster--48' : '');
      b.textContent = n;
      b.setAttribute('aria-label', 'Cluster of ' + n + ' shops. Zoom in');
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        map.getSource('shops').getClusterExpansionZoom(f.properties.cluster_id).then(function (z) {
          var c = f.geometry.coordinates;
          moveTo(camFor([c, c], Math.min(z + 0.3, map.getMaxZoom())), 650);
        });
      });
      return new maplibregl.Marker({ element: b, anchor: 'center' }).setLngLat(f.geometry.coordinates).addTo(map);
    }
    b.className = 'marker';
    b.setAttribute('data-shop', f.properties.id);
    b.addEventListener('click', function (e) { e.stopPropagation(); select(f.properties.id, { from: 'marker' }); });
    return new maplibregl.Marker({ element: b, anchor: 'bottom', offset: [0, -6] }).setLngLat(f.geometry.coordinates).addTo(map);
  }

  /* ---------- selection: marker ↔ list ↔ popover ---------- */
  function focusShop(id, opts) {
    var s = state.byId[id];
    if (!s) return;
    if (!matches(s)) { state.processes.clear(); document.querySelectorAll('[data-process]').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); }); if (map) map.getSource('shops').setData(fc()); }
    if (!map) return;
    var pt = map.project(s.c), p = pads(), c = map.getContainer();
    var visible = markers.has(id) && pt.x > p.left && pt.x < c.clientWidth - p.right && pt.y > p.top && pt.y < c.clientHeight - p.bottom;
    if (visible) return select(id, opts);
    map.once('moveend', function () { setTimeout(function () { refresh(); select(id, opts); }, 60); });
    moveTo(camFor([s.c, s.c], Math.max(map.getZoom(), 11.2)), (opts && opts.from === 'url') ? 0 : 700);   // > clusterMaxZoom + 1, keeps city context
  }
  function select(id, opts) {
    var s = state.byId[id];
    if (!s) return;
    state.selected = id;
    syncUrl();
    refresh();
    var card = listEl && listEl.querySelector('[data-shop="' + id + '"]');
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    if (phone.matches) { setDetent('half'); closePopup(); return; }
    openPopup(s);
    if (opts && opts.from === 'marker') { var m = markers.get(id); if (m) m.getElement().focus({ preventScroll: true }); }
  }
  function openPopup(s) {
    closePopup();
    var el = document.createElement('div');
    el.className = 'lp-pop';
    el.innerHTML = '<p class="popover__kicker">' + state.num[s.id] + ' · ' + esc(s.city) + ' · city-level</p><p class="popover__title">' + esc(s.name) + '</p><ul>' +
      s.caps.slice(0, 2).map(function (c) { return '<li class="cap-line"><b>' + esc(c[1]) + '</b><span class="prov ' + PROV[c[2]][0] + '">' + PROV[c[2]][1] + '</span></li>'; }).join('') +
      '</ul><a class="btn btn--secondary btn--sm" href="?select=' + s.id + '#atlas">View profile</a>';
    var o = 42;
    popup = new maplibregl.Popup({ closeButton: true, closeOnClick: false, focusAfterOpen: false, maxWidth: '300px', className: 'lp-popup',
      offset: { top: [0, 8], 'top-left': [0, 8], 'top-right': [0, 8], bottom: [0, -o], 'bottom-left': [0, -o], 'bottom-right': [0, -o], left: [20, -22], right: [-20, -22] } })
      .setLngLat(s.c).setDOMContent(el).addTo(map);
    var btn = popup.getElement().querySelector('.maplibregl-popup-close-button');
    if (btn) btn.setAttribute('aria-label', 'Close ' + s.name);
    popup.on('close', function () { if (!suppressClose) clearSelection(true); });
  }
  function closePopup() { if (popup) { suppressClose = true; popup.remove(); suppressClose = false; popup = null; } }
  function clearSelection(fromPopup) {
    if (!state.selected) return;
    var prev = state.selected;
    state.selected = null;
    if (!fromPopup) closePopup(); else popup = null;
    syncUrl();
    refresh();
    var m = markers.get(prev);
    if (fromPopup && m) m.getElement().focus({ preventScroll: true });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.selected && !phone.matches) clearSelection(); });

  window.__psa = { ready: ready, get map() { return map; }, state: state, select: select, focusShop: focusShop };
})();
