# TECHNICAL ARCHITECTURE — Print Shop Atlas

**Status:** Proposed baseline, implementation decisions to be confirmed via ADR during planning. Aim for production integrity and easy local development, not unnecessary microservices.

## Stack
- **Web:** Next.js App Router (current stable at implementation), TypeScript strict, React, Tailwind CSS, accessible primitive library (Radix/shadcn patterns) customized to brand tokens, Lucide icons. Server Components by default; `use client` only for interactive map/filter/editor sections.
- **Mapping:** MapLibre GL JS. Configurable compliant hosted vector tile style URL (`NEXT_PUBLIC_MAP_STYLE_URL`) and attribution. Do not assume community OSM tile servers are production infrastructure. Optional MapTiler/other paid provider credentials configured by deployer. Preserve list-only fallback.
- **DB:** PostgreSQL + PostGIS managed by Supabase, SQL migrations under version control, row-level security policies, indexes for geospatial/search; `supabase-js` + typed DB definitions for app access. No separate ORM required; choose a single consistent typed approach in an ADR. **The service role key never enters browser bundles.**
- **Authentication:** Supabase Auth passwordless magic links. Server-verified session on all protected mutations; policy-driven claim/admin permissions, RLS as defense in depth.
- **Media:** Supabase Storage public approved files and private draft uploads; validations + signed URLs. Server-side generation of OG images via Next.js ImageResponse/Satori where suitable and file exports via a tested server renderer (or browser path if deterministic). Rights metadata in DB.
- **Email:** provider adapter; transactional emails only, dry-run/local inbox fallback. Prevent abuse. No unsanctioned newsletter integration.
- **Analytics:** privacy-preserving aggregate provider only after consent/policy signoff, or internally stored sparse counts without personal identifiers. No third-party marketing scripts by default.
- **Testing:** Vitest for pure logic, Postgres integration tests in isolated test database, Playwright for browser flows, axe accessibility checks where appropriate. Prettier/ESLint/tsc in CI.
- **Deployment:** Vercel web + Supabase Postgres/Auth/Storage, separately configured tile and mail services. Deploy workflow documented but do not auto-deploy to production.

## Architecture boundary map

```text
Browser / crawlable SSR
  ├─ Public discovery pages / filters / cards
  ├─ Shop and city SSR profiles / image exports
  └─ Owner/admin client modules
           │ validated server actions / route handlers
           ▼
Application services (few deep boundaries)
  ├─ DiscoveryService (search, taxonomy, geospatial, ranking)
  ├─ ListingWorkflow (nominate, corrections, publishing, audit)
  ├─ ClaimWorkflow (proof, conflicts, authorization)
  ├─ MediaService (rights, upload, approval, export)
  └─ Editorial/Marketing (content + aggregate events)
           ▼
Typed DB gateway / PostgreSQL PostGIS / Supabase Auth + Storage
```

Only one module owns query semantics. UI filtering, SSR listings and map markers must use consistent search criteria. An admin-only service coordinates moderation; RLS blocks access even if a route handler is mistaken.

