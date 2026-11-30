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
| `name_nl`, `name_fr`, `name_de` | Official names only, in the municipality's official languages |
| `official_names` | Official names in any other language, by ISO 639 code (`{"bg": "София"}`; ticket 03). A place needs at least one official name, here or in the three columns above |
| `aliases` | Exonyms and other names people search with (`Gand`, `Luik`, `Lüttich`) |
| `postal_codes` | Each code as `shop_place_check` compares it: the part the country's `postal_key` keeps (`3011` for NL `3011 AB`), else the whole code, upper case, no spaces (`9000`, `K1A`). A code that serves several municipalities is listed on each of them (Brussels and Ixelles both list 1050). The table checks the shape, and the trigger `places_postal_codes_rule` each code against its country's rule (`postal_fits`; a writer that cannot read the country's row is refused): none under `none`, else the whole code fits `postal_pattern`, or with a `postal_key` the code is exactly its key part (owner §6: a clearly invalid format is refused) |
| `population` | Orders suggestions, most populous first; never picks one of several places (ticket 03) |
| `source_ref` | The source's own id for the place (GeoNames' id), unique per source: a reload updates the place it names and keeps its slug |
| `region_code` | The source's code of the region ("OR" for Oregon, from GeoNames' admin1 codes; ticket 04 fills it). Search reads "Portland, OR" by it |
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
- **One name, several places:** for example, "Bergen" is the Dutch name of Mons (BE) and also a municipality name in the Netherlands; Paris is in France and in Texas, Portland in Oregon and in Maine. Place resolution (`lookup_places`, read by `lib/places.ts`) never picks one: it returns the matching places as suggestions, at most 20, the most populous first, then by slug (tickets 02 and 03). Population orders, it never resolves: a name of 21 places still gives suggestions, never one place.
- **Labels:** every suggestion says where it is: "Paris, Île-de-France, France", "Paris, Texas, United States" (`placeLabel`, `labelOf`: the English name, the region if any, the country's name). Explore's "Did you mean", the search box, the nomination form, an import problem (every place the lookup gave, at most 20) and `/api/shops`' error (`labels`, one per slug in `suggestions`) show it, separated by `messages.lists.placeSeparator`. A place page shows its region and country under its title, and when another place has its name, its title is its label ("Print shops in Paris, Texas, United States"; a place alone with its name keeps its title, `placeTitle`).
- **Known limit: two same-named places in one region** (two Springfields in one state) share a label, a qualified name ("Springfield, Illinois") and a place page title. Such a qualified name stays suggestions, never a silent pick, and the place pages are told apart by their slugs only. Ticket 04's dry run reports these collisions per country; the province is a possible further qualifier later.
- **Qualified names:** text like a label, "Paris, Texas", "Portland, OR", "Springfield, Illinois" or "Paris, United States" (a name or postal code, then the region, region code, country code or country name of the place meant), names the places of that name there when the whole text names none. The database reads it by name and filters there (`lookup_places`), so a place outside the name's 20 most populous is found too, and a visitor can type what was suggested.
- **Slugs of new places** stay global and never change (ADR-0012 §5): the English name (`paris`), else with the region and country when taken (`paris-texas-us`), else with the source's id (`paris-4717560`); `newPlaceSlug` in `lib/places.ts`, from the ASCII name. A reload upserts by `(source_id, source_ref)` and leaves the slug as it is, so a renamed place keeps its URLs (`tests/integration/same-named-places.test.ts`).
- **Region names used in several countries** (Limburg in Belgium and in the Netherlands) are separate filter values: ids are ASCII, by the place slug rule (`regionSlug`, `slugify`); Belgian regions keep their ids (`flemish-region`, `limburg`; ADR-0012 §6), any other country's region gets its code after it (`limburg-nl`), and once the regions span several countries each label names its country. The search compares `<country>:<region>`. The values come from `place_regions()`, one index probe per region (migration 0051).
- **Exonyms** (`Gand`, `Anvers`, `Luik`) are aliases, not official names.
- **Accents and punctuation** are ignored when matching: `Liege` finds Liège, `sint niklaas` finds Sint-Niklaas, `Θεσσαλονικη` finds Θεσσαλονίκη. Letters keep their script: `Lodz` does not find Łódź (Ł is a letter, not L with a mark), and Greek or Cyrillic names are matched in their own letters.
- **The searched place wins:** a place the text names gives the country its postal codes are read in, before or after it ("1000 Brussels", "Brussels 1000"), even on a view of a country that also has the code (ADR-0012 §6: the searched place, else the view's country).
- **Postal codes across countries:** each country reads a code by its own rule (`countries.postal_pattern` and `postal_key`, ticket 01): an input with a digit, spaces removed and letters upper-cased, that fits a country's pattern is looked up by its key part in that country's places (NL `3011 AB` and `3011`, BE `9000`), at most 20 places in all, the search's country first, then by population. A bare code resolves within the search's country: the searched place's (a code before or after a place, "1000 Brussels", "Brussels 1000"; the search box sends its page's place to the suggestions), else the country whose coverage polygon holds the map view's centre (`country_at`, for Explore, `/api/shops` and the suggestions with a `bbox`; none when several polygons hold it, never a silent pick). Without one, a code shared across countries (`1000`: Brussels and Sofia) returns suggestions labelled with their country, never a match. A nomination has no country context yet (ticket 08). Luxembourg's `L-1009` form is not recognised yet.
- **`9000 AB` names no place (a reviewed correction, ticket 03):** ticket 02 read any four digits with two letters by the digits in every country, so "9000 AB" found Ghent, though the write path never accepted it (`check_shop_place` refuses "9000 AB" for a Ghent shop, `tests/integration/gazetteer.test.ts`). Each country's rule now reads it: it fits NL's pattern, and no NL place has 9000, so it names no place, as the write path says (`tests/integration/same-named-places.test.ts`).
- **Collisions with the taxonomy:** a place name or alias that equals a taxonomy label or alias makes `pnpm content:sync` fail (FR-037). Resolve it by removing the alias on one side.

## Place lookup (geo-expansion ticket 02, migration 0050)

No server instance loads the gazetteer. Search, the search box's suggestions, `/api/shops`, nominations, CSV imports and place pages ask the database, by index, for exactly the inputs they read (`lib/gazetteer.ts` `withPlaces`; a read that does not settle in three lookups reads what it still asks as no place, and monitoring hears of it). Explore's page and its metadata share one lookup per request, and so do a place page and its metadata (React's `cache`).

- **`place_key(name)`** folds a name as search compares it: canonical decomposition, marks removed, lower case, anything but letters and digits as one space. It equals `normalize` in `lib/places.ts` for every assigned code point (`tests/integration/place-lookup.test.ts`, and the shared table `tests/support/place-keys.ts`). Its two character classes are generated by `docs/review/evidence/geo-02-place-lookup/unicode-classes.mjs` (Unicode 17).
- **After a Postgres major upgrade** (its Unicode tables may change, and with them `normalize(..., NFD)` and lower case): run the integration test's code-point comparison, and rebuild the keys with `update public.places set name_en = name_en` in one transaction (the trigger rewrites only keys that changed). Do the same after a change to `place_key`.
- **`place_keys(place)`** gives a place's keys: its English name, official names (the three columns and `official_names`, ticket 03) and aliases, folded. A new name column goes here, with the keys rebuilt in the same migration.
- **`place_names`** holds one row per place and key, with the place's slug and population (in its primary key's include, so a short prefix's most populous places come from the index alone). Two statement triggers on `places` keep it current: an insert adds the keys, an update writes only the keys that changed (a reload that changes nothing writes nothing), and a deleted place takes its rows. The triggers run as `place_indexer` (NOLOGIN; it writes `place_names` and nothing else), so a writer of `places` such as ticket 04's loader role needs no right on `place_names`.
- **`lookup_places(inputs, prefix_inputs, country_code, search_country)`** answers each input: its `slug`; the places with that `name` (or alias, or official name), or that list it as a `postal` code by their country's rule (above); and for `prefix_inputs` only, when none of those matched, from two characters (code points) and for no postal code, the places a name of which starts with it (`prefix`). A search's phrases and an import's cells are read exactly; only the whole text, a suggestion's text and a single place field are read by the start of a name. Each kind gives at most 20 places, the most populous first (a postal code: the `search_country` first), then by slug: pages show 4 or 5, and the cap keeps one answer small at hundreds of thousands of places. Each row carries the place's region, its country's name and its population (migration 0051). With a country it keeps that country's places and gives no prefix (a place page). It runs as the reader (`atlas_public` reads `places`, `place_names` and `countries`; ADR-0007 §1).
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
