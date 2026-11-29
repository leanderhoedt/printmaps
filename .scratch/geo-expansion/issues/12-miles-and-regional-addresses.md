# 12: Miles and regional addresses

**Wave:** 3 · US and Canada (GB if the owner chooses miles there) · **Size:** S
**Status:** needs-triage
**Blocked by:** 03 (Same-named places)
**Sources:** ADR-0012 §5 · ADR-0005 §4 (the shown distance equals the ranking distance) · D-045 (radius steps) · FR-014
(profile address) · FR-039 (schema markup)

**What to build:** Where the searched place's country counts in miles, distances and the radius steps show in miles;
everywhere else they stay in km. The address line names the region where the country needs it ("Portland, Oregon
97201 · United States"), and the profile's structured data says the same.

**Demo:** Search a labelled Portland, Oregon fixture: cards read "≈ 6.2 mi · approximate", the scope control offers mile
steps, the profile reads "Portland, Oregon 97201 · United States"; search Ghent: nothing changes.

## Boundaries
- **In:** `countries.distance_unit` and `address_format` read by the card (`components/discovery/shop-card.tsx:22-23,
  66`), the scope control and notes on Explore, the profile (`app/shops/[slug]/page.tsx:116`) and JSON-LD
  (`lib/shops/json-ld.ts:33-38`, `addressRegion`); mile steps chosen by the owner, converted to km for the query.
- **Out:** the shops API's `radiusKm` (stays km; it is a contract); ranking (unchanged, km inside).

## Owner blockers
- The mile steps (proposal: 10, 20, 40 mi, then everywhere) as an amendment of D-045; whether GB uses miles.

## Acceptance criteria
- [ ] Ranking and order are identical for a mile country and the same search in km (integration test).
- [ ] Mile distances round as the km ones do; the shown number is still the ranking distance.
- [ ] BE, NL and LU address lines and JSON-LD are byte-identical to today.
- [ ] `/api/shops` accepts and returns km as documented.

## Verification
- Unit tests (formatting); `pnpm test:integration` (discovery); `pnpm test:e2e` (explore, profile, filters).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
