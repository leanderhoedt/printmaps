# Landing validation designs: review (phase 2)

**Status:** validation design on demo data, not a public site.

**Pages** (all under `docs/brand/validation/landing/`):

- **`index.html`** is the landing.
- **`explore.html`** is the /explore page. `?mode=map` is the proposed phone default, `?mode=list` the current one.
- **`d026-board.html`** puts both phone defaults side by side.

All three share `landing.css` (layout only) and `atlas-map.js`, the live map built on MapLibre GL JS 4.7.1, pinned. Components come from `../../system/atlas.css` and the icons from `icons.svg`, linked rather than forked. Data provenance is in `../../validation/landing/data/README.md`.

## Commands and exit codes (2026-10-30)

| Command | Exit | Result |
|---|---:|---|
| `python3 -I docs/brand/validation/landing/data/build-geo.py <ne-v5.1.2-dir> docs/brand/validation/landing/data` | 0 | 7 layers rebuilt; outputs byte-identical to the committed files (`shasum -c`: 7 × OK) |
| `node docs/brand/validation/landing/data/build-plate.mjs` | 0 | Plate 116 KB raw / 46 KB gzip, spliced into `index.html` and `explore.html` |
| `PW_CORE=… node docs/brand/tools/axe-check.mjs http://localhost:8765/validation/landing/{index,explore,d026-board}.html` | 0 | 48 / 48 cases: 0 axe violations, no horizontal overflow. Covers 1440 / 1080 / 768 / 390 / 360, light and dark. |
| `PW_CORE=… node docs/brand/tools/landing-interaction-check.mjs` | 0 | 17 / 17 checks passed (list below) |
| `PW_CORE=… node docs/brand/tools/axe-check.mjs http://localhost:8765/system/components.html` | 0 | 16 / 16 cases: 0 violations, light and dark. Run after the `atlas.css` fixes listed further down. |

What `landing-interaction-check.mjs` covers:

- **Canvas renders:** 874×690, 337 rendered features.
- **Cluster click zooms in:** zoom 6.24 → 9.30.
- **Marker click:** the popover opens and the matching list `<article>` gets `aria-current`.
- **Keyboard:** 25 Tabs from the search box reach marker D01. Enter selects it, and focus stays on the marker.
- **No JS:** H1, GET search form, 4 city links, static plate and a 13-item list.
- **MapLibre CDN blocked:** the static plate stays and the banner reads “Map unavailable right now. The list still works…”. The 13-item list stays too.
- **Attribution at 390 and 1440:** the map credit is on top (an `elementFromPoint` hit), and “A project by PREPTA” is visible.
- **`explore` modes:** `?mode=map` opens the sheet at half. `?mode=list` opens on the list, and Map → peek.
- **Board:** both frames go live.
- **axe on live states:** landing with popover at 1440 (light and dark), landing at 390, both explore modes at 390, and the board. 0 violations everywhere.
- **No uncaught page errors.**

## Evidence (dimensions verified from the PNG headers)

| File | Size | Shows |
|---|---|---|
| `landing-1440.png` | 1440×900 | Initial view. The intro, search, process chips, honesty line and attribution sit beside the live plate: grid refs, crop marks, Ghent cluster 10, numbered markers and a caption. |
| `landing-1440-ghent-selected.png` | 1440×900 | Ghent place chip and caption “Plate 02 — Ghent”. Marker 01 is selected (vermilion) with its popover, and card 01 is highlighted. |
| `landing-1280.png` | 1280×800 | The plate fits the viewport. The intro column runs on below the fold. |
| `landing-768.png` | 768×1024 | Tablet: intro and search, then the map plate with the floating results panel. |
| `landing-390.png` / `landing-360.png` | 390×844 / 360×780 | Phone: map hero with the results sheet at half height (D-026 proposal). The attribution rides on the sheet edge. |
| `landing-1440-dark.png` | 1440×900 | Dark tokens on the page, the map style and the attribution. |
| `landing-1440-nojs.png` | 1440×900 | No JS: static plate, server-rendered list, search, city links. The JS-only chips are hidden. |
| `landing-1440-map-failure.png` | 1440×900 | MapLibre blocked: static plate, failure banner, working list. |
| `d026-board.png` | 1440×1787 | D-026 board: Option 1 (proposed, map first) and Option 2 (current, list first) as live 390×844 frames, with the AM-16 and D-027 notes. |

## Iterations (what QA caught, and the fix)

