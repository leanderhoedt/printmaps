# PRINT SHOP ATLAS — Product Requirements & Acceptance Specification

**Document ID:** PSA-SPEC-001  
**Version:** 1.4 | 2026-11-29. v1.1: DP-AM (owner-approved 2026-10-29), FR-051–FR-054 added. v1.2: owner-approved D-026 (map-first phones), AM-16 (unified search), AM-17 (nomination URL optional), D-027 (headline + attribution), D-028 (precision-aware distance, ADR-0005). v1.3: owner-approved D-025 (validation set), D-028 formula and viewport rule with clarifications, D-031 (landscape side panel), selected-shop journey (release-critical), map quality and real-device validation. v1.4: owner-approved D-084 (geography, ADR-0012): §0.3, FR-001, FR-003, FR-005, FR-009, FR-039, FR-042, FR-043, FR-046, FR-054.  
**Status:** Baseline. Brand Direction A and its validation set approved (ADR-0003, D-025). Launch approval required before production release.  
**Owner:** PREPTA  
**Implementation:** Claude Code + Matt Pocock engineering skills, local Markdown issue tracker  
**Canonical references:** `CLAUDE.md`, `docs/02-BRAND-SYSTEM.md`, `docs/03-ARCHITECTURE.md`, `docs/04-GROWTH.md`, `docs/05-TRUST-AND-PRIVACY.md`, `docs/06-QUALITY-AND-OPERATIONS.md`, `GLOSSARY.md`.

> **Single-sentence product definition:** A free, exceptionally designed, searchable atlas of real print shops and their declared or verified production capabilities—created by PREPTA, with rankings and editorial decisions kept separate from PREPTA marketing.

> **Critical rule:** Do not build a glorified PREPTA landing page. Visitors must derive value even if they never engage with PREPTA. Do not conceal PREPTA's involvement, fabricate shop data, make unsupported verification claims, or use paid affiliation to change organic search results.

## 0. Decisions and precedence

1. **Working product name:** Print Shop Atlas (PSA). The final public name, domain, and visual identity require review; code should use configurable `siteName`, `siteUrl` and brand tokens rather than hard-coding a domain or final mark. Before first public deployment, confirm trademark/domain clearance.
2. **Relationship:** PSA is **a free print-industry resource, a project by PREPTA** (canonical attribution "A project by PREPTA", ADR-0003). It is *not* described as independent of PREPTA in corporate ownership. Independence shows through behaviour (neutral ranking, no PREPTA in search, map or profiles), never through an "independent" claim. Its **listing and ranking policy** is editorially neutral. Footer, About page, privacy policy and appropriate owner-area placements identify PREPTA plainly.
3. **Geography (D-084, ADR-0012):** Europe and the Americas, built once and activated country by country by data quality, operational readiness, demand and legal approval: Benelux first; then the priority markets (United States, United Kingdom, Canada, Germany, France), each opening on its own; then the rest of Europe; then Latin America and the Caribbean as demand shows. Geographic data readiness, publication authorization and actual directory coverage are separate (ADR-0012 §2): a loaded gazetteer is not coverage, a country publishes only when authorized, and public counts and coverage claims come only from published shops. Seed none of the production DB with fake businesses.
4. **Languages:** English at launch; internationalization-ready for Dutch/French with translated user-facing labels, locale-aware URLs as a follow-up if localization is actually funded. Never create machine-translated pages pretending to be editorially reviewed.
5. **Access:** Discovery, map, search and profile browsing without registration. Accounts required only for claiming/editing business profiles; administrative review is mandatory for sensitive changes.
6. **Commercial model:** No paid listing, pay-to-rank, review manipulation, sponsor-only badge, or gated discovery. Optional PREPTA resource links are labeled and context-appropriate. No lead sale or unsolicited advertiser mailing.
7. **Operating mode:** Working local development uses labeled synthetic fixtures. Real public launch requires a verified, rights-compliant starter dataset and operational approvals.
8. **MVP scope:** All requirements marked `MUST` in this spec are within the requested first complete build. `LATER` items must be documented, not secretly half-built.

## 1. Rationale and differentiated value

### Problems
- Buyers and designers often search by city and print technique but get incomplete or ambiguous results. They cannot reliably tell what a shop performs in-house versus outsources.
- Print shops struggle to make niche capabilities discoverable and to present accurate public business information.
- Common directories can be text-heavy, stale, confusing or indistinguishable from ad marketplaces.
- PREPTA needs to earn awareness with print-shop operators through useful industry service, not through a disguised ad.

### Positioning
- Primary promise: **Find the right print shop, not just the nearest one.**
- Category: a modern capability-led print directory with a map, not a print brokerage, quote marketplace, crowdsourced ratings site, or competitor to print shops.
- Emotional impression: serious about print craft, editorial and optimistic, satisfyingly tangible, trustworthy and extraordinarily navigable.
- Functional proof: accurate capabilities, sensible filters, source freshness, direct shop links, honest provenance, clear corrections and free claim workflows.

### Differentiators
1. Distinctive print-inspired art direction, unlike generic SaaS map templates.
2. Map/list UI with shared URL state, multi-select capability filters and effective discovery.
3. Explicit distinctions between `in_house`, `outsourced`, `unknown`, and capability evidence status.
4. Rich, shareable, indexable individual shop profiles and real city/category landing pages.
5. Low-friction corrections, verified claim handling and moderation history.
6. A transparent, restrained PREPTA attribution layer, free of ad-driven ranking.

### Success metrics (targets are hypotheses, not promises)
- North star: **qualified shop discovery sessions**: visitors who search/filter and open a real shop profile or its verified external website.
- Activation: percentage of actual listed shops that successfully claim or correct listings; time from submission to decision; profile completeness.
- Distribution: unique shop-profile shares, editorial assets generated, referral traffic from shared profiles, inbound listing nominations.
- Quality: erroneous-listing report rate; stale-record rate; verified-source coverage; duplicate resolution backlog; safe moderation SLA.
- PREPTA awareness: aggregated, privacy-respecting clicks from clearly labeled PREPTA tools; optional aggregate funnel to qualified operator visits. Avoid optimizing PSA for PREPTA conversions at the expense of visitor utility.
- Instrument measurement definitions in `docs/04-GROWTH.md`; do not show fictitious counters.

## 2. Personas, jobs, boundaries

