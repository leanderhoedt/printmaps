# Place gazetteer: sources, fixtures and the update procedure

FR-054, ADR-0005, D-009, ticket 05. The gazetteer is the `places` table. Every place a user searches for or a shop references is a row there. `coverage_areas` holds the boundary of each country where shops may have a map point.

## What a place holds

| Column | Meaning |
|---|---|
| `slug` | Canonical id in URLs (`ghent`). Permanent: a rename keeps it |
| `country` | ISO 3166-1 alpha-2 (`BE`, `NL`, `LU`); a country with a `countries` row (foreign key, migration 0049) |
| `region`, `province` | English names; empty where the level does not exist (Brussels has no province). A place's region is its GeoNames admin1 division (ticket 04): Belgium's three regions under their existing names, the Dutch provinces (the seed's Rotterdam: South Holland), the Luxembourg cantons; the province is Belgium's only |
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
- **At load (ticket 04):** the loader measures every place's reference point against its country's polygon. A place
  always loads, whatever the distance: its country is the gazetteer's (ADR-0012 §4). Within the tolerance it is listed
  for review with its distance; beyond it, it is listed too, and a shop there gets no map point (the shop check refuses
  one) and is listed at city level, as Baarle-Hertog's above. Measured on the labelled fixture extract (Natural Earth's
  Belgium of migration 0002): Kelmis' seat 821 m outside (within), Baarle-Hertog's seat 3,540 m outside (beyond: the
  enclave the generalised line leaves out); the other six Belgian, five Dutch (hand-drawn outline) and two Luxembourg
  points inside. More than 25 km outside (12.5 times the tolerance; Natural Earth 1:10m generalises by about 1 km and
  its known omissions are a few km, so such a point is more likely a wrong country or coordinate) a place loads only
  when the country's `beyondBorder` in the manifest acknowledges it with the reviewed reason: the dry run lists it as
  needing that decision and apply refuses without it (owner §4: never silently permitted). The real Benelux figures
  come with the first GitHub dry run; the US–CA, US–MX and Alaska figures with
  the dry runs of tickets 11, 13 and 14, which create those countries' rows. This section is updated with each.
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

## Update procedure: the gazetteer loader (geo-expansion ticket 04)

`pnpm gazetteer` (`scripts/gazetteer/load.ts`, pure planning in `scripts/gazetteer/plan.ts`) turns GeoNames places,
alternate names and postal codes, Natural Earth polygons and an official land-area table into `places`,
`coverage_areas` and `sources` rows for a list of countries. ADR-0012 §3–§5 and D-084 §3–§5 set the rules; each
country's sources, coverage and limits are in `docs/gazetteer/<cc>.md` ([BE](gazetteer/be.md), [NL](gazetteer/nl.md),
[LU](gazetteer/lu.md)).

### The manifest

`scripts/gazetteer/sources.json` names each source (licence, licence URL, attribution, origin, version) and its files
(URL, zip member, pinned checksum), and each country's explicit mappings: the GeoNames feature code of a municipality
(BE `ADM4`, NL and LU `ADM2`), region names where GeoNames' own would change a filter id (Belgium), English province
names by admin2 code (Belgium), official languages by region and by municipality code (Belgium's German-speaking
municipalities), the Natural Earth feature by an
explicit property (never by name), the land-area table's code and area columns and unit, and the postal file's column
holding the municipality's code. `tests/fixtures/gazetteer/manifest.json` is the same for the labelled fixture extract;
a unit test keeps its country rules equal to production's.

### Checks before any write (fail closed)

1. Every source has a reviewed licence (`REVIEWED_LICENSES`: CC BY 4.0, public domain, CC0 1.0), an attribution (under
   CC BY one that says the data was changed, ADR-0012 §3), a version and https URLs; no OpenStreetMap host (ADR-0012
   §3). Anything else refuses the whole load.
