# Geographic expansion: Europe and the Americas

**Status:** draft, 2026-11-29. Every ticket is `needs-triage` until the owner approves ADR-0012 and triages the set.
**Decision:** D-083 (2), owner 2026-11-29: the atlas covers Europe and the whole Americas.
**ADR:** `docs/adr/0012-geographic-scope-europe-americas.md` (Proposed). It holds the scope lists, the meaning of
"covered", the sources and licences, the schema, the rules per country, the legal questions and the draft spec change.
This file does not repeat them.
**Tracker:** this folder (`docs/agents/issue-tracker.md`), one file per ticket in `issues/`, numbered in dependency order.
**Not here:** the street tiles (done: `workers/tiles/regions/europe-americas.geojson`, `.github/workflows/tiles.yml`).

## 1. Goal

A print shop anywhere in the covered countries can be found, nominated, listed and claimed, with the same neutrality,
privacy and evidence rules as in Belgium. Countries open in waves; each wave is demonstrable on its own: its countries
covered (ADR-0012 §2), its places searchable by name and postal code, and a labelled fixture shop there nominated,
published and claimed in the e2e suite.

| Wave | Countries | Tickets |
|---|---|---|
| 0 · Groundwork | none opened | 01–04 |
| 1 · Benelux | BE NL LU | 05 |
| Owner requests (2026-11-29) | globe view, Explore panel | 09, 10 |
| 2 · Europe | EU, IS LI NO, GB, CH, AD MC SM VA AX FO GI GG JE IM | 06, 07, 08, 11 |
| 2b · Rest of Europe | AL BA ME MK RS XK MD UA | written after the owner's decision |
| 3 · US and Canada | US (with Alaska and Hawaii), CA, PR, VI | 12, 13 |
| 4 · Latin America and the Caribbean | the rest of the Americas (ADR-0012 §1) | 14 |

## 2. Tickets and blocking links

| # | Ticket | Blocked by |
|---|---|---|
| 01 | Country rules decide a shop's postal code and publication | ADR-0012 approval |
| 02 | Places resolve in the database, not in memory | — |
| 03 | Same-named places are told apart | 01, 02 |
| 04 | A reviewed gazetteer load, credited | 01, 03 |
| 05 | Wave 1: Benelux covered | 04 |
| 06 | International phone numbers | 01 |
| 07 | Names in every European script | 03 |
| 08 | Moderation by country | 01, 03 |
| 09 | Globe view over a world sheet (owner request) | 01 |
| 10 | Explore panel: the area in view and richer cards (owner request) | 03 |
| 11 | Wave 2: Europe covered | 05, 06, 07, 08, 09 |
| 12 | Miles and regional addresses | 03 |
| 13 | Wave 3: US and Canada covered | 05, 06, 08, 09, 12 |
| 14 | Wave 4: Latin America and the Caribbean covered | 05, 06, 08, 09, 12 |

Frontier at the start: 01 and 02. Waves 3 and 4 do not wait for wave 2's countries; they share only the groundwork, phones, moderation, the globe and 12.

## 3. Belgium-only assumptions to remove

Found 2026-11-29 on `main` (`37e7a3a8`). Each is owned by the ticket in brackets.

**Schema and SQL**
- `db/migrations/0001_baseline.sql:132-137`: official names only `name_nl`/`name_fr`/`name_de`, one required [03].
- `0001_baseline.sql:138-139`: `places.postal_codes` must be four digits [01].
- `0001_baseline.sql:222-228`: `check_shop_place` knows two formats, NL and "four digits" [01].
- `0001_baseline.sql:122`: `places.slug` globally unique, so same-named places collide [03].
- `0001_baseline.sql:127,131`: land area and municipality required; GeoNames has no area [04].
- `0002_coverage_be.sql:15-16`: the only coverage polygon is BE [05, 11, 13, 14].
- `0026_personal_detail_removal.sql:77-86, 98-109`: `erased_words`/`erased_pattern` default to `BE` and know calling codes
  32, 31 and 352 only; a US number with and without +1 gives different words [06].
