# 03: Same-named places are told apart

**Wave:** 0 · International foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 01 (Country rules), 02 (Place lookup in the database)
**Sources:** ADR-0012 §5, §6 · D-084 §5 ("Search requirements"), §6 · FR-054.1–2 (v1.4) · FR-039 · FR-007 (region filter)
· D-045 · docs/GAZETTEER.md "Ambiguous names"

**What to build:** Places carry official names in any language, a population and their source's own id. When a name or
postal code fits several places, every suggestion says where it is ("Paris, Île-de-France, France", "Paris, Texas,
United States"), the most populous first, and none is picked silently. A bare postal code resolves in the search's
country, otherwise its suggestions name their country. Region filters are scoped by country. Shop and place URLs stay
stable when a source is updated.

**Demo:** With labelled fixtures: "Paris" gives France and Texas, France first, and no match; "Portland" gives Oregon and
Maine; "Limburg" as a region filter gives the Belgian and the Dutch one; "1000" on a view of Belgium finds Brussels, and
with no place or view gives Brussels and Sofia, each with its country; `3011 AB` and `9000` follow their countries'
formats.

## Boundaries
- **In:** the `places` migration (`official_names jsonb`, `population`, `source_ref` unique per source;
  `places_official_name` counting `official_names`; `places_postal_codes_format` as a generic shape); official and
  commonly searched alternative names matched; the slug rule for new places (`paris`, then `paris-texas-us`, then the
  source id; existing slugs never change, a reload keeps them); labelled, population-ordered suggestions on Explore, the
  suggest API, the nomination form, the import preview and API errors; the search country for postal codes (the searched
  place, else the country of the map view's centre); country-scoped region filter ids, Belgian ids kept.
- **Out:** real places (04); address lines and units (12).

## Acceptance criteria
- [ ] Existing rows, URLs and their tests are unchanged; the new columns are nullable or defaulted.
- [ ] Paris (FR, US-TX) and Portland (US-OR, US-ME) give labelled suggestions in population order and never resolve
      to one place by population alone.
- [ ] A region name used in two countries gives two filter values; `region=flemish-region` still filters
      (`tests/e2e/filters.spec.ts:161`).
- [ ] FR-054.2's table test passes with Belgium as the search's country; an ambiguous postal code without a context
      returns suggestions labelled with their country and never a match.
- [ ] Country-specific postal formats are read per the country's rule (NL `3011 AB`, BE `9000`, a `review` fixture).
- [ ] Official and alternative names in other languages and scripts match (fixture rows with `official_names`).
- [ ] A reload that renames a place keeps its slug and its URLs (test with a changed `source_ref` row).
- [ ] The slug rule has a unit test for a free name, a taken name and a taken qualified name.
- [ ] Rollback note for the migration.
- [ ] The region filter's values come from an indexed or cheap read, scoped by country: today
      `lib/discovery/facets.ts` runs `select distinct region from public.places` (a parallel scan of every place, 10.3
      ms p50 warm at 250,000 places locally, 6,834 pages; on a cold Neon compute it reads the whole table) once per
      instance per hour. Replace it (for example a country-and-region table kept by the loader, or an index the query
      can use) and drop it from `tests/unit/place-reads.test.ts`'s allowlist (ticket 02 review, D-084 §15).
- [ ] New name columns go into `place_keys(place)` (migration 0050) with the keys rebuilt in the same migration;
      population order and labels change `lookup_places` (each kind is capped at 20 by slug today: order by population
      before the cap, and carry population in `place_names` as the slug is, so a short prefix stays index-only).

## Verification
- `pnpm test:integration` (gazetteer, discovery, nominations, imports); `pnpm test:e2e` (search, filters, add-shop,
  places).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** updated for D-084 §5 and §6 (Paris, Portland, repeated region names, ambiguous postal codes, stable
  URLs; population orders but never resolves); `ready-for-agent` by the owner's §5.
