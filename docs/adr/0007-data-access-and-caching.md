# ADR-0007: Data access, caching and HTTP status for public pages

**Status:** Accepted by Claude for ticket 01 (2026-10-30), within the locked stack (D-032). **Amended 2026-10-31** after the owner-requested security review (section "Amendment" below, D-034); the original text stands except where the amendment says otherwise. **Accepted by the owner 2026-10-31** (D-034), with conditions that bind every later migration and API feature (verbatim): "Public projections expose only permitted columns and published records." "Private coordinates, draft records, evidence documents and moderation details remain inaccessible." "Default grants and execution privileges remain restricted." "Any new public view receives negative-access tests." "Proxy status checks must never serve as the only authorization boundary." "Do not reopen this architecture without a demonstrated problem." Any further change needs a new ADR or a dated amendment. Recorded in DECISIONS (D-006 and D-034 rows).
**Ported 2026-10-31** to Neon and node-postgres by ADR-0008 (D-044): its rules stand; the supabase-js clients, anon and service keys, `supabase/` paths and `pnpm db:advisors` named below are historical. ADR-0008's mapping table names each replacement (login roles `atlas_public` and `atlas_app`, `db/tests/public_access.test.sql`).
**Context tickets:** `.scratch/atlas-v1/issues/01-walking-skeleton.md`; docs/03 "Decision points" (data access, Next.js caching model).

## Context
- docs/03 asks for "a single consistent typed approach in an ADR" for database access, with RLS as defence in depth and the service-role key never in browser bundles.
- ADR-0006 kept the template's `cacheComponents` and `partialPrefetching` and left the decision to this ADR.
- FR-019 needs real HTTP statuses: 404 for unknown, unpublished and suppressed listings (identical), later 308 and 410. FR-045 wants useful server HTML and caching without a database scan on every request. FR-048 wants changes to invalidate cached public data.

