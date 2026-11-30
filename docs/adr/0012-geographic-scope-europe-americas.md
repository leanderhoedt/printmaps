# ADR-0012: Geographic scope: Europe and the Americas, country by country

**Status:** Accepted with amendments, owner 2026-11-29 (D-084). Proposed by Claude the same day; the owner's ruling is
recorded verbatim in `docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md` and governs wherever this text and it differ.
Architectural approval is not legal approval: D-010 and the launch gates stay as they are.
**Context:** D-083 (2) (Europe and the Americas), refined by D-084; spec §0.3 (amended with this ADR), FR-001, FR-003,
FR-039, FR-042, FR-043, FR-046, FR-054, FR-011 (ADR-0005, D-028), D-045, D-009 (licensed gazetteer), D-010 (controller
and legal), D-042 (contact publication), D-052 (erasure); docs/GAZETTEER.md; docs/05. The street tiles for the region are
done (`workers/tiles/regions/europe-americas.geojson`, `.github/workflows/tiles.yml`) and are not part of this decision.
Feature spec and tickets: `.scratch/geo-expansion/`. Replaces `.scratch/atlas-v1/issues/77-netherlands-luxembourg-coverage.md`.

## Decision

The international architecture is built once; countries are activated one at a time, by data quality, operational
readiness, actual demand and legal approval. No expensive global data project comes before demand is shown.

1. **Long-term scope** (ISO 3166-1 alpha-2, as `places.country` stores them):
   - **Europe:** the EU (AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK), the rest of the
     EEA (IS LI NO), GB, CH, the small states and territories inside the region file (AD MC SM VA AX FO GI GG JE IM), and
     AL BA ME MK RS XK MD UA, each subject to a country-specific review.
   - **The Americas:** every country and territory from Alaska to Tierra del Fuego: US (with Alaska and Hawaii), CA; MX GT
     BZ SV HN NI CR PA; CU JM HT DO BS BB TT AG DM GD KN LC VC; AR BO BR CL CO EC GY PY PE SR UY VE; AI AW BL BM BQ CW FK GF
     GL GP KY MF MQ MS PM PR SX TC VG VI. Not GS or UM (no settled population).
   - **Outside the current operational scope:** RU and BY. **Deferred:** TR and the Caucasus (GE AM AZ); KZ stays out as
     proposed. This is an operational scope decision, not a claim that every excluded country is prohibited by
     sanctions; counsel assesses actual restrictions where relevant.
   - **Not in scope:** everything else. The tile region is two boxes, so it also draws North Africa and the Middle East up
     to 45° E and 27° N; those countries get no places. Places in scope but outside the tiles (the Canadian and Greenland
     Arctic north of 72° N, the Aleutians west of 170° W) are listable, without street detail.
2. **Three separate notions, not one "covered"** (owner §2), in the smallest representation:
   - **Geographic data readiness** (derived, not stored): a country has its `countries` row (rules, §5), one coverage
     polygon, and places that passed the load checks. Readiness may be partial: a place without a valid land area stays
     unavailable, and the others are usable. It lets a shop reference a place and a point be checked; it publishes
     nothing and is never shown as coverage. Each country's state is documented in `docs/gazetteer/<cc>.md` (§3).
   - **Publication authorization** (stored): `countries.publication` with the date it was set. On production (Neon
     `main`, the only hosted database) it is `closed` (the default) or `public`: `public` lets genuine listings publish,
     `closed` refuses all. A third value, `test`, exists only for non-production databases (local development, CI, a
     future separate test database) and lets only labelled synthetic listings publish (demo, or on a staging-test or
     fixture place); `public` refuses those everywhere. The value is set per database by an audited operator command
     (`atlas_operator`), never by a migration: no country, Belgium included, is authorized because a migration created
     its row. The command refuses `test` unless the target is local (`isLocal`, `lib/demo-mode.ts`) or the caller names a
     non-production host with `--test-on <host>` (the `seedTarget` confirmation of `scripts/db.ts`); `pnpm data:guard`
     fails for a `test` value anywhere else. The local seed sets `test` on local databases only. `public` on production
     is set per country after the owner's go, following D-009, D-010, the launch gates, counsel for its jurisdiction
     and moderation capacity (§10). Changing the value publishes no draft; lowering it while listings are published is
     refused until editors suppress them.
   - **Actual directory coverage** (derived, not stored): the published listings in a country. Every public count,
     country total, name of a country in copy, page, sitemap entry and API answer comes from published listings only. A
     country with no published listing is never presented as covered, and no copy claims comprehensive coverage.
   - **Synthetic shops never exist in the production database**, in any country, under any publication value (owner
     §2, newer than D-083 (1)). Production's only synthetic data are the staging-test places and terms, with no shops;
     `pnpm data:guard` fails for a demo shop or any shop, draft or published, on a staging-test or fixture place there.
     Publishing paths are verified on local databases and in CI.
