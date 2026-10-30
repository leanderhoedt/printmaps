# Landing validation designs: review (phase 2 + fix pass)

> **Superseded (2026-10-30, D-025 P1 round).** The PNGs in this folder and the notes below describe the pages before the P1 round (list-first phone default, Natural Earth only). Current renders: `docs/brand/review/shots/`. Before/after assessment: `docs/brand/VISUAL-REVIEW.md`.

**Status:** validation design on demo data, not a public site.

**Pages** (all under `docs/brand/validation/landing/`):

- **`index.html`** is the landing.
- **`explore.html`** is /explore. With no `mode` it opens **list-first** (Option 2, current); `?mode=map` shows Option 1 (proposed).
- **`d026-board.html`** puts both phone defaults side by side.

They share three files:

- `landing.css`: layout only.
- `atlas-map.js`: the live map, an ES module built on MapLibre GL JS 4.7.1 (pinned, with SRI).
- `atlas-shared.mjs`: labels, escaping, dates, ranking and the card template. The static build `data/build-plate.mjs` imports it too.

Components come from `../../system/atlas.css` and the icons from `icons.svg`. Data provenance is in `../../validation/landing/data/README.md`.

## Commands and exit codes (2026-10-30, final run)

| Command | Exit | Result |
|---|---:|---|
| `node docs/brand/validation/landing/data/build-plate.mjs` | 0 | Plate 116 KB, spliced with the shared card template into `index.html` and `explore.html` |
| `python3 -I docs/brand/validation/landing/data/build-geo.py <ne-v5.1.2-dir> docs/brand/validation/landing/data` | 0 | Earlier in this phase: 7 layers byte-identical to the committed files. The Natural Earth layers did not change in the fix pass. |
| `PW_CORE=… node docs/brand/tools/axe-check.mjs http://localhost:8765/validation/landing/{index,explore,d026-board}.html http://localhost:8765/system/components.html` | 0 | **28 / 28 views**: 0 axe violations, 0 px overflow. Each page gets 7 views: 1440 / 1280 / 768 / 390 / 360 light, and 1440 / 390 dark. |
| `PW_CORE=… node docs/brand/tools/landing-interaction-check.mjs` | 0 | **24 / 24 checks passed** (list below) |

What `landing-interaction-check.mjs` covers:

| Area | Checks |
|---|---|
| Map | The canvas renders: 874×690, 337 rendered features. MapLibre JS and CSS load with `integrity` sha384 and `crossorigin`. A cluster click zooms 6.24 → 9.30. A marker click opens the popover and sets `aria-current` on the list card. |
| Keyboard | 26 Tabs from search reach a marker, and Enter selects it. **Esc inside the popover returns focus to its marker.** **Enter on a list card keeps focus on that card.** |
| Fallbacks | No JS: H1, GET search form, 4 city links, the static plate and 13 list items. MapLibre CDN blocked: static plate, the “Map unavailable right now. The list still works…” banner, and 13 list items. |
| FR-008 | `?process=bogus,digital&city=constructor&select=__proto__&inhouse=maybe` shows the COPY §5 notice and keeps `digital`. The map stays live, and the URL is cleaned to `?process=digital`. `explore.html?city=constructor` raises no false “Map unavailable”. |
| Attribution | At 390 and 1440, the map credit is on top (an `elementFromPoint` hit) and “A project by PREPTA” is visible. |
| FR-007 / AM-01 | In-house switch: “10 shops match in Ghent” → “8 shops match in Ghent” (D03 outsourced and D10 not confirmed drop out), with `inhouse=1` in the URL. Phone filter sheet: live “Show 8 shops”, Esc closes it, and focus returns to Filters (badge 1). |
| D-026 | Default `explore.html` opens list-first: `mode=list`, sheet full, List pressed. Map → peek, with `view=map` in the URL. `?mode=map` opens the sheet at half, with D10 drawn as the approximate marker. On the board, both frames go live. |
| axe-core 4.10.2 on live states | 8 states, **0 violations**: landing + popover at 1440 (light and dark), landing at 390, explore map-first and list-first at 390, the filter sheet open at 390, explore with the approximate D10 popover at 1440, and the board. |
| Errors | No uncaught page errors. |

## Evidence (dimensions verified from the PNG headers)

| File | Size | Shows |
|---|---|---|
| `landing-1440.png` | 1440×900 | Initial view. The intro (H1 from the `--fs-h1` token, column-capped) sits beside the live plate. |
| `landing-1440-ghent-selected.png` | 1440×900 | Ghent with D01 selected: popover, highlighted card, D10 as the dashed approximate marker inside its dashed area. |
| `landing-1280.png` | 1280×800 | The plate fits the viewport. The intro column runs on below it. |
| `landing-768.png` | 768×1024 | Tablet. |
| `landing-390.png` | 390×844 | Phone map hero with the half-height sheet (under D-026). Ribbon at 12px. |
| `landing-360.png` | 360×780 | Phone at 360. |
| `landing-1440-dark.png` | 1440×900 | Dark theme. The logo point stays `#C2381F`. |
| `landing-1440-nojs.png` | 1440×900 | No JS. Static plate text renders at about 12px at 0.9× scale. |
| `landing-1440-map-failure.png` | 1440×900 | MapLibre blocked: banner, static plate, working list. |
| `d026-board.png` | 1440×1829 | Option 1 (`?mode=map`) and Option 2 (default) side by side. Captions note that the landing phone map falls under D-026, and flag AM-16 (“specialty”), AM-17 and D-027 as pending. |