| Persona | Job | Friction | Desirable action |
|---|---|---|---|
| Designer / agency | Find printer near a project with specialist finishing | Generic web results | Filter, inspect profile, contact shop |
| Local buyer | Find trusted nearby printer | Unclear category / hours | Map/list, relevant nearby result, website |
| Print-shop owner | Be found accurately, signal specialization | Wrong/outdated listing | Claim, enrich, share profile |
| Trade printer / production manager | Find capable partner | Outsourced services represented as in-house | Capability inspection, a "Serves the trade (as reported)" filter where shops report it (serving the trade, not trade-only; D-084) |
| Community contributor | Improve map quality | No correction path | Submit new shop or correction |
| PSA editor | Maintain integrity and dataset | Spam, dupe claims, provenance gaps | Review queue, audit decisions |
| PREPTA marketer | Earn relevant trust | Perception of stealth marketing | Publish genuine useful stories, transparent maker credit |

**Anti-personas:** Spammers, SEO link farms, reputation-gamers; the public app must not give them an easy publishing surface.

## 3. Core information model and taxonomy

### Shop / listing fields
- Public identity:
  - `id` (immutable UUID), canonical slug plus slug history, name, aliases, description.
  - Visible address with country/region/postal code/city, referencing a gazetteer place (FR-054).
  - Optional map point with coordinates, `location_precision` (`exact` | `city` | `hidden`) and `coordinates_source` (`manual_pin` | `official_registry` | `provider:<name>`).
  - Business website; phone and contact email **only when permission/provenance allows public display**.
  - Business category.
  - Logo and media rights info.
- Operational traits: print processes; products and specialties; finishing services; materials/substrates; client type (`consumer`, `business`, `trade`); minimum-order / large-run note **when confirmed**; language(s) spoken as optional self-reported field; `service_area` optional (do not confuse with physical shop address).
- Capability joins: each has `process_id`, `provision` (`in_house`, `outsourced`, `unknown`), `evidence_level` (`imported`, `owner_declared`, `editor_verified`), evidence/source record, last-confirmed timestamp. `editor_verified` requires documented evidence checked by an editor, not merely a claimed account. (Renamed from `claim_source` in v1.1 because "Claim" means an ownership request; see GLOSSARY.)
- Trust: `listing_status` (`draft`, `pending`, `published`, `suppressed`, `archived`), `claim_status`, editor check date, origin and attribution, revision history. Claim-verification and capability-verification are different signals.
- SEO: canonical URL, meta excerpt, OG card, image alt text and index eligibility. No generated descriptions whose certainty exceeds source evidence.
- Data lifecycle: created/updated/published timestamps, source last checked, last self-confirmed, public edit history summary, privacy/suppression status.

### Filter taxonomy (canonical IDs, user-facing translations)
- `digital`, `offset_sheetfed`, `offset_web`, `large_format`, `screen_print`, `letterpress`, `risograph`, `flexography`, `gravure`, `uv_print`, `dtf`, `sublimation`, `3d_print` as candidate processes; public launch activates only those represented and correctly understood, with short explanations.
- Product tags: `business_cards`, `brochures`, `books`, `posters`, `banners`, `signage`, `stickers_labels`, `folding_cartons`, `corrugated_packaging`, `textiles`, `mailing`, `trade_print`.
- Finishing tags: `foil`, `emboss_deboss`, `die_cutting`, `digital_contour_cutting`, `kiss_cutting`, `lamination`, `spot_uv`, `binding`, `folding`, `laser_cutting`, `white_ink`. Die cutting, digital contour cutting, kiss cutting and laser cutting are separate capabilities under the "Cutting" discovery group (owner rulings 2026-10-31, D-035, and 2026-11-10, D-062: the label never implies the methods are interchangeable; engraving alone is not laser cutting).
- Additional facets: city/region, radius near manually entered location, `in_house_only` (exclude unknown), print buyer vs trade, listed languages if known. Do not provide guaranteed capability or delivery-time claims absent evidence.
- Taxonomy (ids, labels, definitions, aliases including NL/FR search aliases, sort order, active flag) is canonical in version-controlled `content/taxonomy/*.yaml` and synced to the database by a tested script (FR-037). A taxonomy value is active only with an approved definition. The filter UI groups `offset_sheetfed` and `offset_web` under "Offset"; selecting the group selects both (OR within the facet). Distinguish a company's specialty from generic equipment descriptions.

### Data quality hierarchy
`editor_verified` > `owner_declared` > `imported` **for evidence labels, never for advertiser benefits and never as a ranking input**. `unknown` is a *provision* value, not an evidence level. A source with a date is not inherently true. New listings default to unverified capability status. Never infer a service simply because a page contains the term.

## 4. Public experience: required journeys and functional acceptance criteria

Every requirement is testable. IDs must survive implementation; tickets link to these IDs.

### 4.1 Landing / navigation
- **FR-001 MUST:** The landing page immediately states the promise, geography and maker. Hero includes distinctive typography, clear search input, explore CTA, concise filters and a visible preview of the atlas. No intrusive subscription popups.
  - **Geography (D-084, ADR-0012):** the landing names only countries that have published shops, never one that is merely loaded or authorized, and never claims complete or comprehensive coverage.
- **FR-002 MUST:** One responsive navigation system: Explore, About, Add a shop, optional Stories (only when editorial content exists; `/stories` is LATER and hidden until then), owner sign-in. Footer: PREPTA attribution, methodology, privacy, terms, corrections (`/methodology#corrections`) and contact (`/contact`, showing `CONTACT_EMAIL`; production build fails if unset).
- **FR-003 MUST:** Show real, computed shop counts only when records exist; otherwise use honest copy e.g. `Building the atlas, one shop at a time`. Never render hard-coded stats as live counts.
  - **(D-084, ADR-0012):** every public count (landing, Explore, country totals, link previews, API) counts published listings only; a country with geographic data or publication authorization but no published listing shows no count and is not presented as covered; demo data stays labelled.
- **FR-004 MUST:** All primary routes support keyboard access, visible focus, color contrast, reduced-motion preferences and accessible form status communication.

