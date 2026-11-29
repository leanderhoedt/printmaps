# 13: Wave 3: US and Canada covered

**Wave:** 3 · US and Canada · **Size:** M
**Status:** needs-triage
**Blocked by:** 05 (Wave 1), 06 (Phones), 08 (Moderation by country), 09 (Globe view), 12 (Miles and regional addresses)
**Sources:** ADR-0012 §1, §3, §5, §7, §9 · ADR-0005 (land area) · FR-054

**What to build:** The United States (with Alaska and Hawaii), Puerto Rico, the US Virgin Islands and Canada are loaded
and covered: ZIP codes and Canadian FSAs checked, places told apart by state or province, distances in miles where the
owner chose them, and the legal text counsel reviewed.

**Demo:** Labelled fixtures in Portland (Oregon) and Portland (Maine), Montréal, Honolulu and San Juan: "Portland" gives
two labelled suggestions; `04101` finds Portland, Maine; `H2X 1Y4` is stored as typed and matched by `H2X`; each fixture
shop is nominated, published and claimed.

## Boundaries
- **In:** `countries` rows (US, PR, VI: 5-digit ZIP as key, ZIP+4 accepted; CA: FSA as key, the full code displayed
  `K1A 0B1`); the place unit (US incorporated places and census-designated places, Canadian census subdivisions), with
  land areas from the approved sources; polygons for US, PR, VI and CA; evidence guidance (state business filings,
  provincial registries); the privacy notice and terms after counsel.
- **Out:** the US Minor Outlying Islands; interface translations (Quebec's French is a counsel question first).

## Owner blockers
- Counsel (ADR-0012 §7): US state privacy laws, PIPEDA, Quebec's private-sector act and French-language rules, CASL.
- The land-area sources' terms (US Census, Statistics Canada).
- Editors for English and French.

## Acceptance criteria
- [ ] Every place has a land area; places far larger than a town (rural subdivisions) are listed in the load report for
      the owner to see what D-028 distances will look like there.
- [ ] The demo journeys pass in `@journey` e2e specs.
- [ ] A postal code is checked per country (tests for ZIP, ZIP+4, FSA, a wrong-state ZIP).
- [ ] Counsel's text is on the privacy page and terms before `covered_on` is set.

## Verification
- The loader's dry-run report; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
