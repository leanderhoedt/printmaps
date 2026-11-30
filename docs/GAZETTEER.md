# Place gazetteer: sources, fixtures and the update procedure

FR-054, ADR-0005, D-009, ticket 05. The gazetteer is the `places` table. Every place a user searches for or a shop references is a row there. `coverage_areas` holds the boundary of each country where shops may have a map point.

## What a place holds

| Column | Meaning |
|---|---|
| `slug` | Canonical id in URLs (`ghent`). Permanent: a rename keeps it |
| `country` | ISO 3166-1 alpha-2 (`BE`, `NL`, `LU`); a country with a `countries` row (foreign key, migration 0049) |
| `region`, `province` | English names; empty where the level does not exist (Brussels has no province, the Netherlands no region) |
| `municipality` | Official municipality name, in its official language or languages |
| `name_en` | English name or exonym, shown in the English interface |
| `name_nl`, `name_fr`, `name_de` | Official names only, in the municipality's official languages. At least one is required |
| `aliases` | Exonyms and other names people search with (`Gand`, `Luik`, `Lüttich`) |
| `postal_codes` | Four digits each: BE and LU codes, and the digits of an NL code (`3011` for `3011 AB`). A code that serves several municipalities is listed on each of them (Brussels and Ixelles both list 1050) |
| `reference_point` | The documented town-centre point; the source's centroid only when it has none (ADR-0005). City-level listings use it |
| `land_area_km2` | Land area, > 0 (constraint). D-028 distance uses it |
| `source_id` | The `sources` row: name, licence, version, attribution, origin URL |

## Local fixtures

`db/seed.sql` loads five labelled fixture places for local development and tests: Ghent, Antwerp, Brussels, Liège and Rotterdam.
- The source is "Fixture gazetteer (labelled, local only)", version `fixture-2026-10-31`.
- The names, official languages and postal codes are public facts.
- The reference points are approximate town-centre squares.
- The land areas are the documented fixture values (TEST-SEAMS §2). Rotterdam's is approximate, land without water.
- Rotterdam lists only a subset of its postal codes.
- Seeds run only on a local `pnpm db:reset`, which refuses any database that is not local (`scripts/db.ts`). Never load `db/seed.sql` into a hosted database or a Neon branch: it holds the fixtures and fixture accounts. `pnpm data:guard` reports them anywhere outside the local demo (ticket 06).

## Country rules

Geo-expansion ticket 01 (ADR-0012 §5, §6, migration 0049): one `countries` row per country decides how a shop's postal code is checked, and holds its publication authorization (docs/operations/RUNBOOK.md "Country publication"). A place exists only in a country with a row.

| Column | Meaning |
|---|---|
| `postal_check` | `place`: the format, and one of the place's codes (BE, NL, LU). `review`: the format; a code the gazetteer does not confirm is accepted with a warning for the editor (partial postal data never proves an address wrong: US ZIP codes, Canadian FSAs). `format`: the format only. `none`: the country has no postal codes, so a code is refused, naming the country |
| `postal_pattern` | The format, once spaces are removed and letters upper-cased, anchored (`^[0-9]{4}$`; NL `^([0-9]{4})([A-Z]{2})$`). Empty under `none` |
| `postal_key` | The part compared with the place's `postal_codes` (NL `^[0-9]{4}`); empty: the whole code |
| `postal_display` | How a code is stored, as a replacement of the pattern (NL `\1 \2`, `3011 AB`); empty: as normalised |
| `calling_code`, `trunk_prefix` | For phone numbers (ticket 06). LU has no trunk prefix |
| `distance_unit`, `address_format` | For display (ticket 12) |
| `publication`, `publication_set_on` | `closed` (every new row), `test` or `public`, set only by the operator |

Readiness is derived, never stored: a country is ready when it has its row, its polygon in `coverage_areas` and places that passed the load checks. Readiness publishes nothing; only `publication` and published listings do.

## Coverage boundary

The pilot covers Belgium. Its boundary comes from Natural Earth Admin 0 Countries 1:10m, version 5.1.2, which is public domain ("Made with Natural Earth"). The migration `20261031160000_place_gazetteer.sql` loads it.
- The boundary is generalised, so the shop check allows 2 km. It catches swapped coordinates and points in another country, but not a point a few hundred metres over the border: Wattrelos (France, 0.6 km out) passes, and Halluin (France) even lies inside the generalised line. Roosendaal (NL, 6 km out) is rejected.
- Natural Earth 1:10m does not include the Baarle-Hertog enclaves, which lie 3.5 km outside the line: a shop there cannot have a map point until an official boundary is loaded. Until then, list it at city level without a point. Voeren lies 0.1 km outside, within the tolerance.
- To tighten the check, load an official boundary into `coverage_areas` with its own `sources` row, then lower the tolerance in `shop_place_check` (migration 0049).
- To cover a new country, add its boundary row. Until then, a shop in that country can be listed, but it cannot have a map point.

