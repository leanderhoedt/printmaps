# ADR-0007 security review (2026-10-31)

**Requested by:** the owner, before ADR-0007 becomes the pattern for later database-backed features. This is a bounded review, not an architecture redesign.
**Reviewer:** Claude, with a two-axis `/code-review` of the lane. **Lane:** `adr-0007-security-review`. **Base:** `main` at `0cb4e02` (ticket 01).
**Method:**
- Live requests against `next start` (production build) and the local Supabase stack.
- Catalogue queries as `postgres`.
- REST calls as `anon` and as a signed-in `authenticated` user.
- `supabase db advisors`.
- Each check is automated unless the tables below mark it "manual".

## Conclusion
- **No exploitable issue was found in ticket 01.**
  - No request variant reached an unpublished listing.
  - The public roles could not read the listing tables, unpublished rows or unlisted columns.
- **Nine latent weaknesses were fixed or closed by a rule in this lane** (F1–F9). The worst were Medium, for example:
  - write privileges on the owner-rights views;
  - grant-all default privileges for new objects;
  - views that bypassed RLS;
  - a status check that could hang.
- **Owner-rights views remain**, for the reasons in the next section. They now run as a dedicated least-privilege role, `projection_reader`, so their own RLS and grants limit what they can publish.
- **ADR-0007 is amended** with a dated section; the original text is kept. With the amendment, ADR-0007 is fit to be the pattern for later database-backed features.
- **No unresolved high-severity finding remains.**

## Why owner-rights (security-definer) views remain
The owner asked for the simpler security-invoker approach if it meets the access contract without unnecessary privileges. It does not meet it here. The first draft of this lane implemented it, and the spec review rejected it for these reasons:
- **Contract item: "public roles cannot directly read restricted underlying tables" (TEST-SEAMS S4).**
  - An invoker view needs the caller to hold `SELECT` on every underlying column it reads.
  - In `public`, PostgREST exposes every table, so the listing tables became directly readable by `anon`, for example `GET /rest/v1/shops?select=slug,listing_status` returned D01.
  - The same draft exposed the extra columns `listing_status`, `place_id` and `source_id`.
- **Column grants apply to the whole role.**
  - Granting `authenticated` the public columns, plus a published-rows policy on `shops`, would collide with ticket 10.
  - Owners need private columns of their own listings. Any such column granted to `authenticated` would become readable on every published shop by every signed-in user.
  - Public data has to stay a separate surface.
- **Invoker views over tables in a schema the API does not expose** would satisfy both points. But they move every table and change how owner and editor workflows reach their data (ADR-0007 §1). That is a redesign outside this review; it is recorded as the alternative to reconsider with ticket 10.

The real risk of owner-rights views was that `postgres` owns them and has `BYPASSRLS`, so the view's `WHERE` clause was the only filter. The fix:
- **A dedicated owner.** `projection_reader` cannot log in and has no superuser, `BYPASSRLS`, `CREATEROLE` or `CREATEDB`.
- **Limited reads.** It can read only the allowlisted columns, and only rows its own RLS policies allow: published shops, and capabilities of published shops with active terms.
- **Defence in depth.** A view written without the published filter, or one that selects `location`, still cannot publish more. Both cases are tested in pgTAP.

Migration: `supabase/migrations/20261031100000_public_read_hardening.sql`.

## Exact privilege boundary (after this lane)
| Role | May read | Rows | Never |
|---|---|---|---|
| `anon`, `authenticated` | `public_shops` (15 columns), `public_shop_capabilities` (9), `places`, `taxonomy_terms`, `sources (id, name, license, attribution)` | published shops and their capabilities; all places; active terms | any privilege on `shops` or `shop_capabilities`; any write, `REFERENCES` or `TRIGGER`; any function |
| `projection_reader` (owns both views) | `shops` (16 allowlisted columns), `shop_capabilities` (6), `places`, `taxonomy_terms`, `sources (id, name)` | its own policies: `listing_status = 'published'`; the capability's shop is published and its term is active | `shops.location`, `created_at`, `updated_at`; any write on any table; `CREATE` on the schema; login |
| `service_role` | everything (`BYPASSRLS`) | all | used only by server-only jobs and tests; the e2e scan finds neither the key nor its variable name in `.next/static` |

**Not in the schema yet:** evidence documents, ownership, submitter PII and moderation data. Their tables arrive closed by default (F2), and the rule for ticket 10 is in the ADR-0007 amendment.