3. **Sources: approved, with validation.** Downloads and loads run on GitHub's network, never through the owner's
   connection. Each source is a `sources` row with licence, version, attribution and origin URL. No paid dataset or
   commercial gazetteer; no unreviewed OSM-derived place or boundary import (a reviewed one would also need the OSM credit,
   `scripts/data-guard.ts` `osmCreditProblems`, and counsel on share-alike[^osm]).
   - **Places: GeoNames** (CC BY 4.0[^gn]): names, ASCII names, alternate names, admin levels, a point, population. A place
     is a municipality (the smallest administrative unit people write as their town), its reference point the GeoNames
     point of its seat. Only official-language, English and commonly searched names are loaded.
   - **Postal codes: GeoNames postal codes** (CC BY 4.0[^gnz]), uneven: only the first part for CA, NL and GB in the main
     file; the first letters for IE and MT and the first digits for CL ("for copyright reasons"); the first 5 positions
     for AR; only codes ending -000 for BR; and no file for GR, BA, ME, XK, AG, AW, BB, BL, BO, BQ, BS, BZ, CU, CW, DM, GD,
     GY, JM, KN, KY, LC, MF, MS, NI, SR, SV, SX, TT, VC, VE and VG[^gnzdir]. §6 says how each case is checked.
   - **Boundaries: Natural Earth** admin-0 1:10m (public domain[^ne]); territories with their own code take their polygon
     from its map units[^ne0]. The loader fails unless every code finds exactly one polygon.
   - **Land areas: official open statistical sources** (for example Eurostat's LAU lists, "total area … if available"[^lau];
     the US Census Gazetteer files[^census]), each with its reuse terms verified before use; **Who's On First** only as a
     fallback where the specific source licence and the entity correspondence are verified[^wof]. A place that fails the
     land-area requirement stays unavailable until a valid source exists or a separate distance-model decision is made.
   - **Joins:** by stable source identifiers and explicit administrative mappings. No name-only join where it is unsafe,
     and never a city point joined to an unrelated municipality or a metropolitan-area figure.
   - **Per-country documentation** (`docs/gazetteer/<cc>.md`): source and licence; release or version and checksum; the
     entity type; the administrative hierarchy; place coverage and missing entries; postal-code coverage; reference-point
     provenance; land-area provenance; known limitations and required attribution.
   - **Attribution:** GeoNames and any Who's On First source are credited on the methodology page and in
     `sources.attribution`, noting the data was changed; the data guard fails for a place source without licence or
     attribution. Licence review stays as it is.
4. **Borders.** Natural Earth's default de facto boundaries are used for cartographic display, with its disputed-boundary
   representation; the methodology page says the map is not an authoritative political or legal boundary. Four things
   stay separate: display geography; a place's country code (from the gazetteer, with territory-to-country mappings
   verified, overseas regions and disputed areas especially); publication eligibility (§2); legal jurisdiction (counsel).
   The 2 km tolerance of `check_shop_place` is reviewed for international use: a point outside its country's polygon but
   within the tolerance is accepted only with a review warning shown to the editor, never silently, and a point beyond it
   is refused. A country may get its own tolerance in `countries` if the review shows the need.
