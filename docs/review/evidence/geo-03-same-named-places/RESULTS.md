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
| Load time, 250,000 inserts with the name trigger | 16.5 s (14.7 s in ticket 02's run) |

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
database, but no network to Neon.

| Operation | n | p50 ms | p95 ms | Ticket 02 p50 / p95 | Plan (index use) |
|---|---|---|---|---|---|
| Name lookup (`resolvePlace`) | 2,000 | 0.67 | 0.91 | 0.47 / 0.61 | `place_names_pkey` index-only, then `places_pkey`, top 20 by population |
| Alias lookup | 2,000 | 0.80 | 1.01 | 0.55 / 0.64 | as name |
| Prefix, 2 letters | 2,000 | 2.10 | 4.50 | 1.76 / 3.88 | `place_names_pkey` range, index-only (population in the include), top 20 by population |
| Prefix, 3 letters | 2,000 | 0.95 | 2.15 | 0.69 / 1.73 | as above |
| Prefix, 4 letters | 2,000 | 0.80 | 1.20 | 0.57 / 0.68 | as above |
| Postal code, four digits | 2,000 | 0.92 | 1.05 | 0.53 / 0.63 | each country's rule once; `places_postal_codes` (GIN), top 20 per country |
| Slug | 2,000 | 0.67 | 0.74 | 0.44 / 0.51 | `places_slug_key` |
| Search box suggestions (`suggestNames`, 3 letters) | 2,000 | 1.04 | 2.24 | 0.72 / 1.79 | prefix |
| Nomination's place (`resolvePlace` + the place) | 1,000 | 0.70 | 1.03 | 0.44 / 0.55 | name |
| Place page (`findPlacePage`, through `publicDb`) | 2,000 | 0.64 | 1.16 | 0.45 / 0.88 | `places_slug_key`; names within the country |
| Explore text (`parseQuery`, "X print", "copy shop X") | 500 | 0.75 | 0.90 | 0.57 / 0.78 | 1 lookup per parse |
| Explore, twelve words naming no place | 200 | 1.08 | 1.16 | 0.78 / 0.91 | 1 lookup per parse |
| `/api/shops` text that names a place (`parseApiQuery`) | 500 | 0.73 | 0.92 | 0.48 / 0.60 | 1 lookup per parse |
| CSV import, 5,000 rows: place cells (`readPlacedRows`) | 10 | 183.6 | 201.5 | 130.1 / 133.6 | as below |
| CSV import, 5,000 rows: whole dry run (`previewImport`) | 3 | 267.7 | 275.4 | 213.0 / 221.3 | the lookup + `import_check` + `import_file_matches` |

New cases (ticket 03):

| Operation | n | p50 ms | p95 ms | Outcome |
|---|---|---|---|---|
| Paris, Portland or Springfield (`resolvePlace` + 5 labels) | 1,000 | 0.86 | 1.17 | suggestions only, most populous first (Springfield: 20 of 120, population descending, checked) |
| A shared-pool name of 10 to 40 places (same) | 1,000 | 0.89 | 1.08 | suggestions only |
| Suggestions for Pa, Po, Sp, Par, Por, Spr (`suggestNames`) | 1,000 | 1.93 | 3.17 | labelled, by population |
| Postal code, five digits | 1,000 | 0.66 | 0.72 | 6 countries' rule |
| Postal code, four digits and two letters (`1234 AB`) | 1,000 | 0.77 | 0.91 | 8 countries' rule, compared by the digits |
| Postal code, four digits, with a view of Belgium (the search's country) | 1,000 | 0.99 | 1.10 | `country_at` once per lookup (BE's coverage polygon) |
| `1000` on a view of Belgium | 1 | | | Brussels |
| `1000` without a view | 1 | | | 46 suggestions, never one place |
| A four-digit code across countries (`6387`) | 1 | | | 45 suggestions |
| Region filter values: `place_regions()` | 200 | 5.86 | 6.28 | 1,003 country and region pairs, by `places_country_region` |
| Region filter values: ticket 02's `distinct region` (replaced) | 30 | 9.04 | 9.46 | 28 names across countries, a parallel sequential scan of every place |

Every lookup is about 0.2 ms slower than in ticket 02's run. That is the price of the new reads: the postal rules come
from `countries` (each rule matched once per input with a digit), each row carries its region, its country's name and
its population, and each kind is ordered by population before its cap. A postal code now answers up to 20 places per
country, so a code shared by many countries returns more rows (45 for `6387`; ticket 02 capped every code at 20).

The import file has 6 names in 10, 2 aliases or official names, 1 postal code and 1 unknown name. Outcome: 2,274 rows
found one place, 2,226 were ambiguous (shared names and postal codes) and 500 were unknown. Its lookup returns 41,216
rows (33,052 in ticket 02's run), most of the difference being postal codes answered per country. Two changes came out
of this run, both in 0051 as it stands:

- **Country names once per lookup.** A join to `countries` per row became a nested loop over every country for each of
  the 41,216 rows. The lookup now reads the names once as one map (`jsonb_object_agg`). The import's lookup went from
  about 118 to 110 ms in SQL.
- **`country_at` once per lookup.** It first ran once per returned row, as a security definer function that is never
  inlined. It is now `strict` and called in a scalar subquery: a lookup with a view went from 2.4 to 1.0 ms p50, and the
  import's place cells from 349 to 184 ms.

## Region filter values

`lib/discovery/facets.ts` read `select distinct region from public.places`, a parallel sequential scan of every place
(9.0 ms p50 warm here; on a cold Neon compute it reads the whole table, 59 MB at this size). It now calls
`place_regions()`, a loose index scan of `places_country_region (country, region) where region is not null`: one probe
per country and region pair. For 1,003 pairs it read 2,295 buffers, all from that index (2.2 MB), and no page of
`places` (`Index Only Scan`, heap fetches 0; the plan is in `results.json`, `regionFacet.after.plan`). The values are
still cached for an hour per instance. `tests/unit/place-reads.test.ts` no longer allows the read.

## Concurrent requests

As in ticket 02's run: each client parses an Explore query from a mix of a name, a 3-letter prefix, a postal code and
"name print" (`withPlaces` + `parseQuery`), 200 parses per client, on a pool with one connection per client.

| Clients | Parses | p50 ms | p95 ms | max ms | Parses/s | Ticket 02 p50 / p95 / parses/s |
|---|---|---|---|---|---|---|
| 1 | 200 | 0.86 | 2.16 | 4.37 | 973 | 0.62 / 1.80 / 1,261 |
| 20 | 4,000 | 1.88 | 5.25 | 51.76 | 7,376 | 1.50 / 4.76 / 9,705 |
| 50 | 10,000 | 3.28 | 13.83 | 57.97 | 8,904 | 2.27 / 9.87 / 11,744 |

## Plans

[`plans.txt`](plans.txt) holds `auto_explain` output (ANALYZE, BUFFERS) of `lookup_places`' own statement for each case
of ticket 02 and for a five-digit code, a code with letters and Springfield's 120 places. No case reads `places` or
`place_names` sequentially (the benchmark asserts it). The postal rules are read from `countries`, a table of one row per
country, sequentially by design. `tests/integration/place-lookup.test.ts` asserts the same for every case, in custom and
generic plans, and `tests/integration/same-named-places.test.ts` asserts `place_regions()` reads `places_country_region`
and no page of `places`. The instrumentation inflates the import plan's duration (every nested `place_key` call is
explained); without it the same call takes about 110 ms in SQL.

## Size

| Relation | Bytes | MB | Ticket 02 MB |
|---|---|---|---|
| Database (everything) | 250,984,127 | 239.4 | 197.3 |
| `places` total | 129,245,184 | 123.3 | 94.7 |
| `places` heap | 62,308,352 | 59.4 | 53.4 |
| `places` indexes | 66,887,680 | 63.8 | 41.3 |
| `places_pkey` | 9,846,784 | 9.4 | 9.3 |
| `places_slug_key` | 11,247,616 | 10.7 | 10.2 |
| `places_reference_point` (GiST, from 0011) | 16,793,600 | 16.0 | 16.0 |
| `places_postal_codes` (GIN) | 8,912,896 | 8.5 | 5.7 |
| `places_source_ref_key` (new, unique `(source_id, source_ref)`) | 17,702,912 | 16.9 | |
| `places_country_region` (new, partial) | 2,359,296 | 2.2 | |
| `place_names` total | 102,023,168 | 97.3 | 83.8 |
| `place_names` heap | 40,230,912 | 38.4 | 32.7 |
| `place_names_pkey` (key, place_id, include slug, population) | 46,276,608 | 44.1 | 36.9 |
| `place_names_place_id` | 15,466,496 | 14.8 | 14.2 |

Ticket 03 adds about 42 MB per 250,000 places, about 170 bytes per place: the three new columns (6 MB of heap), the
source id's unique index (17 MB, which a reload's upsert by source id needs), the region index (2 MB), the population in
`place_names` and its key, and the keys of official names (5 % more keys here). The postal index grew with the data set
(62,717 distinct codes instead of 10,000), not with the migration. With ticket 02's estimate of 3 keys per real place,
the gazetteer now takes about 1.2 KB per place: about 350 MB for the full scope's 290,000 places, still about a third of
Neon's Free plan (1 GB per project; see ticket 02's estimate and caveats on WAL and history).

## Rollback

[`rollback.sql`](rollback.sql), as a new migration would run it, dry-run in a rolled-back transaction on a scratch
database (`atlas_geo03`, 2026-11-30): exit 0; inside the transaction `lookup_places` answered with 0050's columns, the
official-name keys were gone, and the new columns were dropped; after it the database was unchanged.
