# 03: Same-named places are told apart

**Wave:** 0 · International foundation · **Size:** M
**Status:** done (landed on lane `geo-03-same-named-places`; see docs/review/LANE-LOG.md)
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
- **In:** the `places` migration (`official_names jsonb`, `population`, `source_ref` unique per source, `region_code`;
  `places_official_name` counting `official_names`; `places_postal_codes_format` as a generic shape); official and
  commonly searched alternative names matched; the slug rule for new places (`paris`, then `paris-texas-us`, then the
  source id; existing slugs never change, a reload keeps them); labelled, population-ordered suggestions on Explore, the
  suggest API, the nomination form, the import preview and API errors; the search country for postal codes (the searched
  place, else the country of the map view's centre); country-scoped region filter ids, Belgian ids kept; a place page's
  region and country under its title, and its region in the title of a same-named place (added by the review: they tell
  same-named places apart).
- **Out:** real places (04); address lines and units (12).

## Acceptance criteria
- [x] Existing rows and URLs are unchanged, and the new columns are nullable or defaulted. Existing tests changed only
      in display text or by the reviewed `9000 AB` correction (listed under `## Comments`, review round): suggestion and
      ambiguity labels (explore, unified-search and phone-shell e2e; nominations, suggest, import-rows), the place
      page's `where`, region filter values sent as `<country>:<region>` (discovery-query, discovery), the API's message
      "No place has this name or postal code." (discovery-query), gazetteer.test.ts's malformed code (`9000 ab`: `90000`
      fits the generic shape, and a BE place's five digits are now refused by the country's rule), and in
      place-lookup.test.ts the plan test (it allows `countries`, one row per country, to be read whole, and finds the
      lookup's statement by its new first line, `with country_names as`) and the grant check (`lookup_places` has a
      fourth argument, `search_country`).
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
  - **Behaviour changes** *(the per-country cap and the import's 5 are superseded by the review round below: 20 in all,
    the search's country first; an import lists up to 20)*: a postal code answers at most 20 places per country (02: 20 in all); an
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

- **2026-11-30 (Claude, review round on the same lane, not landed):** the two-axis review's points, fixed in 0051 itself
  (not landed, on no hosted database; the shared local database was rolled back with the previous rollback's
  statements and migrated again).
  - **`country_at` (standards):** its own owner `geo_reader` (NOLOGIN, no BYPASSRLS; reads `coverage_areas (country,
    boundary)` only, usage on `extensions` for PostGIS); ranking_reader's coverage grant and policy are gone. ADR-0007
    exception note (inline in 0051 and dated in ADR-0007's amendment), `docs/review/ADR-0007-SECURITY-REVIEW.md`
    addendum; pgTAP allowlists and the owner-role attribute pin. GiST index `coverage_areas_boundary`. Called only when
    a parser reported a view and an input has a digit, once per read. Overlapping polygons give no country, never a
    silent pick (same-named-places: an overlapping fixture polygon makes `1000` on a view of Brussels ambiguous).
  - **Suggestions use the search's country:** the box sends its page's `place` and `bbox` (`lib/discovery/suggest-url.ts`,
    unit test); `/api/search/suggest` takes the place's country, else the view's (integration: `1000` on a view of
    Belgium or beside Ghent suggests Brussels; alone, Sofia first); e2e `unified-search.spec.ts` checks the request.
  - **Order independence:** a search read with a place is read again in that place's country, kept when it finds the
    same place: "1000 Brussels" and "Brussels 1000" both give Brussels, with no view, a view of Belgium or of the
    Netherlands (integration).
  - **Same-named places told apart in full:** a place page's title and metadata name its region when another place has
    its name ("Print shops in Paris, Texas"; Ghent's title unchanged); a qualified name is read in the database by name
    and region, region code, country code or country name, so "Springfield, Illinois" is found when 21 Springfields
    are more populous; a nullable `region_code` ("Portland, OR", "Portland, ME"), which ticket 04 fills (criterion
    added there).
  - **Postal cap:** 20 places in all per code, the search's country first, then population (`search_country`,
    `lookup_places`' new fourth argument); a code beside a place asks "1000, BE" only when the 20 leave that country out
    (integration with 21 more populous BG places sharing `1000`).
  - **Imports:** an ambiguous cell lists every place the lookup gave (at most 20, as in 02).
  - **`9000 AB`:** kept as a reviewed correction, recorded here and in docs/GAZETTEER.md: it now matches the write path
    (check_shop_place refuses "9000 AB" for a Ghent shop); regression test in same-named-places. AC1 reworded to list
    the tests that changed; the plan test says why `countries` may be read whole.
  - **Nominations:** a criterion in ticket 08 (a country for a nomination's place, so a Benelux `1000` stays one place).
  - **Cheap points:** one `labelOf(slug, places)` for the four label sites, and the API's `labels` keep one entry per
    slug; 0048's `listing_matches` is unchanged and the three search functions pass it `<country>:<region>` from the
    place they already join; the parsers report the view they read (`Places.view`), so the bbox is read once, by the
    parser; the Belgian region ids are documented in code as ADR-0012 §6's rule (a country flag would serve one country
    forever); `regionSlug` uses the place slug rule (`slugify`, ASCII; Belgian ids unchanged); `newPlaceSlug` throws
    when its last choice is taken too; docs/03-ARCHITECTURE.md documents `labels`; the API says "No place has this name
    or postal code." and "place takes a place name…"; list separators come from `messages.lists.placeSeparator`.
  - **Postal codes checked per country:** trigger `places_postal_codes_rule` (owner §6): BE `35000`, NL `6211AB`, LU
    `L-1009` and a five-digit country's `9720` are refused, with the country's name; the migration checks the codes
    already loaded.
  - **Benchmark re-run:** RESULTS.md (name 0.91 ms p50, 2-letter prefix 2.3 ms, postal 1.07 ms, a qualified name
    beyond the top 20 1.5 ms, a code beside a place 2.2 ms with its second lookup, 5,000 import cells 215 ms, regions
    6.2 ms; about 0.4 ms more per lookup than ticket 02).
  - **Checks after the review (2026-11-30, local):** `pnpm check` exit 0 (63 files, 518 unit tests); `pnpm test:db`
    exit 0 (10 files, 93 tests); `pnpm test:integration` exit 1: 49 of 50 files, 513 passed, 9 skipped, only
    `claim-documents` (ClamAV "unexpected version"); `pnpm build` exit 0; `pnpm budget` exit 0 (45 routes, `/explore`
    225.6 of 229.8 kB); e2e, the 10 specs on 1440x900-light and 390x844-dark: exit 0, 103 passed, 49 skipped (a first
    run had 1 failure, `unified-search.spec.ts:103` waiting for a suggestion after a page load; it passed 3 of 3 on a
    repeat and in the rerun); benchmark exit 0; rollback dry-run exit 0.
- **2026-11-30 (Claude, final review round on the same lane, not landed):** the re-review's last points, in 0051 itself
  (the shared local database rolled back and migrated again).
  - **The searched place wins in either order:** `readSearch` reads in no country first; a place it names then gives
    its country to a second reading (kept when it finds the same place); text that names no place reads its codes in
    the view's country. On a view of a synthetic country whose place lists `1000` (as Lausanne does), "1000 Brussels"
    and "Brussels 1000" both give Brussels and `1000` alone the view's place (same-named-places). The reading itself
    is a module function, `readRuns`, instead of a closure.
  - **The postal rule fails closed:** a writer that cannot see the place's countries row is refused
    (`foreign_key_violation`), never skipped; pgTAP `place_names.test.sql` (a writer with select on countries and no
    row visible).
  - **One definition each:** `postal_fits(code, countries)` (the trigger and the check of existing rows) and
    `place_within(quals, region, region_code, country, country_name)` (the postal and name branches; atlas_public
    executes it, pgTAP allowlist).
  - **Place pages:** a same-named place's title is its label (`placeTitle`: "Print shops in Paris, Texas, United
    States"), one label shape.
  - **The country is a lookup parameter:** `Places.exact(input, country)`; `withPlaces` looks such inputs up with that
    country as `search_country`, in a query of its own in the same round; no "input, country" text is built. No
    non-null assertions on the view.
  - **Docs:** ADR-0007's owner map names `geo_reader`; ADR-0012 §5 lists `region_code`; the In list names
    `region_code`; AC1 lists place-lookup.test.ts's two changes; docs/GAZETTEER.md records the known limit (two
    same-named places in one region share a label and a qualified name, which stays suggestions, never a silent
    pick) and that the searched place wins; ticket 04 gains a dry-run criterion reporting such collisions per
    country, and its postal criterion names `postal_fits` and the RLS policy the loader needs.
  - **Nits:** the geo_reader allowlist row in order; search-form.tsx's comment wrapped; `plans.txt` ends with
    `country_at`'s plans (one polygon: a read of the table; sequential reads off: `coverage_areas_boundary`, GiST).
  - **Checks (2026-11-30, local):** `pnpm check` exit 0 (63 files, 518 unit tests); `pnpm test:db` exit 0 (10 files,
    94 tests); same-named-places, place-lookup and gazetteer integration exit 0 (3 files, 71 tests); e2e explore,
    unified-search and places on 1440x900-light and 390x844-dark exit 0 (38 passed, 10 skipped; a first run failed
    `unified-search.spec.ts:103` once, its box typed into before the new page's box came alive, which passes 6 of 6
    alone and in the rerun); benchmark exit 0 (RESULTS.md refreshed); rollback dry-run exit 0.