5. **Schema** (additive; forward-only migrations, each with a rollback note).
   - New `countries` table: `code` (primary key), `name_en`, `postal_check`, `postal_pattern`, `postal_key`,
     `postal_display` (§6), `calling_code`, `trunk_prefix` (§7, for erasure matching), `distance_unit` (§8),
     `address_format`, `publication` and `publication_set_on` (§2). RLS on; `atlas_public` reads it (pgTAP allowlist).
     `places.country` and `coverage_areas.country` reference it (ticket 01, migration 0049): a country's row comes
     before its places and its polygon.
   - `places` gains `official_names jsonb` (language → official name), `population`, `source_ref` (unique per source,
     so reloads upsert by it) and `region_code` (the source's region code, "OR"; added by ticket 03's review so
     "Portland, OR" reads as a label). `places_official_name` counts `official_names`; `places_postal_codes_format` (four digits)
     becomes a generic shape check. The old name columns stay; dropping them would be irreversible and is not decided.
   - `places.slug` stays globally unique: no URL or `?place=` link changes, and slugs stay stable across source updates. A
     new place whose English name is taken gets `<name>-<region>-<country>` (`paris-texas-us`), then the source id.
   - `check_shop_place` reads the rule from `countries` instead of the `NL` special case; the publish and restore paths
     check `publication`. BE, NL and LU behave as now unless a reviewed correction says otherwise.
   - `coverage_areas`: one row per ready country, as data loads with a rollback.
   - A dedicated, least-privileged **loader role**: writes `places`, `coverage_areas` and its own `sources` rows, never
     deletes a referenced place, nothing else. CI never gets owner privileges; production credentials never appear in
     artifacts or logs; each production load is approved separately.
   - `fold_text` and place normalisation keep non-Latin letters before Greek or Cyrillic places load; slugs stay ASCII.
6. **Postal codes and addresses.**
   - Four cases stay distinct: a valid format; a known association with the place; missing or incomplete source data;
     no postal codes in the country. `postal_check` per country: `place` (format and association enforced: BE, NL, LU as
     today), `review` (format enforced; an association the gazetteer does not confirm is accepted with a warning for the
     editor's review, as for US ZIP codes, which can differ from municipal boundaries, Canadian FSAs or partial data),
     `format` (format only, no association data), `none` (no postal codes: a code is refused). A clearly invalid format is
     refused everywhere; partial data never proves a legitimate address wrong. Formats and calling codes: GeoNames'
     `countryInfo.txt` (CC BY)[^gnd], checked when wave 1 loads.
   - A bare postal code resolves within the search's country (the searched place, else the country of the map view's
     centre), otherwise it returns suggestions labelled with their country (`1000` is Brussels, Sofia, Ljubljana, Skopje,
     Lausanne).
   - No street address is stored and the personal-data model does not grow. The address line follows `address_format`
     ("Ghent, 9000 · Belgium"; "Portland, Oregon 97201 · United States"); JSON-LD gains `addressRegion` where used. Place
     suggestions show region and country, ordered by population; population orders, it never resolves an ambiguous
     name. Region filter values are scoped by country; today's Belgian ids keep working.
7. **Phones.** libphonenumber-js (MIT[^lpn]) is approved, pinned to a reviewed version, server-side only. The country is
   the default parsing region, and valid international numbers are accepted; values are stored in E.164 and displayed in
   international format. A valid format never proves that a number belongs to a shop; D-042's publication rules stay.
   Erasure stays backward compatible: before any stored value changes, matching is designed so a value is compared in
   both its legacy (`erased_words`, 0026) and its new form against the stored hashes, and new erasures record both; no
   erased detail may return through imports or corrections. Regression cases: existing BE, NL and LU formats; NANP;
   Italy's kept leading 0; UK national and international forms; an erased number written another way; log redaction.
