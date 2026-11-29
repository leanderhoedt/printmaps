# 14: Wave 4: Latin America and the Caribbean, by demand

**Wave:** 4 · Latin America and the Caribbean · **Size:** L
**Status:** needs-triage
**Blocked by:** 05 (Wave 1 validated), 18 (Map reaches every country)
**Sources:** ADR-0012 §1, §3, §6, §11, §12 · D-084 §1, §6 · FR-054.3 (v1.4) · ADR-0005 (land area)

**What to build:** The architecture keeps supporting the rest of the Americas in ADR-0012 §1 (Mexico, Central and South
America, the Caribbean states and territories with PR and VI, Bermuda, Greenland, Saint Pierre and Miquelon, the
Falklands). A country is loaded only when demand shows; each opens on its own, including countries whose postal data is
partial and countries with no postal codes.

**Demo:** For one country chosen by demand, with labelled fixtures: a São Paulo CEP is checked by format only (GeoNames
has only codes ending -000 for Brazil); a Buenos Aires code is matched by its first five positions under `review`; a shop
in Nassau cannot have a postal code and the form says why.

## Boundaries
- **In:** for each country when it is chosen: its `countries` row with `place`, `review`, `format` or `none` as its data
  allows ("no postal codes in use" sourced from the postal operator); polygons (map units for the territories, mappings
  verified); places as municipalities with verified land areas; `docs/gazetteer/<cc>.md`; GF, GP, MQ and MF under the EU
  baseline; PR and VI with US rules and miles; evidence guidance and review capacity (Spanish, Portuguese, French, Dutch
  or English as needed); counsel's questions (LGPD and national laws; Cuba and Venezuela) handed over.
- **Out:** GS and UM; any country without shown demand; `public` on production; any production load.

## Owner blockers
- The demand signal that picks each country; counsel per country; D-010; land-area source verification.

## Acceptance criteria
- [ ] Each chosen country is ready, or listed under `## Comments` as waiting, with the reason; no other is loaded.
- [ ] `format` and `none` rules behave as specified (a test per kind); postal-code search says plainly where codes
      cannot be searched.
- [ ] Very large municipalities are named in the load report.
- [ ] The demo journey passes in `@journey` e2e specs; no copy names a country until it has published listings.

## Verification
- The loader's dry-run report; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** reworked for D-084 §1 (architectural support kept; activation demand-driven). PR and VI moved here
  from the former US ticket; the owner may open them with the US (11) instead.
