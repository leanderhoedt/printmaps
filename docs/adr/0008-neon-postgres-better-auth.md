# ADR 0008: Move from Supabase to Neon Postgres and self-hosted Better Auth (D-044)

**Status:** Accepted by the project owner, 2026-10-31 ("I have already made the final decision to migrate Print Shop Atlas from Supabase to Neon, including replacing Supabase Auth. This is a HIGH-priority infrastructure migration and is authorized for implementation in development."). The architecture below is Claude's implementation choice under that decision; the owner may veto any part.
**Date:** 2026-10-31
**Supersedes:** the Supabase lines of ADR-0006 ("Supabase PostgreSQL + PostGIS", "Supabase Auth and Storage") and `docs/03-ARCHITECTURE.md` "DB", "Authentication" and "Deployment"; DP-26 ("Keep Supabase"). ADR-0007's data-access rules stay, ported as below. ADR-0006's frontend stack is unchanged.

## Context

Everything database- and auth-related was built on Supabase (11 migrations, PostgREST through `supabase-js`, Supabase Auth with magic links and MFA, RLS keyed on Supabase JWT claims, the Supabase CLI's local stack, pgTAP through `supabase test db`). The owner moved the project to Neon. Nothing is deployed and no hosted Supabase project holds real data (docs/STATUS.md), so the migration is a port of code, schema and tests, not of production data.

Neon offers **Managed Better Auth** (Neon Auth). Checked on 2026-10-31 against Neon's own documentation (`docs/auth/roadmap`, `docs/auth/guides/plugins`, `docs/auth/guides/customize-emails`):
- **MFA is "coming soon"**, not supported. D-043 needs TOTP step-up for editors and admins.
- **No CAPTCHA plugin** is listed. D-037 needs Turnstile and our rate limits in front of every request that can create an account or send a link.
- The auth endpoints are **hosted by Neon and public**: a client can call `sign-in/magic-link` directly, past any check of ours. D-037 closed exactly that path on Supabase (always-fail CAPTCHA secret).
- Custom mail goes through a Neon webhook: workable, but every link would still be minted by a public endpoint we do not control.

So Managed Better Auth cannot satisfy the approved requirements today. The owner's fallback applies: **self-hosted Better Auth backed by Neon.**

## Decision

1. **Database: Neon Postgres with PostGIS**, in a dedicated Neon project for Print Shop Atlas only (never another PREPTA project or database). *(Amended 2026-11-06, D-048: the project is `print-maps` in the Prepta organisation, by the owner's ruling; it shares no database, branch or credential with any other project. It runs Postgres 18, so the local and CI stack moved to 18.)* Locally and in CI: the same Postgres major with PostGIS (and pgTAP) in Docker. Version-controlled SQL migrations in `db/migrations/`, applied by a small runner that records each file and its checksum. Because nothing is deployed, the eleven Supabase migrations are ported into a reviewed baseline, then numbered migrations continue from it.
2. **Data access: server only, through `pg`**, one pool per database login role. No database API is exposed to browsers (no PostgREST, no anon key). The service-role pattern disappears: each server path uses the least-privileged role that can do its job.
3. **Security model, ported explicitly** (not assumed to carry over):

   | Supabase | Neon |
   |---|---|
   | `anon` reads the published projections through PostgREST | `atlas_public` (login) may read only `public_shops`, `public_shop_capabilities`, places, `countries` (geo-expansion ticket 01, ADR-0012 §5), taxonomy and sources, and execute `search_shops` and `search_scope_counts` (ticket 89); nothing else (pgTAP allowlist) |
   | `authenticated` reads own roles and memberships under RLS keyed on `auth.uid()` | No database identity per visitor. The server reads a user's rows with an explicit `where user_id = $verified` through `atlas_app`; RLS stays on every table as a backstop with no permissive policy for API roles |
   | `service_role` (bypasses RLS) for nominations, sign-in counters, audit | `atlas_app` (login, no BYPASSRLS): column-level grants for exactly those writes, nothing on role or membership writes (FR-053.1), nothing in schema `auth` |
   | Supabase Auth's own database roles | `atlas_auth` (login, from migration 0003): Better Auth's four tables only, no DELETE on accounts, no change of an address; nothing in schema `public` |
   | `projection_reader`, `ranking_reader` (NOLOGIN owners of the projections and ranking) | Unchanged; `ranking_reader` approved in principle by the owner, subject to the least-privilege review and negative-access tests |
   | `postgres` over `ROLES_DATABASE_URL` for `pnpm roles` | `atlas_operator` (login, operator only): role assignments, memberships, set-up codes, resets; never in the app environment |
   | Supabase advisors | pgTAP checks for the same properties (no SECURITY DEFINER owned by a role that bypasses RLS, every table RLS-enabled, function and column allowlists) |

   **Blast radius per credential (privilege review, owner ruling 2026-11-06 §5, migrations 0003 to 0005).** Login roles serve every visitor, so their policies cannot tell one account from another (`using (true)`); per-account checks are the server's (`verifiedUser()`, `lib/auth/staff.ts`). What the database guarantees, whatever the code (pgTAP allowlists, `tests/integration/authorization.test.ts`):

   | Credential | Can | Cannot |
   |---|---|---|
   | `DATABASE_URL_PUBLIC` (`atlas_public`) | read the published projections, places, active taxonomy, sources; run `search_shops` and `search_scope_counts` | write anything; read a base table, private coordinates, drafts, the audit log or schema `auth` |
   | `DATABASE_URL_APP` (`atlas_app`) | the app's writes: nominations and consents, rate-limit counters, audit inserts, pending staff factors (sealed) and the replay guard (`last_used_step`, at most two steps ahead of the database clock), step-ups; checking and using a set-up code only through `setup_code_valid` and `register_staff_factor` | read or write schema `auth` (no account, session or sign-in token can be made or read); read set-up code hashes or delete a code; register, unregister or delete a registered factor; write listings, roles or memberships; read the audit log; set `db_role` |
   | `DATABASE_URL_AUTH` (`atlas_auth`) | what Better Auth's magic-link sign-in writes: create accounts and mark them verified, insert and consume sign-in tokens, create, refresh and end sessions | delete or re-address an account; insert provider accounts; read or write any `public` table (roles, factors, step-ups, audit, listings) |
   | `staff_registrar` (NOLOGIN, owner of `setup_code_valid` and `register_staff_factor`) | check a set-up code; mark a pending factor registered when the account's code matches, consuming the code | log in; anything else |
   | `DATABASE_URL_OPERATOR` (`atlas_operator`) | roles, memberships, set-up codes, factor resets, ending sessions | write listings; change or delete audit rows |
   | `DATABASE_URL_LOADER` (`gazetteer_loader`, geo-expansion ticket 04, migration 0052) | `pnpm gazetteer`: insert and update places of its own sources (never id, slug, country or source id), add a polygon for a country without one, insert, update (origin, licence, attribution, version, date) and delete its own `sources` rows (marked `acquisition_method = 'gazetteer loader'`, a mark no other writer may use), read the country rules; delete a place or polygon it loaded (a rollback; the foreign keys keep a referenced one) | read or write shops, place_names or any other table; change another source's place or polygon; own an object; log in on a hosted database without a load the owner approved (its password is set only then, with `pnpm db:passwords --loader`; a routine `pnpm db:passwords` never sets it) |

   **What remains, and why.** Whoever writes Better Auth's tables can sign in as any account, so `DATABASE_URL_AUTH` carries authentication-level privilege; that is inherent to any session store. It does not open `/admin`: a staff session also needs a step-up, which only `atlas_app` records, after the app has checked a TOTP code against the factor's secret, sealed with `MFA_ENCRYPTION_KEY`. `atlas_app` alone cannot reach a session (it cannot read `auth.session`, so it cannot name one to step up), and it cannot swap a factor: only `register_staff_factor`, running as `staff_registrar`, sets `registered_at`, and only with the account's set-up code, so a registered factor can be neither cleared nor replaced with a secret someone knows, and it never sees a code's hash (migrations 0004 and 0005, pgTAP). An attack on a staff account therefore needs the session store **and** the app role, or the person's mailbox **and** their authenticator. The app server holds all the credentials and keys, so a compromise of the server itself remains total, as with any web app. Controls: the credentials exist only in the server environment (never `NEXT_PUBLIC_`, never logged; the e2e bundle scan covers every `DATABASE_URL_*` password and the server keys); each role has its own password, rotated with `alter role … password` (docs/review/NEON-CUTOVER.md); trigger-written audit events for factor and role changes, written by the role that made them (`db_role`); sessions end on `pnpm roles reset-mfa`.

4. **Auth: Better Auth 1.7.10, self-hosted inside the Next.js app**, its tables in schema `auth` on the same Neon database, reached only by the server through `atlas_auth`:
   - **Magic links** through the `magicLink` plugin, whose `sendMagicLink` hands the link to our `MailTransport` (purpose-specific mail, D-037). New addresses are registered by the same request, with no role or ownership (D-037).
   - **No public auth endpoint can mint a link or create an account.** No Better Auth HTTP handler is mounted at all; our `/login` Server Action calls the API on the server only after Turnstile, the HMAC rate limits and validation (as today). Tested by direct HTTP requests (`pnpm auth:verify`, e2e).
   - **Verification stays a POST** from our confirm page (a mail scanner's GET spends nothing); tokens are single-use and expire (replay test).
   - **Sessions** are Better Auth database sessions in httpOnly, `SameSite=Lax`, `Secure` cookies; sign-out and revocation delete the row.
   - **Editor and admin MFA is app-owned**, not Better Auth's `twoFactor` plugin, which gates password sign-ins and does not step up a magic-link session. TOTP secrets are encrypted at rest (AES-256-GCM, `MFA_ENCRYPTION_KEY`); a factor counts only once registered with an operator's set-up code (D-043: short-lived, single-use, account-bound, audited); a successful code marks *this* session as stepped up; codes cannot be replayed within their window; the admin session ends 12 hours after sign-in; reset only by the operator CLI. All of ticket 16's rules (404 for non-staff, 403 for staff without a factor, audit events) are kept.
   - **Audit:** every privileged change goes through code we own (no third-party API can change a factor or session behind our back), so the audit log covers factor registration, codes, resets, sign-ins and role changes. This settles the "Supabase API auditing" item (migration-owned).
   - **Outages (D-046, accepted limitation, owner 2026-11-06):** a request without a session gets the ordinary 404 on `/admin`; a signed-in non-staff account may get 503 while its roles cannot be read; unreadable authorisation data never counts as permission: every page, action and Proxy decision refuses unless `staffAccess` says `allowed` (tests: `tests/integration/staff-mfa.test.ts`, `tests/integration/proxy-unavailable.test.ts`).
5. **Media:** Supabase Storage was not in use yet. Photos (ticket 54) choose a store then; not part of this migration.
6. **Out of scope:** production deployment, live credentials, deleting any Supabase resource, anything of PREPTA's.

## Alternatives considered

- **Managed Better Auth (Neon Auth):** preferred by the owner if it can satisfy the requirements; it cannot today (no MFA, no CAPTCHA, public link-minting endpoints). Revisit when Neon ships MFA and lets endpoints be restricted.
- **Keep PostgREST semantics with a JWT per visitor (`pg_session_jwt`, Neon RLS):** moves authorisation into the database again but adds a token service; the app authorises on the server already (D-034), so explicit roles and queries are simpler.
- **An ORM (Drizzle, Prisma):** a second schema language beside the SQL migrations, pgTAP and PostGIS functions; not needed.
- **`@neondatabase/serverless`:** for edge runtimes; the app runs on Node (Fluid compute), where `pg` over TCP to Neon's pooled endpoint works and also works locally.

## Consequences

- One migration workstream owns `db/`, `supabase/`, `lib/db/`, `lib/auth/`, `proxy.ts`, `app/login`, `app/auth`, `app/admin`, `scripts/roles.ts`, the integration tests and the database scripts until it lands (tickets 79–88). UI work that does not touch them continues in its own lanes.
- Tickets that need new queries or schema (14, 25, the place-search scope ruling) wait for the new data access (ticket 82); ticket 11 splits into a provider-independent map portion and its data query.
- Better Auth adds a dependency with a security surface; it is pinned, its tables live in their own schema, and only the paths we use are mounted.
- The local stack changes from the Supabase CLI to Docker Compose (Postgres + PostGIS + pgTAP, Mailpit).

## Requirements affected

FR-024, FR-047, FR-049, FR-051.1, FR-053 (all items), FR-019, FR-048, FR-054; D-034, D-037, D-040, D-042, D-043; ADR-0005, ADR-0007.

## Revisit

When Neon's Managed Better Auth supports MFA and endpoint restriction; when media storage is chosen (ticket 54).

## Amendment: 2026-11-07: listing changes (ticket 25)

The blast radius above still holds for listings. Publishing, suppressing, restoring and precision changes run through `security definer` functions owned by `listing_publisher` (NOLOGIN; it may update only a listing's status, precision, the status's reason and time). `atlas_app` may execute them but holds no listing-table privilege. The functions check, in the database, the role in `role_assignments` and the caller's Better Auth session **token**: live, signed in within 12 hours, owned by the actor, and stepped up with a registered factor. `atlas_app` reads step-ups but never `auth.session`, so `DATABASE_URL_APP` alone still cannot act as an editor (it would also need `DATABASE_URL_AUTH` or a staff member's cookie). Tests: `tests/integration/listings.test.ts` (the app role with a step-up's ids, an expired session, a sign-in 13 hours old, another account's session, an unregistered factor), `db/tests/listing_publisher.test.sql` and the role allowlists in `db/tests/public_access.test.sql` (it reads only `id`, `token`, `userId`, `expiresAt` and `createdAt` of a session, and nothing else in schema `auth`). The token travels as a bind parameter of those calls, so it would appear in any database log that records statement parameters: keep parameter logging off for `atlas_app` (`log_statement`, `auto_explain`, `log_min_duration_statement` with parameters) and check Neon's logging settings before production (ticket 66). The token alone does not sign anyone in: the cookie also carries Better Auth's signature.

