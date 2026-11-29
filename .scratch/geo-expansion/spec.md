# Geographic expansion: Europe and the Americas

**Status:** accepted direction, 2026-11-29. ADR-0012 is accepted with amendments (D-084); tickets 01–04 are
`ready-for-agent`, the rest `needs-triage`.
**Decisions:** D-083 (2), refined by D-084; the owner's ruling verbatim in
`docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md` (it governs).
**ADR:** `docs/adr/0012-geographic-scope-europe-americas.md`: scope lists, the three notions of §2, sources, borders,
schema, postal, phone and unit rules, legal questions, rollout. This file does not repeat them.
**Spec:** `docs/01-PRODUCT-SPEC.md` v1.4 (§0.3 and the FRs marked "(D-084, ADR-0012)").
**Tracker:** this folder (`docs/agents/issue-tracker.md`), one file per ticket in `issues/`. Numbers 01–17 keep the order
of the first draft where they could; 18 was split out of 09 later and blocks earlier tickets (as atlas-v1 allows).
**Not here:** the street tiles (live: 90.7 GB for Europe and the Americas); the taxonomy approvals and the trade attribute
(D-084 §12–13: `content/taxonomy/`, `.scratch/atlas-v1/issues/62-serves-the-trade-filter.md`); acquiring real listing data
(a separate workstream, D-009, D-084 §14).

## 1. Goal

A print shop in an activated country can be found, nominated, listed and claimed, with the same neutrality, privacy and
evidence rules as in Belgium. The architecture is built once; countries open one at a time by data quality, operational
readiness, demand and legal approval. Three things stay apart (ADR-0012 §2): **geographic data readiness** (derived: rules,
polygon, loaded places), **publication authorization** (`countries.publication`: `closed` or `public` on production, set
per country by an audited operator command, never by a migration; `test` only on local, CI or a named non-production
database) and **actual directory coverage** (derived from published listings only).

| Wave | Countries | Tickets |
|---|---|---|
| 0 · International foundation | none opened | 01, 02, 03, 04, 06, 12 |
| 1 · Benelux | BE NL LU | 08, 05 |
| Map groundwork | the map reaches every country in scope | 18 |
| 2 · Priority markets, each on its own | US · CA · GB · DE and FR | 11 · 13 · 15 · 16 |
| 3 · Remaining Europe | other EU and EEA, CH, small states; AL BA ME MK RS XK MD UA after country review | 07, 17 |
| 4 · Latin America and the Caribbean, by demand | the rest of the Americas, PR and VI included | 14 |
| Owner requests, designs first | globe view · richer Explore panel | 09 · 10 |

## 2. Tickets and dependency graph

| # | Ticket | Wave | Status | Blocked by |
|---|---|---|---|---|
| 01 | Country rules decide postal checks, border checks and publication | 0 | ready-for-agent | — (coordinate with 02) |
| 02 | Places resolve in the database, not in memory | 0 | ready-for-agent | — (coordinate with 01) |
| 03 | Same-named places are told apart | 0 | ready-for-agent | 01, 02 |
| 04 | A reviewed gazetteer load, credited | 0 | ready-for-agent | 01, 03 |
| 06 | International phone numbers | 0 | needs-triage | 01 |
| 12 | Units and regional addresses | 0 | needs-triage | 01, 03 |
| 08 | Moderation by country | 1 | needs-triage | 01, 03 |
| 05 | Wave 1: Benelux validated | 1 | needs-triage | 04, 06, 08, 12 |
| 18 | The map reaches every country in scope | map | needs-triage | — |
| 11 | Wave 2: United States ready | 2 | needs-triage | 05, 18 |
| 13 | Wave 2: Canada ready | 2 | needs-triage | 05, 18 |
| 15 | Wave 2: United Kingdom ready | 2 | needs-triage | 05, 18 |
| 16 | Wave 2: Germany and France ready | 2 | needs-triage | 05, 18 |
| 07 | Names in every European script | 3 | needs-triage | 03 |
| 17 | Wave 3: Remaining Europe ready | 3 | needs-triage | 05, 07, 18 |
| 14 | Wave 4: Latin America and the Caribbean, by demand | 4 | needs-triage | 05, 18 |
| 09 | Globe view over the world sheet | request | needs-triage | 18; approved static designs |
| 10 | Explore panel: the area in view and richer cards | request | needs-triage | 03; approved mockups |

```
layer 0   01   02   18
layer 1   03 ← 01, 02        06 ← 01
layer 2   04 ← 01, 03        12 ← 01, 03        08 ← 01, 03        07 ← 03
          10 ← 03 + mockups  09 ← 18 + designs
layer 3   05 ← 04, 06, 08, 12
layer 4   11 US ← 05, 18     13 CA ← 05, 18     15 GB ← 05, 18     16 DE+FR ← 05, 18
          14 Latin America ← 05, 18             17 rest of Europe ← 05, 07, 18
```