## Proposed schema (migrations define source of truth)
- `shops`: id, slug, canonical_name, aliases, address fields + place_id, lat/lng `geography(Point,4326)` or `geometry`, location_precision (`exact`/`city`/`hidden`), coordinates_source, website, description, public_email/phone with permission/source, website_domain, status, source/date, created/updated.
- `shop_locations`: optional multiple branches (MVP may start with one location if schema supports future); avoid duplicate pin geometry and keep clear canonical profile strategy.
- `taxonomies`: id, type (`process`, `product`, `finishing`, `client_type`), slug, label, description, active, sort.
- `shop_capabilities`: shop_id, taxonomy_id, provision (`in_house`, `outsourced`, `unknown`), evidence_level (`imported`, `owner_declared`, `editor_verified`), source_id, confirmed_at, changed_at, unique composite.
- `shop_slugs`: shop_id, slug, is_current (308 redirects after rename/merge, FR-019).
- `places`: gazetteer (country, region, province, municipality, official names, English exonym, aliases, postal codes, reference point, land_area_km2 > 0, slug, source_id), FR-054. The ranking-distance function per ADR-0005.
- `sources`: id, source_type (`osm`, `shop_website`, `self_report`, `manual`, `other`), origin_url/identifier, license, attribution, capture timestamp, import_batch_id, parser notes.
- `shop_sources`: join + field-level evidence optional; keep traceable origin for each imported record.
- `users`: auth-backed profile, name optional, contact consent, terms acceptance.
- `owner_memberships`: user_id, shop_id, role, approved_by, approval date, state.
- `claims`: id, shop_id, user_id, evidence reference, status, reviewer, notes private, created/decided.
- `submissions`: nominations/corrections, type, payload sanitized + validation, abuse fingerprint (short-lived), status, reviewed_by, created/decided.
- `media_assets`: shop_id, storage path, status, uploader, license declaration, attribution, copyright holder, consent evidence, allowed_uses (`profile`, `share_assets`, `press`), moderation state.
- `imports`: batch id, uploader, origin, license, state, stats, errors, rollback pointer.
- `shop_revisions`: before/after scoped change summary, actor, audit timestamp, reason.
- `audit_events`: actor, action, entity type/id, metadata minimal and redacted, timestamp; tamper-evident policies as feasible.
- `editorial_pages`: optional Markdown-driven city introductions (prefer repo Markdown, not bespoke CMS).
- `referral_events`: optional aggregate-only counters; no user profiling.

**PostGIS:** use GIST index on coordinates, bounding box filter (respect antimeridian), radius in meters via geography, max result limit; full-text `tsvector` + GIN or pg_trgm for name/locality searching. Stable cursor pagination. Add migration, rollback and performance EXPLAIN documentation.

## Search semantics / API
- GET `/api/shops?query=&bbox=&lat=&lng=&radiusKm=&process=&product=&finishing=&provision=&pageSize=&cursor=&sort=` or documented typed replacement.
- `OR` inside same taxonomy group; `AND` across different groups; if `in_house_only` active, filter specific selected capabilities to `in_house` only. When no capability selected, explain its meaning in UI and query.
- Return only public fields for `published` shops. Cursor includes deterministic sort keys. Cap `pageSize`, bbox area, query length; reject invalid lat/lng, unsupported facets, SQL wildcards abuse. Never return unbounded map results; clusters via server bbox query or capped tile data.
- Map returns lightweight summaries; profile gets full description/evidence/media. Cache public results with conservative, invalidatable tags; no cache on claim/admin APIs.
- Resolve duplicate shop slugs with permanent redirects after merge only when valid; suppression returns no exposed content.
- Be careful with PostGIS coordinate ordering and SRID 4326; add a regression test for a Belgian city.

## Authorization / security
- App roles: `visitor`, `authenticated`, `owner`, `editor`, `admin`, enforced on server. No `role=admin` solely in client-supplied metadata. Seed admin identity via documented secure manual process, not default password.
- Row-level policies: public SELECT only published, nonprivate; owners can see/edit scoped records only through vetted workflow; claim and media drafts private; editors/admins scoped with audited elevated server actions.
- CSRF/session protections appropriate to framework; zod validation for all inputs; encoded output; rate-limit nomination, auth requests and upload; CAPTCHA/honeypot only after abuse risk review.
- Prevent SSRF when inspecting website URLs; no server-side arbitrary user URL fetching without DNS/IP egress filtering, timeouts, safe redirects.
- Validate media content type by bytes, size, dimensions, animation limits, filenames, malware risks; secure metadata stripping where appropriate; strip EXIF/GPS before publication.
- Store secrets only in environment/server; redact logs and PII; validate redirect allowlist to PREPTA and external shops; `rel="noopener noreferrer"` on external tabs.
- Error and loading states do not reveal admin existence, secret IDs, private evidence or source credentials.

