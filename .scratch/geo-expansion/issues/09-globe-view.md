# 09: Globe view over the world sheet

**Wave:** owner request (2026-11-29): direction approved, visual design pending · **Size:** L
**Status:** needs-triage
**Blocked by:** 18 (Map reaches every country in scope); the owner's approval of the static validation designs
**Sources:** D-084 §10 · ADR-0012 §12 · ADR-0003 (printed atlas, Mark 1 Sheet Point) · docs/02-BRAND-SYSTEM.md ·
docs/brand/DESIGN-TOKENS.md · docs/brand/COMPONENT-STATES.md (map states) · CLAUDE.md "UI non-negotiables" · spec FR-003,
FR-009, FR-046 (v1.4) · ADR-0005 §5 · `.scratch/atlas-v1/issues/72-server-side-clustering.md`

**What to build:** Zoomed out, the Explore and landing maps show an interactive world globe drawn as the printed atlas,
with country totals of published shops; zooming in passes through country and regional aggregates to individual
markers and flattens smoothly into today's map, where the street tiles take over. It stays useful, fast and distinctive.

**Demo:** Open Explore, zoom out from Ghent to the globe; read the totals (labelled demo data) and see a filter change
them, labelled as filtered; choose Belgium's total to explore it; turn the globe to Alaska and Hawaii; repeat with the
keyboard only and with reduced motion on.

## Design approval first
- Before any substantial visual implementation: actual static validation designs in `docs/brand/validation/` (as for
  D-025), with clearly labelled synthetic counts, showing the world globe, a country view, an intermediate regional view
  and the transition to the existing flat map, each on desktop, mobile portrait and mobile landscape, in light and dark.
- Actual screenshots of them go to the owner for approval; this Markdown ticket is not a mockup. Ticket 18's groundwork
  may proceed meanwhile.

## Identity (non-negotiable)
- The approved ivory, ink and vermilion identity, the Sheet Point mark, the brand typography and the existing
  cartographic design, from the tokens only; light and dark themes.
- No starfield, no glowing atmosphere, no flag pills, no StartupMap clone (CLAUDE.md).

## Boundaries
- **In:** MapLibre 6.15's globe projection and its transition to Mercator by zoom (read the version's docs in
  `node_modules/maplibre-gl` first); world-level country totals; country or regional aggregates where useful; individual
  markers at suitable zooms; a country's total opening that country; a keyboard and screen-reader equivalent (the totals
  as a list in the panel); reduced motion (jumps, not flights; no idle rotation); stable map and list synchronisation;
  aggregates from published listings only, exposing no private coordinate or suppressed listing, filtered counts
  labelled apart from totals; the antimeridian and wrapped longitudes, Alaska and Hawaii, multi-country views, countries
  outside the tile region and polar areas without street detail, and views too broad for a query (totals, never an
  unbounded query and never every shop); the lightweight world dataset of 18 at low zoom.
- **Out:** the street tiles; changes to the approved brand beyond the approved designs.

## Acceptance criteria
- [ ] The owner's approval of the designs is linked under `## Comments` before the visual work merges.
- [ ] At 360, 390, 768, 1280 and 1440 wide, light and dark, the globe, country and regional views and the transition
      match the approved designs (screenshots).
- [ ] Nothing uses a raw colour, a starfield, a glow or a flag (token test; visual review).
- [ ] Each total equals the published listings it counts; a filtered total says so; no aggregate reveals a private
      coordinate or a suppressed listing (integration test with a city-level and a suppressed fixture).
- [ ] Views across the antimeridian, over Alaska and Hawaii, across several countries and over polar areas behave as
      designed; a too-broad view never sends an unbounded query (e2e and API tests).
- [ ] No street tile is requested below its zoom threshold (`tests/e2e/basemap.spec.ts`).
- [ ] Keyboard and screen-reader users reach every total; reduced motion is honoured; axe clean.
- [ ] First-load JS budgets hold (`pnpm budget`) and CLS does not regress from its current values (e2e measurement).

## Verification
- `pnpm test:e2e` (explore, landing, basemap, map selection) at the five widths in light and dark; `pnpm budget`; the
  owner's visual sign-off.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** updated for D-084 §10 (direction approved; the full interaction and edge-case list; static designs
  and screenshots first). The low-zoom world sheet, lifted bounds and broad-view handling moved to 18, so countries can
  open before the globe's design is approved.