2. Every file matches its pinned checksum (`sha256:`, or `git-blob-sha1:` for a file at a git tag, as GitHub's API lists
   it). A changed checksum fails the run. A dry run accepts a file not pinned yet and reports its sha256; apply refuses
   until every file is pinned in a reviewed commit, or accepted by `--expect-checksums <report.json>`: a reviewed dry
   run's report, which must list exactly the files of the load, each with the sha256 the file has (a file unlisted,
   listed twice, listed but not used, or different refuses the load, nothing written; a pinned file keeps its pin and
   must match the report as well; the report shows an accepted file as `expected`). GeoNames regenerates its files
   daily, so the production load applies the very files of the reviewed dry run, by that flag ("Production load").
3. The connection is `gazetteer_loader` (`DATABASE_URL_LOADER`), never the owner or another role.
4. Each country has its `countries` row (its wave ticket creates it, `closed`); exactly one Natural Earth feature for
   it; a readable land-area table with one row per municipality (the dry run names the file's columns, or a SQLite
   file's tables, when the configured ones are missing). A fixture manifest loads only into a local database.

### How a place is made

- **The place** is a municipality: a GeoNames feature of the country's level, keyed by its admin codes. Its
  `source_ref` is the municipality's GeoNames id.
- **The reference point** is that of the seat: inside the municipality's own admin path, the populated place of its
  name (GeoNames lists Gent's city as a plain `PPL`), else the highest-ranked seat code (`PPLC`, `PPLG`, `PPLA`…`PPLA5`), else
  the municipality's own point (reported). An impossible coordinate is left out (PostGIS would silently wrap latitude 95
  to 85).
- **Names** (a slug made from them is a permanent URL, so these rules come first):
  - **Administrative affixes** are removed from the names of the administrative feature itself (class A) and from its
    alternate names, never from a town's (class P), in any language and case (`stripAffixes`, one list,
    `ADMIN_AFFIXES`): "X Municipality" (GeoNames' "Municipalty", "Municipalitye" and "X. Municipality" too),
    "Municipality of X", "Municipalité de X", "Gemeente X", "X (gemeente)", "Gemeinde X", "X (Gemeinde)", "Gemeng X",
    "Commune de X", "Commune X", "Ville de X", "Ville d'X", "Kanton X", "Canton de X", "Canton X". "Stad X" or "Stadt
    X" only where the country opts in (`cityPrefixes`: Luxembourg) and only before a capital, so "Stadt Wehlen", "Stad
    Delden" and "Stad aan 't Haringvliet" stay. A name of the place that still holds an administrative word (the same
    list, plus municipio, comune, county, district; compared without accents, so "Município" counts) is listed in the
    report for review.
  - **Official names** ([D-085](DECISIONS.md)) are the names in the official languages of the place's region
    (`languages`: by code, else by admin1, else the country's default; nl, fr, de in their columns, any other in
    `official_names`), never a language outside that list. The national statistics table already joined by code for
    the land area gives the name in its own language, when the manifest names its column and language
    (`landArea.name`: CBS `Gemeentenaam_1`, "the official spelling", Dutch; ACT `COMMUNE`, French). That gives
    Steenwijkerland, Gulpen-Wittem and Son en Breugel where GeoNames' names led to their seats, and CBS's "Bergen
    (L.)" and "'s-Gravenhage"; GeoNames' name in that language becomes an alias, and the report lists every place
    whose GeoNames name (affixes removed) differs from the national one. A code of that table with a blank name
    refuses the country. Every other official language (and all of them without a name column: Belgium until
    Statbel's names are wired) comes from GeoNames: the municipality's own names, preferred first and short names
    last; else those of its namesake town (the current town of its name inside it), affixes removed as they then name
    the municipality ("Gemeng Mamer" is "Mamer") and skipped if one still holds an administrative word; else GeoNames' own name for the
    first official language; never the seat's name when the seat is another town, never a historic or colloquial
    name. So Luxembourg is fr "Luxembourg" (ACT), de "Luxemburg", lb "Lëtzebuerg", and Leeuwarden keeps fy
    "Ljouwert". `municipality` joins the official names.
  - **`name_en`** (FR-039, FR-054.1, [D-085](DECISIONS.md): the established English exonym). The candidates are
    every English name of the town of exactly the official name and of the namesake town that is in Latin script, not
    historic, colloquial, short or affixed, and not the local name. Only GeoNames' *preferred* one on the town whose
    main or ASCII name is exactly the official name is taken by itself (Gent → Ghent); every other candidate needs the
    owner's decision in the manifest's `nameEn` (by GeoNames id: the English name, or the local name to reject the
    candidates, "Vlissingen" against "Flushing"). The dry run lists each candidate as `automatic`, `decided` or
    `decision needed`, and **apply refuses while one needs a decision** (as for `beyondBorder`). Until then, or
    without a candidate, the name is the local official name if it is in Latin script, else GeoNames' ASCII name:
    never Greek or Cyrillic. So Ouder-Amstel, Borsele, Almere and Bergen (L.) keep their names, not a village's or a
    district's, and The Hague (found for CBS's "'s-Gravenhage" only through "Den Haag") waits for the owner (no name
    is hard-coded). The report lists every English name that differs from the local name, the ASCII fallback
    included (Θεσσαλονίκη → Thessaloniki), and every decision. The manifest check refuses a `nameEn` key that is not
    an id or a name that is not Latin script, and the plan an id that is no municipality of the extract. A slug's
    words are the English name, or GeoNames' ASCII name where accents aside it has letters ASCII cannot spell (Łódź
    → `lodz`; `nameIn`, the one fallback).
  - **The town of the municipality's name** is a current town (PPL, PPLA…PPLA5, PPLC, PPLG) found inside its admin
    path by its main or ASCII name first, then by an alternate name that is neither historic nor colloquial (GeoNames names The Hague's town "The Hague", with "Den
    Haag" as its Dutch name), before any seat code; so a larger town whose historic name was the municipality's never
    takes the real town's place. Seat codes rank PPLC, PPLG (seat of government), PPLA … PPLA5.
  - **Aliases** are GeoNames' name and ASCII name of the municipality, the seat's name and every alternate name in an
    official language or English,
    Dutch, French or German, historic and colloquial ones included ("Den Bosch", "'s-Gravenhage", "Bois-le-Duc"),
    without GeoNames' codes and links (`post`, `link`, `wkdt`, `unlc` …), each kept once by its search key
    (`normalize`, the same folding as `place_key`). An alias that is the name of a current town (PPL, PPLA…PPLA5, PPLC,
    PPLG; not a former PPLH, a section PPLX, PPLQ, PPLW, PPLF or PPLL) in another municipality, and of none in this
    one, is left out and listed (it would send a search to the wrong municipality: "Hoogland" on Nijkerk). **Known
    limit:** that filter compares current towns' main and ASCII names only, so a historic or colloquial alias that
    equals an *alternate* name of a town in another municipality is not caught; the report's alias lists are reviewed
    for such cases. An alias that is a description (a comma before a lower-case word: "Wilz, chef-lieu de
    canton.", "Katwijk, zh") or still holds an administrative word (a town's "Gemeng Keel") is dropped, counted and
    shown with examples, before its search key is taken, so it never hides a usable alias of the same key ("Nuenen,
    Gerwen en Nederwetten", "Washington, D.C." and "St. Vith" stay). So the
    ASCII
    name is an alias exactly where folding keeps a letter apart: "Lodz" finds Łódź. The difference from shop names,
    stated (ticket 07 owns making them one rule): shop names fold by `fold_text` (migration 0022: `unaccent`, then only
    a–z and digits), so "Łódź" is "lodz" there and Greek or Cyrillic letters vanish; place names keep their letters.
    For Benelux names the two agree.
- **Region** is the admin1 division's English name (Belgium's mapped to its existing region names, so its filter ids
  stay), `region_code` GeoNames' admin1 code. **Province** comes from the explicit admin2 table (Belgium only).
- **Postal codes** come from GeoNames' postal file, joined by the municipality's code in the configured column, and
  from GeoNames' own `post` names of the municipality and its seat; each is stored as the country's rule reads it
  (`storedPostal`, the same rule as `postal_fits`; LU's `L-` prefix removed); a code the rule refuses is listed. A row
  whose code names no municipality of the extract (a stale code of a merged municipality: Hellevoetsluis has none,
  Hobscheid carries its old commune's) is joined first through the manifest's explicit map, `postal.staleCodes`
  (`"<admin1>.<code>"` to the current municipality's code, ADR-0012 §3: LU's communes merged in 2018 and 2023; a
  target that is no municipality code of the extract refuses the country; the report lists each row it joins), else
  by its place name only when that name is exactly one current town
  (PPL, PPLA…PPLA5, PPLC, PPLG) of the extract in the row's admin1 and within 10 km of the row's point (a row without
  a point: admin1 alone; [D-085](DECISIONS.md)), to that town's municipality; the report lists each such row (the
  first 10, and how many more). With none or several it stays unmatched. The report lists the unmatched rows by the value of the joined column, the 15 largest groups with 3 examples each
  (each with the row's place and its admin1, admin2 and admin3 codes) and how many groups it leaves out, so a mapping
  error shows.
- **Land area** comes from the official table by the municipality's statistical code (its GeoNames admin code with the
  configured prefix, NL `GM`), converted to km². A place without one, or with a non-positive one, is left out and
  listed; the country's other places load (owner §3).
- **Taxonomy collisions, a policy for the owner to see** (FR-037, FR-054.4: a place name may not equal a taxonomy
  label or alias): an alias that does is dropped; a place whose English or official name does is **left out entirely**
  (it is not loaded under another name). The report lists each alias and each place, so the owner can decide (rename
  the term, or load the place by hand under a reviewed name); `pnpm content:sync` keeps passing.
- **Border (ADR-0012 §4):** each reference point is measured against its country's polygon: inside; outside but within
  the 2 km tolerance; beyond it. Every such place loads and is listed for review with its distance (see "Border
  tolerance review" above): a place beyond the tolerance keeps its point, and its shops are listed at city level
  without a map point. Beyond 25 km it needs the manifest's `beyondBorder` acknowledgement, or apply refuses. Only a point that looks swapped (latitude and longitude exchanged: outside, and inside once
  swapped back) is left out as an invalid point, listed.

### One transaction, idempotent, never destructive

- A dry run is the whole load in one transaction that is rolled back; apply commits the same transaction. An advisory
  lock keeps two loads apart. A row the database refuses (a constraint, the postal trigger, a damaged name) fails the
  whole load: nothing is committed (`tests/integration/gazetteer-loader.test.ts`).
- One `sources` row per source, the loader's own (marked `acquisition_method = 'gazetteer loader'`, `LOADER_MARK`;
  migration 0052 reserves the mark for the loader, and an import may not use it), found by the source's name. A new
  version updates its version (with a digest of its files' checksums), licence, attribution and origin; a second
  identical load writes nothing. A fixture manifest's rows also carry `allowed_use = FIXTURE_USE`, by which `pnpm
  data:guard` reports their places as fixture data.
- Places upsert by `(source_id, source_ref)`: a new place gets a slug from `newPlaceSlug` (the most populous first,
  checked against every slug in the database and every slug given earlier in the load); an existing place keeps its
  slug, id, country and source (the role cannot write them), and is updated only when its data changed. A source_ref
  the country already has under another of the loader's sources refuses the load, so renaming a source in the manifest
  can never duplicate its places.
- **No silent duplicate of an existing place** (owner §3): a new place whose label (English name and region, folded)
  an existing place of another source has needs a decision in the country's `existingPlaces` (manifest): `{"use":
  "<slug>"}`, that place stands for it and the new one is not loaded (attaching the existing place to the source is an
  owner step: the loader cannot write another source's place); or `{"distinct": "<slug>"}`, it is a different place
  and loads. Without a decision the dry run lists the pair and apply is refused. The fixture manifest declares
  GeoNames' Gent distinct from the seed's `ghent`.
- A postal code the source no longer lists stays on the place (a shop may use it); the report lists it per place as
  "dropped by the source" for an editor to review.
- Nothing is deleted by a load. A place missing from a new extract stays, listed as "not in this extract" for an
  editor; retiring one follows the step below.
- A polygon is added only for a country without one; an existing one (Belgium's, migration 0002) is kept. The role
  cannot update a polygon and deletes only its own (a rollback), so a load never replaces one. Replacing a boundary is a
  separate reviewed change.

### The report

`report.md` and `report.json` (no data beyond counts and names, no credential): each file's sha256 and pin state; the
sources rows (inserted, reused or updated from a version); per country the polygon (its name, bounding box, kept or
inserted), places new, changed, unchanged, left out (with reasons) and not in the extract, reference-point
provenance, the border measurement (each place within or beyond the tolerance, with its distance), postal codes
(distinct keys, places without one, unmatched and refused codes, codes the source dropped per place), the aliases
added per place, each alias and each place left out for a taxonomy name, the labels several places of the country
share in the database and the load together (ticket 03's limit: decide a further qualifier before the load), each new
place with an existing place's label and its decision, the official names that differ from GeoNames', the English
candidates with their status (those needing a decision first), the aliases dropped, the postal rows joined by name,
`place_names` keys added; and the measured growth of `places`, `place_names` and `coverage_areas` with an estimate of
208 bytes per `place_names` key (ticket 02). `report.md` shows the first 10 entries of each long review list and how
many more there are; `report.json` holds them all. Apply also writes `rollback.json`: the rows it replaced and the ids
it inserted.

### Rollback

`pnpm gazetteer rollback <rollback.json>`, as the loader, in one transaction: restores the places and sources rows the
load changed, deletes the places, polygons (by country, whichever source row they used) and sources rows it inserted. It refuses, changing nothing, when a row
changed after the load (roll back the later load first) or when a row it inserted is referenced now (a shop or
nomination uses a place). A `rollback.json` is valid only until a later load touches the same rows.

### Running it

- **Locally (fixture):** `pnpm gazetteer dry-run --manifest tests/fixtures/gazetteer/manifest.json --dir
  tests/fixtures/gazetteer --out <dir> BE NL LU`, then `apply` with the same arguments, again (nothing changes), and
  `pnpm gazetteer rollback <dir>/rollback.json`. Never download a source file locally.
- **On GitHub (real sources, dry run):** the manual workflow `.github/workflows/gazetteer.yml` ("Gazetteer dry run",
  input `countries`, default `BE NL LU`) downloads the manifest's files on GitHub's network, migrates a disposable
  Postgres inside the runner (no fixtures, no secret; only the loader gets a password, `pnpm db:passwords --loader`),
  runs the dry run and uploads only `report.md` and `report.json`, and only when the step before it found no
  connection text in them (its only upload). A workflow is dispatchable once it is on `main`.
- **On GitHub (production):** "Production load" below. `--expect-checksums <report.json>` (dry-run and apply) is the
  loader's part of it; `pnpm gazetteer compare <reviewed report.json> <new report.json>` exits 1 unless both plan the
  same counts; `pnpm gazetteer credits <CC>...` (no database) exits 1 unless the methodology page credits every source
  those countries use. A flag without a value (`--dir` last, or followed by another flag) is an error, never the next
  argument.

### Production load (each one approved by the owner)

`.github/workflows/gazetteer-production.yml` ("Gazetteer production load", manual, from `main` only, one at a time:
concurrency group `gazetteer-production`, `contents: read`, every action pinned to a commit SHA, no `pull_request`
trigger). The owner approved the Netherlands and Luxembourg on 2026-12-07 (input `countries`, default `NL LU`); every
other country, and every later load, is approved on its own (D-084 §5, §15). D-088 records how the approval works: the
owner approves the reviewed dry run's report, and the apply job applies exactly the bytes that report lists. A test
keeps the workflow's safety properties (`tests/unit/gazetteer-production-workflow.test.ts`).

- **Credits first (both jobs):** `pnpm gazetteer credits <countries>` needs no database. For every source the
  countries use (the manifest's), each attribution that is not public domain must stand on
  `content/pages/methodology.md` word for word (whitespace flattened, the rule of `pnpm data:guard`) and, under CC BY,
  say that the data was changed; otherwise nothing runs (the check `gazetteerCreditProblems` makes only exists once
  places are loaded, which is too late). It reads the page in the commit being run, so the page must also be live,
  deployed from `main`, before the load.
- **Job `dry-run`** (no environment, no secret): the dry run of the workflow above, in a disposable Postgres inside the
  runner, on files downloaded on GitHub's network. After the check that the report holds no connection text it uploads
  the artifact `gazetteer-production-dry-run`: the source files exactly as downloaded (public geodata), `report.json`
  and `report.md`; it also writes `report.md` to the run summary, which is what the owner reads before approving.
- **Job `apply`** (`needs: dry-run`, `environment: gazetteer-production`: the owner's approval gates it, and the
  secret exists only there):
  1. checks the credits again;
  2. downloads that artifact (the sources are never downloaded again, GeoNames regenerates its files daily) and checks
     that the folder holds exactly the files `report.json` lists, each with its sha256 (`sha256sum --check`);
  3. runs `pnpm gazetteer dry-run --expect-checksums report.json` against production, as the loader role (one
     transaction, rolled back);
  4. `pnpm gazetteer compare`: only when that plan has the same counts as the reviewed dry run (per country the places
     new, changed, unchanged and left out, and no refusal) does it go on. The reviewed dry run ran on an empty
     disposable database, so this gate fits the first load into an empty gazetteer, as NL and LU are; a later load
     into a populated one (changed and unchanged places) needs the owner to decide a different gate first;
  5. `pnpm gazetteer apply --expect-checksums report.json` with `DATABASE_URL_LOADER` from the secret;
  6. after the same connection-text check, uploads `gazetteer-production-apply` (90 days): the production dry-run
     report and the apply report, `report.md`, `report.json` and `rollback.json`, each in its folder, and writes
     them to the run summary.
- **The secret:** `GAZETTEER_LOADER_DATABASE_URL`, the `gazetteer_loader` role's connection to Neon `main`, is read
  only through the `env` of the two steps that connect: never on a command line, never written to a file, never
  echoed (`set +x`; the loader's error messages redact the URL, its host and its password). The loader role is the only
  credential: no owner credential, no Neon API key reaches CI. The job refuses to run from any ref but `main`.
- **Follow-up (not built):** the two jobs share one download loop, copied from `gazetteer.yml`. A change to one is a
  change to both; a composite action would end that.

Operator steps, for each load. `pnpm gazetteer:credential set|lock` (`scripts/gazetteer/loader-credential.ts`) is the
operator's tool for steps 3 and 7; it runs in the operator's own terminal with the owner's connection
(`DATABASE_URL_ADMIN` in `.env.staging.local`, a Neon address only), prints no secret and writes none to a file.
0. **Neon `main` is migrated to this commit's head** (`node --experimental-strip-types
   --env-file=.env.staging.local scripts/db.ts migrate`, as the owner). Done on 2026-12-07 up to 0058; every later
   migration comes before a load, because the disposable database of the dry run is migrated from the workflow's commit
   and the compare gate assumes the same schema.
1. Check Neon's free-tier storage against the dry run's growth figures (D-084 §15). The methodology page carries the
   source credits and is live (`pnpm gazetteer credits NL LU` passes; the page is deployed from `main`).
2. Read what main holds before approving anything: it has no branch protection and lanes land on their own, and the
   `apply` job runs whatever main holds with the secret. Read `git diff <last reviewed commit>..origin/main --
   .github scripts package.json pnpm-lock.yaml` (for a first load, those paths in full: the two gazetteer workflows,
   `scripts/gazetteer/`, `scripts/redact.ts`, the lockfile), and the commit's migrations.
3. `pnpm gazetteer:credential set`: a new random password of 48 characters (never shorter than 24; letters and digits
   only), set on the `gazetteer_loader` role; the script checks that the role logs in with it, and stores the direct-host
   connection (`sslmode=require`) as the secret `GAZETTEER_LOADER_DATABASE_URL` of the GitHub environment
   `gazetteer-production` (required reviewer: the owner; deployable from `main` only).
4. Run the workflow on `main` (Actions, "Gazetteer production load", `countries`). Read the `dry-run` job's report in
   its run summary (counts, border and postal reviews, growth) and approve the `apply` job only when it is what was
   reviewed. `report.md` shows the first 10 of each long list; `report.json` of the `gazetteer-production-dry-run`
   artifact holds them all, among them the English-name decisions of the manifest's `nameEn` (16 for NL: `jq
   '.countries[].plan | {englishCandidates, exonyms}' report.json`), which the owner sees with this approval (D-085).
5. Download `gazetteer-production-apply`. Commit its reports and `rollback.json` with the load's evidence, in the
   reviewed lane that records the load in LANE-LOG (sources, versions, the sha256 of each file, row counts) and STATUS.
   The rollback is valid only until a later load touches the same rows; a later load's own `rollback.json` comes first.
   Run `pnpm data:guard` in the operator shell against production now: it fails for any loaded source whose credit is
   not on the methodology page.
6. If the step "No credential in the reports" fails after the apply committed, nothing is uploaded and `rollback.json`
   is lost with the runner. Read the run log: the apply step ends with "Applied: ..." when it committed. To undo the
   load without the file, delete, as the owner, the loader's own
   rows: the places and `coverage_areas` of the `sources` rows whose `acquisition_method` is `gazetteer loader`, then
   those `sources` rows (for a first load into an empty gazetteer that is everything the load wrote; a place a shop
   already uses blocks the delete).
7. `pnpm gazetteer:credential lock`: another random password nobody keeps, and the secret deleted. Optionally pin the
   files' checksums in the manifest from the report, in a reviewed lane.

To roll a load back after the secret was deleted (step 7 done): put a new random password of at least 24 letters and
digits into `DATABASE_URL_LOADER` (direct host, `sslmode=require`) in the operator shell with `DATABASE_URL_ADMIN`
(the owner's) beside it, `pnpm db:passwords --loader`, download `rollback.json` from the `gazetteer-production-apply`
artifact of the load's run, `pnpm gazetteer rollback rollback.json`, then `pnpm gazetteer:credential lock` again. The
rollback refuses, changing nothing, when a later load or a shop changed those rows (see "Rollback").

Retiring a place: never by a load. Mark it in the lane log, merge or move its shops, then delete it as the owner.

### Attribution

The source's required attribution is shown wherever its licence asks (the methodology page and the map attribution;
`docs/operations/MAP-LICENSES.md`). `pnpm data:guard` fails for a place or polygon source without a licence or an
attribution (`placeSourceProblems`); while the loader's places exist, for each of its sources (GeoNames, Statbel, CBS,
ACT; public-domain sources aside) whose attribution is not on `content/pages/methodology.md` word for word, or, under
CC BY, does not say the data was changed (`gazetteerCreditProblems`; the loader refuses such an attribution before it
writes; the check fails until the owner approves the credit's words, ticket 05); and for an OpenStreetMap source without the OSM credit
(`osmCreditProblems`).
Updates repeat the procedure with the new version. A changed land area or reference point changes D-028 distances, so
run the ranking tests too.