No Wave 2 market waits for another, for any European country, or for the globe's design; each country ticket opens its
country alone. Wave 3 and 4 countries open one at a time too.

## 3. Execution order (D-084 §16)

At most two implementation workstreams at a time.
- **Workstream A, geographic foundation:** 01 and 02 together (migration numbers and order agreed first), then 03 and
  04; then 06, 12 and 08; then 05 validates Benelux.
- **Workstream B, product decisions and design:** the five taxonomy approvals (recorded 2026-11-29), ticket 62, and the
  static validation designs for 09 and 10. Ticket 18's groundwork may run here while the designs are prepared.
- **After the groundwork:** Benelux (05), then North America (11, 13) and the priority European markets (15, 16), then
  other countries by readiness. Never every country at once.
- Before overlapping changes, confirm the state of the tile workflow and the retention schedule; do not interrupt them.

## 4. Belgium-only assumptions to remove

Found 2026-11-29 on `main` (`37e7a3a8`). Each is owned by the ticket in brackets.

**Schema and SQL**
- `db/migrations/0001_baseline.sql:132-137`: official names only `name_nl`/`name_fr`/`name_de`, one required [03].
- `0001_baseline.sql:138-139`: `places.postal_codes` must be four digits [03].
- `0001_baseline.sql:222-228`: `check_shop_place` knows two formats, NL and "four digits"; 2 km tolerance passes
  silently [01].
- `0001_baseline.sql:122`: `places.slug` globally unique, so same-named places collide [03].
- `0001_baseline.sql:127,131`: land area and municipality required; GeoNames has no area [04].
- `0002_coverage_be.sql:15-16`: the only coverage polygon is BE [05, then each country ticket].
- `0026_personal_detail_removal.sql:77-86, 98-109`: `erased_words`/`erased_pattern` default to `BE` and know +32, +31
  and +352 only [06].
- `0022_text_search.sql:37-40` (`fold_text`) and `0001_baseline.sql:360`: `[^a-z0-9]` erases Greek and Cyrillic [07; place
  folding 02].
- `0012_nomination_review.sql:121-123`: a slug from a non-Latin name falls back to `shop` [07].
- `0001_baseline.sql:162-163`: taxonomy search aliases are NL and FR only (a later, separately reviewed decision).

**Place resolution and search**
- `lib/places.ts:5-13, 28-32`: names are `name_en`, `name_nl`, `name_fr`, `name_de`, aliases [03].
- `lib/places.ts:45, 94`: a postal code is `^\d{4}( ?[a-z]{2})?$` [02, 03].
- `lib/places.ts:57`: a linear scan [02].
- `lib/gazetteer.ts:7-11`, `lib/discovery/search.ts:59-66`, `lib/nominations.ts:90-97`,
  `app/admin/imports/actions.ts:124`: the whole gazetteer in memory [02].
- `lib/place-pages.ts:19-22` with `proxy.ts:141-143`: every `/places` request loads its country [02].
- `lib/discovery/facets.ts:50-51, 66-67`: region filter values across all countries [03].
- `lib/discovery/api-query.ts:46, 162`: "Belgian place" in the API's messages [05].
- `lib/discovery/query.ts:51-52`: `MAX_BOX_DEG2 = 25`, "about Benelux" [18].
- `lib/imports/fields.ts:4-14`: imports have no country column [08].

**Map**
- `lib/map/atlas-style.ts:281-289` (`MAP_VIEW`, `MAP_BOUNDS`), `:291` (`BELGIUM`), `:421-427` (`MAP_LABELS`) [18].
- `components/discovery/atlas-map.tsx:358-366`: starts on Belgium, `maxBounds`, `minZoom: 5` [18].
- `components/discovery/landing-map.tsx:21, 28, 49`, `components/discovery/atlas-plate.tsx:8, 22, 50, 73` [18; copy 05].
- `public/map/*.geojson`, built by `docs/brand/validation/landing/data/build-geo.py:12-14`: the Benelux box [18].
- `lib/map/atlas-style.ts:46-47`: town names in `en`, `nl`, `fr` (only matters with more locales).

**Addresses, phones, units, time, type**
- `app/shops/[slug]/page.tsx:116`, `lib/shops/json-ld.ts:33-38`: no region in the address [12].
- `components/discovery/shop-card.tsx:22-23, 66`, `lib/discovery/api-query.ts:37, 49, 85`: km only [12].
- `lib/monitoring.ts:19, 42-43`, `messages/en/owner.json:57`: Belgian phone forms [06].
- `app/admin/imports/actions.ts:92-94`: "today in Belgium" [08].
- `lib/og/image.tsx:683`, `app/layout.tsx:19-35` (Latin-1 font subsets) [07].

