# 15: Wave 2: United Kingdom ready

**Wave:** 2 · Priority markets · **Size:** M
**Status:** needs-triage
**Blocked by:** 05 (Wave 1 validated), 18 (Map reaches every country)
**Sources:** ADR-0012 §2, §3, §6, §8, §11, §12 · D-084 §1, §6, §8 · FR-054

**What to build:** The United Kingdom (GB) becomes geographically ready: its places, postcodes under the `review` rule
(GeoNames' main file has the outward code only, and postcodes do not follow administrative boundaries), its polygon,
miles, and its documentation. The place unit (towns or local authority areas) is chosen from the load report, so that
every place has a land area of the same unit, and recorded with its reasons in `docs/gazetteer/gb.md`.

**Demo:** Labelled fixtures in London, Manchester and Edinburgh: `SW1A 1AA` is stored as typed and matched by `SW1A`; an
outward code the gazetteer does not link to the place is accepted with a review warning; a phone written `020 7946 0000`
or `+44 20 7946 0000` is the same number; distances show in miles; each fixture shop is nominated, published (on a local database, at `test`)
and claimed.

## Boundaries
- **In:** the GB `countries` row; the load (land areas from an official open source, terms verified first); evidence
  guidance (Companies House and others) in CLAIM-EVIDENCE; the review-capacity record; counsel's questions (UK GDPR)
  handed over.
- **Out:** GG, JE, IM and GI (Wave 3, small states and territories); `public` on production; any production load.

## Owner blockers
- Counsel's review for the UK before `public`; D-010.
- Verification of the land-area source.

## Acceptance criteria
- [ ] The place unit and its land-area provenance are documented; no city point is joined to an unrelated area figure.
- [ ] Postcodes and outward codes behave as described (tests); clearly invalid formats are refused.
- [ ] The demo journeys pass in `@journey` e2e specs.
- [ ] No copy names the United Kingdom until it has published listings.

## Verification
- The loader's dry-run report; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** new for D-084 §1 (GB is a priority market, in miles).
