# PRINT SHOP ATLAS — Product Requirements & Acceptance Specification

**Document ID:** PSA-SPEC-001  
**Version:** 1.0 | 2026-10-29  
**Status:** Proposed baseline; branding and launch approval required before production release  
**Owner:** PREPTA  
**Implementation:** Claude Code + Matt Pocock engineering skills, local Markdown issue tracker  
**Canonical references:** `CLAUDE.md`, `docs/02-BRAND-SYSTEM.md`, `docs/03-ARCHITECTURE.md`, `docs/04-GROWTH.md`, `docs/05-TRUST-AND-PRIVACY.md`, `docs/06-QUALITY-AND-OPERATIONS.md`, `GLOSSARY.md`.

> **Single-sentence product definition:** A free, exceptionally designed, searchable atlas of real print shops and their declared or verified production capabilities—created by PREPTA, with rankings and editorial decisions kept separate from PREPTA marketing.

> **Critical rule:** Do not build a glorified PREPTA landing page. Visitors must derive value even if they never engage with PREPTA. Do not conceal PREPTA's involvement, fabricate shop data, make unsupported verification claims, or use paid affiliation to change organic search results.

## 0. Decisions and precedence

1. **Working product name:** Print Shop Atlas (PSA). The final public name, domain, and visual identity require review; code should use configurable `siteName`, `siteUrl` and brand tokens rather than hard-coding a domain or final mark. Before first public deployment, confirm trademark/domain clearance.
2. **Relationship:** PSA is **a free print-industry resource built by PREPTA**. It is *not* described as independent of PREPTA in corporate ownership. Its **listing and ranking policy** is editorially neutral. Footer, About page, privacy policy and appropriate owner-area placements identify PREPTA plainly.
3. **First geography:** Belgium-focused pilot, designed to extend into Netherlands and Luxembourg without changing schema. Do not claim Benelux-wide coverage before it exists. Seed none of the production DB with fake businesses.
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
| Trade printer / production manager | Find capable partner | Outsourced services represented as in-house | Capability inspection, trade-only filter where declared |
| Community contributor | Improve map quality | No correction path | Submit new shop or correction |
| PSA editor | Maintain integrity and dataset | Spam, dupe claims, provenance gaps | Review queue, audit decisions |
| PREPTA marketer | Earn relevant trust | Perception of stealth marketing | Publish genuine useful stories, transparent sponsor credit |

**Anti-personas:** Spammers, SEO link farms, reputation-gamers; the public app must not give them an easy publishing surface.

## 3. Core information model and taxonomy

### Shop / listing fields
- Public identity: `id` immutable UUID, canonical slug, name, aliases, description, visible address with country/region/postal code/city, optional map point with coordinates, business website, phone and contact email **only when permission/provenance allows public display**, business category, logo and media rights info.
- Operational traits: print processes; products and specialties; finishing services; materials/substrates; client type (`consumer`, `business`, `trade`); minimum-order / large-run note **when confirmed**; language(s) spoken as optional self-reported field; `service_area` optional (do not confuse with physical shop address).
- Capability joins: each has `process_id`, `provision` (`in_house`, `outsourced`, `unknown`), `claim_source` (`imported`, `owner_declared`, `editor_verified`), evidence/source record, last-confirmed timestamp. An `editor_verified` claim requires documented evidence, not merely a claimed account.
- Trust: `listing_status` (`draft`, `pending`, `published`, `suppressed`, `archived`), `claim_status`, editor check date, origin and attribution, revision history. Claim-verification and capability-verification are different signals.
- SEO: canonical URL, meta excerpt, OG card, image alt text and index eligibility. No generated descriptions whose certainty exceeds source evidence.
- Data lifecycle: created/updated/published timestamps, source last checked, last self-confirmed, public edit history summary, privacy/suppression status.

### Filter taxonomy (canonical IDs, user-facing translations)
- `digital`, `offset_sheetfed`, `offset_web`, `large_format`, `screen_print`, `letterpress`, `risograph`, `flexography`, `gravure`, `uv_print`, `dtf`, `sublimation`, `3d_print` as candidate processes; public launch activates only those represented and correctly understood, with short explanations.
- Product tags: `business_cards`, `brochures`, `books`, `posters`, `banners`, `signage`, `stickers_labels`, `folding_cartons`, `corrugated_packaging`, `textiles`, `mailing`, `trade_print`.
- Finishing tags: `foil`, `emboss_deboss`, `die_cutting`, `lamination`, `spot_uv`, `binding`, `folding`, `laser_cutting`, `white_ink`.
- Additional facets: city/region, radius near manually entered location, `in_house_only` (exclude unknown), print buyer vs trade, listed languages if known. Do not provide guaranteed capability or delivery-time claims absent evidence.
- Admin-maintained taxonomy with definitions, aliases, sort order, active flag. Distinguish a company's specialty from generic equipment descriptions.