## Fix pass (coordinator two-axis review): what changed

1. **Logo.** The sprite `logo-mark` / `logo-mark-small` / new `logo-mark-lg` now use the validated `docs/brand/logo/` geometry (32px hinted, 16px hinted with crop marks, master). The point is a fixed `#C2381F`.
   - Favicons: `logo/favicon.svg`, plus the PNG tiles and the apple-touch icon.
   - There is no attribution in the mobile nav (LOGO-SPEC §5).
2. **PREPTA placement.** The credit is out of the explore results panel. The footer carries the exact COPY §2 long attribution, marked as a D-027 proposal in the fine print. `explore.html` gained that footer.
3. **Pending decisions stay visible.**
   - Search label = “Search a city, postal code or print shop” (FR-006). AM-16’s “specialty” appears only in a board caption.
   - `explore.html` opens list-first by default.
4. **FR-014.**
   - Exact shops read “Ghent · 9000 · demo position”.
   - D10 is `precision: city` at the Ghent centroid. It has a dashed label with no notch, a dashed 2 km area layer (from zoom 10, after declustering), and “Shown at city level. The exact address isn’t public.” on its card and popover.
   - D01 and D09 moved so the exact shops keep the TEST-SEAMS order D01 < D07 < D09 < D03.
5. **Copy (COPY.md).**
   - Count: “{n} shops match in {place}”, with `role=status`, announced once per settle.
   - Sort note: “Sorted by relevance, then distance and name, never by payment. How sorting works”.
   - Locate control: “Use my location”, via MapLibre `locale`.
   - Empty state: [Clear filters] [Add a shop].
   - Malformed links show the COPY §5 notice.
6. **Accessibility.**
   - Text ≥ 12px: map labels 12px, phone ribbon 12px. The static plate text is 13.5 units, and container queries drop labels and scale markers 1.6× below a 0.9× plate (all text goes below 0.56×, on phones).
   - Phone targets ≥ 44px: the sheet handle, `btn--sm`, chips, chip and pill ✕ buttons, tooltip and popup close buttons, city links, footer links.
   - Focus is kept on list cards and returned to the marker after Esc.
   - Params are validated. `Object.hasOwn` and a `Map` are used, so `?city=constructor` no longer breaks the map.
7. **Security.**
   - Every data value goes through `esc()`, which now escapes quotes; ids are also `encodeURIComponent`-ed in links.
   - Unknown provision and evidence keys fall back to “Not confirmed” / “Source not recorded”.
   - MapLibre JS and CSS carry SRI: sha384 hashes computed from the exact 4.7.1 files and cross-checked against jsDelivr.
8. **Live filters on explore.**
   - In-house only switch with AM-01 semantics. On desktop, its help text sits in a tooltip.
   - Phone filter sheet: a native modal `<dialog>` with grouped chips, the switch and help, Reset and a live “Show {n} shops”. Focus is trapped, and Esc returns focus to the trigger.
   - The List | Map choice writes `view=` to the URL.
9. **Tokens and smells.**
   - The H1 is `min(var(--fs-h1), 10.4cqi)` (7.6cqi on phones). The token stays the ceiling; the cap keeps the headline to 3 or 2 lines in its column.
   - The shared module (`atlas-shared.mjs`) replaces duplicated helpers.
   - The unused compass, fullscreen and shrink overrides are gone.
   - The accent regex is now `COMBINING_MARKS`.
   - The search debounce is 250ms, per COMPONENT-STATES.

## Known differences and limitations (honest)

- **D10 ranks first in Ghent.** FR-011 ranks by distance to the anchor, and D10’s only public point is the centroid, so the list numbers it 01. TEST-SEAMS places D10 last because the backend uses the stored point, which a public demo payload must not carry. D14 is not in the demo.
- **The H1 is capped below the raw token.** At 1440 the `--fs-h1` token would be 72px, about 6 lines in the 476px column. The cap is a layout fit, not a new type size.
- **Not exercised:** drag-to-resize on the sheet (the handle cycles detents on tap), the geolocate permission flow, and `?q` without JS on `explore.html`.
- **Canvas content is not machine-checked.** axe cannot see the map canvas: land, water, road and river contrast are untested. Everything in the DOM is checked.
- **Performance and devices.** WebGL ran on SwiftShader, headless Chrome only. LCP was not measured (no Lighthouse run).
- **Base map.** Natural Earth has no streets, so the city zoom looks sparse. Production uses licensed tiles.

## Self-evaluation (1–5)

| Criterion | Score | Why |
|---|:-:|---|
| Originality | 4 | Numbered label markers, the dashed approximate marker, a plate frame with crop marks and grid refs, mono plate captions. |
| Consistency | 4 | Tokens, COPY strings and COMPONENT-STATES behaviours are followed. One logo geometry everywhere. Deviations are listed above. |
| Readability | 4 | No text under 12px anywhere, static plate included. The evidence lines stay dense. |
| Accessibility | 4 | axe passes 28 static views and 8 live states. Keyboard focus paths are verified. The canvas is not machine-checkable. |
| Memorability | 4 | The plate caption changes with the city. Numbered markers with a vermilion selection. |
| Print-industry relevance | 4 | Provision with dated evidence, in-house filtering, process icons, crop-mark language. |
