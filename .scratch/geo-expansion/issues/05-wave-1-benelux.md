# 05: Wave 1: Benelux covered

**Wave:** 1 · Benelux · **Size:** M
**Status:** needs-triage
**Blocked by:** 04 (Gazetteer loader)
**Sources:** ADR-0012 §2, §9 · spec §0.3 (after the spec change) · FR-003 (count line) · FR-054 · D-009 · COPY §3 ·
replaces `.scratch/atlas-v1/issues/77-netherlands-luxembourg-coverage.md`

**What to build:** Belgium, the Netherlands and Luxembourg are loaded from the production sources, NL and LU get their
coverage polygons and rules, and the atlas says what it covers: the landing, its count line, link previews, Explore, the
API's messages, About, press and methodology name the covered countries instead of "Belgium".

**Demo:** On a local database loaded from the fixture extract with labelled synthetic shops: search "Rotterdam",
"3011 AB", "Esch-sur-Alzette" and "L-4002"; nominate a shop in Utrecht; the landing's count line names the three
countries in the owner's approved words.

## Boundaries
- **In:** `countries` rows for NL and LU (LU reads `L-4002` and `4002`); NL and LU polygons from Natural Earth 1:10m with
  border tests; the NL admin-level mapping (provinces); copy built from the covered countries
  (`messages/en/landing.json:2, 16, 19, 22`, `og.json:3, 8`, `explore.json:4, 82, 131`, `lib/landing.ts:35, 40, 45`,
  `lib/landing-count.ts:7`, `lib/discovery/api-query.ts:46, 162`, `content/pages/about.md`, `press.md`,
  `methodology.md`, `app/design-system/page.tsx:207, 220`); the tests that encode "Belgium" updated to the approved
  words; `docs/GAZETTEER.md` rewritten for several countries.
- **Out:** the map's framing and plate (09); other countries.

## Owner blockers
- D-009: the gazetteer sources of ADR-0012, approved.
- The new copy, word for word (COPY is owner-approved).
- `covered_on` for NL and LU, set by the owner after review. Public launch stays blocked by D-010 as before.

## Acceptance criteria
- [ ] Every Belgian, Dutch and Luxembourg municipality in the load has an official name, a reference point inside its
      country and a land area > 0 (load report linked).
- [ ] A border test per country: a point a few hundred metres over the line passes within the tolerance; one 6 km out
      is refused (as Roosendaal for BE today).
- [ ] No user-facing string or query still names Belgium alone while NL or LU is covered (grep test over `messages/`,
      `content/pages/` and `lib/landing.ts`).
- [ ] The landing count counts published listings in covered countries; demo data stays labelled.
- [ ] Ticket 77 is marked superseded by the owner.

## Verification
- `pnpm test:integration`; `pnpm test:e2e` (landing, results-first, press, add-shop, imports).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