**Copy and content** (changes need the owner's approval of the words) [05]
- `messages/en/landing.json:2, 16, 19, 22`; `messages/en/og.json:3, 8`; `messages/en/explore.json:4, 82, 131`.
- `lib/landing.ts:13-16, 35, 40, 45` (`country = 'BE'`), `lib/landing-count.ts:7`.
- `content/pages/about.md:3, 18`; `press.md:3, 14`; `methodology.md:13`; `app/design-system/page.tsx:207, 220`.

**Documents**
- Done 2026-11-29 (D-084): `docs/01-PRODUCT-SPEC.md` §0.3, FR-001, FR-003, FR-005, FR-009, FR-039, FR-042, FR-043,
  FR-046, FR-054; `docs/DECISIONS.md` D-084; ticket 77 retired.
- With their tickets: `docs/GAZETTEER.md:10, 14, 16, 33-36, 42, 54` [01, 05]; `docs/03-ARCHITECTURE.md:100` [02];
  `docs/04-GROWTH.md:23-26` [05]; `docs/brand/COPY.md:5, 26, 38, 41, 80-81` [05]; `docs/review/TEST-SEAMS.md:77, 259,
  274` [01, 05]; `GLOSSARY.md:12` and terms for the three notions [01]; `docs/operations/MAP-LICENSES.md:13` [04];
  `docs/05-TRUST-AND-PRIVACY.md:26, 74` (per jurisdiction, after counsel).

**Tests that encode Belgium** (updated with their tickets, never weakened): `tests/integration/gazetteer.test.ts:140, 215`,
`tests/unit/landing-count.test.ts:14-22`, `tests/e2e/landing.spec.ts:21, 33, 83, 137`, `tests/e2e/results-first.spec.ts:9`,
`tests/e2e/imports.spec.ts:60-61`, `tests/unit/atlas-style.test.ts:59`, `tests/e2e/press.spec.ts:26`.

## 5. Acceptance consequences of the three notions (D-084 §2)

The product spec carries them on FR-001 (landing), FR-003 (counts), FR-005 (Explore), FR-009 (aggregates), FR-039
(place pages, sitemap), FR-042 (SEO), FR-043 (methodology) and FR-046 (API). In every ticket:
- A loaded gazetteer is not coverage; a country without published listings is never presented as covered.
- Public counts come only from published listings; no copy claims comprehensive coverage.
- No migration sets `publication`, Belgium included; setting it publishes no draft.
- Synthetic shops never exist in the production database; `test` exists only on local, CI or a named non-production
  database. The hosted site shows no listings until real, rights-compliant listings are published in a `public`
  country; hosted checks use the staging-test places and terms (no shops), publishing paths are tested locally and in CI.
- D-009, D-010 and the public-launch gates stay as they are.

## 6. Rules

The rules of `.scratch/atlas-v1/spec.md` §6 apply unchanged: stack rules, incremental verification gates, status
lifecycle, definition of done, one new GitButler lane per ticket, no worktrees. In addition:
- No dataset is downloaded through the owner's connection; loads run on GitHub's network; tests use small labelled
  fixtures; the 250,000-place benchmark is generated and stays local.
- Migrations are forward-only and additive, each with a rollback note; dropping a column needs the owner.
- Benelux behaviour stays as it is unless a reviewed correction says otherwise.
- Each production load and each `public` authorization is a separate owner approval; CI never holds owner privileges.
- Costs are measured as D-084 §15 lists; free-tier allowances are checked before any large hosted import.

## 7. Related atlas-v1 tickets

- `77-netherlands-luxembourg-coverage`: retired (`wontfix`, superseded) in favour of 05 and the groundwork.
- `74-dutch-french-interface`: unchanged; interface locales stay a later decision.
- `72-server-side-clustering`: the aggregates of 09 are the zoomed-out end of the same need.
- `54-approved-media-on-profiles`, ADR-0011: 10 adds the `directory_card` use beside them.
- `62-serves-the-trade-filter`: the trade attribute (D-084 §13), outside this set.

## 8. Still open

- Counsel's review per wave and jurisdiction (ADR-0012 §11); D-010 (controller and legal).
- Verification of the land-area source for each country, before its load.
- Confirmation of the canonical registered domain before any domain-specific configuration.

**Owner inputs when the time comes (not open decisions):** the approval of each production load and of `public` per
country; the reviewers and languages per country (08); the demand signal for each Wave 4 country; the go for each of AL
BA ME MK RS XK MD UA after its review; the static designs of 09 and the mockups of 10; the words of changed copy.

## 9. Out of scope

Other continents; RU and BY (outside the current operational scope); TR and the Caucasus (deferred); paid data;
unreviewed OSM imports; interface translations; street addresses; the street tiles; open roles or hiring on Explore; any
"Featured" badge, sponsored card or paid placement (spec §0.6, FR-032).
