# 03: Same-named places are told apart

**Wave:** 0 · International foundation · **Size:** M
**Status:** in-progress (lane `geo-03-same-named-places`, not landed)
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
- [x] Existing rows, URLs and their tests are unchanged; the new columns are nullable or defaulted.
- [x] Paris (FR, US-TX) and Portland (US-OR, US-ME) give labelled suggestions in population order and never resolve
      to one place by population alone.
- [x] A region name used in two countries gives two filter values; `region=flemish-region` still filters
      (`tests/e2e/filters.spec.ts:161`).
- [x] FR-054.2's table test passes with Belgium as the search's country; an ambiguous postal code without a context
      returns suggestions labelled with their country and never a match.
- [x] Country-specific postal formats are read per the country's rule (NL `3011 AB`, BE `9000`, a `review` fixture).
- [x] Official and alternative names in other languages and scripts match (fixture rows with `official_names`).
- [x] A reload that renames a place keeps its slug and its URLs (test with a changed `source_ref` row).
- [x] The slug rule has a unit test for a free name, a taken name and a taken qualified name.
- [x] Rollback note for the migration.
- [x] The region filter's values come from an indexed or cheap read, scoped by country: today
      `lib/discovery/facets.ts` runs `select distinct region from public.places` (a parallel scan of every place, 10.3
      ms p50 warm at 250,000 places locally, 6,834 pages; on a cold Neon compute it reads the whole table) once per
      instance per hour. Replace it (for example a country-and-region table kept by the loader, or an index the query
      can use) and drop it from `tests/unit/place-reads.test.ts`'s allowlist (ticket 02 review, D-084 §15).
