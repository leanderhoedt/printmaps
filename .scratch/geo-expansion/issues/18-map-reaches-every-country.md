# 18: The map reaches every country in scope

**Wave:** 2 prerequisite (groundwork the owner allows before the globe's design, D-084 §10) · **Size:** M
**Status:** needs-triage
**Blocked by:** none
**Sources:** ADR-0012 §1, §4, §12 · D-084 §10 ("independent geographic groundwork"), §15 · spec FR-003, FR-009, FR-046
(v1.4) · docs/operations/MAP-TILES.md

**What to build:** The flat map can be panned and zoomed out beyond the Benelux to every country in scope, over a
lightweight world sheet at low zoom drawn in the existing printed-atlas style. Countries with published shops are
marked as land in front; views too broad to search show a plain note instead of results. This is what each Wave 2–4
country needs on the map, without waiting for the globe (09).

**Demo:** On Explore, pan from Ghent to Chicago and to Buenos Aires; zoom out until the view is too broad and read the
note; no street tile is requested below zoom 11.

## Boundaries
- **In:** the world low-zoom layers built by `docs/brand/validation/landing/data/build-geo.py` (today cut to the
  Benelux box, lines 12-14) at zoom-appropriate generalisation from Natural Earth, built on GitHub's network or from files
  already in the repository, served from `/map`; `minZoom: 5` and `maxBounds: MAP_BOUNDS` lifted
  (`components/discovery/atlas-map.tsx:365-366`, `lib/map/atlas-style.ts:281-289`) to a world limit; the `BELGIUM`
  highlight (`atlas-style.ts:291`) becoming the countries with published shops; `MAP_LABELS` (`atlas-style.ts:421-427`)
  for those countries and the oceans, words in messages; views wider than the search limit (`MAX_BOX_DEG2`,
  `lib/discovery/query.ts:51-52`) answered with a note, never an unbounded query; the antimeridian handled; the landing
  map and static plate (`landing-map.tsx`, `atlas-plate.tsx`) keeping their approved framing until copy changes.
- **Out:** the globe projection, totals and their design (09); the street tiles; the plate caption "Plate 01 — Belgium"
  (copy, with the owner).

## Acceptance criteria
- [ ] The map pans to Honolulu, Anchorage, Ushuaia and Helsinki; the world sheet uses tokens only, light and dark.
- [ ] A view wider than the limit shows the note and sends no unbounded query (API and e2e tests).
- [ ] No street tile is requested below zoom 11 (`tests/e2e/basemap.spec.ts`).
- [ ] The world layers' size is reported; first-load JS and CLS hold (`pnpm budget`, e2e).
- [ ] Belgium's framing and the landing plate are unchanged until their copy is approved.

## Verification
- `pnpm test:e2e` (explore, landing, basemap) at the five widths in light and dark; `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** split out of 09 so the US and the other Wave 2 markets do not wait for the globe's visual approval
  (D-084 §1, §10).
