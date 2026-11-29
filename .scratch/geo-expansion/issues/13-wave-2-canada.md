# 13: Wave 2: Canada ready

**Wave:** 2 · Priority markets · **Size:** M
**Status:** needs-triage
**Blocked by:** 05 (Wave 1 validated), 18 (Map reaches every country)
**Sources:** ADR-0012 §2, §3, §6, §8, §11, §12 · D-084 §1, §6, §8 · FR-054

**What to build:** Canada becomes geographically ready: its places (census subdivisions), postal codes under the
`review` rule (GeoNames has only the FSA, the first three characters, so a full code is checked for format and its FSA
for association, with a warning rather than a refusal), its polygon, kilometres, regions in addresses, and its
documentation.

**Demo:** Labelled fixtures in Montréal, Toronto and Halifax: `H2X 1Y4` is stored as `H2X 1Y4` and matched by `H2X`; a
code whose FSA the gazetteer does not link to the place is accepted with a review warning; "Montreal" finds Montréal;
distances show in km; each fixture shop is nominated, published (on a local database, at `test`) and claimed.

## Boundaries
- **In:** the CA `countries` row; the load (land areas from an official open source, terms verified first);
  `docs/gazetteer/ca.md`; Arctic places north of 72° N listable without street detail; evidence guidance (provincial
  registries); the review-capacity record (English and French); counsel's questions for Canada (PIPEDA, Quebec's
  private-sector act and Law 25, Quebec's French-language rules, CASL) handed over.
- **Out:** interface translations; `public` on production; any production load (approved separately).

## Owner blockers
- Counsel's review for Canada before `public`; D-010.
- Verification of the land-area source.

## Acceptance criteria
- [ ] The load report lists places loaded and left out; large rural subdivisions are named.
- [ ] Full codes and FSAs behave as described (tests); clearly invalid formats are refused.
- [ ] The demo journeys pass in `@journey` e2e specs.
- [ ] No copy names Canada until it has published listings.

## Verification
- The loader's dry-run report; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** new for D-084 §1; replaces the Canada part of the former 13 "Wave 3: US and Canada".
