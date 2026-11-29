# 05: Wave 1: Benelux validated

**Wave:** 1 · Benelux · **Size:** M
**Status:** needs-triage
**Blocked by:** 04 (Gazetteer loader), 06 (Phones), 08 (Moderation by country), 12 (Units and addresses)
**Sources:** ADR-0012 §2, §12 · D-084 §1, §2 · spec §0.3, FR-001, FR-003, FR-039, FR-042, FR-043 (v1.4) · FR-054 · D-009
· COPY §3 · replaces `.scratch/atlas-v1/issues/77-netherlands-luxembourg-coverage.md`

**What to build:** Belgium, the Netherlands and Luxembourg become geographically ready from the approved sources, which
validates the international architecture on a manageable dataset. The atlas speaks only of what is published: the
landing, its count line, link previews, Explore, the API's messages, About, press and methodology name countries from
their published listings, never from a load or an authorization.

**Demo:** On a local database loaded from the fixture extract, with labelled demo shops and BE and NL at `test`: search
"Rotterdam", "3011 AB", "Esch-sur-Alzette" and "L-4002"; nominate a shop in Utrecht; the landing names Belgium and the
Netherlands (they have published demo shops) and not Luxembourg (loaded, none published), in the owner's words.

## Boundaries
- **In:** the Benelux rows in `countries` (LU reads `L-4002` and `4002`); NL and LU polygons with border tests; the NL
  administrative mapping (provinces); `docs/gazetteer/be.md`, `nl.md`, `lu.md`; copy built from published listings per
  country (`messages/en/landing.json:2, 16, 19, 22`, `og.json:3, 8`, `explore.json:4, 82, 131`, `lib/landing.ts:35, 40,
  45`, `lib/landing-count.ts:7`, `lib/discovery/api-query.ts:46, 162`, `content/pages/about.md`, `press.md`,
  `methodology.md`, `app/design-system/page.tsx:207, 220`); the tests that encode "Belgium" updated to the approved words;
  `docs/GAZETTEER.md` rewritten for several countries.
- **Out:** setting `public` on the production database (the owner, after D-009, D-010, the launch gates and moderation
  capacity); any production load (separately approved); the map's reach (18).

## Owner blockers
- The new copy, word for word (COPY is owner-approved).
- Production: the load's approval, then `public` per country by the owner. Public launch stays blocked by D-010.

## Acceptance criteria
- [ ] The Benelux load report lists every municipality loaded or left out with its reason; each loaded one has an
      official name, a reference point inside its country and a land area > 0.
- [ ] Border tests per country: within the tolerance but outside the polygon gives a review warning; 6 km out is refused.
- [ ] No string or query names a country unless it has published listings (test over `messages/`, `content/pages/`,
      `lib/landing.ts`, the API messages); a loaded country without listings is never presented as covered.
- [ ] Counts, the sitemap and place pages come from published listings only; setting NL to `test` or `public` publishes
      none of its drafts.
- [ ] Belgian behaviour (postal codes, URLs, ranking, erasure) is unchanged unless a reviewed correction says otherwise.

## Verification
- `pnpm test:integration`; `pnpm test:e2e` (landing, results-first, press, add-shop, imports, places).
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** reworked for D-084 (Wave 1 validates the architecture; readiness, authorization and coverage kept
  apart). Ticket 77 is retired in its favour.