**Known detail:** `projection_reader` holds the implicit owner privileges on its own two views. The views are not updatable (they join tables), and any write through a view would be checked against the owner's privileges on the tables, which it does not have.

## Findings
| ID | Severity | Finding | Fix | Test |
|---|---|---|---|---|
| F1 | Medium (latent) | Both views carried `INSERT, UPDATE, DELETE, TRUNCATE` for `anon` and `authenticated`, from Supabase's default privileges: the migration's revoke ran before the views existed. Not exploitable today, because the views join tables and Postgres refuses the write (55000). A later single-table owner-rights view would have accepted public writes with `BYPASSRLS`. | All revoked; `SELECT` only | pgTAP "no write, REFERENCES or TRIGGER privilege" (the REST write test cannot see this, because the views refuse writes either way) |
| F2 | Medium (latent) | Default privileges granted every privilege on every new table, view and sequence, and `EXECUTE` on every new function, to `anon` and `authenticated` (and to `PUBLIC` for functions). A later migration that forgot a revoke or RLS would have exposed the object. | Deny by default for what `postgres` creates in `public`. New functions in any schema are not executable by `PUBLIC`. Objects that `supabase_admin` creates keep the platform defaults. | pgTAP creates a table and a function and checks that neither is reachable |
| F3 | Low | `REFERENCES` and `TRIGGER` on every table for both public roles. PostgREST cannot use them, but they exceed the minimum. | Revoked | pgTAP (as F1) |
| F4 | Medium (design) | The views ran as `postgres` (`BYPASSRLS`), so their `WHERE` clause was the only filter. Advisor lint 0010 ×2. | Least-privilege owner `projection_reader` with its own RLS and column grants (section above) | pgTAP: owner and attributes; filterless and `location` views; draft, pending, suppressed and archived shops hidden for both public roles |
| F5 | Medium (availability) | The status lookup had no timeout. A database that accepted connections and never answered held profile requests open until the platform timeout. | 2-second timeout on every public read (`db.timeout`) | `tests/integration/proxy-unavailable.test.ts`: hanging database, 503 within 3 s |
| F6 | Low | The 503 had no `Cache-Control`, so a shared cache could keep the outage page. | `Cache-Control: no-store` | same file |
| F7 | Medium (latent) | The matcher `/shops/:slug` did not cover sub-paths. A later share card or Open Graph image route would have skipped the live check and could serve warm cached data of a just-unpublished listing. | Matcher `/shops/:slug/:path*` | same file (`unstable_doesMiddlewareMatch`); e2e sub-path variant |
| F9 | Medium (latent) | ADR §1 plans SQL functions for complex public reads (search, ranking, distance), but no rule covered them. A `security definer` function owned by `postgres` would bypass RLS exactly like the old views (F4), and the advisor in CLI 2.122 has no lint for it. Found by the spec re-check. | Rule in the ADR-0007 amendment: invoker functions over the projections; definer only when owned by `projection_reader`, with an empty `search_path` | pgTAP: the functions the public roles may execute (an allowlist, empty today); no `security definer` function owned by a role that bypasses RLS |
| F8 | Medium (availability) | postgrest-js retried a refused GET with a backoff, so in an outage every status check waited for the timeout instead of failing at once. Found by the standards review. | `db.retry: false` on the public client. Trade-off: a transient API error on a page-data cache miss shows the error page, and the visitor's "Try again" is the retry. | same file: refused database, 503 in under 1 s |

