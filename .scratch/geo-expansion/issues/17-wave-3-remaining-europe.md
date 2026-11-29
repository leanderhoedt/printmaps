# 17: Wave 3: Remaining Europe ready

**Wave:** 3 · Remaining Europe · **Size:** L
**Status:** needs-triage
**Blocked by:** 05 (Wave 1 validated), 07 (European scripts), 18 (Map reaches every country)
**Sources:** ADR-0012 §1, §2, §3, §4, §6, §11, §12 · D-084 §1, §3, §4, §9 · FR-054

**What to build:** The remaining EU and EEA countries, Switzerland, and the small states and territories (AD, MC, SM, VA,
AX, FO, GI, GG, JE, IM) become geographically ready one at a time, as demand and readiness allow. AL, BA, ME, MK, RS, XK,
MD and UA follow only after a country-specific review each. Activation may wait; nothing here is urgent.

**Demo:** Labelled fixtures in Kraków, Brașov, Thessaloniki, Plovdiv, Dublin and Zürich are found by name and postal code
(IE by its routing key under `review`; GR by format only, as GeoNames has no Greek postal file), nominated, published (on a local database, at
`test`) and claimed.

## Boundaries
- **In:** a `countries` row per country with its postal rule from its load report; polygons (Natural Earth map units
  for the territories, their country mappings verified); `docs/gazetteer/<cc>.md` each; evidence guidance and
  review-capacity records each; the country-specific review for each of AL BA ME MK RS XK MD UA (data, legal questions
  for counsel, review capacity), recorded before its load; counsel's questions (Swiss law; the GDPR baseline elsewhere)
  handed over.
- **Out:** RU, BY (outside the current operational scope), TR and the Caucasus (deferred); `public` on production; any
  production load.

## Owner blockers
- Each of AL BA ME MK RS XK MD UA: the owner's go after its country review.
- Counsel where needed; D-010; verification of each land-area source.

## Acceptance criteria
- [ ] Each country is ready or listed under `## Comments` as waiting, with the reason.
- [ ] Postal rules behave per country (a test each).
- [ ] The demo journeys pass in `@journey` e2e specs.
- [ ] No copy names a country until it has published listings.

## Verification
- The loader's dry-run reports; `pnpm test:integration`, `pnpm test:db`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** new for D-084 §1; replaces the former 11 "Wave 2: Europe covered" (GB, DE and FR moved to Wave 2:
  tickets 15 and 16).