### 4.2 Discover map + list
- **FR-005 MUST:** `/explore` has split map/list desktop layout; single prominent tab or toggle for compact mobile. Viewport changes update results without inaccessible map trapping.
  - **(D-084, ADR-0012):** an area heading names the searched place, region, country or countries only when the matching published results establish it, else a neutral "In this view"; total matching results and viewport-limited results are labelled as different.
  - **D-026 (approved 2026-10-30):** phones open `/explore` and the landing map **map-first**, with a results bottom sheet at half height that shows the result count and a preview of nearby shops. Search and the essential filters stay reachable.
  - **Sheet:** three snap positions (collapsed preview, half, near-full). Swipe gestures plus an accessible non-gesture alternative. Scrolling the list never pans the map. Map controls are never hidden behind the sheet.
  - **Sync:** selecting a marker reveals its shop in the sheet; selecting a shop in the list highlights its marker.
  - **Switching:** a clearly visible map/list switch preserves search, filters and map position, with no map re-initialisation. Deep links restore filtered results including the view. The chosen view persists through the visit's navigation (searches, suggestions, filters, sorting, paging, Back and Forward) but never overrides an explicit deep-link view; a fresh link without a view opens map-first, as the page is first drawn (owner, 2026-11-22, R-103).
  - **Accessibility:** results come early in keyboard and screen-reader order. Every map action has a list equivalent. Reduced motion is respected. Keyboard, touch and assistive technologies are supported.
  - **Landscape and short viewports (D-031, approved 2026-10-30):** phones in landscape use a compact, independently scrolling results panel on the left and the interactive map on the right.
    - The map stays dominant, ideally ≥ 60% of the content width when feasible.
    - The header is compact, and search and filters stay reachable without stacking vertically.
    - The Map/List switch remains, so either view can expand.
    - Rotating keeps the map position, selected shop, filters and query.
    - Supported sizes include 844×390, 667×375 and 740×360, with safe areas and browser chrome.
    - Map controls, cards and navigation never overlap.
    - The layout uses the actual viewport size, not only a tablet breakpoint: landscape orientation with a short height (≤ 500px). Short portrait phones keep the bottom sheet. If both panels cannot stay usable, accessible full-map and full-list views take over.
    - Validated in browser renders at those sizes; real-device checks follow under "Real devices".
  - **Validation:** 320/375/390/430px widths, short heights, landscape (844×390, 667×375, 740×360), browser safe areas. Covers gestures, sheet transitions, and loading/empty/error states. The list works when the map cannot load. Interaction spec: `docs/brand/COMPONENT-STATES.md` §3a.
  - **Real devices (D-025):** before public launch, test on actual iOS and Android browsers: bottom-sheet gestures, map panning, pinch zoom, search, filters, marker selection and map/list switching. Responsive screenshot and accessibility checks are part of this. Observed limitations are documented; untested cases are never reported as passed.
- **FR-006 MUST:** Search by shop name, alias, city or postal code, with debounced requests; allow zero-result state with clear/reset filter and nominate-shop CTA.
  - **AM-16 (approved 2026-10-30):** one search box understands print processes, finishing techniques, shop names and places, in English, Dutch and French terminology plus common industry synonyms.
  - Canonical taxonomy IDs are used internally, with translated labels and normalised aliases (FR-037). Recognised specialties appear as removable chips.
  - A keyword match only *filters* by recorded capabilities and shows their existing evidence labels. It never invents, upgrades or implies verified production capability.
  - Ambiguous or unrecognised input stays usable: it falls back to name/alias text search with suggestions, so no taxonomy knowledge is needed.
  - **Parse precedence:** place → taxonomy alias → name text. When a token is both a shop name and a taxonomy term, the shop-name match is offered as a suggestion next to the specialty chip.
- **FR-007 MUST:** Filters are combinable: multi-select process/product/finishing, region, provision, and optionally "Serves the trade (as reported)": shops that report the client type `trade`, which accepts work from other print businesses, resellers or print-industry intermediaries and does not mean trade-only (D-084). Document `AND` across dimensions, `OR` within one facet, in UI; count results accurately.
  - **`in_house_only` (AM-01) excludes both `outsourced` and `unknown`.** If a capability facet has selections, at least one selected capability in **each** such facet must be `in_house`. With no capability selected, the shop must have ≥ 1 `in_house` capability. Evidence level is never a filter input.
  - Region values come from the gazetteer (FR-054).
- **FR-008 MUST:** Search state is URL-serializable and deep-linkable; refreshing/back/forward restores filters, selected shop, viewport and list sort; malformed URL params fail gracefully.
  - Viewport coordinates in the URL are rounded to 3 decimals (AM-03).
  - The map/list view is part of deep-link state (D-026).
  - A selected-shop parameter that points at a suppressed or non-existent listing is handled identically (CONSISTENCY-AUDIT K-11).
- **FR-009 MUST:** Dynamic map markers use clustering for high density, appropriate bounds, safe popovers, attribution and no dead zoom/selection. On marker select, synchronize card/list highlight and mobile sheet.
  - **Aggregates (D-084, ADR-0012):** zoomed-out country or regional totals count published listings only, never expose a private coordinate or a suppressed listing, distinguish filtered from total counts, and never query an unbounded viewport or load every shop.
  - **Selected-shop journey (D-025, release-critical):**
    - Selecting a marker reveals its shop card (in the sheet on phones), and selecting a card highlights its marker.
    - The selected card offers a clear **View profile** action. Where a verified public website exists, a separate external **website** action follows FR-013.
    - Keyboard and screen readers can do all of this.
    - Map → shop profile must work end to end before release.
  - **Map quality (D-025):**
    - Readable street and neighbourhood labels where the production basemap supports them (DP-16), in the custom Printed Atlas cartographic style.
    - Location markers stay visually dominant, and the required geographic data attribution stays visible.
    - Prototype geography (the Ghent OSM extract, D-030) and demo fixtures are never presented as production listing data.
