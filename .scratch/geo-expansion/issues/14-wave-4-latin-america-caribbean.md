# 14: Wave 4: Latin America and the Caribbean covered

**Wave:** 4 · Latin America and the Caribbean · **Size:** L
**Status:** needs-triage
**Blocked by:** 05 (Wave 1), 06 (Phones), 08 (Moderation by country), 09 (Globe view), 12 (Miles and regional addresses)
**Sources:** ADR-0012 §1, §3, §5, §7, §9 · FR-054.3 · ADR-0005 (land area)

**What to build:** The rest of the Americas in ADR-0012 §1 (Mexico, Central and South America, the Caribbean states and
territories, Bermuda, Greenland, Saint Pierre and Miquelon, the Falklands) are loaded and covered, including countries
whose postal data is partial and countries with no postal codes at all.

**Demo:** Labelled fixtures in São Paulo, Buenos Aires, Ciudad de México, Nassau and Willemstad: a São Paulo CEP is
checked by format only (GeoNames has only codes ending -000 for Brazil); a Buenos Aires code is matched by its first
five positions; a shop in Nassau cannot have a postal code (the form says why); each is nominated, published and
claimed.

## Boundaries
- **In:** a `countries` row per country with `place`, `format` or `none` as its data allows (ADR-0012 §3 lists the
  countries GeoNames has no postal file for; "no postal codes in use" sourced from the postal operator); polygons from
  Natural Earth map units for the territories; places as municipalities, with land areas from the approved sources;
  GF, GP, MQ and MF treated as EU territory (the GDPR baseline); evidence guidance per country; the privacy notice and
  terms after counsel.
- **Out:** GS and UM (no settled population); interface translations.

## Owner blockers
- Counsel (ADR-0012 §7): Brazil's LGPD and the other national laws; Cuba and Venezuela (sanctions, provider access).
- The land-area source per country; editors for Spanish, Portuguese, French and Dutch.
- Countries may open one at a time; any country can wait without blocking the rest.

## Acceptance criteria
- [ ] Each country is covered or listed under `## Comments` as waiting, with the reason.
- [ ] `format` and `none` rules behave as specified (a test per kind); postal-code search says plainly when a country's
      codes cannot be searched.
- [ ] Very large municipalities are listed in the load report (D-028 distances there are very approximate).
- [ ] The demo journeys pass in `@journey` e2e specs.
- [ ] Counsel's text is published before `covered_on` is set.

## Verification
- The loader's dry-run report; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