- `0022_text_search.sql:37-40` (`fold_text`) and `0001_baseline.sql:360`: `[^a-z0-9]` erases Greek and Cyrillic [07].
- `0012_nomination_review.sql:121-123`: a slug from a non-Latin name falls back to `shop` [07].
- `0001_baseline.sql:162-163`: taxonomy search aliases are NL and FR only (a later language decision, ADR-0012 §6).

**Place resolution and search**
- `lib/places.ts:5-13, 28-32`: names are `name_en`, `name_nl`, `name_fr`, `name_de`, aliases [03].
- `lib/places.ts:45, 94`: a postal code is `^\d{4}( ?[a-z]{2})?$` [01, 02].
- `lib/places.ts:57`: a linear scan, "fine for a few thousand municipalities" [02].
- `lib/gazetteer.ts:7-11`, `lib/discovery/search.ts:59-66`, `lib/nominations.ts:90-97`,
  `app/admin/imports/actions.ts:124`: the whole gazetteer is loaded into memory and cached [02].
- `lib/place-pages.ts:19-22` with `proxy.ts:141-143`: every `/places` request loads all places of its country [02].
- `lib/discovery/facets.ts:50-51, 66-67`: region filter values are region names across all countries [03].
- `lib/discovery/api-query.ts:46, 162`: "Belgian place" in the API's error messages [05].
- `lib/discovery/query.ts:51-52`: `MAX_BOX_DEG2 = 25`, "about Benelux" [09].
- `lib/imports/fields.ts:4-14`: imports have no country column; a place name alone is ambiguous across countries [08].

**Map**
- `lib/map/atlas-style.ts:281-289`: `MAP_VIEW` frames Belgium, `MAP_BOUNDS` stops panning around Benelux [09].
- `lib/map/atlas-style.ts:291`: the `BELGIUM` filter colours Belgium as land, the rest a step back [09].
- `lib/map/atlas-style.ts:421-427`: country and sea labels for Belgium and its neighbours only [09].
- `lib/map/atlas-style.ts:46-47`: town names in `en`, `nl`, `fr` (only matters with more locales).
- `components/discovery/atlas-map.tsx:358-366`: starts on Belgium, `maxBounds: MAP_BOUNDS`, `minZoom: 5` [09].
- `components/discovery/landing-map.tsx:21, 28, 49` and `components/discovery/atlas-plate.tsx:8, 22, 50, 73`: the
  plate frames and highlights Belgium [09].
- `public/map/*.geojson`, built by `docs/brand/validation/landing/data/build-geo.py:12-14`: cut to the Benelux box [09].

**Addresses, phones, units, time**
- `app/shops/[slug]/page.tsx:116` and `lib/shops/json-ld.ts:33-38`: "place, postal code · country", no region [12].
- `components/discovery/shop-card.tsx:22-23, 66`, `lib/discovery/api-query.ts:37, 49, 85`: km only [12].
- `lib/monitoring.ts:19, 42-43`: log redaction knows international and Belgian national phone forms only [06].
- `messages/en/owner.json:57`: the phone hint is a Belgian number [06].
- `app/admin/imports/actions.ts:92-94`: "today in Belgium" (`Europe/Brussels`) [08].
- `lib/og/image.tsx:683`: name length assumed from Belgian municipalities [07].
- `app/layout.tsx:19-35`: the fonts are Latin-1 subsets (Polish, Czech, Romanian letters fall back) [07].