1. **Geometry and plate weight.** Douglas–Peucker collapsed closed rings, so the countries and urban layers came out empty; a ring-aware variant fixed it. The plate dropped from 159 KB to 116 KB through plate-scale tolerances and an extent filter.
2. **Map container collapsed.** MapLibre's later-loaded CSS out-ranked ours; fixed with a `.lp-map .lp-live` prefix. Its attribution box also stayed light in dark mode; fixed in `atlas.css` by selector specificity.
3. **Framing ignored the results panel.** The root cause was the `maxBounds` clamp. Cameras now come from `cameraForBounds` with padding and are applied without it, so the static plate and the live map line up exactly.
4. **Labels.** City labels sat under markers, which `below` placement plus a declutter pass fixed. Declutter now also hides labels under the panel, the sheet, a control or the CTA, and any label off the map edge; “North Sea” and “Cologne” had been clipped. The static plate skips off-frame labels.
5. **Ghent view.** The view was empty or over-zoomed, so I spread the fixtures over the city. Clustering is now radius 40, `clusterMaxZoom` 9, so the city view never shows a cluster. City framing is capped at zoom 12, which keeps the surroundings in view.
6. **Viewport fit.** The intro overflowed at 1440. Now the plate always fits the viewport, and on short laptops the intro column runs on below it.
7. **Tablet:** the map sat below the fold. A CSS reorder fixed it while keeping DOM and focus order.
8. **Phone CTA.** The CTA covered markers, so on phones it moved under the map. The phone ribbon now takes one line.
9. **Phone sheet.**
   - Map controls floated over the sheet. The sheet now uses `--z-sheet`, and the attribution follows the sheet edge.
   - The peek height went back to **120px**, per COMPONENT-STATES.
   - Without JS, the sheet opens at 56% so the list stays usable.
10. **axe `region`.** The demo ribbon sat outside every landmark; it is now `<aside aria-label="Demo notice">`.
11. **Board.** The phones were misaligned, fixed with `subgrid`. There was 4px of overflow at 390 and 360, fixed by turning the crop marks off at ≤ 440px. Its iframes are excluded from the live axe pass, because two copies of one page duplicate landmarks; each explore mode gets its own pass.
12. **Banner text.** The screen-reader string ran together (“now.The list”); a space is now added between the two sentences.

## Decisions and deviations to confirm

- **Phone sheet default = half, on the landing too.** COMPONENT-STATES lists half as the proposed phone default “for `/explore` and landing” (D-026). Until you decide, `/explore` stays list-first.
- **`explore.html` search label is visually hidden** (`sr-only`). CONCEPT-A §10 asks for a 56px sticky search bar, while COMPONENT-STATES asks for a “visible label above”. The two conflict in the compact bar. The landing keeps the visible label. **Needs a decision.**
- **Sheet handle is a button that cycles** peek → half → full, alongside the explicit “Show list” / “Show map”. There is no drag-to-resize.
- **AM-16:** process chips are plain filters. Suggestions cover places, postal codes and shop names, and the placeholder is “Ghent, 9000 or a shop name”. Process parsing appears only as a board caption.
- **D-027:** the H1 and the long attribution sentence are proposals, noted on the board.

## Limitations

- **Base map.** Natural Earth 1:10m has no streets or buildings, so city zoom (Ghent) looks sparse. Production uses licensed tiles, as the attribution and caption say. Labels are DOM markers (no glyph server), so collision handling is the declutter pass only.
- **axe cannot see the canvas.** Land, water, roads and rivers drawn in WebGL get no contrast check. Everything in the DOM is checked: markers, clusters, labels, controls, popover and sheet. The list is the accessible equivalent of the canvas.
- **Static axe pass state.** `axe-check.mjs` checks the page 1.2s after load; probes showed the map already live at that point. The live states are covered by the interaction check.
- **Performance and devices.** WebGL ran in headless Chrome with SwiftShader. There is no real-GPU, Safari or Firefox run. **LCP was not measured**: no Lighthouse run, so the K-04 2.5s budget is unverified. `index.html` is 139 KB raw / 52 KB gzip with the plate inlined.
- **Not exercised:** the geolocate control (no permission in headless), and `?q` without JS on `explore.html` (the server would handle it).
- **Coverage gaps.** Desktop `explore.html` had one QA pass at 1440 and is not in the evidence set. Fonts load from Google Fonts for preview only.

## Self-evaluation (1–5)

| Criterion | Score | Why |
|---|:-:|---|
| Originality | 4 | Numbered label markers, a plate frame with crop marks and grid refs, contour “bathymetry” and mono plate captions keep it clear of SaaS map templates. The ivory, grotesk and vermilion palette is fashionable, so the cartographic details carry the identity. |
| Consistency | 4 | Every component comes from `atlas.css`, and the map style is built from tokens in light and dark. Detents and copy follow COMPONENT-STATES and COPY. Two deviations are flagged above. |
| Readability | 4 | The H1, search and map read in one scan. The mono evidence lines in cards (12px) are small, but they pass contrast. |
| Accessibility | 4 | axe passes static and live. The keyboard path to markers is verified, the list is first in focus order, and no-JS and failure paths work. Canvas content cannot be machine-checked. |
| Memorability | 4 | The plate caption changes with the city (“Plate 02 — Ghent”), and markers are numbered with a vermilion selection. It is recognisable without the logo. |
| Print-industry relevance | 4 | Process chips have process icons, cards show in-house versus outsourced, and provenance carries dates. The crop-mark and registration language comes from print. Real shop data would lift it most. |