## Decision
1. **Typed `supabase-js`, server-side only.** Public reads use a server-only client with the public anon key, so every query has exactly an anonymous visitor's rights: the published projections and public reference data, nothing else (§2). Types are generated from the local schema (`pnpm db:types`, committed). Complex public reads (search, ranking, geospatial) become further projections or SQL functions in migrations; owner and editor workflows use the caller's session with RLS on the base tables. The service-role key is reserved for server-only system jobs (import, purge) and is never used for public pages. No ORM.
2. **Published projections, not base tables.** Visitors (anon and authenticated keys) cannot select from the listing tables at all (TEST-SEAMS S4). They read `public_shops` and `public_shop_capabilities`: views with an allowlist of columns and the published filter, run with their owner's rights with `security_barrier`. A stored point is not in them, so city-level privacy holds even for direct REST calls with the public key (D-028). The listing tables keep RLS with no public policy; places, the active taxonomy and source attribution stay public reference data. Enums for the closed value sets keep the generated types exact. The Supabase advisor flags such owner-rights views (lint 0010, "security definer view"); here that is intentional, because the views are the allowlist and the published filter.
3. **Keep `cacheComponents` and `partialPrefetching`.** They are the framework defaults and become mandatory in the next major version. Public data reads use `"use cache"` with `cacheLife` and `cacheTag` (per listing, per slug and per collection). The publishing service invalidates those tags on publish, suppress, restore and edits (ticket 25, FR-048). *(Changed by D-078, 2026-11-19: profiles, lists and the API read live; what stays in `"use cache"` is places and the taxonomy's facets, see the amendment of that date.)*
4. **HTTP status comes from Proxy.** With Cache Components a dynamic page builds as a partial prerender: its static shell streams before the page runs, so `notFound()` in the page can no longer turn the response into a 404 (verified in ticket 01: an unknown slug returned 200). `proxy.ts` therefore decides the status of `/shops/:slug` with one indexed lookup before rendering. Anything that is not a published listing is rewritten to a path with no route, so Next.js answers with its 404 page and status, identical for every non-public slug. Ticket 31 adds 308 (slug history) and 410 (archived) in the same place. The page still calls `notFound()` as defence in depth and exports `instant = false`, because it resolves the listing before rendering instead of serving a shared App Shell. If the lookup fails, Proxy fails closed with a 503 and logs the error, so a cached profile whose status was not checked is never served (FR-048). No request header can skip the check: Next.js hides its prefetch headers from Proxy, and trusting one would let a crafted request bypass the status (review finding, regression-tested).

## Consequences
- Every public page that has a status depending on data (profiles now; places and capabilities in tickets 39–40) adds its check to Proxy.
- Proxy does one indexed query per profile request, client prefetches included. At pilot scale that is acceptable; the performance audit measures it, and a cache can be added if needed.
- Errors and missing pages use the branded `app/error.tsx` and `app/not-found.tsx`.
- Integration tests run against the local Supabase stack (`pnpm db:start`, `pnpm db:reset`, `pnpm db:env`); HTTP-level checks (TEST-SEAMS S6) run in Playwright against the production server it builds.

## Alternatives considered
- **Direct Postgres client (postgres.js) or an ORM:** bypasses RLS unless roles are switched per query, and adds a second access path. Rejected.
- **Turning off `partialPrefetching` or Cache Components:** both will become mandatory, and the static shell would still stream first. Rejected.
- **`generateStaticParams` with `dynamicParams = false`:** real 404s, but a newly published shop would need a redeploy, against FR-048. Rejected.
- **Wrapping the profile in `<Suspense>`:** faster first byte, but the status would always be 200. Rejected for status-bearing routes.

## Requirements affected
No FR text changes. Constrains FR-014, FR-019, FR-045, FR-046, FR-048 and FR-049 for every public read, and TEST-SEAMS S4 and S6.

## Revisit
Revisit on a Next.js major (when Cache Components and Partial Prefetching become mandatory), when Proxy latency shows up in the performance audit, or when a public read needs a column outside the projections' allowlist (that needs a migration and a review).

## Amendment (2026-10-31): security review
The owner asked for a focused security review before ADR-0007 becomes the pattern for later database-backed features. Findings, probes and tests: `docs/review/ADR-0007-SECURITY-REVIEW.md` (D-034). §1–§4 stand, with these changes:
- **§2: the projection owner.**
  - The projections still run with their owner's rights, but the owner is now `projection_reader`, not `postgres` (which bypasses RLS). `projection_reader` cannot log in and has no `BYPASSRLS`.
  - Its column grants and its own RLS policies are the most any projection can publish: published rows only, and never the stored point or the timestamps. A view that forgot the published filter, or selected `location`, would still show no more (pgTAP).
  - The public roles (`anon`, `authenticated`) keep no privilege on the listing tables, so TEST-SEAMS S4 is unchanged.
- **Why not security-invoker views.**
  - An invoker view needs the caller to hold `SELECT` on the underlying columns. In `public` that makes the listing tables directly readable over REST, against TEST-SEAMS S4.
  - Column grants to `authenticated` would also apply to every row any policy shows that role, which collides with the owner workflows of ticket 10.
  - Invoker views over tables in a schema the API does not expose would meet the contract, but they move every table and change how owner and editor workflows reach their data. That is an architecture change outside this review; reconsider it with ticket 10 if needed.
- **§2: deny by default.**
  - The public roles hold only `SELECT` on reference data and on the two projections.
  - Tables, views, sequences and functions that later migrations create as `postgres` in `public` grant them nothing, and new functions are not executable by `PUBLIC`.
  - Each migration grants what its policies need and updates the allowlist in `supabase/tests/public_access.test.sql`.
- **§4: fail fast.**
  - The public client has a 2-second timeout and no retries, so a refused or hanging database gives Proxy's 503 within 2 seconds, and the 503 carries `Cache-Control: no-store`.
  - The matcher covers every path under a listing (`/shops/:slug/:path*`).
- **§4: what Proxy protects.**
  - Proxy sets the status; §2 decides what can be read. A path that skipped Proxy would still read only published rows from the database.
  - A page served from warm `"use cache"` data runs no query, though. Until tag invalidation exists (ticket 25), and whenever it lags, the live check in Proxy is what stops a just-unpublished listing from being served. So every route that renders listing data stays under the matcher, and the check is never cached.
- **Supabase advisor.** Lint 0010 ("security definer view") on both projections is an evaluated exception. `pnpm db:advisors` prints every finding and fails on any other WARN or ERROR.
- **Rule for ticket 10 and later.** Column grants to `authenticated` apply to every row that a policy shows that role. So base-table policies for `authenticated` may show only rows the user may see in full (their own or assigned listings), never published rows in general. Public data stays in the projections.
- **SQL functions for public reads (§1).**
  - A function that the public roles may call runs with the caller's rights (`security invoker`, the default), and reads the projections.
  - If a function must read the listing tables, for example for distance from the stored point (ticket 14), it is `security definer`, owned by `projection_reader`, with `set search_path = ''`. It is never owned by `postgres` or any other role that bypasses RLS.
  - `projection_reader` then needs the extra column grant, and the function needs a security review.
  - pgTAP pins both rules: the list of functions the public roles may execute (empty today), and no `security definer` function owned by a role that bypasses RLS.
  - *Exception, 2026-11-30 (geo-expansion ticket 03, migration 0051): geography helpers.* `atlas_public` has no PostGIS (no usage on `extensions`), so a public read that needs a PostGIS function on public reference geography runs as `security definer` under an owner of its own that reads only that data: `country_at(lng, lat)` as `geo_reader` (NOLOGIN, no BYPASSRLS, reads `coverage_areas (country, boundary)` only). It reads no listing table and returns a country code or null. Review: `docs/review/ADR-0007-SECURITY-REVIEW.md`, addendum of 2026-11-30.
- **New columns in a projection.** A projection that needs a column `projection_reader` cannot read, for example a public map point (D-028), needs a migration that grants it and a security review.
- **Consequences, added:**
  - `pnpm test:db` (pgTAP) and `pnpm db:advisors` run next to `pnpm test:integration` (CI from ticket 02).
  - The status lookup takes about 2.4 ms per request on the local stack (the unique slug index plus the places primary key).
  - Correction: city and capability pages, which add their own checks, are tickets 40 and 41. The original Consequences say 39–40, but ticket 39 is claim decisions.

## Amendment: 2026-10-31: the ranking owner (ticket 08)
**Status:** Recorded by Claude, 2026-10-31, under the rule above ("New columns in a projection … needs a migration and a security review"); the owner may change it.

- The ranking function must read the stored point of **exact** listings (ADR-0005 §1). Granting that column to `projection_reader` would let any public projection publish stored points, which `supabase/tests/public_access.test.sql` test 12 forbids (D-028).
- So the ranking objects have their own owner, `ranking_reader`: NOLOGIN, no BYPASSRLS, published shops only. It reads `id, name, place_id, location_precision, location, listing_status` of `shops`, and `places`. It owns `shop_ranking_source`, which exposes the point only for exact listings and which no public role can read, and the `security definer` function `search_shops`, which returns ids and ranking distances only.
- The function allowlist for the public roles is now `search_shops` (pgTAP; since ticket 89 also `search_scope_counts`, both owned by `ranking_reader`). The rule above ("owned by `projection_reader`") reads "owned by a least-privilege owner without BYPASSRLS: `projection_reader` for projections, `ranking_reader` for ranking". *(2026-11-30, geo-expansion ticket 03:)* and `geo_reader` for geography helpers on public reference geography (`country_at`, reads `coverage_areas (country, boundary)` only; the exception under "SQL functions for public reads").

## Amendment: 2026-10-31: the admin area (ticket 16, D-043)

- **Proxy decides the status of every `/admin` path** before the page streams, as for profiles (§4): 404 for anyone without an editor or admin role (signed in or not, the same answer and headers as a missing page), 403 for an editor or admin without a registered, entered second factor, a redirect to `/login` after signing out a session older than 12 hours. No request header changes the decision.
- **403 body.** Next.js ignores a status on a rewrite, so Proxy fetches `/admin/forbidden` itself and returns its HTML with 403. The URL is built from `NEXT_PUBLIC_SITE_URL`, never from the request's Host, so a forged Host cannot make the server fetch another address; on any failure Proxy answers a plain-text 403. A preview deployment therefore needs `NEXT_PUBLIC_SITE_URL` set to its own origin. During an Auth or database outage the check fails closed as 404 (not 503 as for profiles): staff learn of the outage from the rest of the site. *(Changed by D-046, 2026-10-31: a request with a session now gets 503 during an outage; one without keeps the 404.)* `/admin/forbidden` itself renders only for staff without a factor (404 for others).
- **New tables** `staff_enrolment_codes` (no public role reads or writes it) and `staff_factors` (a signed-in user reads their own rows; no public role writes it), with `register_staff_factor` executable only by `service_role` (security invoker). `supabase_auth_admin` may insert `mfa.removed` audit events only (column grant plus an RLS insert policy), because Supabase Auth's factor removals cascade into `staff_factors`. pgTAP `staff_factors.test.sql`, `public_access.test.sql` (column allowlist) and `tests/integration/staff-mfa.test.ts`. Security review: `docs/review/ADR-0007-SECURITY-REVIEW.md` (ticket 16 addendum).

## Amendment: 2026-11-07: publishing and cache invalidation (ticket 25)

- **Writes.** Publishing, suppressing, restoring and precision changes run through `security definer` functions owned by `listing_publisher` (migration 0009, docs/ROLES.md), called from one Server Action that checks the staff decision first. `atlas_app` gains execute on those functions only, no table privilege.
- **Invalidation.** A done change calls `updateTag` for the listing's tag (`shop:<id>`) and the collection tag (`shops:list`), which also covers every cached slug lookup, so a newly published listing's earlier "not found" expires too. The next request waits for fresh data.
- **What stays uncached, on purpose.** The Explore search, the map's markers and `/api/shops` read the database on every request (`no-store` for the API). They have no Proxy check in front of them, and `"use cache"` lives in each server instance, so an invalidation on one instance would not reach a cached list on another; a suppressed listing must never stay in a list (FR-048). The profile stays cached because Proxy checks its status live on every request (§4). Revisit with a shared cache handler, with the search's keys bounded first. *(Changed by D-078, 2026-11-19: the profile reads live too.)*


## Amendment: 2026-11-19: profiles read live (ticket 102, D-078)

The owner's acceptance condition "Do not reopen this architecture without a demonstrated problem" is met: ticket 102 is
the demonstrated problem. The 2026-11-07 amendment's last point is replaced.

- **Problem, shown.** The profile's `"use cache"` entry could outlive a change. Next.js 16.4.5's default `"use cache"`
  handler (`server/lib/cache-handlers/default.js`) stamps entries and its own tag expirations with
  `performance.timeOrigin + performance.now()`, but the same Server Action's file-system cache
  (`incremental-cache/file-system-cache.js`, `revalidateTag`) then writes the same tags' expirations into the same
  shared map (`tags-manifest.external.js`) with `Date.now()`. When a long-running process's wall clock falls behind its
  monotonic clock by d, an entry written less than d before a change is not expired by it (it stays until its own
  `revalidate` time, an hour for `cacheLife("hours")`); when it runs ahead, every change takes effect d late.
  Reproduced deterministically by shifting `Date.now` (with −20 s, 6 of 14 publishing tests failed, among them an
  erased email address still on the profile; with −1.5 s, exactly the three failures of the full run of 2026-11-18).
  Whether that run's trigger was a clock correction is not shown; evidence in `docs/review/evidence/102-freshness/`.
- **And the reason the profile stayed cached does not hold for every change.** Proxy's live status check covers a
  suppressed, closed or renamed listing, but not a change to a published one: an erased contact detail, a correction,
  an owner's confirmation, an editor's check. `"use cache"` lives in each server process, so on a host that runs
  several, those reached only the process that made them.
- **Decision.** `getPublishedShop` (`lib/shops/profile.ts`) reads the published projections on every request; within
  one request, the page and its metadata share one read (React's `cache`). The link preview and the share images are
  requests of their own and read live too. Data a change expires at runtime is never kept in `"use cache"`
  (`tests/unit/runtime-cache.test.ts`). What stays there is places and the taxonomy's facets: they change with a
  deployment, a gazetteer run or a taxonomy sync, which reaches the site within its cache life by design (an hour for
  the facets, a day for places; D-062). *(Changed 2026-11-30, geo ticket 02: places resolve in PostgreSQL per request
  (`lookup_places`, by index, as the reader); only `placePoint` stays cached. Explore's page and metadata share one
  lookup per request through React's `cache`, as the profile does.)*
- **Tags.** Changes still expire `shop:<id>`, `shops:list` and `sitemap`: no server cache reads them now, but a tag
  expired in a Server Action also clears the visitor's router cache, and a CDN purge at deployment (64) can use them.
- **Cost.** A profile request reads four small queries (the shop, its capabilities, its marker, its place's area)
  besides Proxy's status check and the media read that were already live: +1.1 ms at the median locally (evidence).
- **Tested.** The publishing project runs on its own server process (:3101) whose wall clock runs 20 s behind its
  monotonic clock (`tests/e2e/clock-skew.cjs`), and reads the main e2e server (:3100) as a second process (the two
  share the build's disk caches; their memory is their own). `tests/e2e/profile-freshness-publishing.spec.ts` holds
  every profile to the database's committed state.
- **Revisit** with a shared cache handler that keeps one clock for its entries and its tags and coordinates tags across
  instances (Next.js `cacheHandlers`), if profile traffic ever needs it. The clock mix is worth reporting upstream (text
  in the evidence; not filed by Claude).
