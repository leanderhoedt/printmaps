# 18: The map reaches every country in scope

**Wave:** 2 prerequisite (groundwork the owner allows before the globe's design, D-084 §10) · **Size:** M
**Status:** ready-for-human (implemented on lane `geo-18-map-every-country`; not landed, no `/code-review` yet; the 1:50m sheet needs one workflow run)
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
- **Out:** the globe projection, totals and their design (09); the street tiles; the plate caption "Plate 01: Belgium"
  (copy, with the owner).

## Acceptance criteria
- [x] The map pans to Honolulu, Anchorage, Ushuaia and Helsinki; the world sheet uses tokens only, light and dark.
- [x] A view wider than the limit shows the note and sends no unbounded query (API and e2e tests).
- [x] No street tile is requested below zoom 11 (`tests/e2e/basemap.spec.ts`).
- [x] The world layers' size is reported; first-load JS and CLS hold (`pnpm budget`, e2e).
- [x] Belgium's framing and the landing plate are unchanged until their copy is approved.

## Verification
- `pnpm test:e2e` (explore, landing, basemap) at the five widths in light and dark; `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** split out of 09 so the US and the other Wave 2 markets do not wait for the globe's visual approval
  (D-084 §1, §10).
- **2026-12-01, implementation** (lane `geo-18-map-every-country`; not landed, no `/code-review` yet; no schema change).
  - **Built:** the world sheet (`public/map/world*.geojson`, `build-geo.py --world`, provenance in
    `docs/brand/validation/landing/data/README.md`); no pan or zoom limit (the flat world does not wrap, so the map
    stops at the antimeridian); countries with published shops as land in front and named (`publishedCountries`,
    published listings only), the oceans named below zoom 5; a view wider than 25 square degrees stays in the link and
    shows a note, with nothing searched (`searchShops` returns before any query).
  - **AC1 (pan; tokens):** `tests/e2e/world-map.spec.ts` (Honolulu, Anchorage, Ushuaia, Helsinki, Chicago, Buenos
    Aires), `tests/unit/world-sheet.test.ts` (each on its country's land), `tests/unit/atlas-style.test.ts` (map tokens
    only). Screenshots: `docs/review/evidence/geo-18-world-map/`.
  - **AC2 (note, no unbounded query):** `tests/unit/wide-view.test.ts` (database never asked),
    `tests/unit/discovery-query.test.ts` (antimeridian, inverted boxes), `tests/e2e/api.spec.ts` (400 for the whole
    world and for a box across the antimeridian), `tests/e2e/world-map.spec.ts` and `map-results.spec.ts` (note, no
    cards, no `/api/shops` call). `map-results.spec.ts`'s "the view leaves the link" case now expects the note.
  - **AC3 (no tile below 11):** `tests/e2e/basemap.spec.ts` (world, Chicago, Buenos Aires).
  - **AC4 (size; JS; CLS):** `world.geojson` 170,703 B (52,005 gzip), `world-borders.geojson` 42,361 B (15,189),
    `world-labels.geojson` 17,550 B (2,003; fetched only with published countries). `pnpm budget` 0 (`/explore` 226.2 kB
    of 229.8 limit, `/` 224.0 of 232.0). CLS: `phone-shell.spec.ts` and `landscape.spec.ts` pass.
  - **AC5 (framing, plate):** `atlas-plate.tsx` unchanged. The old `maxBounds` and `minZoom: 5` were what placed Belgium
    on several screens (without them the landing at 1280x800 would open at zoom 4.74), so a first framing inside the
    old box still gets them and they are lifted at once (`lib/map/home.ts`). The live landing's BELGIUM label sits within
    0.5 px of the old limits' computed position at 1024, 1280x800, 1280x720, 1366, 1440 and 1920 wide.
  - **Commands:** `pnpm check` 0 (668 tests). `pnpm test:integration` 1: 564 passed, 9 skipped; the one failing file is
    `claim-documents` (ClamAV unhealthy, known). e2e world-map, map-results, basemap, explore, landing, map,
    map-select, api, phone-shell, landscape, locate, results-first, shop-profile, filters, unified-search, places at
    1440 and 390 light and dark and 1280 light: 0 (400 passed, 405 skipped). world-map, explore, landing, basemap,
    map-results at 1280, 768 and 360 light and dark plus the WebKit and Firefox journeys: 0 (137 passed).
    `publishing` project, `--no-deps`, one worker: 0 (22 passed). `pnpm build` 0. `pnpm test:db` not run (no SQL
    changed).
  - **For the owner:**
    - The methodology page still needs a statement that the map's borders are not authoritative political or legal
      boundaries (ADR-0012 §4); the words are owner copy.
    - The committed sheet is Natural Earth 1:110m: most small states and islands are missing and coasts are coarse at
      zoom 7 to 10. After landing, run the `World map sheet` workflow (1:50m, pinned commit and checksums), copy its
      three files over `public/map/world*.geojson`, run `pnpm test`, and record the new sizes.
    - New words in `messages/en/explore.json` (`wideView`, `wideViewTitle`, `wideViewBody`, `wideViewLeave`, four ocean
      names) are not approved copy.
    - Country names on the map come from `countries.name_en`, not from messages.
  - **Known limits:** names of neighbouring published countries can overlap at the widest zooms (09's country tags
    replace them); territories drawn inside their sovereign (GF, GP, MQ, BQ) are marked only with it; a 1 px line can
    show off east Scotland where the cut crosses a bay.
- **2026-12-01, review fixes** (same lane).
  - Below 1024 px the landing framed every first-page shop, so one shop outside the neighbourhood would have lost the
    approved framing: it now frames Belgium then (`landingFraming`, `lib/map/home.ts`), and "In this view" no longer
    counts a shop outside the neighbourhood in the first framing (`tests/unit/map-home.test.ts`).
  - A linked view too wide to search was still held to zoom 5 when inside the neighbourhood, so a phone opened zoomed
    in: not held now (`holdsHome`; `map-home.test.ts`, `tests/e2e/world-map.spec.ts` on phones).
  - `world-map.spec.ts` zooms out from Ghent beyond the neighbourhood (it fails with the lift of the bounds removed).
  - **Commands:** `pnpm check` 0 (671 tests). e2e, the whole non-publishing suite at 1440 and 390 light and dark: 0
    (782 passed, 470 skipped). `pnpm build` 0, `pnpm budget` 0 (`/` 224.2 kB of 232.0).
