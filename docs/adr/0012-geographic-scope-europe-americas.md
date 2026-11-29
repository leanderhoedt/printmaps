# ADR-0012: Geographic scope: Europe and the Americas, country by country

**Status:** Proposed by Claude on 2026-11-29, for the owner's approval. Nothing here is implemented. The scope itself is
the owner's decision of 2026-11-29 (D-083 (2)); this ADR says how the product reaches it. Legal points are questions for
counsel, not advice.
**Context:** D-083; spec §0.3 (still "Belgium-focused pilot … extend into Netherlands and Luxembourg without changing
schema"), FR-054, FR-039, FR-046, FR-011 (ADR-0005, D-028), D-045, D-009 (licensed gazetteer), D-010 (controller and
legal), D-052 (erasure); docs/GAZETTEER.md; docs/05; tickets 05, 77 and 74 in `.scratch/atlas-v1`. The street tiles for
the region are done (`workers/tiles/regions/europe-americas.geojson`, `.github/workflows/tiles.yml`) and are not part of
this decision. Feature spec and tickets: `.scratch/geo-expansion/`.

## Decision

1. **Scope.** Shops can be listed and claimed in these countries and territories (ISO 3166-1 alpha-2, as `places.country`
   stores them), opened in waves (§9):
   - **Europe:** the EU (AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK), the rest of the
     EEA (IS LI NO), GB and CH, and the small states and territories inside the region file (AD MC SM VA AX FO GI GG JE
     IM). The rest of geographic Europe (AL BA ME MK RS XK MD UA) is a later wave of its own, by a separate owner
     decision. BY and RU (EU sanctions) and TR GE AM AZ KZ (transcontinental; GE AM AZ KZ only partly inside the tile
     region) stay out unless the owner and counsel decide otherwise.
   - **The Americas:** every country and territory from Alaska to Tierra del Fuego: US (with Alaska and Hawaii), CA, PR, VI;
     MX GT BZ SV HN NI CR PA; CU JM HT DO BS BB TT AG DM GD KN LC VC; AR BO BR CL CO EC GY PY PE SR UY VE; AI AW BL BM BQ CW
     FK GF GL GP KY MF MQ MS PM SX TC VG. Not GS or UM (no settled population).
   - **Not in scope:** everything else. The tile region is two boxes, so it also draws North Africa and the Middle East up to
     45° E and 27° N; those countries get no places. Places in scope but outside the tiles (the Canadian and Greenland
     Arctic north of 72° N, the Aleutians west of 170° W) are listable, without street detail.
2. **What "covered" means.** A country is covered when all of these hold, and only then may its listings be published and
   copy mention it:
   - its places are loaded from a recorded source (§3), each with a reference point and a land area > 0;
   - its coverage polygon is in `coverage_areas`;
   - its row in `countries` (§4) holds its postal-code rule, calling code and distance unit, tested;
   - the copy and legal text that apply there are reviewed (privacy notice and terms by counsel, §7; copy by the owner);
   - the owner has set `countries.covered_on`.
   A shop in a country that is not covered may exist as a draft (as today, without a map point), never as a published
   listing. Copy names covered countries only ("Do not claim Benelux-wide coverage before it exists", spec §0.3).
