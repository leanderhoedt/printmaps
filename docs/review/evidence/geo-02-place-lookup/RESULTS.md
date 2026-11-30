# Geo-expansion ticket 02: place lookup in PostgreSQL, 250,000-place benchmark

Run 2026-11-30 on the local Docker stack (PostgreSQL 18.7 with PostGIS, aarch64, Apple silicon; Node 26.13.1). Raw
numbers: [`results.json`](results.json). Plans: [`plans.txt`](plans.txt). Re-run:

```sh
pnpm exec vitest run --config docs/review/evidence/geo-02-place-lookup/vitest.config.mts
```

The run creates the scratch database `atlas_bench_geo02` on `127.0.0.1:55432` (all migrations through 0050, the labelled
fixtures, then [`generate.sql`](generate.sql)). It never touches the shared `atlas` database or any hosted database, and
it reads no `.env` file. The data is synthetic and labelled: 40 user-assigned country codes (XA–XZ, QM–QZ, created
`closed`), names made of syllables, and a source row that says "Generated test data; these are not places".

## Data set

| What | Count |
|---|---|
| Places | 250,005 (250,000 synthetic + 5 fixtures) |
| Place keys (`place_names` rows) | 474,522 (1.9 per place) |
| Distinct keys | 258,958 |
| Distinct postal codes | 10,000 (about 50 places per code across the 40 countries) |
| Countries | 43 (BE, NL, LU + 40 synthetic) |
| Load time, 250,000 inserts with the name trigger | 14.7 s |

One name in five comes from a pool of 3,000 shared names (about 17 places each, like Paris or San José). The rest have
three or four syllables. Some names have accents (é ü ø ł ñ ç). One in 40 is in Greek letters and one in 40 in Cyrillic.
Each place has an official name in `name_de` (60 % the English name). 30 % have one alias and 10 % have two.

## Latency (one client, warm, as the app calls it)

Each operation runs the app's own code (`lib/gazetteer.ts` `withPlaces` and the parsers) as `atlas_public` over one
local connection. The time includes the round trip to the local database, but no network to Neon.

| Operation | n | p50 ms | p95 ms | Plan (index use) |
|---|---|---|---|---|
| Name lookup (`resolvePlace`) | 2,000 | 0.47 | 0.61 | `place_names_pkey` index-only, then `places_pkey` |
| Alias lookup | 2,000 | 0.55 | 0.64 | as name |
| Prefix, 2 letters | 2,000 | 1.76 | 3.88 | `place_names_pkey` range, index-only, top 20 by slug, then `places_pkey` ×20 |
| Prefix, 3 letters | 2,000 | 0.69 | 1.73 | as above |
| Prefix, 4 letters | 2,000 | 0.57 | 0.68 | as above |
| Postal code | 2,000 | 0.53 | 0.63 | `places_postal_codes` (GIN) bitmap |
| Slug | 2,000 | 0.44 | 0.51 | `places_slug_key` |
| Search box suggestions (`suggestNames`, 3 letters) | 2,000 | 0.72 | 1.79 | prefix |
| Nomination's place (`resolvePlace` + the place) | 1,000 | 0.44 | 0.55 | name |
| Place page (`findPlacePage`, through `publicDb`) | 2,000 | 0.45 | 0.88 | `places_slug_key`; names within the country |
| Explore text (`parseQuery`, "X print", "copy shop X") | 500 | 0.57 | 0.78 | 1 lookup per parse; phrases exact only |
| Explore, twelve words naming no place | 200 | 0.78 | 0.91 | 1 lookup per parse; no range scan per phrase |
| `/api/shops` text that names a place (`parseApiQuery`) | 500 | 0.48 | 0.60 | 1 lookup per parse (2 before the review) |
| CSV import, 5,000 rows: place cells (`readPlacedRows`) | 10 | 130.1 | 133.6 | exact names of 4,882 distinct cells, then the start of a name for the 500 unknown |
| CSV import, 5,000 rows: whole dry run (`previewImport`) | 3 | 213.0 | 221.3 | the lookup + `import_check` + `import_file_matches` |
| Region filter values (`lib/discovery/facets.ts`, distinct region) | 30 | 10.33 | 10.83 | parallel sequential scan of every place (28 regions); cached an hour per instance; ticket 03 replaces it |

The import file has 6 names in 10, 2 aliases or official names, 1 postal code and 1 unknown name. Outcome: 2,224 rows
found one place, 2,276 were ambiguous (shared names and postal codes) and 500 were unknown.

## Concurrent requests

Each client parses an Explore query from a mix of a name, a 3-letter prefix, a postal code and "name print"
(`withPlaces` + `parseQuery`). There are 200 parses per client, on a pool with one connection per client.

| Clients | Parses | p50 ms | p95 ms | max ms | Parses/s |
|---|---|---|---|---|---|
| 1 | 200 | 0.62 | 1.80 | 3.59 | 1,261 |
| 20 | 4,000 | 1.50 | 4.76 | 15.29 | 9,705 |
| 50 | 10,000 | 2.27 | 9.87 | 81.68 | 11,744 |

