# 04: A reviewed gazetteer load, credited

**Wave:** 0 · International foundation · **Size:** L
**Status:** in-progress (lane `geo-04-gazetteer-loader`, not landed; the GitHub dry run waits for the workflow on `main`)
**Blocked by:** 01 (Country rules), 03 (Same-named places)
**Sources:** ADR-0012 §3, §4, §5, §13 · D-084 §3, §4, §5 ("Loader requirements"), §15 · FR-054.1, FR-054.5 · D-009 ·
docs/GAZETTEER.md "Update procedure" · docs/05 "Listing source" · `scripts/data-guard.ts` · `.github/workflows/tiles.yml`

**What to build:** A repeatable loader turns GeoNames places and postal codes, Natural Earth polygons and a land-area
source into `places`, `coverage_areas` and `sources` rows for a chosen list of countries. It downloads on GitHub's
network, reports first (a dry run), then loads in one transaction, idempotently, through a dedicated least-privileged
loader role. It writes the per-country documentation and credits every source as its licence asks. A load makes a
country's places available; it publishes nothing and claims no coverage.

**Demo:** Run the loader on a small labelled fixture extract (a few BE and NL municipalities, kept under `tests/fixtures`
with its licence and credit) and read the dry-run report; apply it to the local database; apply it again (nothing
changes); roll it back.

## Boundaries
- **In:** the loader script with a dry run; a manual GitHub workflow that downloads pinned source versions (checksums
  recorded), runs the dry run and publishes the report and the load file as artifacts, with no production credential in
  any artifact or log; stable source identifiers and explicit administrative mappings (no unsafe name-only join, never a
  city point joined to an unrelated municipality or metropolitan figure); territory-to-country mappings verified
  (overseas regions, AX, FO, GL, the Caribbean Netherlands, disputed areas); a place that fails the land-area
  requirement left out and listed, without blocking the country's other places; upsert by `(source, source_ref)`,
  never deleting or rewriting a place a shop references; licence and attribution validated before any write; the data
  guard failing for a place source without licence or attribution; a rollback per load; the loader role (writes
  `places`, `coverage_areas` and its own `sources` rows only; no owner privilege in CI); `docs/gazetteer/<cc>.md` per
  loaded country; the methodology page and `docs/operations/MAP-LICENSES.md` crediting the sources.
- **Out:** loading a hosted database (each production load is approved separately, D-084 §5); choosing countries; any
  OpenStreetMap source.

## Owner blockers
- Each production load: a separate approval, with the free-tier check first (D-084 §15).
- The land-area source per country is verified before its load (ADR-0012 "Still open").

## Acceptance criteria
- [x] Source versions and checksums are pinned; a changed checksum fails the run.
- [x] A load needs the country's `countries` row first (`places.country` and `coverage_areas.country` reference it,
      migration 0049): the dry run refuses a country without one. The rows come from each country's wave ticket (05,
      11 and on), never from the loader, and are created `closed`.
- [x] The dry run lists per country: places, postal codes by key, the polygon (exactly one per code), places left out
      with their reason, alias collisions with the taxonomy, and the expected database and index growth.
- [x] A load is one transaction: a failing GAZETTEER step 4 check commits nothing (test with a broken fixture row).
- [x] A second identical load changes nothing; a renamed place keeps its slug, URL and shops.
- [x] No load deletes or reassigns a place a shop references (test).
- [x] The rollback restores the previous state of a fixture load (test).
- [x] `pnpm data:guard` fails for a place source without licence or attribution (test).
- [x] pgTAP: the loader role can do what the boundary says and nothing else.
- [x] `docs/gazetteer/<cc>.md` holds, for each fixture country: source and licence; version and checksum; entity type;
      administrative hierarchy; place coverage and missing entries; postal-code coverage; reference-point provenance;
      land-area provenance; known limitations and required attribution.
- [ ] The workflow's logs and artifacts contain no credential (checked in the run, linked under `## Comments`).
- [ ] The dry run measures the 2 km border tolerance (`shop_place_check`, docs/GAZETTEER.md "Border tolerance review")
      on the Americas' borders at 1:10m: US–CA, US–MX and Alaska (each place's reference point inside, within the
      tolerance or beyond it, per country), and the review is updated if correct places fall outside.