3. **Gazetteer sources.** Downloads and loads run on GitHub's network, like the tiles, never through the owner's connection.
   Each source is a `sources` row with licence, version, attribution and origin URL (GAZETTEER update procedure).
   - **Places: GeoNames** (CC BY 4.0[^gn]): names, ASCII names, alternate names, admin levels, a point, population. A place
     stays a municipality (the smallest administrative unit people write as their town: commune, Gemeinde, município,
     incorporated place), its reference point the GeoNames point of the municipality's seat. Only names in the official
     languages, English and the exonyms people search with are loaded, not every alternate name GeoNames holds.
   - **Postal codes: GeoNames postal codes** (CC BY 4.0[^gnz]). The data is uneven, and the rule per country says so
     (§5): only the first part for CA, NL and GB in the main file (full codes in separate files); the first letters only
     for IE and MT and the first digits for CL ("for copyright reasons"); the first 5 positions for AR; only codes ending
     -000 for BR; and no file at all for GR, BA, ME, XK, AG, AW, BB, BL, BO, BQ, BS, BZ, CU, CW, DM, GD, GY, JM, KN, KY,
     LC, MF, MS, NI, SR, SV, SX, TT, VC, VE and VG[^gnzdir]. Some of those have no postal codes in use at all.
   - **Coverage polygons: Natural Earth** admin-0 1:10m, as for Belgium today (public domain; credit
     optional[^ne]), keeping the 2 km tolerance. Territories with their own ISO code (GF, GP, MQ, PR, GL…) take their
     polygon from Natural Earth's map units, which split France's overseas regions[^ne0]. The loader fails unless every
     covered code finds exactly one polygon. Natural Earth draws de facto boundaries and offers point-of-view editions;
     which view applies to disputed areas is an owner decision.
   - **Land area: no single open source.** GeoNames has none (no area or shape column[^gnd]), yet ADR-0005 needs one for
     every place. Per country, in this order, each a source of its own: an official statistics list that is open
     (Eurostat's LAU lists give total area per municipality "if available" for the EU and EFTA[^lau]; the US Census
     Gazetteer files give area and a representative point for places[^census]; their reuse terms are checked before
     use), then the area of a Who's On First polygon (CC BY, licences differ per source, "linking back to the License is
     required"[^wof]). A place without a trustworthy area is not loaded; its country waits.
   - **OpenStreetMap is not used for places or boundaries** in these waves. It would need the OSM credit on the map and
     link previews (`scripts/data-guard.ts` `osmCreditProblems` fails until it is built) and its share-alike terms on
     what is built from it[^osm], which docs/03 and docs/05 require counsel to assess first.
   - **Attribution:** GeoNames and Who's On First are credited on the methodology page and in `sources.attribution`, with
     a note that the data was changed (selected, normalised); the data guard also fails for a place source without a
     licence or attribution.