- **FR-010 MUST:** List mode is fully functional if map tiles are unavailable or user prefers reduced data use; provide meaningful no-JS / slow connection fallback for primary discovery paths where practical.
- **FR-011 MUST:** Default sort is relevant match, then consistent geography/name-based deterministic tie-breakers. No PREPTA or paying-customer boosting. Document the exact query ranking and use the same backend for map and list.
  - **With text:** exact name/alias match > name/alias prefix > trigram similarity ≥ 0.3 on name/alias (refined by D-056: the start of a word in the name or alias ranks between prefix and trigram), then distance to the search anchor (place reference point or map centre; precision-aware per D-028), then normalised name, then `id`.
  - **Without text:** distance to anchor, then name, then `id`.
  - **This input list is exhaustive.** Claim status, PREPTA relationship, media, completeness, number of declared capabilities and recency are never inputs. Adding an input requires an ADR.
  - The ranking function reads a projection view that does not contain those columns (enforced by test).
  - **D-028 (approved 2026-10-30; formula and viewport rule confirmed the same day with six clarifications, ADR-0005), precision-aware distance.**
    - Listings with `location_precision=exact` use their published point.
    - Listings with `city` use the public, documented reference point of their place (FR-054), never a hidden exact point, in ranking, markers, clustering, distance and API responses.
    - A city-level (or `hidden`) listing's ranking distance is its **expected (mean) distance** under uniform uncertainty within its municipality: `R·f(d/R)`.
      - `d` is the distance from the anchor to the place's public reference point. `R = √(land area/π)` (land area > 0, required).
      - `f` is the mean distance from a point to a uniform unit disc: f(0) = 2/3, f(1) = 32/(9π), f(u) ≈ u + 1/(8u) for u > 3. Tabulated and self-checked in `docs/review/tools/expected-distance.py`.
      - This is unbiased in expectation and gives no free distance of 0.
      - The value is an approximation from municipality geometry, not the shop's actual distance. The disc-model assumptions are documented in ADR-0005 and on `/methodology` (FR-043).
    - Displayed distance equals the ranking distance. For city-level listings it reads "≈ X km · approximate (city-level location)" and never implies the shop's own position.
    - **Viewport inclusion (confirmed 2026-10-30):** a city-level or `hidden` listing joins viewport-specific results, the map and the "in this view" count only while (1) its reference point is inside the unobstructed visible map and (2) that area is ≥ 25% of its land area.
      - Closer in, the list shows an accessible note: "1 more shop in {place} is listed at city level. Zoom out to include it." Its one-tap Zoom out restores the listing. Counts never drop it silently.
      - **Normal search results** (place or text search not limited to the viewport, list fallbacks, the API without a bbox) always include matching city-level listings, at every zoom level. *(A place search is limited to its geographic scope, D-045: inside it, city-level listings are always included by their expected distance; ADR-0005 §5 amendment.)* On phones, where the list follows the view, a new search or a selected city-level shop frames the map to include it.
      - The radius facet uses the ranking distance. `hidden` listings rank by the same model but get no marker.
      - City-level listings never gain a ranking advantage from approximation. Ranking stays deterministic and independent of PREPTA affiliation, payment and ownership.
    - Tie-breakers are unchanged (normalised name, then `id`). The same geographic logic applies across map, list, search and profile.
- **FR-012 MUST:** Geolocation is entirely optional, initiated by a clear user gesture and permission. Manual city input works without it. Do not store precise location in analytics. A geolocated "near me" anchor is rounded to 2 decimals (~1 km) before it reaches the URL or the server, and coordinates are never logged.
- **FR-013 MUST:** Direct contact and website actions open validated external destinations, safely, with accessible labels and no forced lead form.

### 4.3 Shop profiles
- **FR-014 MUST:** Canonical `/shops/[slug]` SSR/SEO profile with:
  - shop name, location and map location, respecting `location_precision` (`city` shows an approximate area and no pin; `hidden` shows no map);
  - capability chips with `in-house / outsourced / not confirmed` labels;
  - trust/source status, last checked;
  - direct website, claim/correction action, share action.
- **FR-015 MUST:** Missing data is stated as missing, never auto-invented. Capabilities cannot be displayed as verified when owner-declared only.
- **FR-016 MUST:** Profile can show allowed logo/photography with credit. Absent media gets a tasteful branded illustration, not fabricated shop photography. Each media asset records `allowed_uses` (`profile`, `share_assets`, `press`), and every render path checks it. Alt text is required before publication.
- **FR-017 MUST:** Social previews per valid public profile with brand template and shop identity; no private emails/phone numbers; server rendering works without owner session.
- **FR-018 MUST:** Public `copy link` and native Web Share where supported, plus generated shareable social artwork with licensed shop logos only. Export includes accessible download affordance.
- **FR-019 MUST:** Removed or duplicate listings redirect safely or serve 404/410 as follows. No private record leaks through cached pages or sitemaps.
  - Merged duplicate → **308** to the canonical slug.
  - Renamed → **308** via slug history (`shop_slugs`).
  - Archived (closed/withdrawn) → **410** with a generic "no longer listed" page that shows no name.
  - Suppressed (moderation/privacy) and never-published → **404** generic.
  - Privacy-driven erasure → 404, never 410.
  - Suppressed and non-existent slugs/IDs return **identical** responses, so nothing can be enumerated. Slug-history redirects resolve **only to published listings**. A historical slug of a suppressed or archived listing returns that listing's own status (404/410), never a 308.
  - All of these are excluded from sitemap, search, OG and API.

### 4.4 Nominate a shop / corrections
- **FR-020 MUST:** Free, non-authenticated `Add a shop` nomination: name, public URL, city, optional context; clear notice that submission is moderated, and no promise of inclusion. Bot and abuse protections without hostile UX.
  - **AM-17 (approved 2026-10-30):** the public website URL is **optional**. A nomination needs name + city + either a URL or business-identifying details sufficient for moderation (street or area, what they print, how the submitter knows them).
  - Duplicate detection (FR-022), rate limiting and spam protection apply. A public duplicate hint may only name **published** listings (never pending or suppressed ones, FR-049).
  - Nominated businesses stay unpublished until moderation. Submitter notes and personal data are never public.
- **FR-021 MUST:** Free `Suggest a correction` for existing listings, including field and suggested value, evidence URL, optional safe contact channel. No direct public overwrite. The same form offers `report a problem` and `removal / privacy request` types (handled per FR-052).
- **FR-022 MUST:** Server-side validation, rate limiting and submissions moderation; duplicate checks via canonical URL, normalized name, proximity and country (heuristic, human decision for ambiguous cases).
- **FR-023 MUST:** Confirmation screen and optional notification consent; never expose moderation/internal notes publicly.