- [x] New name columns go into `place_keys(place)` (migration 0050) with the keys rebuilt in the same migration;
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
- **2026-11-30 (Claude, lane `geo-03-same-named-places`, not landed; `/code-review` not run yet):** implemented
  test-first.
  - **Schema:** `db/migrations/0051_same_named_places.sql`. `places` gains `official_names jsonb not null default '{}'`
    (language → name; shape checked: an object of non-empty strings under two- or three-letter codes), `population`
    and `source_ref` (unique with `source_id`); `places_official_name` counts `official_names`;
    `places_postal_codes_format` is a generic shape (upper-case letters and digits, hyphen-separated runs). No
    existing row changes. `place_keys` reads `official_names`, and the keys are rebuilt in the migration;
    `place_names` carries `population` in its primary key's include; `place_names_sync` keeps it (an unchanged key is
    still neither written nor locked). `lookup_places` is dropped and created again (grant again): each row gains
    `region`, `country_name` and `population`, each kind is ordered by population, then slug, before its cap of 20, and
    a postal code is read by every country's rule from `countries` (pattern, then the `postal_key` part; the key part
    alone too, so NL `3011` still finds Rotterdam), at most 20 places per country. `place_regions()` (loose index scan
    of the new `places_country_region`) gives the region filter's (country, region) pairs. `listing_matches` (0048's,
    same signature) compares `<country>:<region>`. `country_at(lng, lat)`, as ranking_reader like 0032's `place_point`
    (atlas_public has no PostGIS), gives the country whose coverage polygon holds a point; ranking_reader reads
    `coverage_areas`. Rollback: `docs/review/evidence/geo-03-same-named-places/rollback.sql`, dry-run in
    `begin … rollback` on a scratch database (exit 0; the database unchanged afterwards). Dropping the three columns
    loses data, so the rollback says the owner decides.
  - **Code:** `lib/places.ts`: `Place` gains `region` and `country_name`; `placeLabel` ("Paris, Texas, United States")
    and `placeWhere`; an answer says whether it is a `postal` code; `Places.country` is the search's country.
    `resolvePlace`, `findPlace` and `exactPlaces` keep a postal code's places in the search's country when it has any
    (else all, so `1000` without a context suggests Brussels and Sofia), keep every place of a name (population orders,
    never resolves), and read a label back: "Paris, Texas" or "Paris, United States" names that place when the whole
    text names none (asked in the same lookup). `newPlaceSlug` (the slug rule for ticket 04's loader). `withPlaces(db,
    read, view?)` reads the view centre's country in the same query (`(select country_at($3, $4))`, once). The
    search's country: Explore and `/api/shops` pass their `bbox`; in a search, a postal code after a place is read in
    that place's country ("Brussels 1000"). Labels: Explore's "Did you mean" (joined with "; "), the search box
    (`suggestNames`), the nomination form, an import problem (at most 5, "; ") and `/api/shops`' error (`labels` beside
    the slugs); a place page shows its region and country under its title (`findPlacePage` returns `where`). Regions:
    `lib/discovery/facets.ts` reads `place_regions()`; `regionOptions` keeps Belgian ids (`flemish-region`) and gives
    any other country's region its code (`limburg-nl`); labels name the country once regions span several countries;
    `searchFor` sends `<country>:<name>`.
  - **Evidence per criterion:**
    - Existing rows, URLs and tests: no row changes (new columns defaulted or nullable); the URL and resolution tests
      pass unchanged (`place-lookup`, `gazetteer`, `discovery`, `unified-search`, `nominations`, the e2e specs below).
      Changed on purpose, display only: a suggestion's label now says where it is (explore.spec.ts "Brussels,
      Brussels-Capital Region, Belgium", unified-search.spec.ts and phone-shell.spec.ts `/^Ghent, Flemish Region,
      Belgium\s*Place$/`, nominations.test.ts, suggest.test.ts, import-rows.test.ts), `findPlacePage` returns `where`
      (place-lookup.test.ts), `searchFor` sends `BE:Flemish Region` (discovery-query.test.ts, discovery.test.ts), the
      plan test allows `countries` (one row per country) to be read whole, and gazetteer.test.ts's malformed postal
      code is `9000 ab` (`90000` is a valid five-digit shape now; each country's format is its rule's).
    - Paris and Portland: `tests/integration/same-named-places.test.ts` ("same names in several places"): France then
      Texas, Oregon then Maine, labelled, no match; the benchmark checks Springfield's 20 of 120 come in population
      order.
    - Region filters: same file ("region filters by country"): `limburg` (BE) and `limburg-nl` (NL), each finding only
      its country's shop; `tests/unit/facet-options.test.ts`; `region=flemish-region` still filters
      (`tests/e2e/filters.spec.ts:161` passes).
    - FR-054.2 with Belgium as the search's country, and `1000` without a context: same file ("postal codes by
      country"): with a view of Belgium the table holds and `1000` is Brussels; without one, `1000` suggests Sofia and
      Brussels, each labelled with its country, never a match; the same through `parseQuery` and `parseApiQuery`.
    - Postal formats: same file: NL `3011 AB`, `3011ab`, `3011`; BE `9000`; US codes under the `review` rule (`75460`,
      `97201`, `04101`), `99999` nothing; the benchmark's three rules.
    - Official and alternative names: same file: "София", "софия", "Sofiya"; `db/tests/place_names.test.sql` (an
      official name in Greek gives a key; every key carries the population); a place with only `official_names` is
      accepted, one with none or an empty one is refused.
    - Stable URLs: same file ("stable URLs across source updates"): a reload matched by `(source_id, source_ref)`
      renames the place and keeps `snp-reload`, its page and the new name's lookup; a second row with the same source
      id is refused.
    - Slug rule: `tests/unit/places.test.ts` ("a new place's slug": free, taken, taken qualified).
    - Rollback: above.
    - Region read: `tests/unit/place-reads.test.ts` no longer allows `lib/discovery/facets.ts`; same-named-places
      asserts `place_regions()` uses `places_country_region` and no sequential scan of `places`; benchmark: 5.9 ms
      p50 for 1,003 pairs from a 2.2 MB index, against 9.0 ms for ticket 02's scan of every place.
    - Name columns and lookup order: 0051 (`place_keys`, the rebuild, `place_names.population`, `lookup_places`);
      pgTAP `place_names.test.sql`; `public_access.test.sql` allowlists (the three new places columns for the six
      roles that read places, `place_names.population` for atlas_public and place_indexer, ranking_reader on
      `coverage_areas`, atlas_public executing `country_at` and `place_regions`).
  - **Benchmark:** `docs/review/evidence/geo-03-same-named-places/RESULTS.md` (generator with Paris ×60, Portland ×40,
    Springfield ×120, three postal rules, populations, official names, 1,003 country and region pairs; raw
    `results.json`, `plans.txt`). Every lookup is about 0.2 ms slower than in ticket 02's run (name 0.67 ms p50, 2-letter
    prefix 2.1 ms, postal 0.92 ms, a 5,000-row import's place cells 184 ms); the database is 239 MB (197 MB in 02's).
    Two fixes came out of it: country names read once per lookup as a map, and `country_at` once per lookup.
  - **Behaviour changes (reviewed above):** a postal code answers at most 20 places per country (02: 20 in all); an
    input that fits no country's postal rule is read as a name (02's rule was any four digits with optional letters:
    `9000AB` no longer finds Ghent, since it is no BE code and no NL place has 9000); an import problem lists at most 5
    places (02: 20); a nomination's suggestions are labels a visitor can type back.
  - **Docs:** `docs/GAZETTEER.md` ("What a place holds", "Ambiguous names", "Place lookup").
  - **Checks (2026-11-30, local; 0051 applied to the shared `atlas` with `pnpm db:migrate`):** `pnpm check` exit 0
    (62 files, 517 unit tests); `pnpm test:db` exit 0 (10 files, 93 tests); `pnpm test:integration` exit 1: 49 of 50
    files, 508 passed, 9 skipped, only `claim-documents` failed (the local ClamAV container answers "unexpected
    version"); `pnpm build` exit 0; `pnpm budget` exit 0 (`/explore` 225.5 of 229.8 kB). e2e: explore, unified-search,
    filters, places, add-shop, imports, api, phone-shell, backend-failure and results-first on 1440x900-light and
    390x844-dark: exit 0, 101 passed, 49 skipped; the same specs with imports-publishing and nomination-publishing on
    every project (the publishing project pulls in the suite): exit 1, 1,715 passed, 1 failed, 1,420 skipped, 2 did not
    run. The one: `claims.spec.ts:38` (the profile's text read once before and once after its map loads); it fails 3
    of 3 the same way with this lane unapplied (main and `fix/remove-em-dashes`), so it is not this change.
    Benchmark run as above (exit 0). Rollback dry-run exit 0.