## Proxy verification (TEST-SEAMS S6)
| Check | Result | Automated |
|---|---|---|
| Unknown and unpublished slugs | 404 for both, with byte-identical bodies, so there is no existence oracle. | e2e |
| Timing | Identical within noise: median 2.370 ms (draft) and 2.381 ms (unknown) over 300 interleaved requests on the local stack. | manual |
| Methods | GET, HEAD and POST give 404. A forged `Next-Action` gives 400 from Next.js before any page renders. | e2e |
| Headers | 404 with each of: `RSC`, `Next-Router-Prefetch` (the regression test for the removed shortcut), `Next-Router-Segment-Prefetch` (`/_tree`, `/_full`), `purpose: prefetch`, `x-middleware-subrequest` (the CVE-2025-29927 spellings), `x-invoke-path`, `x-matched-path`, `x-now-route-matches`, `x-middleware-prefetch`, `x-nextjs-data`, `x-forwarded-host`. | e2e |
| Cookies and query | 404 with the draft-mode cookies `__prerender_bypass` and `__next_preview_data`, and with `?_rsc=…` and `?__nextDataReq=1`. | e2e |
| Path spellings | Trailing slash and `//` redirect (308), then 404. Upper case, percent-encoding, `.rsc`, `.prefetch.rsc`, `.segments/…` and sub-paths give 404. | e2e |
| Dot segments (`./`, `../`) | 404. Playwright normalises URLs, so this was checked with curl `--path-as-is`. | manual |
| Published controls | 200 for page, HEAD, `.rsc`, RSC and segment prefetch, so the matrix cannot pass trivially. | e2e |
| Client prefetch and navigation | From another route, `router.prefetch` sends a segment prefetch: 404, no draft content. `router.push` gets an RSC 404, then a full page load gives a 404 document with the 404 page. From a listing page a prefetch sends nothing, because the shared App Shell is already cached and carries no URL-specific data. | e2e |
| Response caching | Every profile and 404 response is `private, no-cache, no-store`, and the 503 is `no-store`. The e2e asserts `no-store` on the profile and on every 404 variant. | e2e and integration |
| Data cache | The Proxy check is live and never cached, so an unpublished listing stops being served on the next request, even while its `"use cache"` data is warm. Tag invalidation is ticket 25 (FR-048). | design (F7) |
| Database unavailable | Generic 503, `Retry-After: 60`, `no-store`: under 1 s for a refused database and about 2 s for a hanging one. The error is logged server-side only. If the database fails between the check and the page read, the read times out within 2 s instead of hanging. The response is then HTTP 200 with the branded error page, because the prerendered shell is already sent. This was not tested end to end: the window is milliseconds. | integration |
| Efficiency | One query: an index scan on `shops_slug_key` plus an index-only scan on `places_pkey` (EXPLAIN as `anon`), about 2.4 ms per 404 end to end locally. No cache is added, because a cached check could keep an obsolete publication state. | manual |
| Not the only boundary | Every public read uses the anon key, so the grants and the projection owner's RLS apply. A path that skipped Proxy would still read only published rows from the database; warm cached data is covered by keeping every listing route under the matcher (F7). | integration and pgTAP |

## Supabase advisor, finding by finding
`pnpm db:advisors` (`scripts/db-advisors.mjs`) prints every security finding, INFO included, and fails on any WARN or ERROR that is not listed as an exception there. CI runs it from ticket 02.

| Finding | Before | After | Rationale |
|---|---|---|---|
| `security_definer_view` (0010): `public_shops`, `public_shop_capabilities` | ERROR ×2 | ERROR ×2, evaluated exception | Owner-rights views are needed (section above). They run as `projection_reader`, without `BYPASSRLS`, under its own RLS. |
| `rls_enabled_no_policy`: `shops`, `shop_capabilities` | INFO ×2 | gone | The `projection_reader` policies now exist. A later service-only table may show this INFO on purpose; its ticket documents it. |
| `unindexed_foreign_keys` (performance): `places.source_id`, `shops.place_id`, `shop_capabilities.term_id`, `shop_capabilities.source_id` | INFO ×4 | INFO ×4 | Not security. The tickets that first query these columns add the indexes: filters (13), city pages (40), capability pages (41). |

## Residual and accepted
- **`pg_graphql` is not enabled**, so the GraphQL endpoint answers "not enabled". An integration test pins that state; enabling the extension needs its own boundary test.
- **The OpenAPI root `/rest/v1/` lists only what the public roles can read**: the projections and the reference tables, not the listing tables.
- **Hosted RLS parity is not verified.** It needs a staging project; TEST-SEAMS §4 lists it as not verifiable locally.
- **Platform objects keep the platform defaults.** Supabase's own default privileges for objects that `supabase_admin` creates are unchanged; our migrations run as `postgres`.

## Tests and commands
- **`supabase/tests/public_access.test.sql`** (pgTAP, `pnpm test:db`, 13 tests):
  - RLS on every table;
  - every view owned by `projection_reader` with `security_barrier`, and that role's attributes;
  - the exact readable-column allowlist per role;
  - no write privileges;
  - every non-published status hidden from both public roles;
  - a filterless view and a `location` view cannot widen what a projection publishes;
  - the public roles may execute no function, and no `security definer` function belongs to a role that bypasses RLS;
  - new objects start closed.
  - Against the ticket 01 schema the suite is red, but its count is not meaningful.
    - The view-owner and role tests fail outright.
    - The run then aborts, because `projection_reader` does not exist there.
    - The hidden-status tests would pass on both schemas, because both filter published rows.
  - The meaningful red check is the earlier version of the privilege tests. It failed on that schema for the write, `REFERENCES`/`TRIGGER` and default-privilege findings (F1–F3).
  - The two function tests were caught by a deliberately bad function: a `postgres`-owned definer function executable by `anon`, in a rolled-back transaction.