### 4.5 Owner account, claim and editing
- **FR-024 MUST:** Email magic link authentication; signed-out discovery continues normally. Protect routes with server-side session validation and role checks.
- **FR-025 MUST:** Claim request captures business affiliation and supporting evidence; verified email domain can be a positive signal **but never alone an automatic entitlement**. Admin approves/rejects with reason, audit trail and conflict management; prevent hijacking and multiple uncontrolled ownership grants.
- **FR-026 MUST:** Owner dashboard lists owned shops and claim state. Owners can propose edits to contact fields, description, processes, in-house/outsourced tags and imagery, subject to review.
  - In the MVP every owner edit is a reviewed proposal. Auto-publishing requires a signed-off field allowlist recorded in an ADR (`OWNER_AUTOPUBLISH_FIELDS` stays empty until then).
  - An approved owner edit to a capability sets `evidence_level=owner_declared`. Only an editor evidence check sets `editor_verified`.
- **FR-027 MUST:** Owner may download share assets and copy profile URL without having to opt into PREPTA marketing.
- **FR-028 MUST:** Owners can request correction/unclaim/delete; admins can resolve disputed ownership while preserving legal audit records where permitted.
- **FR-029 MUST:** Public profiles visibly label `Owner claimed` separately from `Capabilities reviewed`. No aggregate trust score. "Capabilities reviewed" is a fact count ("{n} of {m} checked by an editor · {date}"), never a badge, percentage or stars (labels per §6).

### 4.6 Transparent PREPTA integration
- **FR-030 MUST:** Footer and About: `A free print-industry resource built by PREPTA` (or approved equivalent). **Approved equivalent (ADR-0003):** "A project by PREPTA". **Long form approved 2026-10-30 (D-027):** "Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation." The maker link points to an externally configurable PREPTA URL, not a guessed domain.
- **FR-031 MUST:** Optional owner-only resource panel links to a PREPTA preflight experience **only after verified working URL and product claims are supplied**. Clearly labeled as PREPTA's (`Provided by PREPTA`; the owner approved "Free artwork check by PREPTA" on 2026-11-09, D-050). It is not required for claiming, editing or publishing.
- **FR-032 MUST:** No sponsor-based algorithm rank adjustments, automatic PREPTA newsletter subscription, obscured tracking, lead resale, fake case studies or emails implying editorial neutrality while hiding maker identity.
  - **D-027:** the public neutrality statement ("never ranked by commercial affiliation") must be backed by the FR-011 implementation and by automated ranking-invariance tests running in CI (TEST-SEAMS S1). No paid ranking, PREPTA-customer advantage or misleading verification claim may be introduced.
- **FR-033 MUST:** Any PREPTA referral events **and all site analytics** are privacy-safe and aggregate by default. No non-essential cookies without consent. Outbound PREPTA links carry only static, documented UTM parameters, never user or shop identifiers. Site operations cannot be conditioned on a separate PREPTA account.

### 4.7 Admin / moderation
- **FR-034 MUST:** Role-restricted admin portal provides queues for nominations, corrections, claims, media submissions, suppressed records and stale records.
- **FR-035 MUST:** Reviewers can approve/reject with notes and timestamp, merge duplicates, restore/suppress listings, and publish corrections with revision history; all actions enforced server-side and audited.
- **FR-036 MUST:** Bulk CSV import preview/validate/dedupe/approve workflow with field mapping, source/attribution capture and dry run; rollback by batch ID or compensating action. No scraping service is part of MVP.
- **FR-037 MUST:** Taxonomy definitions (ids, labels, aliases including NL/FR, descriptions, sort, active) and editorial copy (city intros, pages, site copy) are canonical in version-controlled files under `content/`.
  - A tested, idempotent sync script upserts the taxonomy into the database with stable IDs (ADR-0004).
  - Sync fails on unknown keys and on collisions between taxonomy aliases and gazetteer place aliases (AM-16).
  - Business records live in the database.
- **FR-038 MUST:** Admin reporting includes active listing totals, unclaimed counts, moderation latency and provenance coverage; no fabricated engagement metrics.

### 4.8 Editorial and growth
- **FR-039 MUST:** Actual city pages `/places/[country]/[city]` and capability landing pages `/capabilities/[slug]` with relevant query-backed shops, explanatory copy where approved, schema markup when appropriate, canonical tags and sitemaps.
  - Places come from the gazetteer (FR-054). Canonical slugs use the English exonym where established; aliases 308 (`/places/be/gent` → `/places/be/ghent`).
  - Indexable and in the sitemap only with **≥ 3 published shops**, plus (for city pages) an approved intro (`approved_by` + date).
  - Otherwise the page renders with `noindex` and no sitemap entry. Places with zero shops → 404.
  - **(D-084, ADR-0012):** a gazetteer place, or a country, never gets a page, sitemap entry or structured data from geographic data alone; only published shops make a place eligible.
- **FR-040 MUST:** Dynamically generated OG card for home, city, category and shop. Reusable graphic templates for Instagram formats: 1080×1350 carousel, 1080×1920 story, and 1200×630 link preview. Only actual counts from DB, never invented numbers.
- **FR-041 MUST:** Editor-facing social asset generation (headline, city or shop, approved image rights, export size). Browser or server exports must yield image bytes, not just static previews, with test coverage.
- **FR-042 MUST:** SEO includes valid metadata, robots rules, XML sitemap, controlled index eligibility, internal linking, localized geography assumptions, no 1,000 empty programmatic pages, honest schema.org `LocalBusiness` only with real fields.
  - **(D-084, ADR-0012):** no page, sitemap entry, metadata or schema claims coverage of a country without published shops; loading a country's places adds no indexable page.
- **FR-043 MUST:** Methodology/About page explains:
  - why PSA exists and how inclusion works;
  - how ranking works, quoting the FR-011 formula and its exhaustive input list;
  - verification limits and label meanings (§6);
  - how editorial spotlights are chosen: editor choice, shop opt-in, commercial relationship never considered;
  - how distance works for listings whose exact location is private (D-028, ADR-0005), with its limitations (municipality approximated as a disc; large rural municipalities have large uncertainty);
  - PREPTA ownership, and how to suggest corrections or request removal;
  - **(D-084, ADR-0012):** which countries have published shops, that loaded place data does not mean shops are listed there, the place-data sources with their licences and credits, partial geographic readiness where it exists, and that map boundaries are not an authoritative political or legal determination.
  No marketing claim of independent ownership.
- **FR-044 MUST:** Linkable `/press` page with social kit, one-sentence description, maker disclosure, images and attribution guidance for creators. Editorial content managed in Markdown.