8. **Units.** Miles for US, GB, PR and VI; kilometres elsewhere, Canada included. Mile steps are 10, 20 and 40 mi, then
   everywhere; the km steps stay elsewhere. Storage, ranking and the `radiusKm` API stay in km; the unit changes the
   display and the selected radius only. A search that spans countries takes its unit from its anchor (the searched place,
   else the country of the map view's centre), else km. No user preference unless it proves useful.
9. **Languages.** English stays the only full interface language; geographic support does not wait for translations.
   Place names and search handle Unicode. Search aliases for printing terms stay separately reviewed; no definition is
   machine-translated and marked reviewed. Where the brand faces lack Greek or Cyrillic glyphs, a compatible fallback is
   chosen after a visual comparison.
10. **Moderation.** Editors filter and import by country (ticket 08). A country's publication authorization needs the
    capacity to review its listing accuracy, ownership evidence, corrections, privacy requests and source material. No
    editor or language expertise is invented; a qualified reviewer may use translation help, but consequential legal or
    evidentiary decisions get human verification. Each import keeps docs/05's per-batch provenance; no scraping.
11. **Legal.** EU GDPR is the baseline; data stays where it is (Neon in Frankfurt, R2 in the EU jurisdiction).
    Jurisdiction-specific questions are prepared for counsel, not answered here:
    - UK GDPR and Swiss law; GF, GP, MQ and MF are EU territory.
    - US state comprehensive privacy laws and their thresholds (IAPP tracker[^iapp]); Canada's PIPEDA[^pipeda] and
      Quebec's private-sector act as amended by Law 25[^qc], and Quebec's French-language rules; CASL.
    - Brazil's LGPD (Art. 3: processing abroad that offers services to people in Brazil[^lgpd]) and the other national
      laws; Cuba and Venezuela (applicable restrictions, provider access).
    - Everywhere: listing a business, and a sole trader's details, from public sources without consent (D-010's question,
      per jurisdiction). The EU adequacy list bears on transfers to providers, not on who may be listed[^adeq].
12. **Rollout** (owner §1). Each wave is demonstrable on its own; each country in it opens on its own.
    - **Wave 0, international foundation:** country rules, indexed place resolution, same-named place disambiguation,
      the gazetteer loader, phone and address infrastructure.
    - **Wave 1, Benelux:** BE, NL, LU; validates the architecture on a manageable dataset.
    - **Wave 2, priority markets:** US, GB, CA, DE, FR, opening independently. The US does not wait for any European
      country.
    - **Wave 3, remaining Europe:** the other EU and EEA countries, CH, the small states and territories, and AL BA ME MK
      RS XK MD UA after their country review; activation may wait.
    - **Wave 4, Latin America and the Caribbean:** architectural support kept; activation follows demand. PR and VI
      share US rules and miles and may open with the US.
    The globe view and the richer Explore panel (owner requests of 2026-11-29) are approved as direction, each built
    only after the owner approves static validation designs (tickets 09 and 10).
13. **Cost.** Measure Neon storage and indexes, gazetteer lookup latency, map asset size, Worker requests and CPU, R2
    storage and operations, function invocations and the extra requests of image cards. Check free-tier allowances before
    any large hosted import; no paid plan or infrastructure without approval. Porkbun stays the DNS provider; the
    canonical registered domain is confirmed before any domain-specific configuration changes.
14. **Out of scope:** other continents; paid data; unreviewed OSM imports; interface translations; street addresses;
    changes to the street tiles; real business-data acquisition or production imports beyond existing authorization
    (geographic data and listing data are separate workstreams: a GeoNames load is not a directory).

## Alternatives

- **One world gazetteer from OpenStreetMap:** complete and current, but ODbL share-alike, the OSM credit on every surface
  and the spec's ban on unassessed OSM imports (§9). Revisit with counsel's view.