- **`tests/integration/public-read-boundary.test.ts`**, run as `anon` and as a signed-in `authenticated` user:
  - the listing tables are denied;
  - published rows only, with the exact projection columns;
  - filters and embedding never return a draft or reach the listing tables;
  - the GraphQL endpoint is disabled;
  - no write succeeds, and every table is unchanged afterwards.
- **`tests/integration/proxy-unavailable.test.ts`:** matcher coverage; the 503 for a refused and for a hanging database.
- **`tests/e2e/shop-profile.spec.ts`** (S6 and S7): the request matrix, the identical and uncacheable 404s, the published controls, a forged server action, and client prefetch and navigation.
- Results with exit codes: `docs/review/LANE-LOG.md`, lane `adr-0007-security-review`.

## Addendum: 2026-10-31: `ranking_reader` and `search_shops` (ticket 08)

The ADR-0007 amendment of 2026-10-31 asks for a security review of any function that reads the listing tables. Reviewed by Claude, with two independent review agents (standards and spec) on lane `t08-explore-list`; evidence is in the tests named here.

| Check | Result | Evidence |
|---|---|---|
| The new role cannot log in, bypass RLS, create roles or databases, or create in `public` | Holds | pgTAP "ranking_reader (ticket 08) cannot log in…" |
| It reads only `id, name, place_id, location_precision, location, listing_status` of `shops`, and `places`; it writes nothing | Holds | pgTAP test 4 (column allowlist) and the write-privilege check, which now includes `ranking_reader` |
| It sees published shops only | Holds | Policy "ranking sees published shops"; `discovery.test.ts`: D15, D16, D17, D20 and D22 never appear |
| A city-level or hidden listing's stored point never reaches ranking or any output | Holds | `shop_ranking_source` exposes a point only when `location_precision = 'exact'`; the perturbation test moves D14's point 50 km and the output is unchanged |
| No public role reads the ranking source, the stored point or the helper functions | Holds | `discovery.test.ts` (anon refused on the view, `shops.location` and `expected_distance_factor`); pgTAP function allowlist = `search_shops(text,integer)` only |
| `projection_reader` still cannot read the stored point | Holds | pgTAP test 12 ("a projection cannot publish the stored point") |
| The function returns ids, ranking distances and a count only, at most 50 rows | Holds | `discovery.test.ts` (result keys); `limit least(greatest(…, 1), 50)` |
| `security definer` with an empty search path; every call qualified, including `unaccent` with its dictionary | Holds | Migration `20261031210000`; `pnpm db:advisors` clean |
| Ranking inputs are exactly distance, normalised name, id | Holds | The view's columns (pgTAP); the invariance test (claims, capabilities, recency, completeness) |

Residual: an exact listing's ranking distance is the distance to its published point, which the map will also show (ADR-0005 §1); repeated searches from different places could triangulate it, which is acceptable because that point is public by design. Hidden and city-level points are never used.

## Addendum: 2026-10-31: profile columns in `public_shops` (ticket 09)

The ADR-0007 amendment asks for a migration and a security review for each new column a projection exposes. Migration `20261031220000_profile_projection.sql` grants `projection_reader` three more columns of `shops` (`catalogue_number`, `contact_permission_on`, `contact_source`) and appends `place_slug`, `country` and `catalogue_number` to `public_shops`. Reviewed by Claude, with two independent review agents (standards and spec) on lane `t09-shop-profile`.

| Check | Result | Evidence |
|---|---|---|
| The new public columns hold nothing private: a place slug and country (already public through the place name) and a catalogue number | Holds | `public-read-boundary.test.ts` column list; pgTAP `public_access` allowlists |
| `contact_permission_on` and `contact_source` are read only inside the view, to gate the contact columns; neither is a public column | Holds | pgTAP `public_access` (`public_shops` columns); the view definition |
| Email and phone appear only with a recorded permission and its source | Holds | pgTAP `profile_projection.test.sql` (no permission; permission without source; both); e2e D01 shown, D07 hidden |
| Catalogue numbers reveal nothing about unpublished listings: drafts take none, and a number is given on first publish | Holds | pgTAP `profile_projection.test.sql` (draft, first publish, publish again) |
| The numbering trigger function cannot be called by any API role | Holds | `revoke execute … from public, anon, authenticated, service_role`; pgTAP function allowlist |
| `projection_reader` still cannot read the stored point | Holds | pgTAP test 12 |