### Data quality hierarchy
`editor_verified_with_evidence` > `owner_declared` > `source_reported` > `unknown` **for evidence labels, never for advertiser benefits**. A source with a date is not inherently true. New listings default to unverified capability status. Never infer a service simply because a page contains the term.

## 4. Public experience: required journeys and functional acceptance criteria

Every requirement is testable. IDs must survive implementation; tickets link to these IDs.

### 4.1 Landing / navigation
- **FR-001 MUST:** The landing page immediately states the promise, geography and maker. Hero includes distinctive typography, clear search input, explore CTA, concise filters and a visible preview of the atlas. No intrusive subscription popups.
- **FR-002 MUST:** One responsive navigation system: Explore, About, Add a shop, optional Stories (only when editorial content exists), owner sign-in; footer: PREPTA attribution, methodology, privacy, terms, corrections and contact.
- **FR-003 MUST:** Show real, computed shop counts only when records exist; otherwise use honest copy e.g. `Building the atlas, one shop at a time`. Never render hard-coded stats as live counts.
- **FR-004 MUST:** All primary routes support keyboard access, visible focus, color contrast, reduced-motion preferences and accessible form status communication.

### 4.2 Discover map + list
- **FR-005 MUST:** `/explore` has split map/list desktop layout; single prominent tab or toggle for compact mobile. Viewport changes update results without inaccessible map trapping.
- **FR-006 MUST:** Search by shop name, alias, city or postal code, with debounced requests; allow zero-result state with clear/reset filter and nominate-shop CTA.
- **FR-007 MUST:** Filters are combinable: multi-select process/product/finishing, region, provision, and optionally trade-only. Document `AND` across dimensions, `OR` within one facet, in UI; count results accurately.
- **FR-008 MUST:** Search state is URL-serializable and deep-linkable; refreshing/back/forward restores filters, selected shop, viewport and list sort; malformed URL params fail gracefully.
- **FR-009 MUST:** Dynamic map markers use clustering for high density, appropriate bounds, safe popovers, attribution and no dead zoom/selection. On marker select, synchronize card/list highlight and mobile sheet.
- **FR-010 MUST:** List mode is fully functional if map tiles are unavailable or user prefers reduced data use; provide meaningful no-JS / slow connection fallback for primary discovery paths where practical.
- **FR-011 MUST:** Default sort is relevant match and then consistent geography/name-based deterministic tie-breakers. No PREPTA or paying customer boosting. Document exact query ranking and use the same backend for map/list.
- **FR-012 MUST:** Geolocation is entirely optional, initiated by clear user gesture and permission; manual city input works without it; do not store precise location in analytics.
- **FR-013 MUST:** Direct contact and website actions open validated external destinations, safely, with accessible labels and no forced lead form.

### 4.3 Shop profiles
- **FR-014 MUST:** Canonical `/shops/[slug]` SSR/SEO profile with shop name, location, map location, capability chips, `in-house / outsourced / not confirmed` labels, trust/source status, last checked, direct website, claim/correction action, share action.
- **FR-015 MUST:** Missing data is stated as missing, never auto-invented. Capabilities cannot be displayed as verified when owner-declared only.
- **FR-016 MUST:** Profile can show allowed logo/photography with credit; absent media gets a tasteful branded illustration, not fabricated shop photography.
- **FR-017 MUST:** Social previews per valid public profile with brand template and shop identity; no private emails/phone numbers; server rendering works without owner session.
- **FR-018 MUST:** Public `copy link` and native Web Share where supported, plus generated shareable social artwork with licensed shop logos only. Export includes accessible download affordance.
- **FR-019 MUST:** Removed or duplicate listings redirect safely or serve 404/410 as policy dictates; no private record leaking through cached pages or sitemaps.