4. **Schema (additive; forward-only migrations, each with a rollback note).**
   - A new `countries` table: `code` (ISO alpha-2, primary key), `name_en`, the postal rule (§5: `postal_check`,
     `postal_pattern`, `postal_key`, `postal_display`), `calling_code`, `trunk_prefix`, `distance_unit` (`km`|`mi`),
     `address_format`, `covered_on`. RLS on; `atlas_public` reads it (pgTAP allowlist updated).
   - `places` gains `official_names jsonb` (language → official name, for languages beyond `name_nl`/`name_fr`/`name_de`),
     `population`, and `source_ref` (the source's own id, unique per source, so a reload upserts by it). The check
     `places_official_name` counts `official_names` too; `places_postal_codes_format` (four digits) becomes a generic
     shape check, the country's rule being enforced by the loader and the shop trigger. The old columns stay;
     dropping them later would be irreversible and is not part of this ADR.
   - `places.slug` stays globally unique, so no URL or `?place=` link changes. A new place whose English name is taken
     gets `<name>-<region>-<country>` (`paris-texas-us`), then the GeoNames id. Existing slugs never change.
   - `check_shop_place` reads the rule from `countries` instead of the `NL` special case; BE, NL and LU behave exactly
     as now (tests). The publish path refuses a listing whose country is not covered.
   - `coverage_areas`: one row per covered country, as data migrations (rollback: delete the rows).
   - `erased_words`/`erased_pattern` (0026) learn each covered country's calling code and trunk prefix. Their output
     for BE, NL and LU values must not change, because `erased_details` stores keyed hashes of it (a test over a corpus).
   - `fold_text` and the place `normalize` keep non-Latin letters before Greek or Cyrillic places load (GR, CY, BG):
     today `[^a-z0-9]` turns them into nothing. Slugs stay ASCII, from GeoNames' ASCII names.
5. **Postal codes, addresses, phones, units.**
   - **Postal rule per country:** `postal_pattern` validates the normalised code (upper case, no spaces) and captures
     its **key**, the part the gazetteer can match: the whole code (BE `9000`, US `97201`), the first four digits (NL),
     the outward code (GB `SW1A`), the FSA (CA `K1A`), the routing key (IE). `postal_display` is the stored form (NL
     `3011 AB`). `postal_check` says what is checked: `place` (the key must be one of the place's codes, as today),
     `format` (the gazetteer's codes are missing or partial: the format only, and postal-code search cannot resolve
     there), `none` (no postal codes in use: a shop's postal code must be empty). Proposed source of formats and
     calling codes: GeoNames' country information file, `countryInfo.txt` (CC BY)[^gnd]; that its columns fit is
     checked when wave 1 loads (not downloaded for this ADR). "No postal codes" comes from the national postal
     operator, with its source noted in the migration.
   - **A bare postal code** resolves within the country the visitor is already searching in (the place or map view);
     without one it returns suggestions labelled with their country. `1000` is Brussels, Sofia, Ljubljana, Skopje and
     Lausanne; `9000` is also Aalborg and St. Gallen.
   - **Addresses:** the atlas stores no street address, only a place, a postal code and an optional point. The address
     line follows `address_format`: today's "Ghent, 9000 · Belgium" for Benelux, with the region where a country needs
     it to tell towns apart ("Portland, Oregon 97201 · United States"); JSON-LD gains `addressRegion` there. Place
     suggestions everywhere show region and country ("Paris, Texas, United States"), ordered by population. Region
     filter values are scoped by country (region names repeat across countries: Limburg, Córdoba, Santa Cruz); today's
     Belgian ids (`flemish-region`) keep working.
   - **Phones:** owners' numbers are parsed with the place's country as the default region and stored in E.164; links
     and display use the international form. The rules differ too much to hand-write (NANP has no trunk 0, Italy keeps
     its leading 0 after +39), so the parser is libphonenumber-js (MIT[^lpn]), server-side only; a new dependency
     needs the owner's approval with this ADR. The database keeps its generic shape check as a backstop. Log redaction
     (`lib/monitoring.ts`) learns national forms beyond Belgium's, such as `(212) 555-0100`.
   - **Units:** km stays the unit of storage and ranking. Distances and the D-045 radius steps show in miles where
     `distance_unit` is `mi` (US, PR, VI; GB is the owner's choice), with steps of their own (the owner's choice;
     `.scratch/geo-expansion/spec.md` §6).
6. **Languages.** English stays the only interface and launch language. Further locales are a later decision, made per
   wave from demand and the ability to review translations (spec §0.4: never machine translation presented as
   reviewed). In likely order of reach: Spanish, Portuguese, French, German, Dutch, Italian. Search aliases for
   taxonomy terms (today NL and FR only, AM-16) are a separate, smaller decision; adding languages there needs a schema
   change of `taxonomy_terms` and reviewed aliases, and counts against the FR-037 collision check.
7. **Legal and privacy (for counsel).** EU GDPR is the baseline (docs/05, D-010); data stays where it is (Neon in
   Frankfurt, R2 in the EU jurisdiction). Before each wave, counsel reviews the privacy notice and terms for its
   countries. Questions to put to them, not answers:
   - Wave 2: UK GDPR and the Swiss data protection act alongside the GDPR; GF, GP, MQ and MF are part of the EU.
   - Wave 3: whether any US state's comprehensive privacy law applies to a free directory run by an EU controller (the
     laws and their thresholds vary; IAPP keeps a tracker[^iapp]); Canada's PIPEDA[^pipeda] and Quebec's private-sector
     act as amended by Law 25[^qc] (and whether Quebec's French-language rules reach the site); CASL for email.
   - Wave 4: Brazil's LGPD applies to processing abroad that offers services to people in Brazil (Art. 3)[^lgpd], and
     most countries there have a general data-protection law; Cuba and Venezuela (sanctions, and whether US-based
     providers serve visitors there).
   - Everywhere: whether listing a business, and a sole trader's details, from public sources without consent is lawful
     there (the GDPR question of D-010, asked again per jurisdiction). The EU's adequacy list (UK, CH, AD, FO, GG, IM, JE,
     AR, BR, CA for commercial organisations, UY, US for Data Privacy Framework participants) bears on transfers to
     providers, not on who may be listed[^adeq].
8. **Moderation and data rights.**
   - More volume and more sources: each listing import keeps docs/05's per-batch source, licence, method and allowed-use
     record; national business registers differ in openness and licence and are assessed one by one; no scraping.
   - Editors check evidence in other languages and from other registries; a claim's evidence guidance (which documents
     prove a link to a business) is written per country before its wave opens. Admin queues, reports and the stale
     queue filter by country.
   - Rights requests and the D-052 erasure work the same in every country; erasure needs §4's calling codes first.
   - A wave opens only when the editors who will moderate it can read its languages; otherwise it waits.
9. **Rollout in waves.** Each wave is demonstrable on its own: its countries covered (§2), its places searchable, a
   labelled fixture shop listed, nominated and claimed there in the e2e suite.
   - **Wave 1, Benelux (BE NL LU):** the first production gazetteer (D-009), the `countries` table and place lookup in
     the database. Replaces ticket 77.
   - **Wave 2, EU/EEA, GB, CH and the small states and territories:** extended Latin, Greek and Cyrillic in fonts and
     search, the map framed beyond Benelux, international phones.
   - **Wave 2b, the rest of geographic Europe:** after its own owner decision.
   - **Wave 3, US and Canada (with PR and VI):** regions in addresses, miles, ZIP and FSA rules.
   - **Wave 4, Latin America and the Caribbean:** countries without postal codes or with partial ones.
   Waves 3 and 4 do not depend on wave 2's countries being covered, only on the shared groundwork. Two owner requests
   of 2026-11-29 have tickets in the same set but are not decided here: a globe view at low zoom over a world sheet,
   and an Explore panel with a heading for the area in view and richer cards. Both stay in the approved printed-atlas
   identity (ADR-0003) and need the owner's design approval.
10. **Out of scope:** other continents; paid data (no commercial gazetteer, postal or business list); OSM imports;
    interface translations; street addresses; any change to the street tiles.

## Alternatives

- **One world gazetteer from OpenStreetMap** (places, boundaries and areas in one source): complete and current, but
  ODbL share-alike on a database built from it, the OSM credit on every surface, and the spec's ban on unassessed OSM
  imports (§9). Revisit with counsel's view.
- **Who's On First alone:** names, hierarchy and polygons together, but licences differ per source and some are unstated;
  GeoNames is simpler to credit. Kept for land areas.
- **A commercial gazetteer or postal file** (Royal Mail PAF, Canada Post, Correios, Eircode): complete codes, but paid and
  licensed per use; out of scope (§10).
- **Country-scoped slugs** (`unique (country, slug)`): cleaner, but every `?place=`, API and cached link would need a
  country, and today's links would need redirects; qualified slugs only for collisions keep every link working.
- **No `countries` table** (a `case` per country in the trigger, as for NL): fine for three countries, unreadable for
  ninety; the rules also feed the UI, imports and erasure.

## Consequences

- The gazetteer grows from five fixtures to hundreds of thousands of places, so place resolution moves into indexed SQL:
  today every server instance loads the whole table (`readGazetteer`, cached) and scans it in memory, and a place page
  loads all places of its country on each request.
- FR-054.2's table test (`9000` → Ghent) holds only with Belgium as the search's country; the spec changes with it.
- Large municipalities (Brazil, rural Canada) make D-028's city-level distance very approximate; ADR-0005 accepted that
  price for Belgium, and its revisit trigger now applies.
- The FR-037 alias check meets many more place names, and some will equal a term's label or alias; collisions are
  resolved case by case in content, as today, and the loader reports them before a load.
- Copy approved by the owner ("starting in Belgium", the plate caption, the count line) changes per wave, with approval.
- Costs: the tiles are accounted in D-083; places and postal codes add a few hundred MB to Neon at most (to check against
  the plan when wave 2 loads).

## Requirements affected

Spec §0.3, §0.4 (unchanged, restated), FR-054 (1–3), FR-039, FR-046, FR-011 and ADR-0005 (land area per place), D-045
(steps in miles), D-052 (erasure normalisation), FR-037 (alias collisions), FR-003 (count line), docs/04 location plan,
docs/05 go-live signoff 2 (per jurisdiction), ADR-0008 (public allowlist gains `countries`), ADR-0006 (one server
dependency).

## Spec change

PRODUCT-SPEC §0 "Decisions and precedence", item 3 (the brief called it §1 item 3; FR-054.1 cites it as §0.3). Replace:

> 3. **First geography:** Belgium-focused pilot, designed to extend into Netherlands and Luxembourg without changing
> schema. Do not claim Benelux-wide coverage before it exists. Seed none of the production DB with fake businesses.

with:

> 3. **Geography:** Europe and the Americas (D-083, ADR-0012), opened country by country in waves: Belgium, the
> Netherlands and Luxembourg first; then the EU/EEA, the United Kingdom and Switzerland; then the United States and
> Canada; then Latin America and the Caribbean. A country is covered only when it has gazetteer places, a coverage
> polygon, its postal and phone rules, and reviewed copy and legal text that apply there (ADR-0012 §2). Listings are
> published only in covered countries, and copy claims coverage only for them. Seed none of the production DB with fake
> businesses.

Consequential edits, in the same change:
- FR-054.1: "official names (nl/fr/de as applicable)" → "official names in the place's official languages"; "The schema
  covers NL/LU without change (§0.3)" → "Country rules live in `countries` (ADR-0012)".
- FR-054.2: the table test runs with Belgium as the search's country; a bare postal code shared across countries
  returns suggestions labelled with their country.
- FR-054.3: "pilot coverage = BE" → "the covered countries (ADR-0012 §2)"; a postal code is checked by its country's
  rule (`place`, `format` or `none`).
- FR-046: "all Benelux records" → "all records".

## Approval / date

Proposed 2026-11-29. Needs the owner's approval of the scope lists, the wave order, the sources, the new dependency and the
spec change; counsel's review per wave (§7).

## Revisit trigger

Counsel's view on OSM-derived data; a free source of full postal codes for GB, CA, IE or BR; demand for a locale; a
country asking to join outside these waves.

[^gn]: GeoNames dump readme: "This work is licensed under a Creative Commons Attribution 4.0 License",
    https://download.geonames.org/export/dump/readme.txt (checked 2026-11-29).
[^gnz]: GeoNames postal-code readme, licence and per-country notes, https://download.geonames.org/export/zip/readme.txt
    (checked 2026-11-29).
[^gnzdir]: Files present in https://download.geonames.org/export/zip/ on 2026-11-29, compared with §1's lists.
[^gnd]: GeoNames dump readme: the `geoname` table has no area or shape column; `countryInfo.txt` holds "country
    information: iso codes, fips codes, languages, capital, …" (its postal-format columns not checked here),
    https://download.geonames.org/export/dump/readme.txt (checked 2026-11-29).
[^ne]: Natural Earth terms of use: public domain; "Crediting the authors is unnecessary",
    https://www.naturalearthdata.com/about/terms-of-use/ (checked 2026-11-29).
[^ne0]: Natural Earth 1:10m admin-0: de facto boundaries by default, point-of-view variants, map units for overseas
    regions, https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/ (checked 2026-11-29).
[^lau]: Eurostat, local administrative units: "total population and total area" per LAU "if available", EU-27 and EFTA /
    candidate countries, https://ec.europa.eu/eurostat/web/nuts/local-administrative-units (checked 2026-11-29; no reuse
    licence on that page).
[^census]: US Census Bureau, Gazetteer files: area measurements and representative coordinates for places, county
    subdivisions and ZCTAs, https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html
    (checked 2026-11-29; no use terms on that page).
[^wof]: Who's On First licences, https://whosonfirst.org/docs/licenses/ (checked 2026-11-29).
[^osm]: OpenStreetMap copyright and licence (ODbL), https://www.openstreetmap.org/copyright (checked 2026-11-29).
[^lpn]: libphonenumber-js, MIT licence, https://gitlab.com/catamphetamine/libphonenumber-js (checked 2026-11-29).
[^iapp]: IAPP US state privacy legislation tracker, https://iapp.org/resources/article/us-state-privacy-legislation-tracker/
    (updated 8 September 2026).
[^pipeda]: Office of the Privacy Commissioner of Canada, PIPEDA,
    https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/
[^qc]: Act respecting the protection of personal information in the private sector (chapter P-39.1),
    https://www.legisquebec.gouv.qc.ca/en/document/cs/p-39.1
[^lgpd]: Lei nº 13.709/2018 (LGPD), Art. 3, https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
[^adeq]: European Commission, adequacy decisions (Brazil adopted January 2026; UK renewed December 2025),
    https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en
    (checked 2026-11-29).