### Border tolerance review (ADR-0012 §4, D-084 §4; ticket 01, 2026-11-30)

- **Why 2 km:** Natural Earth 1:10m generalises borders by up to about 1 km (Wattrelos 0.6 km out, Voeren 0.1 km out, Halluin inside the line) and leaves out enclaves. A tighter tolerance would refuse correct Belgian shops; a wider one would accept more points in the neighbouring country.
- **What changed:** a point within the tolerance but outside the polygon used to pass silently. It is still accepted (refusing a correct shop is worse), but `shop_place_check` returns the warning `near_border`, which the editor sees at each decision: in the import preview ("Check before importing: the map point is just outside Belgium …") and again on the listing's page, where it is published (`listing_warnings`); a publication despite a warning is recorded in the audit log (`listing.published_with_warnings`). A correction never changes a point, and a nomination has none, so they have nothing to warn about. A point beyond the tolerance is refused, and swapped coordinates are told apart, as before.
- **Not changed:** a place's country is its gazetteer country, never the polygon's (ADR-0012 §4: display geography, place assignment, publication and jurisdiction stay apart). The warning asks the editor to check the address; it never moves a shop to another country.
- **International use:** one tolerance for every country for now. Natural Earth's generalisation is similar across the region; coastal and island countries mostly meet sea, where a point 2 km out is clearly wrong but harmless. A country gets its own tolerance column only if a load shows the need (ADR-0012 §4); revisit when an official boundary is loaded or a wave's load report shows correct places outside their polygon.

## Shop write validation

The trigger `shops_place_check` checks every insert and every change of the place, postal code or point, by the country's rules (`shop_place_check`, migration 0049; the import preview and the correction review read the same function). It rejects:
- under `place` (BE, NL, LU), a postal code that does not have the country's format (BE `9000`, NL `3011 AB`) or is not one of the place's codes ("Postal code 2000 is not in Ghent."); a valid code is stored in that format;
- under `review` or `format`, a code in the wrong format ("Postal code 12AB is not a postal code of …"); under `review`, a code the place does not list is accepted with the warning `postal_unconfirmed`;
- under `none`, any code ("… has no postal codes, so a shop there has none.");
- a point outside the coverage area of the place's country;
- swapped coordinates, with its own message ("Latitude and longitude look swapped: …").

Imports (ticket 36) and the editor forms show these messages as they are.

## Ambiguous names

- **Brussels** can mean the City of Brussels (the place `brussels`; postal codes 1000, 1020, 1120, 1130, and 1040 and 1050 shared with neighbours) or the Brussels-Capital Region of 19 municipalities. The region is not a place. Searches for the other 18 municipalities need their own rows from the licensed gazetteer.
- **One name, several places:** for example, "Bergen" is the Dutch name of Mons (BE) and also a municipality name in the Netherlands. Place resolution (`lookup_places`, read by `lib/places.ts`) never picks one: it returns the matching places as suggestions, at most 20, by slug (ticket 02). A name of 21 places still gives suggestions, never one place.
- **Exonyms** (`Gand`, `Anvers`, `Luik`) are aliases, not official names.
- **Accents and punctuation** are ignored when matching: `Liege` finds Liège, `sint niklaas` finds Sint-Niklaas, `Θεσσαλονικη` finds Θεσσαλονίκη. Letters keep their script: `Lodz` does not find Łódź (Ł is a letter, not L with a mark), and Greek or Cyrillic names are matched in their own letters.
- **Postal codes across countries:** BE and NL four-digit codes overlap (3012 is Wilsele in Leuven and a Rotterdam code). Resolution compares the four digits only, so a code that serves places in two countries returns suggestions. Luxembourg's `L-1009` form is not recognised yet; search tickets (19) refine both.
- **Collisions with the taxonomy:** a place name or alias that equals a taxonomy label or alias makes `pnpm content:sync` fail (FR-037). Resolve it by removing the alias on one side.

## Place lookup (geo-expansion ticket 02, migration 0050)

