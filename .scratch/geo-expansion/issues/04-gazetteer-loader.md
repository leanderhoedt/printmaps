# 04: A reviewed gazetteer load, credited

**Wave:** 0 · Groundwork · **Size:** L
**Status:** needs-triage
**Blocked by:** 01 (Country rules), 03 (Same-named places)
**Sources:** ADR-0012 §3, §4 · FR-054.1, FR-054.5 · D-009 · docs/GAZETTEER.md "Update procedure" · docs/05 "Listing source"
· `scripts/data-guard.ts` (`osmCreditProblems`) · `.github/workflows/tiles.yml` (the pattern for loads off the owner's
connection)

**What to build:** A repeatable loader turns GeoNames places and postal codes, Natural Earth polygons and a land-area
source into `places`, `coverage_areas` and `sources` rows for a chosen list of countries. It reports first (a dry run),
then loads in one transaction with the GAZETTEER checks, and it runs on GitHub's network. The methodology page credits
every source as its licence asks.

**Demo:** Run the loader on a small labelled fixture extract (a few BE and NL municipalities, kept under
`tests/fixtures` with its licence and credit) and read the dry-run report: places and postal codes per country,
polygons found, places refused and why, collisions with taxonomy aliases.

## Boundaries
- **In:** the loader script with a dry run; a manual GitHub workflow that downloads the pinned source releases (checksums
  recorded), runs the dry run and publishes the report and the load file as artifacts; the mapping per country (admin
  levels to `region` and `province`, which names are official, the seat's point as reference point); refusing a place
  without a land area or an official name; upsert by `(source, source_ref)`, never deleting a place a shop references;
  the data guard failing for a place source without licence or attribution; the methodology page and
  `docs/operations/MAP-LICENSES.md` crediting GeoNames and, where used, Who's On First, with a note that the data was
  changed.
- **Out:** choosing which countries open (05, 11, 13, 14); any OpenStreetMap source (ADR-0012 §3).

## Owner blockers
- The land-area source per country (spec §6 question 4).
- Which credential applies a load to Neon, and from where: a GitHub environment with a dedicated, least-privileged
  loader role and the owner's approval per run is the proposal. Never from the owner's mobile connection.

## Acceptance criteria
- [ ] The dry run lists, per country: places, postal codes by key, the polygon found (exactly one per code), places
      refused with their reason, and alias collisions with the taxonomy.
- [ ] A load runs every GAZETTEER step 4 check and commits nothing when one fails (test with a broken fixture row).
- [ ] A reload with a changed name updates the place by `source_ref`, keeps its slug and keeps its shops.
- [ ] `pnpm data:guard` fails for a place source with no licence or attribution (test).
- [ ] The methodology page names each source and its licence; the fixture extract carries its credit.
- [ ] Nothing in the workflow or the scripts downloads through a developer's machine by default.

## Verification
- `pnpm test:integration` for the loader against the fixture extract; the workflow's dry run on GitHub, its report
  linked under `## Comments`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