### 4.4 Nominate a shop / corrections
- **FR-020 MUST:** Free, non-authenticated `Add a shop` nomination: name, public URL, city, optional context; clear notice that submission is moderated, and no promise of inclusion. Bot and abuse protections without hostile UX.
- **FR-021 MUST:** Free `Suggest a correction` for existing listings including field and suggested value, evidence URL, optional safe contact channel; no direct public overwrite.
- **FR-022 MUST:** Server-side validation, rate limiting and submissions moderation; duplicate checks via canonical URL, normalized name, proximity and country (heuristic, human decision for ambiguous cases).
- **FR-023 MUST:** Confirmation screen and optional notification consent; never expose moderation/internal notes publicly.

### 4.5 Owner account, claim and editing
- **FR-024 MUST:** Email magic link authentication; signed-out discovery continues normally. Protect routes with server-side session validation and role checks.
- **FR-025 MUST:** Claim request captures business affiliation and supporting evidence; verified email domain can be a positive signal **but never alone an automatic entitlement**. Admin approves/rejects with reason, audit trail and conflict management; prevent hijacking and multiple uncontrolled ownership grants.
- **FR-026 MUST:** Owner dashboard lists owned shops and claim state; can propose edits to contact fields, description, processes, in-house/outsourced tags and imagery subject to appropriate review; harmless updates may be auto-published only after policy signoff.
- **FR-027 MUST:** Owner may download share assets and copy profile URL without having to opt into PREPTA marketing.
- **FR-028 MUST:** Owners can request correction/unclaim/delete; admins can resolve disputed ownership while preserving legal audit records where permitted.
- **FR-029 MUST:** Public profiles visibly label `Owner claimed` separately from `Capabilities reviewed`; no aggregate trust score.

### 4.6 Transparent PREPTA integration
- **FR-030 MUST:** Footer and About: `A free print-industry resource built by PREPTA` (or approved equivalent). Sponsor link points to an externally configurable PREPTA URL, not a guessed domain.
- **FR-031 MUST:** Optional owner-only resource panel links to a PREPTA preflight experience **only after verified working URL and product claims are supplied**. Clearly labeled `Provided by PREPTA`. It is not required for claiming, editing or publishing.
- **FR-032 MUST:** No sponsor-based algorithm rank adjustments, automatic PREPTA newsletter subscription, obscured tracking, lead resale, fake case studies or emails implying editorial neutrality while hiding maker identity.
- **FR-033 MUST:** Any PREPTA referral events are privacy-safe and aggregate by default. Site operations cannot be conditioned on a separate PREPTA account.

### 4.7 Admin / moderation
- **FR-034 MUST:** Role-restricted admin portal provides queues for nominations, corrections, claims, media submissions, suppressed records and stale records.
- **FR-035 MUST:** Reviewers can approve/reject with notes and timestamp, merge duplicates, restore/suppress listings, and publish corrections with revision history; all actions enforced server-side and audited.
- **FR-036 MUST:** Bulk CSV import preview/validate/dedupe/approve workflow with field mapping, source/attribution capture and dry run; rollback by batch ID or compensating action. No scraping service is part of MVP.
- **FR-037 MUST:** Editors can adjust taxonomy, city content and site copy via version-controlled Markdown where practical; business records live in database.
- **FR-038 MUST:** Admin reporting includes active listing totals, unclaimed counts, moderation latency and provenance coverage; no fabricated engagement metrics.

### 4.8 Editorial and growth
- **FR-039 MUST:** Actual city pages `/places/[country]/[city]` and capability landing pages `/capabilities/[slug]` with relevant query-backed shops, explanatory copy where approved, schema markup when appropriate, canonical tags and sitemaps.
- **FR-040 MUST:** Dynamically generated OG card for home, city, category and shop. Reusable graphic templates for Instagram formats: 1080×1350 carousel, 1080×1920 story, and 1200×630 link preview. Only actual counts from DB, never invented numbers.
- **FR-041 MUST:** Editor-facing social asset generation (headline, city or shop, approved image rights, export size). Browser or server exports must yield image bytes, not just static previews, with test coverage.
- **FR-042 MUST:** SEO includes valid metadata, robots rules, XML sitemap, controlled index eligibility, internal linking, localized geography assumptions, no 1,000 empty programmatic pages, honest schema.org `LocalBusiness` only with real fields.
- **FR-043 MUST:** Methodology/About page explains why PSA exists, how inclusion/ranking works, verification limits, PREPTA ownership and how to suggest corrections. No marketing claim of independent ownership.
- **FR-044 MUST:** Linkable `/launch` or `/press` page with social kit, one-sentence description, maker disclosure, images and attribution guidance for creators; editorial content managed in Markdown.

