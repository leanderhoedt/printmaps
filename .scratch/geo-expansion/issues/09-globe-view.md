# 09: Globe view over a world sheet

**Wave:** owner request (2026-11-29), needed by waves 2–4 · **Size:** L
**Status:** needs-triage
**Blocked by:** 01 (Country rules)
**Sources:** owner request of 2026-11-29 · ADR-0012 §9 · ADR-0003 (printed atlas) · docs/02-BRAND-SYSTEM.md ·
docs/brand/DESIGN-TOKENS.md · docs/brand/COMPONENT-STATES.md (map states) · CLAUDE.md "UI non-negotiables" · FR-046 ·
ADR-0005 §5 (city-level markers) · `.scratch/atlas-v1/issues/72-server-side-clustering.md`

**What to build:** Zoomed out, the Explore and landing maps show the globe, drawn as the printed atlas's world sheet, with
one total per covered country. Zooming in flattens it into today's map, and at street zoom the Protomaps tiles take
over as now. The map can be panned to every covered country.

**Demo:** Open Explore, zoom out from Ghent until the globe shows; read the totals for Belgium and the Netherlands
(labelled demo data); turn it to the Americas; choose a country's total to fly back to its flat map; repeat with reduced
motion on and with the keyboard only.

## Identity (non-negotiable)
- The approved printed-atlas sheet, from the tokens only: paper ground, ink coastlines and borders, the graticule, mono
  numerals in the existing marker style; light and dark from the tokens, no `dark:` overrides.
- CLAUDE.md forbids an obvious StartupMap visual clone: **no dark starfield or space backdrop, no glowing atmosphere, no
  white flag pills, no emoji or flag icons** on the totals.
- A validation design (static, in `docs/brand/validation/`, like D-025's) is approved by the owner before the build.

## Boundaries
- **In:** MapLibre 6.15's globe projection, moving to Mercator as the zoom rises (read the version's docs in
  `node_modules/maplibre-gl` first, and how it meets the street layers from zoom 11); world low-zoom layers built by
  `docs/brand/validation/landing/data/build-geo.py` (today cut to the Benelux box, lines 12-14) at zoom-appropriate
  generalisation, served from `/map` and built on GitHub's network or from files already in the repository; lifting
  `minZoom: 5` and `maxBounds: MAP_BOUNDS` (`components/discovery/atlas-map.tsx:365-366`, `lib/map/atlas-style.ts:281-289`);
  the `BELGIUM` highlight (`atlas-style.ts:291`) becoming the covered countries; `MAP_LABELS` (`atlas-style.ts:421-427`)
  and the plate's caption from the covered countries; country totals from a cached server query of published listings
  per covered country, placed at a label point, below the zoom where shop markers start; a view wider than the search box
  limit (`MAX_BOX_DEG2`, `lib/discovery/query.ts:51-52`) shows totals and says so, instead of results; the landing map
  and the static plate (`components/discovery/landing-map.tsx`, `atlas-plate.tsx`) following the same framing.
- **Out:** the street tiles; clustering within a country (ticket 72); auto-rotation or any idle animation.

## Owner blockers
- Approval of the validation design (identity changes need the owner, CLAUDE.md).
- The caption "Plate 01 — Belgium" and the landing's map words (copy).

## Acceptance criteria
- [ ] Below the zoom set by the approved design the map is a globe; at city zoom it is flat; at 360, 390, 768, 1280
      and 1440 wide, light and dark, it matches the design (screenshots).
- [ ] Nothing on the map uses a raw colour, a starfield, a glow or a flag (the token test passes; visual review).
- [ ] Each total equals the published listings of its covered country; none shows for a country that is not covered;
      demo data stays labelled.
- [ ] The map pans to Honolulu and Ushuaia; no street tile is requested below zoom 11 (`tests/e2e/basemap.spec.ts`).
- [ ] The totals have a keyboard and screen-reader equivalent (a list in the panel); `prefers-reduced-motion` gets jumps,
      not flights; axe clean.
- [ ] The world layers and the first-load JS stay within `pnpm budget`; without the map, the list fallback is unchanged.

## Verification
- `pnpm test:e2e` (explore, landing, basemap, map selection) at the five widths in light and dark; `pnpm budget`;
  owner's visual sign-off recorded under `## Comments`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
