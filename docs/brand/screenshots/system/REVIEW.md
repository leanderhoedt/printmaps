# Atlas design system: render review

**Status:** Shared system for the validation designs (Direction A "Printed Atlas", approved 2026-10-29). ILLUSTRATIVE · DEMO DATA: every shop is a fictional `Demo …` fixture, and the basemap is an original drawing, not real geography.
**Source of truth:** `docs/brand/DESIGN-TOKENS.md`, including the §2 dark-label correction.

| File | What it is |
|---|---|
| `docs/brand/system/atlas.css` | Tokens (raw light/dark, semantic aliases, type, space, radii, borders, elevation, motion, layers, focus) plus all components, the map kit (incl. the approximate marker), the MapLibre overrides, the evidence tooltip, signatures, the PREPTA attribution and phone touch targets. 609 lines in 20 sections. |
| `docs/brand/system/icons.svg` | S9 sprite with 58 symbols: 13 processes, 9 finishing, `geo-point`, 32 UI glyphs, and 3 logo marks with the validated `docs/brand/logo/` geometry (`logo-mark` = psa-mark-32, `logo-mark-small` = psa-mark-16 with crop marks, `logo-mark-lg` = master; point fixed `#C2381F`). 24px grid, 1.5px stroke, square caps. |
| `docs/brand/system/signatures.js` | Deterministic generators: S6 contour field (seeded by city slug) and S7 halftone (from real points). Self-check: `node docs/brand/system/signatures.js`. |
| `docs/brand/system/components.html` | Gallery: every component and state, the map kit, signatures and icons at 24/32/48. `?theme=dark\|light`. |

## Preview

Chrome blocks external SVG sprites (`<use href="icons.svg#…">`) on `file://`, so serve the folder over http:

```sh
python3 -m http.server 8000 -d docs/brand    # then open http://localhost:8000/system/components.html
```

The gallery loads Google Fonts and `maplibre-gl@4.7.1/dist/maplibre-gl.css` (unpkg, with SRI `integrity` + `crossorigin`) for preview only. Production self-hosts the fonts and pins its own MapLibre version.

## Reproduce

This is a scratch harness (`pw/system.mjs`, not committed). It uses playwright-core 1.56.1 with the installed Chrome. It serves `docs/brand` from a fake origin `http://psa.test/` by request routing (no server process), then runs `node system.mjs shots|axe|overflow|check|all`.

**Full-page captures are stitched.** Chrome cannot capture more than about 16,384px in one pass: taller pages wrap around and repeat the top. So the harness captures 4,000px segments and stitches them with pngjs into one PNG. For those captures the sticky header is made static so it doesn't repeat per segment, and animations are disabled (spinners show their first frame).

| Screenshot | Viewport | Notes | Verified PNG |
|---|---|---|---|
| `components-1440.png` | 1440×900 | full page, 5 segments | 1440×18109 |
| `components-1440-dark.png` | 1440×900, `?theme=dark` | full page, 5 segments | 1440×18109 |
| `components-390.png` | 390×844 | full page, 9 segments | 390×35708 |
| `icons-zoom.png` | 1440×900 @2x | `#icon-sheet` element (processes, location point, finishing) | 2688×1630 |

All four were re-shot on 2026-10-30 after the fix pass. Earlier versions of this file listed 390×34398 for `components-390.png`; the file at the time measured 390×34417. The figures above are read from the PNG headers of the current files.

## Checks (final run)

| Check | Result |
|---|---|
| axe-core 4.10.2: wcag2a/aa, wcag21a/aa, wcag22aa, best-practice (same tags as `pw/axe-both.mjs`) | **0 violations** at 1440 light (57 rules pass), 1440 **dark** (57), 390 light (58), 390 **dark** (58) |
| `PW_CORE=… node docs/brand/tools/axe-check.mjs http://localhost:8765/system/components.html` (7 views: 1440 / 1280 / 768 / 390 / 360 light, 1440 / 390 dark) | exit 0: **7 / 7 views**, 0 violations, 0 px overflow. It ran in the same command as the three landing pages (28 / 28 views). |
| Horizontal overflow at 360 / 390 / 768 / 1024 / 1280 / 1440 | `scrollWidth` equals the viewport at every width |
| Sprite resolution (`getBBox` of every external `<use>`) | 193 references. The only two "unresolved" are inside elements that are `display:none` at 1440 (mobile menu icons). |
| Load errors (console, failed or ≥400 requests) | none |
| `node docs/brand/tools/contrast.mjs` | exit 0 (not edited) |
| `node docs/brand/system/signatures.js` | ok: determinism, 6–9 rings, no ring crossings, halftone r ∈ [0.6, 2.2] |
| `icons.svg` XML well-formedness (`xml.dom.minidom`) | ok |

## Iterations (issue → fix)

