# 12: Units and regional addresses

**Wave:** 0 · International foundation · **Size:** S
**Status:** needs-triage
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
- [ ] Ranking and order are identical for a mile search and the same search in km (integration test).
- [ ] Mile distances round as the km ones do; the shown number is the ranking distance in the shown unit.
- [ ] The unit of a multi-country view follows the anchor rule, deterministically (unit test).
- [ ] BE, NL and LU address lines and JSON-LD are byte-identical to today.
- [ ] `/api/shops` accepts and returns km as documented.

## Verification
- Unit tests (formatting, the anchor rule); `pnpm test:integration` (discovery); `pnpm test:e2e` (explore, profile,
  filters).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** moved to Wave 0 ("international phone and address infrastructure") and updated for D-084 §8 (miles for
  US, GB, PR, VI; Canada in km; 10, 20, 40 mi; the anchor rule).