**Copy and content (owner-approved copy changes only with the owner's approval)**
- `messages/en/landing.json:2, 16, 19, 22`; `messages/en/og.json:3, 8`; `messages/en/explore.json:4, 82, 131` [05].
- `lib/landing.ts:13-16, 35, 40, 45` (`country = 'BE'`) and `lib/landing-count.ts:7` [05].
- `content/pages/about.md:3, 18`; `content/pages/press.md:3, 14`; `content/pages/methodology.md:13` [05].
- `app/design-system/page.tsx:207, 220` [05].

**Documents (edited with the spec change, after approval)**
- `docs/01-PRODUCT-SPEC.md:18` (§0.3), `:286` (FR-054.1 "nl/fr/de", "covers NL/LU without change"), `:287` (table test),
  `:290` ("pilot coverage = BE"), `:245` (FR-046 "Benelux records").
- `docs/GAZETTEER.md:10, 14, 16, 33-36, 42, 54`; `docs/03-ARCHITECTURE.md:100`; `docs/04-GROWTH.md:23-26`;
  `docs/brand/COPY.md:5, 26, 38, 41, 80-81`; `docs/review/TEST-SEAMS.md:77, 259, 274`; `GLOSSARY.md:12`.
- `docs/05-TRUST-AND-PRIVACY.md:26, 74`: EU GDPR only; other jurisdictions per wave (ADR-0012 §7).
- `docs/operations/MAP-LICENSES.md:13`: the gazetteer's credit follows its new sources [04].

**Tests that encode Belgium** (updated with their tickets, never weakened): `tests/integration/gazetteer.test.ts:140, 215`,
`tests/unit/landing-count.test.ts:14-22`, `tests/e2e/landing.spec.ts:21, 33, 83, 137`, `tests/e2e/results-first.spec.ts:9`,
`tests/e2e/imports.spec.ts:60-61`, `tests/unit/atlas-style.test.ts:59`, `tests/e2e/press.spec.ts:26`.

## 4. Rules

The rules of `.scratch/atlas-v1/spec.md` §6 apply unchanged: stack rules, incremental verification gates, status
lifecycle, definition of done, one new GitButler lane per ticket, no worktrees. In addition:
- No dataset is downloaded through the owner's connection. Loads run on GitHub's network (as `tiles.yml`) or from files
  already in the repository; tests use small labelled fixtures.
- Migrations are forward-only and additive, each with a rollback note. Dropping `name_nl`/`name_fr`/`name_de` or any
  other column is irreversible and needs the owner.
- BE behaviour stays byte-identical until a ticket says otherwise: postal codes, erasure hashes, slugs, URLs, ranking.
- A country is published only when covered (ADR-0012 §2); production holds synthetic data only until launch (D-083).

## 5. Related atlas-v1 tickets

- `77-netherlands-luxembourg-coverage`: replaced by 05 (owner to mark it `wontfix` or superseded).
- `74-dutch-french-interface`: unchanged; interface locales stay a later decision (ADR-0012 §6).
- `72-server-side-clustering`: country totals (09) are the zoomed-out end of the same need.
- `54-approved-media-on-profiles`, ADR-0011: the card images of 10 use the same rights checks.
- `62-serves-the-trade-filter`, the taxonomy approvals: 10's capability tags need approved terms.

## 6. Owner inputs and open questions

1. Approve ADR-0012: scope lists, wave order, sources, the `countries` table, the publish gate, the spec change.
2. Wave 2b (AL BA ME MK RS XK MD UA): in or out, and when. BY, RU, TR, GE, AM, AZ, KZ: confirm out.
3. Disputed areas: Natural Earth's de facto view, or a point-of-view edition.
4. Land area: may Eurostat LAU, US Census and national statistics lists be used once their terms are checked, with Who's
   On First as the fallback? A country without a trustworthy area waits.
5. The new dependency libphonenumber-js (server only) for phones.
6. Miles: US, PR and VI certain; GB? And the radius steps in miles (proposal: 10, 20, 40 mi, then everywhere).
7. Publish gate: may a draft in a country that is not covered be published? (ADR-0012 proposes no.)
8. Who moderates which languages; a wave waits for its editors (ADR-0012 §8).
9. Counsel per wave (ADR-0012 §7), and the D-010 controller decision first.
10. Ticket 10: may approved profile images also show on cards (a new use beyond `allowed_uses` `profile`)?
11. Tickets 09 and 10: design approval in the printed-atlas identity before build.

## 7. Out of scope

Other continents; paid data; OpenStreetMap imports; interface translations; street addresses; the street tiles; open
roles or hiring on Explore; any "Featured" badge, sponsored card or paid placement (spec §0.6, docs/05).