- [x] Commonly searched names load as aliases (owner §5 "official and commonly searched alternative place names"):
      GeoNames' ASCII name and its alternate names (the search-relevant ones, by language and flags) go into
      `aliases` or ticket 03's `official_names`, so "Lodz" finds Łódź and "Thessaloniki" finds Θεσσαλονίκη (search
      folding keeps letters: `place_key`, ticket 02); the dry run reports the added names and their collisions. Place
      and shop-name folding stay consistent with ticket 07 (one rule for both, or the difference stated).
- [x] The loader role writes `places` with no right on `place_names` (its triggers run as `place_indexer`, migration
      0050) and its load report includes `place_names` growth (ticket 02 measured about 208 bytes per key).
- [x] Ticket 03's columns (migration 0051) are filled: `source_ref` (GeoNames' id; a reload upserts by
      `(source_id, source_ref)` and never writes `slug`), `population`, `official_names`, `region` (admin1's English
      name; Belgium's region names stay exactly as they are, or its filter ids change) and `region_code` (GeoNames'
      admin1 code, so "Portland, OR" finds Portland, Oregon). New slugs come from `newPlaceSlug` (`lib/places.ts`),
      checked against the database's slugs and those given earlier in the same load.
- [x] The dry run reports same-named places that share a label within one country and region (two Springfields in one
      state: one label, one qualified name, one place page title; ticket 03's known limit, docs/GAZETTEER.md), with a
      count per country, so a further qualifier (the province) can be decided before the load.
- [x] Postal codes are stored as their country's rule reads them (upper case, no spaces, the `postal_key` part): the
      trigger `places_postal_codes_rule` refuses any other as the loader's role writes (so the role reads `countries`, with
      an RLS policy, and executes `postal_fits`; a country row it cannot see refuses the place),
      and the dry run reports the codes it would refuse, per country, before the load.

## Verification
- `pnpm test:integration` and `pnpm test:db` for the loader against the fixture extract; the workflow's dry run on
  GitHub, its report linked under `## Comments`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** updated for D-084 §3–§5 (sources with validation, per-country documentation, loader requirements, the
  loader role, separate approval of production loads); `ready-for-agent` by the owner's §5.
