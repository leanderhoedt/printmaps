# 04: A reviewed gazetteer load, credited

**Wave:** 0 · International foundation · **Size:** L
**Status:** ready-for-agent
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
- [ ] Source versions and checksums are pinned; a changed checksum fails the run.
- [ ] A load needs the country's `countries` row first (`places.country` and `coverage_areas.country` reference it,
      migration 0049): the dry run refuses a country without one. The rows come from each country's wave ticket (05,
      11 and on), never from the loader, and are created `closed`.
- [ ] The dry run lists per country: places, postal codes by key, the polygon (exactly one per code), places left out
      with their reason, alias collisions with the taxonomy, and the expected database and index growth.
- [ ] A load is one transaction: a failing GAZETTEER step 4 check commits nothing (test with a broken fixture row).
- [ ] A second identical load changes nothing; a renamed place keeps its slug, URL and shops.
- [ ] No load deletes or reassigns a place a shop references (test).
- [ ] The rollback restores the previous state of a fixture load (test).
- [ ] `pnpm data:guard` fails for a place source without licence or attribution (test).
- [ ] pgTAP: the loader role can do what the boundary says and nothing else.
- [ ] `docs/gazetteer/<cc>.md` holds, for each fixture country: source and licence; version and checksum; entity type;
      administrative hierarchy; place coverage and missing entries; postal-code coverage; reference-point provenance;
      land-area provenance; known limitations and required attribution.
- [ ] The workflow's logs and artifacts contain no credential (checked in the run, linked under `## Comments`).
- [ ] The dry run measures the 2 km border tolerance (`shop_place_check`, docs/GAZETTEER.md "Border tolerance review")
      on the Americas' borders at 1:10m: US–CA, US–MX and Alaska (each place's reference point inside, within the
      tolerance or beyond it, per country), and the review is updated if correct places fall outside.
- [ ] Commonly searched names load as aliases (owner §5 "official and commonly searched alternative place names"):
      GeoNames' ASCII name and its alternate names (the search-relevant ones, by language and flags) go into
      `aliases` or ticket 03's `official_names`, so "Lodz" finds Łódź and "Thessaloniki" finds Θεσσαλονίκη (search
      folding keeps letters: `place_key`, ticket 02); the dry run reports the added names and their collisions. Place
      and shop-name folding stay consistent with ticket 07 (one rule for both, or the difference stated).
- [ ] The loader role writes `places` with no right on `place_names` (its triggers run as `place_indexer`, migration
      0050) and its load report includes `place_names` growth (ticket 02 measured about 208 bytes per key).
- [ ] Ticket 03's columns (migration 0051) are filled: `source_ref` (GeoNames' id; a reload upserts by
      `(source_id, source_ref)` and never writes `slug`), `population`, `official_names`, `region` (admin1's English
      name; Belgium's region names stay exactly as they are, or its filter ids change) and `region_code` (GeoNames'
      admin1 code, so "Portland, OR" finds Portland, Oregon). New slugs come from `newPlaceSlug` (`lib/places.ts`),
      checked against the database's slugs and those given earlier in the same load.
- [ ] The dry run reports same-named places that share a label within one country and region (two Springfields in one
      state: one label, one qualified name, one place page title; ticket 03's known limit, docs/GAZETTEER.md), with a
      count per country, so a further qualifier (the province) can be decided before the load.
- [ ] Postal codes are stored as their country's rule reads them (upper case, no spaces, the `postal_key` part): the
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