### 4.9 Performance, failure modes and reliability
- **FR-045 MUST:** Core page HTML is useful to crawlers and screen-reader users even if map JS fails. Static caching/ISR used appropriately; no full DB scan on each pan.
- **FR-046 MUST:** Expose search/viewport queries via paginated or capped API with bounding boxes, server bounds, input validation and sensible hard limits. Map overlays must not load all records into client memory (D-084, ADR-0012).
  - **(D-084, ADR-0012):** the API returns published listings only and its errors name no country as covered; a country's aggregates follow FR-009.
- **FR-047 MUST:** Graceful fallback when tiles provider, image CDN, geocoder, SMTP or PREPTA website is unavailable; core list/search still works.
- **FR-048 MUST:** Admin and owner changes emit appropriate invalidations; stale caches do not expose suppressed records.
- **FR-049 MUST:** Public pages and exports do not expose hidden fields or unpublished records, including via API, OG, SSR and search indexing.
- **FR-050 MUST:** Reproducible local setup with documented env vars, demo fixtures, development mode, migrations, CI, seed script and deployment checklist. A production build or start fails if `DEMO_MODE=true`, or if any `is_demo` row is published in a non-demo environment (CI test).

### 4.10 Data rights, security and geography (added in v1.1, DP-AM)

Each criterion below is independently testable. The seams are in `docs/review/TEST-SEAMS.md`.

- **FR-051 MUST: Data retention and purge.**
  1. `docs/operations/RETENTION.md` lists every personal-data class with a period. Defaults:
     - claim evidence: 90 days after decision;
     - rejected submissions: 180 days;
     - abuse fingerprints (salted HMAC): 24 hours;
     - notification emails: 30 days after the last notice;
     - unapproved media drafts: 30 days;
     - audit events: kept, pseudonymised.
  2. **Inactive owner accounts:** a notice email is sent after 23 months without sign-in. The account's personal data is deleted 30 days after the notice unless the owner signs in. Memberships end, and audit actors are pseudonymised.
  3. `purge(now)` removes or pseudonymises **exactly** the expired items, DB rows **and** storage objects. Test with an injected clock: `period − 1s` survives, `period + 1s` is gone.
  4. `purge` is idempotent: a second run changes nothing.
  5. Purged rows keep a stable pseudonym. A test asserts no email or IP remains in them.
  6. Each run logs counts only (no PII). The scheduled job definition lives in the repo.
- **FR-052 MUST: Public correction, removal and privacy requests.**
  1. From every published profile, a removal/privacy request is ≤ 2 interactions away. It is also linked from the footer and `/contact`. No account is needed.
  2. Request types are `correction`, `report_problem` and `removal_privacy`. `removal_privacy` enters a priority queue with a visible due date (default one month from receipt; internal target 7 days).
  3. One editor action applies **temporary suppression**: the listing behaves as suppressed (FR-019/049) until a decision.
  4. The requester's acknowledgement and decision notices never contain internal notes.
  5. Every decision records a reason and an audit event.
  6. **Access requests:** an admin export returns all personal data linked to an email (account, claims, submissions, consents) and nothing about other people (test).
  7. **One personal detail (D-052, owner 2026-11-09):** a `removal_privacy` request may name one personal detail (a personal email or phone, a named contact person, other personal data shown publicly) instead of the whole listing. Approving it removes that detail from the profile, search, the API, share images, the sitemap and cached pages, scrubs its earlier stored values, and blocks the same value from returning through owner edits, corrections or imports; the listing stays published and its business data stays. The audit trail records the kind of detail, the actor and the time, never the erased value (ticket 92). Temporary suppression (3) remains an editor's choice, not automatic. *Other personal data (D-059, owner 2026-11-09):* decided by a manual review with a defined result: the editor names the personal data (specific values; never the business's name or website, its place or a specialty) and/or chooses "town only" for a home address (the stored point is deleted and the listing marked); named values are blocked for that listing only, in every field and ingestion path, and scrubbed from its stored text; approval always changes or blocks something. No universal detection of personal data. Backups keep earlier copies until the provider's restore window passes.
  8. **Approved removals stay removed (D-068, owner 2026-11-13):** a listing whose whole-listing removal or privacy request was approved is not restored by the ordinary restore, nor merged into, nor re-created by a nomination, an import, a rename or a correction without an admin's documented review (D-069); republication needs a new, documented review by an admin establishing that it is permissible, and details erased on request never return. Ordinary editorial suppression and business closure (FR-019) stay separate kinds. While a request about the whole listing, or one that hid it, is open, a manual restore waits for its decision. Tests: competing decisions, history, imports, cache and attempted restores by editors.
- **FR-053 MUST: Administrator and editor account security.**
  1. Role assignments live in a table that the application's database roles (`anon`, `authenticated`, and the request-handling server role) cannot insert, update or delete. A DB-privilege test asserts these grants.
  2. Roles change only through a documented CLI using a separate privileged connection. A test asserts user metadata never confers a role.
  3. Every editor/admin page, server action and admin RPC requires an MFA-verified session (TOTP; assurance level checked server-side). Test: an editor without a second factor gets 403; with it, the action is allowed.
  4. TOTP enrolment and challenge flows exist. Lost-factor recovery is a documented admin procedure, never an email-only reset.
  5. Admin sessions expire after ≤ 12 hours.
  6. Sign-ins, factor changes and role changes create audit events.
  7. Tests use a fixture TOTP secret (no external service).
- **FR-054 MUST: Authoritative place gazetteer.**
  1. A `places` record holds: country, region, province, municipality, official names in the place's official languages (D-084, ADR-0012), English exonym, aliases, postal codes, a public **reference point** (the documented town-centre point, falling back to the centroid only when the source has none; also used as the marker position for city-level listings), **land area (km², > 0)** for D-028, and canonical slug. It is seeded from a source whose licence, version and attribution are stored in `sources`. Country rules (postal format and association, calling code, distance unit, address format, publication authorization) live in `countries` (D-084, ADR-0012).
  2. Search parsing resolves names, aliases and postal codes. Table test: `Gent`/`Gand`/`Ghent`/`9000` → `ghent`; `Bruxelles`/`Brussel`/`Brussels`/`1000` → `brussels`; ambiguous input → suggestions, no auto-match. (D-084, ADR-0012): the table test runs with Belgium as the search's country; a bare postal code shared across countries returns suggestions labelled with their country; population may order suggestions but never resolves an ambiguous name.
  3. Shop writes and imports must reference a place. They are rejected for:
     - a postal code that doesn't match the place, by the country's rule (D-084, ADR-0012): a clearly invalid format is refused; where the source is incomplete or an association is ambiguous (for example US ZIP codes, Canadian FSAs), the write is accepted with a warning for the editor's review; Benelux keeps its current checks;
     - a point outside its country's polygon (country-polygon check (D-084, ADR-0012): a point within the tolerance but outside the polygon is flagged for review, never accepted silently);
     - swapped latitude/longitude (with a clear message).
  4. `content:sync` fails when a taxonomy alias collides with a place alias (AM-16).
  5. A documented, versioned update procedure exists. Local fixtures use a small, labelled, public-domain city set.

