# 11: Wave 2: Europe covered

**Wave:** 2 · Europe · **Size:** L
**Status:** needs-triage
**Blocked by:** 05 (Wave 1), 06 (Phones), 07 (Scripts), 08 (Moderation by country), 09 (Globe view)
**Sources:** ADR-0012 §1, §2, §3, §5, §7, §9 · FR-054 · docs/05 go-live signoff 2 · D-010

**What to build:** The EU, the rest of the EEA (IS, LI, NO), GB, CH and the small states and territories in the region
file (AD, MC, SM, VA, AX, FO, GI, GG, JE, IM) are loaded and covered, country by country, each with its rules, polygon,
evidence guidance and reviewed legal text.

**Demo:** Labelled fixture shops in Kraków, Brașov, Thessaloniki, Plovdiv, Dublin and London are found by name and postal
code, nominated, published and claimed; a Greek postal code is checked by format only; the globe shows each covered
country's total.

## Boundaries
- **In:** a `countries` row per country with its postal rule (for example: the outward code as key for GB, GG, JE, IM; the
  routing key for IE; the letters for MT; `format` for GR, which has no GeoNames postal file), tested with one valid and
  one invalid code each; one Natural Earth polygon per code (map units for AX, FO, GI, GG, JE, IM); land areas from the
  approved source; the loader's report reviewed and logged in LANE-LOG; evidence guidance per country (08); the privacy
  notice and terms after counsel's review for UK GDPR and Swiss law.
- **Out:** wave 2b (AL BA ME MK RS XK MD UA) and the countries ADR-0012 leaves out; other languages in the interface.

## Owner blockers
- Counsel's review for this wave's jurisdictions (ADR-0012 §7) and D-010.
- Editors for the wave's languages; `covered_on` set per country by the owner, so countries can open one at a time.
- Copy naming the covered area ("Europe" only once every country in this list is covered).

## Acceptance criteria
- [ ] Every country in the list has rules, a polygon and places with land areas, or is listed under `## Comments` as
      waiting, with the reason.
- [ ] The six demo shops pass the full journey in `@journey` e2e specs on Chrome, WebKit and Firefox.
- [ ] A postal code is accepted or refused per its country's rule (a test per country).
- [ ] The privacy page and terms show counsel's reviewed text for these countries.
- [ ] No copy claims coverage of a country without `covered_on`.

## Verification
- The loader's dry-run report, then `pnpm test:integration`, `pnpm test:db`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