Residual: a failed publish transaction can skip a number (sequences are not transactional); a gap says only that a publish was attempted, never which listing.

## Addendum: 2026-10-31: the admin area and staff factors (ticket 16)

Reviewed by Claude, with two independent review agents (standards and spec) on lane `t16-editor-mfa-admin`; the design changed after their first pass (set-up codes, 404 for non-staff, origin-pinned refusal fetch).

| Check | Result | Evidence |
|---|---|---|
| A factor added straight through Supabase Auth (anyone with the mailbox) does not open `/admin` | Holds | `staff-mfa.test.ts`: an AAL2 session with an unregistered factor stays `needs_mfa` |
| A second, unregistered factor beside the registered one blocks access; Supabase Auth allows one factor | Holds | `staff-mfa.test.ts` (enrol refused at AAL2; an inserted second factor blocks); unit |
| Registration needs the account's own unexpired set-up code, once | Holds | pgTAP `staff_factors.test.sql` (wrong, another account's, expired, reused) |
| No public role reads set-up codes or writes registrations; `service_role` cannot change or delete a registration | Holds | pgTAP `staff_factors.test.sql`; `public_access.test.sql` column allowlist |
| `supabase_auth_admin` can write only `mfa.removed` audit rows | Holds | Column grant plus RLS insert policy (migration `20261031230000`); `staff-mfa.test.ts` removal through Supabase Auth's API |
| Removing a factor removes its registration and is audited, whoever removes it | Holds | Cascade plus trigger; pgTAP and integration |
| Proxy's 403 fetch cannot be pointed elsewhere | Holds | The URL comes from `NEXT_PUBLIC_SITE_URL`; no request header or Host value is used |
| Non-staff learn nothing about `/admin` | Holds | e2e: signed-out and no-role accounts get the ordinary 404, with a missing page's headers, on `/admin`, `/admin/mfa`, `/admin/forbidden` and an unknown admin path |
| Stale `aal2` tokens after a factor is removed or reset are refused | Holds | `staffAccess` needs a registered factor (unit); `reset-mfa` ends sessions at once (integration) |

Residual: codes, factor additions and sign-ins made straight against Supabase Auth's API are limited by Supabase and are not in the atlas's audit log; such a factor neither counts nor can be registered without the set-up code. Hosted: the foreign key to `auth.mfa_factors` and the grant to `supabase_auth_admin` are verified locally only; ticket 66 runs the migration and `staff-mfa.test.ts`'s checks once against the hosted project.

## Addendum: 2026-11-30: `geo_reader` and `country_at` (geo-expansion ticket 03)

ADR-0007 §1 lets a `security definer` function read the listing tables only, through `projection_reader` or
`ranking_reader`. Migration 0051 adds one exception, for geography: `country_at(lng, lat)` gives the country whose
coverage polygon holds a point (the search's country for a map view's centre; none when no polygon or several hold
it). It reads no listing table. It must be a definer because `atlas_public` has no PostGIS (no usage on `extensions`),
as 0032's `place_point`. It has its own owner instead of widening `ranking_reader`, whose reads the 2026-10-31 amendment
pins. Reviewed by Claude, with two independent review agents (standards and spec) on lane `geo-03-same-named-places`.

| Check | Result | Evidence |
|---|---|---|
| `geo_reader` cannot log in, has no BYPASSRLS, CREATEROLE, CREATEDB, inheritance or CREATE in `public` | Holds | pgTAP `public_access.test.sql` (owner-role attribute pin) |
| `geo_reader` reads `coverage_areas (country, boundary)` and nothing else, and writes nothing | Holds | pgTAP column and write allowlists; an RLS policy for it on `coverage_areas` only |
| `country_at` returns a country code or null, never a geometry, and never picks one of several polygons | Holds | `tests/integration/same-named-places.test.ts` (overlapping fixture polygon: null; Ghent: BE; no polygon: null) |
| `atlas_public` executes `country_at` and nothing new of `geo_reader`'s | Holds | pgTAP function allowlist |
| `country_at` fixes its search path; it is `strict`, so a lookup without a view never reads the polygons | Holds | pgTAP search-path check; `lib/gazetteer.ts` passes the view's centre only when an input has a digit |
| No reach into `ranking_reader`: its grants are as the amendment pins them | Holds | pgTAP column allowlist (`ranking_reader` reads no `coverage_areas`) |

Residual: `geo_reader` has usage on `extensions` for PostGIS's functions, like every role that calls them.