- **Who's On First alone:** names, hierarchy and polygons together, but licences differ per source; kept as a verified
  fallback for land areas.
- **A commercial gazetteer or postal file** (Royal Mail PAF, Canada Post, Correios, Eircode): complete, but paid; out of
  scope (§14).
- **Country-scoped slugs** (`unique (country, slug)`): cleaner, but every `?place=`, API and cached link would change;
  qualified slugs only for collisions keep them all.
- **One "covered" flag:** simpler, but it would tie a gazetteer load to publication and to claims of coverage (owner §2).

## Consequences

- The gazetteer grows to hundreds of thousands of places, so resolution moves into indexed SQL; today every server
  instance loads the whole table and a place page loads its whole country.
- After ticket 01, no database publishes until an operator sets its countries' `publication`. The hosted site shows no
  listings until real, rights-compliant listings are published in a `public` country. Hosted verification uses the
  synthetic staging-test places and terms (no shops); publishing paths are tested locally and in CI. The hosted test
  shops that STAGING-CONFIG §7 enters through the staff flows end.
- FR-054.2's table test holds with Belgium as the search's country.
- Large municipalities (Brazil, rural Canada) make D-028's city-level distances very approximate; ADR-0005's revisit
  trigger now applies.
- The FR-037 alias check meets many more place names; the loader reports collisions before a load.
- Approved copy that names Belgium changes per wave, with the owner's approval.

## Requirements affected

Spec §0.3, FR-001, FR-003, FR-039, FR-042, FR-043, FR-046, FR-054 (1–3) (all amended, D-084); FR-011 and ADR-0005 (land
area per place); D-045 (mile steps); D-052 (erasure matching); FR-037; docs/04 location plan; docs/05 go-live signoff 2
(per jurisdiction); ADR-0008 (public allowlist gains `countries`, a new loader role); ADR-0006 (one server dependency).

## Spec change

Applied to `docs/01-PRODUCT-SPEC.md` on 2026-11-29 (v1.4), marked "(D-084, ADR-0012)": §0.3 replaced; FR-001, FR-003,
FR-039, FR-042, FR-043 and FR-046 gain the §2 rules; FR-054.1–3 amended. §0.3 now reads:

> 3. **Geography (D-084, ADR-0012):** Europe and the Americas, built once and activated country by country by data
> quality, operational readiness, demand and legal approval: Benelux first; then the priority markets (United States,
> United Kingdom, Canada, Germany, France), each opening on its own; then the rest of Europe; then Latin America and the
> Caribbean as demand shows. Geographic data readiness, publication authorization and actual directory coverage are
> separate (ADR-0012 §2): a loaded gazetteer is not coverage, a country publishes only when authorized, and public counts
> and coverage claims come only from published shops. Seed none of the production DB with fake businesses.

## Approval / date

Proposed by Claude 2026-11-29; accepted with amendments by the owner the same day (D-084).

**Answered by D-084:** the scope lists and wave order; the sources; the `countries` table and the three notions of §2;
the publish gate; disputed areas (Natural Earth de facto); the land-area approach; libphonenumber-js; miles (US, GB, PR,
VI; Canada in km; 10, 20, 40 mi); the loader role and separate approval of production loads; the `directory_card` media
use (ticket 10); static validation designs before visual work (tickets 09 and 10); ticket 77 retired.

**Still open:** counsel's review per wave (§11); D-010 (controller and legal); verification of the land-area source for
each country (§3); confirmation of the canonical registered domain (§13).

## Revisit trigger

Counsel's view on OSM-derived data; a free source of full postal codes for GB, CA, IE or BR; demand for a locale or for a
Wave 3 or 4 country; a distance-model decision for places without a land area.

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
[^wof]: Who's On First licences, per source; "linking back to the License is required",
    https://whosonfirst.org/docs/licenses/ (checked 2026-11-29).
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