### 4.9 Performance, failure modes and reliability
- **FR-045 MUST:** Core page HTML is useful to crawlers and screen-reader users even if map JS fails. Static caching/ISR used appropriately; no full DB scan on each pan.
- **FR-046 MUST:** Expose search/viewport queries via paginated or capped API with bounding boxes, server bounds, input validation and sensible hard limits. Map overlays must not load all Benelux records into client memory.
- **FR-047 MUST:** Graceful fallback when tiles provider, image CDN, geocoder, SMTP or PREPTA website is unavailable; core list/search still works.
- **FR-048 MUST:** Admin and owner changes emit appropriate invalidations; stale caches do not expose suppressed records.
- **FR-049 MUST:** Public pages and exports do not expose hidden fields or unpublished records, including via API, OG, SSR and search indexing.
- **FR-050 MUST:** Reproducible local setup with documented env vars, demo fixtures, development mode, migrations, CI, seed script and deployment checklist.

## 5. Page map / route inventory

| Route | Access | Purpose | Indexable |
|---|---|---|---|
| `/` | Public | Brand-forward entrance with discovery and editorial proposition | Yes |
| `/explore` | Public | Map/list discovery, filters, URL state | Canonical base; curated filters only |
| `/shops/[slug]` | Public for published | Capabilities, provenance, contact, sharing | Yes |
| `/places/[country]/[city]` | Public | City profile and verified directory | Only with useful substantive content |
| `/capabilities/[slug]` | Public | Category explanation and eligible shops | Only with enough results |
| `/add-shop` | Public | Nomination form | Yes |
| `/report/[shopId]` | Public | Correction request | No |
| `/about` | Public | Mission, transparency, sponsor | Yes |
| `/methodology` | Public | Data and ranking policy | Yes |
| `/press` | Public | Shareable marketing kit | Yes |
| `/privacy`, `/terms` | Public | Legal information, subject to counsel | Yes |
| `/login`, `/auth/callback` | Public/session | Magic link flow | No |
| `/dashboard` | Claimed owner | Manage shops/claim/share | No |
| `/dashboard/claims/[id]` | Signed-in owner | Claim status | No |
| `/admin` + subroutes | Admin/editor | Moderation, import, taxonomy, analytics | No |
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
- Prevent map gestures from trapping page scroll; accessible results-first experience.
- Filter drawer/sheet clearly reports applied filter count and offers Apply/Reset.

### Owner verification
1. Public sees `Own this shop? Claim it`.
2. Auth by magic link, with email delivery verified in staging.
3. Owner submits evidence; no automatic public overwrite.
4. Editor sees prior ownership and potential duplicates; approves/rejects with recorded rationale.
5. Owner can improve profile; workflow clearly identifies which changes require review.
6. All parties get restrained transactional notifications. Marketing opt-in separate and unchecked by default.

### Source / evidence semantics
- `Imported` = recorded by a data source, not verified by us.
- `Owner confirmed` = business representative reported it, not independently verified.
- `Editorially checked` = editor reviewed documented source/evidence on date.
- `Business claimed` = account has ownership association approval, not a seal of capability or quality.
- `Outsourced` = company arranges service but does not assert in-house production.
- Never show a generic `verified` icon without a tooltip specifying *what was verified*.

## 7. Editorial voice and branding contract

See `docs/02-BRAND-SYSTEM.md` for binding requirements. Product work must not start with stock template styling. Design decisions and token files follow brand review.

- Tone: candid, knowledgeable, compact, design-literate and welcoming; print makers are protagonists; PREPTA is credited, not worshipped.
- Example hero: `Great print starts with the right people.` Supporting: `Explore local print shops and specialists by place, process and craft.` Alternate functional H1 for SEO: `Find print shops by location and specialty.`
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
- Each ticket must reference FR IDs and include a visible end-user behavior, `Blocked by`, acceptance test, and demo URL/steps.
- Use vertical slices (UI, service, persistence and tests together), not isolated 'implement all database' tickets unless essential foundation.
- No `FR-xxx` is `done` solely because a component renders; use integration/e2e evidence.
- Append changes to `docs/STATUS.md` and ADRs; update this canonical spec only through recorded decisions.
- Any scope/architecture/branding deviation requires an ADR stating original decision, reason, alternatives, migration risk and acceptance impact.

---

**Specification complete:** Build a real, trustable and distinctive platform—not a static design exercise, a mock product, or a vehicle for concealed promotion.