## Plans

[`plans.txt`](plans.txt) holds `auto_explain` output (ANALYZE, BUFFERS) of `lookup_places`' own statement for each case:
name, alias, 2- and 4-letter prefix, postal code, slug, a search's phrases (exact only), place page (with a country) and
5,000 import cells (exact only). One plan
covers every branch, so each case shows the branches it skipped as "never executed". No case reads `places` or
`place_names` sequentially. `tests/integration/place-lookup.test.ts` asserts this for every case, in custom and generic
plans. The instrumentation inflates the import plan's duration: every nested `place_key` call is explained and
logged. Without it, the same call (exact names only) takes 105–126 ms through node-postgres (12 runs, 33,052 rows
returned).

Two changes came out of the first run (in the migration as landed):

- The prefix branch first joined every match to `places` (a hash join over a sequential scan, 13 ms for 2 letters).
  `place_names` now carries the slug in its primary key (`include (slug)`), so the top 20 by slug come from the index
  alone. A 2-letter prefix dropped to under 2 ms p50.
- JIT compiled the 5,000-input call (146 of 241 ms). `lookup_places` runs with `jit = off`.

The two-axis review then changed (all in 0050, measured in this run):

- `lookup_places` runs as the reader (security invoker; atlas_public reads `place_names`), and `place_names` is written
  by a security definer trigger owned by `place_indexer`, which writes only `place_names`. An update writes only the
  keys that changed. The load took 14.7 s (13.4 s with the first trigger).
- Only `prefix_inputs` get the start-of-name search: a search's phrases and an import's cells are read exactly. A
  twelve-word query that names no place is one lookup, 0.78 ms p50.
- Lookups per request, counted in the local database's statement log against `pnpm start` (one request each):

  | Request | Before | After |
  |---|---|---|
  | `/explore?q=Gent`, `/explore?place=ghent`, `/explore?q=Gent riso` | 4 | 2 |
  | `/api/shops?q=Ghent` | 2 | 1 |
  | `/api/shops?place=gent`, `/api/search/suggest?q=Gen` | 1 | 1 |
  | `/places/be/gent` (308) | 1 | 1 |
  | `/places/be/ghent` | 5 | 3 |

  The page and its metadata now share one lookup per render (React `cache`). The pair left is Next.js rendering each
  request twice in parallel (both renders run `search_shops` as well; that is outside this ticket), plus Proxy's own
  check for a place page.

## Size

| Relation | Bytes | MB |
|---|---|---|
| Database (everything) | 206,862,015 | 197.3 |
| `places` total | 99,311,616 | 94.7 |
| `places` heap | 55,984,128 | 53.4 |
| `places` indexes | 43,278,336 | 41.3 |
| `places_pkey` | 9,756,672 | 9.3 |
| `places_slug_key` | 10,698,752 | 10.2 |
| `places_reference_point` (GiST, from 0011) | 16,777,216 | 16.0 |
| `places_postal_codes` (GIN, new) | 6,021,120 | 5.7 |
| `place_names` total (new) | 87,891,968 | 83.8 |
| `place_names` heap | 34,299,904 | 32.7 |
| `place_names_pkey` (key, place_id, include slug) | 38,658,048 | 36.9 |
| `place_names_place_id` | 14,884,864 | 14.2 |

This ticket adds 89.6 MB per 250,000 places: `place_names` plus the postal GIN index. That is about 380 bytes per
place at 1.9 keys per place, or about 185 bytes per key. With `places` itself, the gazetteer takes about 770 bytes per
place.

## Neon estimate (Free plan)

Neon's Free plan allows 1 GB of Postgres storage per project and 20 GB across projects (neon.com/docs/introduction/plans,
read 2026-11-30). The estimate below scales the measured bytes linearly. It assumes 3 keys per real place (English
name, official names, exonyms; more than the synthetic 1.9), which gives about 1.0 KB per place. The place counts are
rough planning figures, not loaded data:

| After wave | Places (cumulative, rough) | Gazetteer on Neon |
|---|---|---|
| 1 · Benelux municipalities | 1,000–3,000 | 1–3 MB |
| 2 · US, CA, GB, DE, FR | 100,000–130,000 | 100–130 MB |
| 3 · Remaining Europe | 160,000–230,000 | 160–230 MB |
| 4 · Latin America and the Caribbean | 180,000–290,000 | 180–290 MB |

Even the full scope stays under a third of the Free plan's 1 GB. Neon's history (WAL kept for restores) may also count
toward storage, and a bulk load writes several times its size in WAL, so check the project's consumption before and
after each wave's load (D-084 §15). Do not load several waves at once on the Free plan.

Latency on Neon adds one network round trip per lookup. An Explore parse was one lookup in every measured case, and
so was `/api/shops` with text that names a place. The 5,000-row import takes one, and a second only for the cells
that name no place. The request paths that now read places live
(Explore, the APIs, nominations, place pages) already queried the database on every request, so scale-to-zero cold
starts reach no new path. The public pool's 2-second fail-fast applies unchanged.