## Compliance and location
- Separate OpenStreetMap-derived fields/sources from independently submitted entries; maintain license provenance and required attribution. Any ODbL implications of a derived database/export must be legally assessed before importing a broad real dataset.
- Never indiscriminately scrape Google Maps or other services whose terms prohibit it. Document lawful import sourcing and user permissions.
- For sole proprietors, treat addresses and contacts as potentially personal data; allow suppress/remove/correct requests; apply privacy-by-design and retention rules.
- Map provider receives user map requests: disclose provider and evaluate third-party privacy impact in privacy documentation. Geolocation requires browser consent.

## File structure target

```text
app/
  (public)/page.tsx, explore/, shops/[slug]/, places/, capabilities/, add-shop/, about/, methodology/, press/
  (auth)/login/, auth/callback/
  (owner)/dashboard/
  (admin)/admin/
  api/shops/, api/og/, api/social-export/, api/submissions/
components/
  brand/, atlas/, shop/, owner/, admin/, shared/
lib/
  db/, auth/, discovery/, claims/, listings/, media/, content/, validation/, metrics/
content/
  cities/*.md, capabilities/*.md, pages/*.md
supabase/migrations/
scripts/
tests/
public/brand/
docs/
  01-PRODUCT-SPEC.md ...
  brand/, review/, adr/, agents/, operations/   (tickets live in .scratch/ per docs/agents/issue-tracker.md; ADR-0002)
CLAUDE.md
GLOSSARY.md
```

Use feature ownership rather than an endlessly layered `utils` folder. Do not invent a second source of truth for tickets; respect Matt Pocock setup's configured local Markdown tracker location (may be `.scratch/`). If desired, add index links from `docs/STATUS.md`, not duplicate issues.

## Config and environment
- Required for real running mode: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, server Supabase key (server-only where required), `NEXT_PUBLIC_MAP_STYLE_URL`, secure mail adapter credentials. Document names precisely in `.env.example` and README.
- Optional until verified: `NEXT_PUBLIC_PREPTA_URL`, `NEXT_PUBLIC_PREPTA_DISPLAY_NAME`, geo-provider key, analytics provider key; never use an invented PREPTA URL in production.
- Also: `CONTACT_EMAIL` (required for production, FR-002), `OWNER_AUTOPUBLISH_FIELDS` (empty until an ADR, FR-026), MFA settings for editor/admin (FR-053).
- `DEMO_MODE=true` only local/test; must fail production build or deployment if fixture data or demo watermark are mistakenly enabled.

## State and failure handling
- SSR renders valid home/city/shop HTML; hydration mounts interactive map. Filter URL state round-trips and syncs with query results.
- Offline tile: show list mode + explanatory alert; unauthenticated discovery still works.
- Failed claim email: show truthful actionable state, do not mark sent before provider ack.
- Submission rate limit: human-readable cooldown; do not leak internal abuse signals.
- Expired media rights: disable public file exposure quickly and invalidate cache.
- Do not accept optimistic UI as server truth for editorial changes.

## Developer quality bars
- Strict types, generated DB types or validated explicit types, explicit error types for workflows, high-level tests at service boundaries, lint, unit/integration/e2e, dependency audit, no flaky network tests in CI.
- Performance budgets: mobile Lighthouse target 90+ performance on controlled test fixture, accessibility 95+, Core Web Vitals LCP <=2.5s / CLS <=0.1 / INP <=200ms under representative test conditions. Treat these as goals to measure, not fabricated accomplishments.
- Initial HTML/JS should remain small; dynamically import map; avoid external image overload. Profile photos optimized with size and alt.
- Document `pnpm` scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:integration`, `test:e2e`, `db:migrate`, `db:seed:demo`, `check`.
- CI must use disposable test DB, never production; include secret scan and dependency audit where feasible.

## Decision points requiring ADR before changing baseline
- Supabase vs self-hosted Postgres;
- Map tile provider and data licensing;
- Schema strategy for multiple branches and capability provenance;
- Search implementation and caching (ranking fixed by FR-011 v1.1; data-access ADR due at implementation start);
- Whether owner-approved edits auto-publish (resolved: no, FR-026 v1.1);
- Consent/analytics vendor (default: none, DP-13);
- Image export renderer and watermark/brand rules (ADR due with the SL9 slice; brand rules in ADR-0003).