## 5. Page map / route inventory

| Route | Access | Purpose | Indexable |
|---|---|---|---|
| `/` | Public | Brand-forward entrance with discovery and editorial proposition | Yes |
| `/explore` | Public | Map/list discovery, filters, URL state | Canonical base; curated filters only |
| `/shops/[slug]` | Public for published | Capabilities, provenance, contact, sharing | Yes |
| `/places/[country]/[city]` | Public | City profile and verified directory | Only with useful substantive content |
| `/capabilities/[slug]` | Public | Category explanation and eligible shops | Only with enough results |
| `/add-shop` | Public | Nomination form | Yes |
| `/report/[shopId]` | Public | Correction / problem / removal-privacy request (FR-021, FR-052) | No |
| `/about` | Public | Mission, transparency, maker | Yes |
| `/contact` | Public | Contact address (`CONTACT_EMAIL`) for general enquiries, with a clear link to `/removal` (D-053) | Yes |
| `/removal` | Public | The privacy and removal request entry point (FR-052, D-053, ticket 47) | Yes |
| `/stories` | Public (LATER) | Editorial stories; hidden until content exists | Yes, when it exists |
| `/methodology` | Public | Data and ranking policy | Yes |
| `/press` | Public | Shareable marketing kit | Yes |
| `/privacy`, `/terms` | Public | Legal information, subject to counsel | Yes |
| `/login`, `/auth/callback` | Public/session | Magic link flow | No |
| `/dashboard` | Claimed owner | Manage shops/claim/share | No |
| `/dashboard/claims/[id]` | Signed-in owner | Claim status | No |
| `/admin` + subroutes | Admin/editor with MFA (FR-053) | Moderation, import, taxonomy, reporting, privacy queue | No |
| `/api/*` | Scoped | Search, geocoding proxy, actions, uploads, exports | No |

## 6. Key interaction specifics

### Discovery desktop
- Brand-led slim header, clear value statement and one search control.
- Left result region roughly 35–42% width, map on right; the real map is useful, not decorative.
- Sticky filter affordance; selected filters displayed as removable pills with clear-all.
- Cards show name, city, two or three validated specialties, capability confidence, optional imagery, destination action.
- Selected card highlights marker; selection is keyboard-driven and announced; map attribution remains visible.
- Map labels may be customized but never replace required provider credits.

### Discovery mobile
- Search + filter bar always easy to reach; map/list toggle; mobile cards / bottom sheet avoid tiny click targets.
- Prevent map gestures from trapping page scroll; accessible results-first experience (results come first in focus order; the visual default is map-first per D-026).
- Filter drawer/sheet clearly reports applied filter count and offers Apply/Reset.

### Owner verification
1. Public sees `Own this shop? Claim it`.
2. Auth by magic link, with email delivery verified in staging.
3. Owner submits evidence; no automatic public overwrite.
4. Editor sees prior ownership and potential duplicates; approves/rejects with recorded rationale.
5. Owner can improve profile; workflow clearly identifies which changes require review.
6. All parties get restrained transactional notifications. Marketing opt-in separate and unchecked by default.

### Source / evidence semantics (canonical labels, v1.1)

| Internal value | Public label | Tooltip (what was checked) |
|---|---|---|
| `evidence_level=editor_verified` | **Editor checked · {date}** | An editor reviewed documented evidence for this capability on {date}. Not a quality guarantee. |
| `evidence_level=owner_declared` | **Owner reported · {date}** | The shop's representative reported this. Not independently checked. |
| `evidence_level=imported` | **Imported from {source} · {date}** | Recorded by a data source. Not checked by us. |
| `provision=in_house` / `outsourced` / `unknown` | **In-house** / **Outsourced** / **Not confirmed** | Where production happens, as reported. Outsourced means the company arranges the service but does not assert in-house production. |
| `claim_status=approved` | **Owner claimed · since {date}** | An editor approved this account's association with the business. Not a seal of quality or capability. |
| (count) | **Capabilities reviewed: {n} of {m} · {date}** | How many listed capabilities an editor has checked; {date} is the latest editor check. |

Never show a generic `verified` icon without one of these strings. This table is canonical; `docs/brand/COPY.md` §6 mirrors it.

## 7. Editorial voice and branding contract

See `docs/02-BRAND-SYSTEM.md` for binding requirements. Product work must not start with stock template styling. Design decisions and token files follow brand review.

- Tone: candid, knowledgeable, compact, design-literate and welcoming; print makers are protagonists; PREPTA is credited, not worshipped.
- Example hero: `Great print starts with the right people.` Supporting: `Explore local print shops and specialists by place, process and craft.` Alternate functional H1 for SEO: `Find print shops by location and specialty.`
- **v1.1:** the landing must pass a 3-second comprehension test (ADR-0003). **Approved H1 (D-027, 2026-10-30):** "Find the right print shop, not just the nearest one.", with the editorial line as secondary (`docs/brand/COPY.md` §3).
- Avoid: `#1 printer marketplace`, `every print shop`, `verified quality`, `instant quotes`, `powered by AI`, claims that shops are PREPTA customers, and any invented numbers.
- Make the brand feel like **a well-designed printed field guide crossed with an atlas**: typography, editorial grids, paper/ink contrast, precise cartographic UI, sparing halftone/registration motifs.
- PREPTA maker relationship is disclosed at minimum on homepage, About, methodology, footer, owner-resource panel and press/launch copy.

## 8. Evidence of completion — test scenarios

At minimum, demonstrate these end-to-end tests with **labeled synthetic development fixtures only**:

