# 12: Units and regional addresses

**Wave:** 0 · International foundation · **Size:** S
**Status:** done (landed on lane `geo-12-units-and-addresses`; see docs/review/LANE-LOG.md)
**Blocked by:** 01 (Country rules), 03 (Same-named places)
**Sources:** ADR-0012 §6, §8 · D-084 §6, §8 · ADR-0005 §4 (the shown distance is the ranking distance) · D-045 (radius
steps) · FR-014 (profile address) · FR-039 (schema markup)

**What to build:** Distances and the radius steps show in miles for the US, GB, PR and VI (10, 20, 40 mi, then
everywhere) and in km elsewhere, Canada included. Storage, ranking and the `radiusKm` API stay in km; the unit changes
only the display and the selected radius. A search that spans countries takes its unit from its anchor (the searched
place, else the country of the map view's centre), else km. The address line names the region where the country needs it
("Portland, Oregon 97201 · United States"); no street address is stored.

**Demo:** Search a labelled Portland, Oregon fixture: cards read "≈ 6.2 mi · approximate", the scope control offers 10,
20 and 40 mi, the profile reads "Portland, Oregon 97201 · United States"; search Ghent and Toronto fixtures: km, as now;
pan a map view centred on Belgium that also shows France: km.

## Boundaries
- **In:** `countries.distance_unit` and `address_format` read by the card (`components/discovery/shop-card.tsx:22-23,
  66`), the scope control and notes on Explore, the profile (`app/shops/[slug]/page.tsx:116`) and JSON-LD
  (`lib/shops/json-ld.ts:33-38`, `addressRegion`); mile steps converted to km for the query; the anchor rule.
- **Out:** a unit preference for visitors (only if it proves useful, D-084 §8); the API's `radiusKm` contract; ranking.

## Acceptance criteria
- [x] Ranking and order are identical for a mile search and the same search in km (integration test).
- [x] Mile distances round as the km ones do; the shown number is the ranking distance in the shown unit.
- [x] The unit of a multi-country view follows the anchor rule, deterministically (unit test).
- [x] BE, NL and LU address lines and JSON-LD are byte-identical to today.
- [x] `/api/shops` accepts and returns km as documented.

## Verification
- Unit tests (formatting, the anchor rule); `pnpm test:integration` (discovery); `pnpm test:e2e` (explore, profile,
  filters).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** moved to Wave 0 ("international phone and address infrastructure") and updated for D-084 §8 (miles for
  US, GB, PR, VI; Canada in km; 10, 20, 40 mi; the anchor rule).
- **2026-11-30, implementation** (lane `geo-12-units-and-addresses`; not landed, no `/code-review` yet; no schema change).
  - **Built:** `lib/discovery/query.ts` (units, the 10/20/40 mi steps, the anchor rule, distance format; `unit` is read
    from the searched place and never put in the link), Explore, the cards, place pages and the phone filter sheet;
    `countries.distance_unit` through `lib/countries.ts`; the profile line and JSON-LD `addressRegion` from
    `countries.address_format` (`addressLine`, `lib/places.ts`).
  - **Ranking (AC1):** `tests/integration/units.test.ts` (each mile step returns the same shops, order and distances as
    the same km radius).
  - **Rounding and shown distance (AC2):** `tests/unit/units.test.ts`, integration above ("6.2 mi" for 9.98 km).
  - **Anchor rule (AC3):** `tests/unit/units.test.ts`; the view centre's country in the integration test.
  - **BE, NL, LU (AC4):** `tests/unit/units.test.ts`, `tests/unit/profile-json-ld.test.ts`, integration above (Ghent's
    line and `address` JSON as before; the three countries share the format and name no region).
  - **API (AC5):** `/api/shops` unchanged; integration above (`radiusKm=32` in, km out, default 15).
  - **Demo:** `tests/e2e/units-publishing.spec.ts` (labelled fixtures it adds and deletes: Portland, Oregon, Toronto;
    Ghent; a view centred on Belgium; 390 sheet count with axe and overflow). The card reads "≈ 6.2 mi · approximate
    (city-level location)".
  - **Commands:** `pnpm check` 0. `pnpm test:integration` 1: 563 passed, 9 skipped; the one failing file is
    `claim-documents` (ClamAV unhealthy, known). e2e explore, profile, shop-profile, filters, locate, places,
    map-results, unified-search at 1440 and 390 light: 0 (107 passed, 37 skipped). `publishing` project, `--no-deps`:
    0 with one worker (22 passed); in parallel `report-publishing` failed with and without this ticket's spec (its
    "profile unchanged" check), and `publishing.spec` once. `pnpm build` 0, `pnpm budget` 0. `pnpm test:db` not run (no
    SQL changed).
  - **Not tested:** dark mode, 360, 768 and 1280 wide, WebKit and Firefox.
  - **Open points:**
    - Mile steps ask the database in whole km, rounded down (16, 32, 64): a shop in the last 100 to 400 m of a step
      counts as further away. Exact steps need a migration of the search functions' `within_km`.
    - The API's largest radius stays 60 km, so at 40 mi the phone filter sheet reads "Show results" without a count
      after a change. Its default stays 15 km; Explore's in miles countries is 16 km.
    - `content/pages/methodology.md` still names 15, 30 and 60 km only: it needs approved copy for the mile steps before
      a miles country publishes.
    - Country rows default to km and have no region format: tickets 11, 14 and 15 must set `distance_unit` and
      `address_format` for US, PR, VI and GB (and CA's format, ticket 13).
    - The live map is still clamped to Benelux (ticket 18), so no US map framing was checked.