- **2026-11-30, implementation (lane `geo-04-gazetteer-loader`, not landed).** What was built, and the evidence per
  criterion. Two criteria stay open (workflow run, Americas border measurement); see "Open" below.
  - **Loader:** `scripts/gazetteer/plan.ts` (pure: manifest checks, checksums, GeoNames, Natural Earth and land-area
    parsing, the plan per country, slugs), `scripts/gazetteer/load.ts` (`pnpm gazetteer files | dry-run | apply |
    rollback`: one transaction, rolled back for a dry run; the report; `rollback.json`), manifest
    `scripts/gazetteer/sources.json`. Procedure: docs/GAZETTEER.md "Update procedure: the gazetteer loader".
  - **Role (migration 0052, as amended in the review rounds):** `gazetteer_loader`, login without a password (set by
    `pnpm db:env` locally, by `pnpm db:passwords --loader` for an approved hosted load, `DATABASE_URL_LOADER`). It reads
    every place, inserts and updates places of its own sources (marked `acquisition_method = 'gazetteer loader'`) but
    never id, slug, country, source_id or source_ref, adds a polygon for a country without one (no update), inserts,
    updates (origin, licence, attribution, version, date) and deletes its own sources rows, deletes a place or polygon
    it loaded (rollback; the foreign keys keep referenced ones), reads `countries`, executes `postal_fits`; nothing on
    `place_names`, shops or any other table; owns nothing. pgTAP: `db/tests/gazetteer_loader.test.sql` (24) and the
    allowlists in `db/tests/public_access.test.sql`. The loader refuses any other role (integration test).
  - **Checksums:** `sha256:` or `git-blob-sha1:` (Natural Earth 5.1.2 pinned by GitHub's tree API, metadata only, no
    download); a changed checksum fails the run, a dry run reports an unpinned file's sha256, apply refuses until every
    file is pinned (`tests/unit/gazetteer-plan.test.ts` "checksums", integration "fails for a changed checksum").
    GeoNames regenerates daily, so its pins come from the reviewed dry run, which apply then follows.
  - **countries row first:** integration "refuses a country without its countries row, before any write" (DE). The
    loader never writes `countries`.
  - **Dry-run report:** places new, changed, unchanged, left out (with reasons), not in the extract; postal codes by key,
    places without one, unmatched and refused codes; the polygon (exactly one feature, bounding box, kept or inserted);
    alias and name collisions with the taxonomy; same-label places; `place_names` keys; measured growth of `places`,
    `place_names`, `coverage_areas` and the 208-bytes-per-key estimate. Fixture reports:
    `docs/review/evidence/geo-04-gazetteer-loader/fixture-dry-run-report.md`, `fixture-apply-report.md`.
  - **One transaction:** integration "a row the database refuses fails the whole load and commits nothing" (a NUL in a
    name, caught by Postgres after the sources rows and NL's polygon were written: nothing remains).
  - **Idempotent, stable URLs:** "a second identical load changes nothing" (whole-database state compared; sources rows
    reused); "a renamed place keeps its slug, its URL and its shops". Upsert by `(source_id, source_ref)` (review
    round): one `sources` row per source, found by its name, whose version (with a digest of the files' checksums) a
    new version updates; a source_ref the country has under another loader source refuses the load.
  - **Referenced places:** "never deletes or reassigns a place a shop references" (an extract without Mons keeps it,
    listed as not in the extract; the rollback of the load that inserted it is refused while a shop uses it, changing
    nothing). A load deletes nothing; postal codes a source drops stay (a shop may use them).
  - **Rollback:** "restores the state before each load, newest first" (whole-database state compared; the older load's
    rollback refuses while a later load changed its rows).
  - **Data guard:** `placeSourceProblems` (`tests/integration/fixtures.test.ts`); fixture-extract places are reported
    as fixture data.
  - **Licence and attribution fail closed:** `sourceProblems` (unit) and integration "fails closed for a source without
    attribution or with an unreviewed licence" (nothing written); an OpenStreetMap host is refused.
  - **Per-country documentation:** `docs/gazetteer/be.md`, `nl.md`, `lu.md` (owner §3's nine items, licences quoted
    with URLs read 2026-11-30; unverified items named).
  - **Aliases and folding:** unit "loads the ASCII name and English name as aliases where folding keeps letters apart
    (Lodz, Thessaloniki)"; the report counts aliases and collisions; the difference between place folding
    (`place_key`) and shop-name folding (`fold_text`) is stated in docs/GAZETTEER.md (ticket 07 owns one rule).
  - **Ticket 03's columns:** `source_ref` (municipality's GeoNames id), `population`, `official_names`, `region`
    (admin1, Belgium mapped to its existing names), `region_code` (admin1 code); new slugs from `newPlaceSlug`, most
    populous first, against the database's and the load's slugs (unit "slugs of new places"; Ghent becomes
    `ghent-flemish-region-be` beside the fixture `ghent`, the two Dutch Bergens `bergen` and `bergen-limburg-nl`).
  - **Same-label report:** unit "reports places that share a label in one region".
  - **Postal codes:** stored by `storedPostal` (= `postal_fits`), refused codes listed per country (LU `L-999` in the
    fixture), and the trigger refuses others as the loader (pgTAP test 12).
  - **Workflow:** `.github/workflows/gazetteer.yml`, manual only, input `countries` (validated), pinned actions;
    disposable Postgres in the runner migrated from the commit; downloads on GitHub's network; dry run; refuses a report
    holding connection text; uploads `report.md` and `report.json` only, behind that check. **Deviation from the
    Boundary** ("publishes the report and the load file as artifacts"): no load file is uploaded, by the coordinator's
    brief for this ticket (the dry run uploads no data); an apply recomputes the load from the same pinned files, and a
    production apply keeps its `rollback.json` with the load's evidence (docs/GAZETTEER.md "Production load"). Not
    run: `workflow_dispatch` needs the file on the default branch, and this lane is not landed or pushed.
  - **Production apply:** designed, not built (docs/GAZETTEER.md "Production load"): a protected environment
    `gazetteer-production` with the owner as required reviewer, one secret with the loader role's URL, its password set
    only for the load; the job is added only after the environment exists. No secret, environment or credential was
    created; no hosted database was touched.
  - **Demo (local fixture):** `docs/review/evidence/geo-04-gazetteer-loader/DEMO.md`: dry run (nothing written), apply
    (19 places, 49 keys, polygons BE, LU, NL), apply again (nothing changes), both rollbacks (back to 5, 16, BE).
  - **Open:** (1) the workflow's run and its credential check, after landing; (2) the US–CA, US–MX and Alaska border
    measurement: the dry run measures every country's points (Benelux fixture: Kelmis 821 m within, Baarle-Hertog 3.5
    km beyond), but US, CA and MX have no `countries` row until tickets 11, 13 and 14; (3) territory-to-country mappings
    beyond NL's European map unit (overseas regions, AX, FO, GL, disputed areas) with their waves; (4) the unverified
    source details in `docs/gazetteer/*.md` (postal join columns, Statbel's SQLite schema, ACT's columns, NL's map unit),
    which the first GitHub dry run settles; (5) the methodology page's credit for GeoNames, Statbel and CBS: wording
    for the owner (ticket 05) before the first production load.
  - **Checks, 2026-11-30 (local Docker stack, Postgres 18):** `pnpm check` exit 0 (64 unit files, 539 tests; format,
    types, lint, contrast); `pnpm test:db` exit 0 (11 files, 111 tests); `pnpm test:integration` exit 1, only
    `claim-documents.test.ts` (ClamAV "unexpected version", the known local scanner problem): 50 files passed, 526
    tests passed, 9 skipped, `gazetteer-loader.test.ts` 11 of 11; e2e `shop-profile.spec.ts` "keeps database
    credentials and server secrets out of client bundles" (now also `DATABASE_URL_LOADER`) exit 0, 1 passed, 1440x900.
    No UI changed.
- **2026-11-30, review round (two-axis review; fixes on the same lane).**
  1. Workflow: the only upload runs `if: always() && steps.credentials.outcome == 'success'`, so a report the
     credential check refuses is never published.
  2. `pnpm db:passwords` sets the routine login roles only; `--loader` sets the loader's alone (ADR-0008 row,
     docs/ROLES.md). `tests/integration/db-migrate.test.ts` "db passwords" runs both. Local `db:env`/`db:reset` set
     both.
  3. Border: no place is dropped for its distance (ADR-0012 §4: the country is the gazetteer's). Within or beyond the
     2 km tolerance it loads and is listed with its distance; beyond it, its shops are listed at city level without a
     map point (the shop check refuses one). Baarle-Hertog (3,540 m) now loads; only a swapped point (an invalid one) is
     left out. docs/GAZETTEER.md "Border tolerance review" carries the fixture figures and when the real ones come.
  4. Upsert by `(source_id, source_ref)`: one sources row per source, its version updated (rollback restores it); a
     source_ref the country has under another loader source refuses the load (test: a renamed source).
  5. Labels against the database: the report's same-label list includes existing places (`ghent` and
     `ghent-flemish-region-be` now listed). A new place with an existing place's label from another source needs the
     manifest's `existingPlaces` decision (`use` the existing place, or `distinct`); without one the dry run lists it
     and apply refuses (tests for unmapped, use and distinct). The fixture manifest declares Gent distinct from the
     seed's `ghent`.
  6. Postal codes the source drops stay and are listed per place as "dropped by the source" (test).
  7. The report lists the aliases added per place, and each alias or place left out for a taxonomy name.
  8. `gazetteerCreditProblems` (`pnpm data:guard`): while loader places exist, each loader source (public domain aside)
     must be credited on `content/pages/methodology.md`. It fails until the owner approves the words (ticket 05), so the
     definition of done stays open on purpose.
  9. **Policy for the owner:** a place whose English or official name equals a taxonomy label or alias is left out
     entirely (FR-054.4); the report lists each such place and alias (docs/GAZETTEER.md "How a place is made").
  10. NL convention: `region` is the province; the seed's Rotterdam now has region "South Holland" and no province
      (`tests/integration/gazetteer.test.ts` updated).
  11. Production load: `rollback.json` is committed with the load's evidence in the lane that records it in LANE-LOG,
      valid only until a later load touches the same rows; GeoNames pins hold only for that day's files.
  12–16. The mark `gazetteer loader` is one constant (`lib/gazetteer-source.ts`), reserved by migration 0052's trigger
      `sources_loader_mark` (no other writer, an import's security definer functions included; imports' form refuses it
      too); policies inline `where acquisition_method = 'gazetteer loader'` (a test ties the literal to the constant). The
      loader cannot update any polygon and deletes only its own. pgTAP: moving an own place to another source and
      deleting an own source a place uses are refused; the mark is refused for the owner. `runLoad` is split into named
      steps (preflight, planCountries, writeSources, writePolygons, measureBorder, diffPlaces, writePlaces); one
      `redact` helper (`scripts/redact.ts`) for db, countries, roles and the loader; fixture-extract places are found by
      `allowed_use = FIXTURE_USE`, not by name.
  - Migration 0052 was amended in place (not landed anywhere); the local database was reset with `pnpm db:reset`.
  - **Checks after the review round, 2026-11-30:** `pnpm check` exit 0 (65 files, 541 tests); `pnpm test:db` exit 0
    (11 files, 115 tests); `pnpm test:integration` exit 1, only `claim-documents.test.ts` (ClamAV): 50 files passed, 536
    tests passed, 9 skipped (`gazetteer-loader.test.ts` 18 of 18, `db-migrate.test.ts` with "db passwords"); e2e
    `filters.spec.ts` and `shop-profile.spec.ts` on 1440x900-light (the seed's region labels changed) exit 0, 17 passed,
    2 skipped. Fixture demo (`docs/review/evidence/geo-04-gazetteer-loader/DEMO.md`): dry run, apply, apply again, both
    rollbacks, each exit 0; 5/16/BE → 20/51/BE,LU,NL → unchanged → 5/16/BE.
- **2026-11-30, final review round.** (1) More than 25 km outside its polygon (12.5 times the tolerance; Natural
  Earth's generalisation is about 1 km and its known omissions a few km), a place needs the manifest's `beyondBorder`
  acknowledgement: the dry run lists it, apply refuses without it (integration test, Eupen moved 36.8 km). (2) Rollback
  deletes the polygons it added by country, whatever source row they used (test: a load under a reused Natural Earth
  row). (3) `gazetteerCreditProblems` requires each source's attribution word for word on the methodology page, and a
  CC BY attribution must say the data was changed (the loader refuses one that does not); `METHODOLOGY_CREDITS` is
  gone; attributions in both manifests now carry "changed: …". (4) `redact` replaces the raw password before, and apart
  from, the decoded one (unit test with a malformed `%`). (5) pgTAP: both for-all policies' `with check` equal their
  `using` and name the mark; the mark trigger refuses catalogue_importer, the role an import's functions run as. (6)
  ADR-0008's row names the loader's update right on its own sources; this ticket's implementation comment corrected;
  MAP-LICENSES names the credit check; labels fold region and name (place_key's rule). (7) Workflow artifacts: the
  deviation from the Boundary is recorded under "Workflow" above.

  Checks: `pnpm check` exit 0 (65 files, 542 tests); `pnpm test:db` exit 0 (11 files, 118 tests); integration
  `gazetteer-loader`, `fixtures`, `db-migrate` exit 0 (3 files, 36 tests); fixture demo each step exit 0 (5/16/BE →
  20/51/BE,LU,NL → unchanged → 5/16/BE).