1. **No icons rendered.** One sprite comment contained `--`, which is illegal in XML comments, so the external SVG failed to parse. The HTML inline preview had hidden this. Fixed, and the file is now validated as XML.
2. The header showed nav and the Menu button together because `.btn` (declared later) overrode `display:none`. The selectors are now scoped `.site-header …`.
3. The header in narrow containers kept the 48px page margin. A container query now sets it to 16px.
4. **Overflow at 360/390.** Parsed chips can't shrink, so `.search-field` now wraps (chips flow onto a second line). Also fixed: the dialog was wider than its frame, and the popover stage was 2px too wide.
5. axe `heading-order` on the dialog title. A specimen h3 was added.
6. **Chrome's 16,384px capture limit** produced repeated content → stitched segment capture. The sticky header overlapped the icon zoom → made static for captures.
7. The search suggestion "Folding · 0 · hidden" contradicted the facet rule (zero-count facets are not offered). Removed.
8. The claimed badge stretched in grid cells, and the select chevron drifted away from the box when stretched. Fixed with `justify-self:start` and `select{width:100%}`.
9. The MapLibre compass glyph (filled north half) read like a mouse cursor when rotated. It is now a ring with a needle, in both the sprite and the CSS mask.
10. MapLibre mock fixes:
    - the canvas left a bare strip;
    - the gesture overlay showed only an empty scrim on desktop (MapLibre hides the mobile message when hover is available), so the desktop message was added;
    - on phones, the plate composition got portrait proportions and drops the desktop-only popover and toggle (phones use the sheet).
11. Icon redraws:
    - Screen print looked like a keyboard → single mesh row.
    - DTF's transfer read as a "D" → peeling corner.
    - Lamination read as scissors → roller over film/sheet/film.
12. The icon button had no pressed state. Added (ink fill).
13. Coordinator correction applied:
    - Labels on accent fills are theme-specific: `--color-action-label`, `--marker-selected-fg` and `--cluster-fg` = `#FFFFFF` light / `#151A1D` dark (via `--on-accent`).
    - Danger hover label = `--panel` in both themes.
    - No other white-on-accent text exists: the only `--white` use is the light `--on-accent`.

14. **Fix pass (coordinator two-axis review, 2026-10-30).**
    - **Logo:** one mark everywhere, from `docs/brand/logo/`. The lockup specimen shows the master at 64px with a 40px wordmark (symbol = 1.62 × font size), stacked below 400px. The 16 / 32 / 64 row shows the hinted files. The favicon is `logo/favicon.svg` plus the PNG tiles.
    - **Attribution:** none in the mobile nav (live header and specimen), per LOGO-SPEC §5. The nav wordmark is 20px desktop, 18px phones, and the mark stays 32px (pixel-exact).
    - **COPY §9:** “You never need PREPTA…” is gone from the unclaimed signal. It now uses the COPY §7 CTA “Own this shop? Claim it. Free, and reviewed by an editor.” The footer uses the exact COPY §2 long attribution, marked as a D-027 proposal.
    - **Pending decisions:** the search label follows FR-006. The Process / Finishing parse chips are captioned “AM-16 proposal (pending)”, and the placeholder no longer promises process search. “Shop website” is no longer marked optional; the caption reads “AM-17 would make this optional (pending)”.
    - **FR-014:** new approximate marker (default and selected), approximate-area specimen, and a city-precision card. Exact cards read “demo position”.
    - **Copy:** evidence labels are always dated, with “Imported from demo fixture · {date}”. The empty state offers “Clear filters”. The stepper’s last step is “Decision” (pending / approved / rejected). Applied pills are named “Remove {value} filter”. The locate control reads “Use my location”.
    - **Removed:** the compass, fullscreen and shrink overrides and their mock buttons (the live map uses none of them).
    - **New:** the evidence tooltip (`.tip`, COMPONENT-STATES §4), shown on an evidence label. The profile lane’s local `.tip` copy in `validation/profile/pages.css` can now go.
    - **Phone touch targets ≥ 44px** (coarse pointers and ≤ 767px): `btn--sm`, chips, filter buttons, selects, switches, the query-chip and pill ✕ (hit area grows, look stays), tooltip, popover and popup close buttons, the compact attribution toggle, the search clear button, the sheet handle and footer links.
    - **360px:** the phone popup mock no longer covers the zoom-out button (axe `target-size`).

## Notes for the token owner

- Pairs to add to `contrast.mjs` (computed with the same WCAG formula):
  - `--panel` on `--error`: 6.27:1 light, 7.10:1 dark.
  - `#151A1D` on cobalt `#89A2FF`: 7.25:1 (dark).
  - `#151A1D` on `#FF7A60`: 6.85:1 (dark).
  - muted on `--panel-2`: 5.52:1 light, 8.69:1 dark.
  - `--map-label` on `--map-land`: 5.22:1 light, 9.14:1 dark.
  - focus on `--map-land`: 5.16:1 (light).
- S4 grid refs stay at 11px as the spec states (decorative, `aria-hidden`). Everything else is ≥ 12px.
- MapLibre integration contract, recorded in the atlas.css header:
  - load `maplibre-gl.css` first and give the map container `atlas-map`;
  - use `AttributionControl({ compact: false })`;
  - HTML marker roots carry no `transform`: MapLibre writes it, and `.marker`/`.cluster` never use it.
  - The overrides were verified against the real 4.7.1 stylesheet, so they win on specificity and don't depend on load order.

## Limitations (honest)

- **The MapLibre section is a static DOM mock with the engine's real class names and CSS.** The live engine (tiles, real controls, real popups) is phase 2.
- Hover, focus and pressed states are static classes. Keyboard traversal, focus trapping in the dialog and menu, live-region timing, screen readers, touch gestures, sheet dragging and forced-colors mode were not tested. axe is a static check.
- The dialog is shown inline on a drawn backdrop, not opened with `showModal()`.
- The 390px gallery is very long (34k px) because every specimen stacks. That's a gallery property, not a product page.
- The full-page PNGs are stitched composites (no visible seams on review).