No server instance loads the gazetteer. Search, the search box's suggestions, `/api/shops`, nominations, CSV imports and place pages ask the database, by index, for exactly the inputs they read (`lib/gazetteer.ts` `withPlaces`; a read that does not settle in three lookups reads what it still asks as no place, and monitoring hears of it). Explore's page and its metadata share one lookup per request, and so do a place page and its metadata (React's `cache`).

- **`place_key(name)`** folds a name as search compares it: canonical decomposition, marks removed, lower case, anything but letters and digits as one space. It equals `normalize` in `lib/places.ts` for every assigned code point (`tests/integration/place-lookup.test.ts`, and the shared table `tests/support/place-keys.ts`). Its two character classes are generated by `docs/review/evidence/geo-02-place-lookup/unicode-classes.mjs` (Unicode 17).
- **After a Postgres major upgrade** (its Unicode tables may change, and with them `normalize(..., NFD)` and lower case): run the integration test's code-point comparison, and rebuild the keys with `update public.places set name_en = name_en` in one transaction (the trigger rewrites only keys that changed). Do the same after a change to `place_key`.
- **`place_keys(place)`** gives a place's keys: its English name, official names and aliases, folded. A new name column (ticket 03's `official_names`) goes here, with the keys rebuilt in the same migration.
- **`place_names`** holds one row per place and key, with the place's slug. Two statement triggers on `places` keep it current: an insert adds the keys, an update writes only the keys that changed (a reload that changes nothing writes nothing), and a deleted place takes its rows. The triggers run as `place_indexer` (NOLOGIN; it writes `place_names` and nothing else), so a writer of `places` such as ticket 04's loader role needs no right on `place_names`.
- **`lookup_places(inputs, prefix_inputs, country_code)`** answers each input with today's rules: its `slug`; the places with that `name` (or alias), or that list it as a `postal` code (four digits, NL `3011 AB` by its digits); and for `prefix_inputs` only, when none of those matched, from two characters (code points) and for no postal code, the places a name of which starts with it (`prefix`). A search's phrases and an import's cells are read exactly; only the whole text, a suggestion's text and a single place field are read by the start of a name. Each kind gives at most 20 places, by slug: pages show 4 or 5, an import problem lists them, and the cap keeps one answer small at hundreds of thousands of places. With a country it keeps that country's places and gives no prefix (a place page). It runs as the reader (`atlas_public` reads `places` and `place_names`; ADR-0007 §1).
- **Performance** with 250,000 synthetic places (`docs/review/evidence/geo-02-place-lookup/RESULTS.md`): a name, alias, postal code or slug answers in under a millisecond locally, a two-letter prefix in about 2 ms, and a 5,000-row import's place cells in one call. `place_names` and the postal index add about 380 bytes per place.

## Update procedure (production)

Production needs a licensed gazetteer source (D-009, owner input). Until then, there is no production gazetteer and no import code; this procedure is the contract for that ticket.
1. **Record the source.** Insert a `sources` row with the name, the licence, the exact version or release date, the attribution text and the origin URL. Keep the source files with their checksum outside the repository, and note where in the lane log.
2. **Map the fields** to the table above.
   - Take official names only in the municipality's official languages; exonyms become aliases.
   - Take the reference point from the source's documented town centre.
   - Take the land area in km².
   - Each slug is ASCII, lowercase and hyphenated. Existing slugs never change.
3. **Load it in one transaction** as an upsert by slug, and record the new `source_id`. Never delete a place that a shop references. Mark a place retired in the lane log, then merge or move its shops first.
4. **Check before commit:**
   - every constraint passes (land area > 0, official name, postal-code format, slug);
   - every existing shop still passes `shops_place_check`, for example `update public.shops set place_id = place_id` inside the transaction;
   - every place's source has a licence, a version and an attribution, and every reference point lies in its country's coverage area (when the country is covered) and is not swapped;
   - no place references the fixture source (`Fixture gazetteer (labelled, local only)`);
   - `pnpm content:sync` reports no alias collision (it reads `place_names`, so the names are the ones just loaded);
   - the resolution table test passes.
5. **Review and log.** Use a reviewed lane with the migration or load script, record it in LANE-LOG with source, version, licence and row counts, and update STATUS.
6. **Attribution:** show the source's required attribution wherever its licence asks (methodology page and the map attribution). An OpenStreetMap source (`source_type = 'osm'`) also needs the credit on the link previews' plate; `pnpm data:guard` fails until it is shown (`osmCreditProblems`, docs/review/evidence/42-og/COMPARISON.md).
7. **Updates** repeat steps 1–5 with the new version. A changed land area or reference point changes D-028 distances, so run the ranking tests too.
