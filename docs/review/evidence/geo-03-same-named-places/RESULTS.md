# Geo-expansion ticket 03: same-named places, 250,000-place benchmark

Run 2026-11-30 on the local Docker stack (PostgreSQL 18.7 with PostGIS, aarch64, Apple silicon; Node 26.13.1), with
migration 0051 as landed in the lane. Raw numbers: [`results.json`](results.json). Plans: [`plans.txt`](plans.txt).
Re-run:

```sh
pnpm exec vitest run --config docs/review/evidence/geo-03-same-named-places/vitest.config.mts
```

The run creates the scratch database `atlas_bench_geo03` on `127.0.0.1:55432` (all migrations through 0051, the labelled
fixtures, then [`generate.sql`](generate.sql)). It never touches the shared `atlas` database or any hosted database, and
it reads no `.env` file. The data is synthetic and labelled, as for ticket 02
([`../geo-02-place-lookup/RESULTS.md`](../geo-02-place-lookup/RESULTS.md)), with what ticket 03 reads added.

## Data set

| What | Count |
|---|---|
| Places | 250,005 (250,000 synthetic + 5 fixtures) |
| Place keys (`place_names` rows) | 499,504 (2.0 per place; 474,522 in ticket 02's run) |
| Distinct keys | 279,804 |
| Distinct postal codes | 62,717 |
| Countries | 43 (BE, NL, LU + 40 synthetic) |
| Country and region pairs | 1,003 (25 region names repeated in each of the 40 synthetic countries, and BE's 3) |
| Load time, 250,000 inserts with the name trigger and the postal rule trigger | 19.0 s (14.7 s in ticket 02's run) |

Changes from ticket 02's data set:

- **Same names:** 60 places are named Paris, 40 Portland and 120 Springfield, across the countries and their regions.
  The shared pool of 3,000 names (about 17 places each) stays.
- **Postal rules:** 26 countries read four digits (`review`), 6 read five digits (`review`, like US ZIP codes), and 8
  read four digits and two letters, compared by the digits (`place`, like NL). Each place's codes have its country's
  shape.
- **Population:** every place has one, log-uniform between about 150 and 3,300,000. Each place also has its source's
  id in `source_ref`.
- **Official names:** one place in ten has an official name in another language in `official_names`.

## Latency (one client, warm, as the app calls it)

Each operation runs the app's own code (`lib/gazetteer.ts` `withPlaces` and the parsers) as `atlas_public` over one
local connection. Ticket 02's cases are kept, so the two runs compare. The time includes the round trip to the local
database, but no network to Neon. This is the run after the two review rounds (migration 0051 as it stands); ticket 02's
unchanged region query, timed in both runs, took 9.4 ms here and 10.3 ms in ticket 02's, so the machine was comparable.

| Operation | n | p50 ms | p95 ms | Ticket 02 p50 / p95 | Plan (index use) |
|---|---|---|---|---|---|
| Name lookup (`resolvePlace`) | 2,000 | 0.89 | 1.16 | 0.47 / 0.61 | `place_names_pkey` index-only, then `places_pkey`, top 20 by population |
| Alias lookup | 2,000 | 1.01 | 1.29 | 0.55 / 0.64 | as name |
| Prefix, 2 letters | 2,000 | 2.55 | 5.03 | 1.76 / 3.88 | `place_names_pkey` range, index-only (population in the include), top 20 by population |
| Prefix, 3 letters | 2,000 | 1.21 | 2.46 | 0.69 / 1.73 | as above |
| Prefix, 4 letters | 2,000 | 1.03 | 1.42 | 0.57 / 0.68 | as above |
| Postal code, four digits | 2,000 | 1.02 | 1.53 | 0.53 / 0.63 | each country's rule once; `places_postal_codes` (GIN) per key; 20 in all |
| Slug | 2,000 | 0.87 | 1.10 | 0.44 / 0.51 | `places_slug_key` |
| Search box suggestions (`suggestNames`, 3 letters) | 2,000 | 1.38 | 2.66 | 0.72 / 1.79 | prefix |
| Nomination's place (`resolvePlace` + the place) | 1,000 | 0.89 | 1.25 | 0.44 / 0.55 | name |
| Place page (`findPlacePage`, through `publicDb`) | 2,000 | 0.90 | 1.38 | 0.45 / 0.88 | `places_slug_key`; names within the country; `place_names_pkey` for "same-named" |
| Explore text (`parseQuery`, "X print", "copy shop X") | 500 | 0.99 | 1.15 | 0.57 / 0.78 | 1 lookup per parse |
| Explore, twelve words naming no place | 200 | 1.41 | 1.57 | 0.78 / 0.91 | 1 lookup per parse |
| `/api/shops` text that names a place (`parseApiQuery`) | 500 | 0.96 | 1.17 | 0.48 / 0.60 | 1 lookup per parse |
| CSV import, 5,000 rows: place cells (`readPlacedRows`) | 10 | 192.2 | 203.8 | 130.1 / 133.6 | as below |
| CSV import, 5,000 rows: whole dry run (`previewImport`) | 3 | 261.2 | 271.0 | 213.0 / 221.3 | the lookup + `import_check` + `import_file_matches` |

New cases (ticket 03):

| Operation | n | p50 ms | p95 ms | Outcome |
|---|---|---|---|---|
| Paris, Portland or Springfield (`resolvePlace` + 5 labels) | 1,000 | 1.01 | 1.13 | suggestions only, most populous first (Springfield: 20 of 120, population descending, checked) |
| A shared-pool name of 10 to 40 places (same) | 1,000 | 1.01 | 1.13 | suggestions only |
| Suggestions for Pa, Po, Sp, Par, Por, Spr (`suggestNames`) | 1,000 | 2.20 | 3.66 | labelled, by population |
| A name with its region ("Paris, Region 20"), the 200 least populous same-named places | 200 | 1.63 | 1.90 | read by name and region in the database, beyond the 20 most populous |
| Postal code, five digits | 1,000 | 0.91 | 1.35 | 6 countries' rule |
| Postal code, four digits and two letters (`1234 AB`) | 1,000 | 0.93 | 1.08 | 8 countries' rule, compared by the digits |
| Postal code, four digits, with a view of Belgium (the search's country) | 1,000 | 1.81 | 2.27 | `country_at` once (BE's polygon, GiST), then the lookup with that country first |
| "Brussels 1000" and "1000 Brussels", no view | 500 | 2.11 | 2.54 | 2 rounds: the code's 20 most populous leave Belgium out, so it is looked up again with Belgium first |
| `1000` on a view of Belgium | 1 | | | Brussels |
| `1000` without a view | 1 | | | 20 suggestions (the cap, in all), never one place |
| A four-digit code across countries (`6387`) | 1 | | | 20 suggestions |
| Region filter values: `place_regions()` | 200 | 6.10 | 6.61 | 1,003 country and region pairs, by `places_country_region` |
| Region filter values: ticket 02's `distinct region` (replaced) | 30 | 9.35 | 10.97 | 28 names across countries, a parallel sequential scan of every place |

Every lookup is about 0.4 ms slower than in ticket 02's run. That is the price of the new reads: the postal rules come
from `countries` (each rule matched once per input with a digit), each input is also read as a label ("Paris, Texas",
only when it has a comma), each row carries its region, its country's name and its population, and each kind is ordered
by population before its cap. A postal code answers at most 20 places in all, the search's country first.

The import file has 6 names in 10, 2 aliases or official names, 1 postal code and 1 unknown name. Outcome: 2,274 rows
found one place, 2,226 were ambiguous (shared names and postal codes) and 500 were unknown. Changes that came out of
the runs, all in 0051 as it stands:

- **Country names once per lookup.** A join to `countries` per row became a nested loop over every country for each
  returned row; the lookup reads the names once as one map (`jsonb_object_agg`).
- **`country_at` once per lookup, and only when needed.** It first ran once per returned row, as a security definer
  function that is never inlined. It is `strict`, called once per lookup, and only when the map view is known and an
  input has a digit; a view of Belgium then adds about 0.8 ms (first run: 2.4 ms more).
- **No second lookup for the view's country.** The lookup already puts that country first, so a full answer without it
  means the country has none; only a place's own country (a code beside a place) is looked up again, with that country
  as the lookup's `search_country` (a query of its own in the next round), never by building text.
- **One index read per postal key.** Each key's places are read through `places_postal_codes` in a subquery the planner
  cannot flatten (`offset 0`); flattened, a small table was read whole instead.

## Region filter values

`lib/discovery/facets.ts` read `select distinct region from public.places`, a parallel sequential scan of every place
(9.4 ms p50 warm here; on a cold Neon compute it reads the whole table, 59 MB at this size). It now calls
`place_regions()`, a loose index scan of `places_country_region (country, region) where region is not null`: one probe
per country and region pair. For 1,003 pairs it read 2,295 buffers, all from that index (2.2 MB), and no page of
`places` (`Index Only Scan`, heap fetches 0; the plan is in `results.json`, `regionFacet.after.plan`). The values are
still cached for an hour per instance. `tests/unit/place-reads.test.ts` no longer allows the read.

## Concurrent requests

As in ticket 02's run: each client parses an Explore query from a mix of a name, a 3-letter prefix, a postal code and
"name print" (`withPlaces` + `parseQuery`), 200 parses per client, on a pool with one connection per client.

| Clients | Parses | p50 ms | p95 ms | max ms | Parses/s | Ticket 02 p50 / p95 / parses/s |
|---|---|---|---|---|---|---|
| 1 | 200 | 1.08 | 2.44 | 4.54 | 800 | 0.62 / 1.80 / 1,261 |
| 20 | 4,000 | 2.46 | 6.34 | 18.32 | 6,305 | 1.50 / 4.76 / 9,705 |
| 50 | 10,000 | 4.92 | 20.47 | 244.97 | 6,102 | 2.27 / 9.87 / 11,744 |

The 50-client maximum is one stall of 10,000 parses on a machine shared with other work (the run before it: 41.9 ms);
the p95 is the figure to compare.

## Plans

[`plans.txt`](plans.txt) holds `auto_explain` output (ANALYZE, BUFFERS) of `lookup_places`' own statement for each case
of ticket 02 and for a five-digit code, a code with letters and Springfield's 120 places. No case reads `places` or
`place_names` sequentially (the benchmark asserts it). The postal rules and the country names are read from
`countries`, a reference table of one row per country, sequentially by design. The last two plans are `country_at`'s:
with one coverage polygon the planner reads the table (4 buffers); with sequential reads off, the same call uses
`coverage_areas_boundary` (GiST, `&&` then `st_intersects`), as it will with a polygon per ready country. `tests/integration/place-lookup.test.ts` asserts the same for every case, in custom and
generic plans, and `tests/integration/same-named-places.test.ts` asserts `place_regions()` reads `places_country_region`
and no page of `places`. The instrumentation inflates the import plan's duration (every nested `place_key` call is
explained).

## Size

| Relation | Bytes | MB | Ticket 02 MB |
|---|---|---|---|
| Database (everything) | 250,549,951 | 238.9 | 197.3 |
| `places` total | 128,860,160 | 122.9 | 94.7 |
| `places` heap | 62,308,352 | 59.4 | 53.4 |
| `places` indexes | 66,502,656 | 63.4 | 41.3 |
| `places_pkey` | 9,494,528 | 9.1 | 9.3 |
| `places_slug_key` | 11,247,616 | 10.7 | 10.2 |
| `places_reference_point` (GiST, from 0011) | 16,760,832 | 16.0 | 16.0 |
| `places_postal_codes` (GIN) | 8,912,896 | 8.5 | 5.7 |
| `places_source_ref_key` (new, unique `(source_id, source_ref)`) | 17,702,912 | 16.9 | |
| `places_country_region` (new, partial) | 2,359,296 | 2.2 | |
| `place_names` total | 101,933,056 | 97.2 | 83.8 |
| `place_names` heap | 40,230,912 | 38.4 | 32.7 |
| `place_names_pkey` (key, place_id, include slug, population) | 46,325,760 | 44.2 | 36.9 |
| `place_names_place_id` | 15,327,232 | 14.6 | 14.2 |

Ticket 03 adds about 42 MB per 250,000 places, about 170 bytes per place: the four new columns (6 MB of heap), the
source id's unique index (17 MB, which a reload's upsert by source id needs), the region index (2 MB), the population in
`place_names` and its key, and the keys of official names (5 % more keys here). The postal index grew with the data set
(62,717 distinct codes instead of 10,000), not with the migration. With ticket 02's estimate of 3 keys per real place,
the gazetteer now takes about 1.2 KB per place: about 350 MB for the full scope's 290,000 places, still about a third of
Neon's Free plan (1 GB per project; see ticket 02's estimate and caveats on WAL and history).

## Rollback

[`rollback.sql`](rollback.sql), as a new migration would run it, dry-run in a rolled-back transaction on a scratch
database (`atlas_geo03`, 2026-11-30, after the review): exit 0; inside the transaction `lookup_places` answered with
0050's columns, the official-name keys were gone, the four new columns and `geo_reader` were gone; after it the database
was unchanged.