1. Visitor searches for `Ghent`, selects `offset`, visits relevant shop, and opens safe official website.
2. Visitor toggles map/list on phone, filters `in-house only`, refreshes page and gets identical query state.
3. Visitor submits candidate shop twice; server recognizes likely duplicate; none becomes public before editor approval.
4. Existing listing gets a malicious correction; public content unchanged; reviewer has an audit trail.
5. Unauthorized user tries editing another business via direct API call and is rejected.
6. Shop owner requests claim, editor approves it, owner updates a capability; public evidence labels remain truthful.
7. Admin suppresses a listing; API, sitemap, page and OG rendering no longer reveal it.
8. Shop profile link generates an OG image and 1080×1350 social export with accurate shop data and maker credit.
9. With map tiles unavailable, user can still find and open a matching shop in list view.
10. Desktop and mobile main flows meet accessibility test plan, and filters function from keyboard.
11. Uploaded media is checked for type, size and publication rights; rejected images never enter public CDN.
12. Analytics without consent do not set optional tracking cookies; PREPTA resource never forces opt-in.
13. Local install from `README.md` reproduces DB+migrations+fixture seed, tests and build; docs and app stay consistent.
14. Retention purge with an injected clock removes exactly the expired claim evidence, fingerprints and drafts; audit rows survive pseudonymised (FR-051).
15. A visitor files a removal/privacy request without an account. An editor applies temporary suppression and the listing returns the same 404 as a never-existing slug. The requester receives a decision without internal notes (FR-052, FR-019).
16. An editor without an MFA-verified session is refused moderation actions. With TOTP verified, they are allowed. No API path can grant a role (FR-053).
17. A visitor types `Gand` or `9000` and gets Ghent results. An import row with swapped coordinates is rejected with a clear message (FR-054).

### Test seams (agree before implementation, then preserve)
- **Discovery service:** input query + filter + bounded viewport → paginated, deterministic public shop summaries. Integration test using actual test DB.
- **Claim/review service:** authenticated actor + request + evidence → state transition + audit event; test against policy, not mocked implementation internals.
- **Listing publishing service:** write/suppress → public visibility + cache invalidation + sitemap eligibility.
- **Media export service:** approved template + public listing → valid image dimensions and no hidden metadata.
- **Public browser journey:** Playwright on desktop/mobile, with reduced motion and map unavailable case.
- Use focused unit tests for pure search parsing and taxonomy semantics; do not write tautological implementation-shaped tests.

## 9. Explicit non-goals for MVP (`LATER`)
- Sending quotes, scheduling jobs, order intake, payments, customer reviews, star ratings, shipping estimates, live machine capacity, ERP/PREPTA API integration, print file uploads inside PSA.
- Crowdsourced unmoderated media or direct reviews.
- Autopublishing mass-scraped business directories or scraping Google Maps/business listings.
- Automatically imported OSM geometries into production without licensing/provenance checks.
- Native mobile apps, multi-language editorial rollout beyond launch language, globally complete coverage.
- Sponsored ranking or referral kickbacks; out of scope by policy, not just by timing.

## 10. Readiness gates and definition of done

### Gate A: spec/brand, before feature implementation
- Product spec, design system, page flows, data schema and legal/data source assumptions are documented in Markdown.
- Present **two clearly differentiated brand directions** with real interface compositions (hero, map/list, profile and social asset)—not just color swatches. Select one and record in ADR. Until human selects, code can use provisional documented direction but no public-brand claims.
- Confirm public-facing PREPTA URL, logo/ownership permission and starter geography; if unavailable, place env configurable placeholder and track blocker, do not guess.
- **State 2026-10-29:** Direction A + Mark 1 approved with conditions (ADR-0003). Validation designs (desktop/mobile landing with interactive map, shop page, Instagram 4:5 and 9:16, OG card, claim flow) still need owner approval before tickets. PREPTA URL/assets and the starter city cluster are still blockers (D-008, D-009).
- **State 2026-10-30:** validation designs approved (D-025); frontend stack locked (D-032); tickets generated in `.scratch/atlas-v1/`. PREPTA URL/assets, the starter dataset and the pilot city cluster remain blockers for production only (D-004, D-008, D-009).

### Gate B: implementation complete
- Every `MUST` FR has a linked Markdown ticket, test/evidence, and documented state `done` or `blocked` with reason (never silently omitted).
- Real authentication/authorization, moderation, map and list, SEO, export, admin data import, verified claim workflow and mobile polish work end-to-end in local dev.
- Production builds/lints/typechecks/tests pass; integration tests use DB and UI tests validate key journeys.

### Gate C: deploy/public release, separate manual approval
- Correct domain/logo/brand approved, actual licensed business dataset ready, region coverage accurately communicated.
- Privacy/terms and data licensing reviewed by appropriate people; service keys available; access controls and backups validated.
- Real SMTP, object storage, tile provider, monitoring, consent strategy, rate limits and admin access configured.
- One human has checked 20+ representative real profiles; no dev fixtures are publicly exposed.
- No automated public launch, social posting, importing external data or purchasing services without explicit authorization.

## 11. Open questions — safe defaults, not coding blockers
- **Final brand name/domain:** working name only; keep configurable.
- **PREPTA brand assets and current URL:** owner will supply; refer to env `NEXT_PUBLIC_PREPTA_URL` (optional) and `public/brand/prepta.*` added only with permission. No fabricated logos.
- **Launch shop dataset:** real-source selection pending; implement robust importer and create labeled synthetic examples for tests. Never call test fixtures real.
- **Production map provider:** configurable env-driven hosted provider; use local fallback style only in development, honor commercial terms.
- **Email/SMS:** email only, delivered via provider-agnostic adapter; when keys absent, local development inbox works; no claim confirmation outside local test.
- **Data controller and contact details:** legal owner and contact must be confirmed before public go-live; do not invent a legal company name/address.

## 12. Implementation traceability rules
- Each ticket must reference FR IDs and include a visible end-user behavior, `Blocked by`, acceptance test, and demo URL/steps. The FR → slice → seam → scenario matrix is in `docs/review/CONSISTENCY-AUDIT.md` §4.
- Use vertical slices (UI, service, persistence and tests together), not isolated 'implement all database' tickets unless essential foundation.
- No `FR-xxx` is `done` solely because a component renders; use integration/e2e evidence.
- Append changes to `docs/STATUS.md` and ADRs; update this canonical spec only through recorded decisions.
- Any scope/architecture/branding deviation requires an ADR stating original decision, reason, alternatives, migration risk and acceptance impact.

---

**Specification complete:** Build a real, trustable and distinctive platform—not a static design exercise, a mock product, or a vehicle for concealed promotion.
