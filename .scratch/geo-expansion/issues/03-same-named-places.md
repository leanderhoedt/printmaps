# 03: Same-named places are told apart

**Wave:** 0 · Groundwork · **Size:** M
**Status:** needs-triage
**Blocked by:** 01 (Country rules), 02 (Place lookup in the database)
**Sources:** ADR-0012 §4, §5 · FR-054.1–2 · FR-039 · FR-007 (region filter) · D-045 · docs/GAZETTEER.md "Ambiguous names"

**What to build:** Places can carry official names in any language, a population and their source's own id. When a name
or postal code fits several places, every suggestion says where it is ("Paris, Île-de-France, France", "Paris, Texas,
United States"), the most populous first. A bare postal code resolves in the country the visitor is already searching
in, and otherwise offers suggestions labelled with their country. Region filters are scoped by country.

**Demo:** With labelled fixtures Paris (FR), Paris (US), Brussels and Sofia: type "Paris" (two labelled suggestions,
France first); type "1000" on a view of Belgium (Brussels); type "1000" with no place or view (Brussels and Sofia,
each with its country).

## Boundaries
- **In:** the `places` migration (`official_names jsonb`, `population`, `source_ref` unique per source;
  `places_official_name` also counting `official_names`); the slug rule for new places (`paris`, then
  `paris-texas-us`, then the source id; existing slugs never change); labelled, ordered suggestions on Explore, the
  suggest API, the nomination form, the import preview and API errors; the search context for postal codes (the searched
  place's country, else the coverage area containing the map view's centre); region filter ids scoped by country for new
  countries, Belgian ids kept.
- **Out:** loading real places (04); address lines with regions (12).

## Acceptance criteria
- [ ] Existing rows and their tests are unchanged; the new columns are nullable or defaulted.
- [ ] The slug rule has a unit test for a free name, a taken name and a taken qualified name.
- [ ] Every surface that lists place suggestions shows region and country, in population order.
- [ ] FR-054.2's table test passes with Belgium as the search's country; without a context, `1000` returns labelled
      suggestions and never a match.
- [ ] `region=flemish-region` still filters (`tests/e2e/filters.spec.ts:161`); a region name in two countries gives two
      filter values.
- [ ] Rollback note for the migration.

## Verification
- `pnpm test:integration` (gazetteer, discovery, nominations, imports); `pnpm test:e2e` (search, filters, add-shop).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
