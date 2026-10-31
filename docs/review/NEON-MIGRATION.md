# Neon migration: inventory, ownership and parallel work (ticket 79, D-044, ADR-0008)

State on 2026-10-31, main at `8a81d92`. **No Neon or Better Auth work existed before this ticket** (`grep -ri "neon\|better.auth"` found only DP-26, which chose Supabase). No hosted Supabase project with data is recorded (docs/STATUS.md; D-037's hosted run is pending), so the migration moves code, schema and tests, not production data. No GitButler lane was active when it started.

## Inventory of Supabase dependencies

Re-run with `grep -rli supabase . --exclude-dir=node_modules --exclude-dir=.next` and the per-file greps below.

| Area | What depends on Supabase | Replaced by |
|---|---|---|
| Packages | `@supabase/supabase-js` 2.118.0, `@supabase/ssr` 0.12.7, `supabase` CLI 2.122.0 (dev) | `pg`, `better-auth` 1.7.10 (80, 83); removed in 87 |
| Scripts (`package.json`) | `db:start`, `db:stop`, `db:migrate`, `db:reset`, `db:types` (Supabase CLI), `test:db` (`supabase test db`), `db:advisors` (Supabase advisor), `db:env` (`scripts/db-env.mjs`), `auth:verify` (Supabase Auth endpoints), `bootstrap` | Docker Compose stack, migration runner, `pg_prove`, pgTAP security checks (80, 81, 86); `auth:verify` rewritten (83) |
| Config | `supabase/config.toml` (Auth: CAPTCHA, send-email hook, MFA TOTP, rate limits, `max_enrolled_factors`), `.github/workflows/ci.yml` | Better Auth options in code (83, 84); CI on the Docker stack (86) |
| Migrations | 11 files in `supabase/migrations/`. Supabase-specific objects: roles `anon`, `authenticated` (all files), `service_role` (sign-in limits, roles, nominations, ranking, profile, staff factors), `supabase_auth_admin` (mail hook, staff factors); `auth.uid()`, `auth.users`, `auth.mfa_factors` (roles, staff factors); schema `extensions` (PostGIS, unaccent, pgcrypto); `public.discard_auth_email` (Supabase mail hook) | Baseline on plain Postgres with `atlas_public`, `atlas_app`, `atlas_operator`, `projection_reader`, `ranking_reader` (81); Better Auth tables in schema `auth` (83); staff factors reshaped (84); the mail hook disappears (our server sends every mail) |
| Seed | `supabase/seed.sql` (fixtures, accounts in `auth.users`/`auth.identities`, U-ADMIN's factor in `auth.mfa_factors`) | `db/seed.sql` with Better Auth users and app-owned factors (81, 84) |
| pgTAP | `supabase/tests/*.test.sql` (6 files) | Ported to the new roles under `db/tests/` (81, 84) |
| App modules | `lib/db/public-client.ts`, `lib/db/service-client.ts`, `lib/db/types.ts` (generated), `lib/auth/server.ts`, `lib/auth/sign-in.ts`, `lib/auth/staff.ts`, `lib/auth/audit.ts`, `lib/auth/setup-code.ts`, `lib/shops/profile.ts`, `lib/shops/listing-status.ts`, `lib/discovery/search.ts`, `lib/gazetteer.ts`, `lib/nominations.ts`, `proxy.ts`, `app/login/*`, `app/auth/callback/*`, `app/admin/**`, `app/add-shop/actions.ts` | `lib/db` on `pg` (82), Better Auth (83), staff MFA (84) |
| Operator scripts | `scripts/roles.ts` (`auth.users`, `auth.mfa_factors`, `auth.sessions`), `scripts/content-sync.ts`, `scripts/data-guard.ts`, `scripts/db-advisors.mjs`, `scripts/db-env.mjs`, `scripts/auth-verify.ts` | 81–86 |
| Tests | Integration: `authorization`, `discovery`, `fixtures`, `gazetteer`, `nominations`, `public-read-boundary`, `sign-in`, `staff-mfa`, `taxonomy-sync`. E2E: `add-shop`, `admin`, `profile`, `sign-in`. Unit: `demo-mode`, `seed-lint`; `tests/support/totp.ts` | Ported in the ticket that ports their subject; parity is the bar (no weakened assertion) |
| Env names | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_AUTH_CAPTCHA_SECRET`, `ROLES_DATABASE_URL`, `LOCAL_INBOX_URL` (Supabase's mail catcher) | `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP`, `DATABASE_URL_OPERATOR` (operator shell only), `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `LOCAL_INBOX_URL` (Mailpit) — final names fixed in 80/83 |
| Docs | CLAUDE.md (stack, commands), docs/03 (Data, Authentication, Deployment, env), ADR-0006 (stack lines), ADR-0007 (roles), docs/AUTH.md, docs/ROLES.md, README, `.env.example`, E2E-SKIPS, TEST-SEAMS (S4 wording) | Updated in 83, 84, 87 |
| Storage | Not used yet | Chosen with ticket 54 |

## File ownership until the migration lands

The migration lane `neon-migration` owns: `db/`, `supabase/`, `compose.yaml`, `lib/db/`, `lib/auth/`, `proxy.ts`, `app/login/`, `app/auth/`, `app/admin/`, `app/add-shop/actions.ts`, `lib/nominations.ts`, `lib/shops/profile.ts`, `lib/shops/listing-status.ts`, `lib/discovery/search.ts`, `lib/gazetteer.ts`, `scripts/roles.ts`, `scripts/content-sync.ts`, `scripts/data-guard.ts`, `scripts/db-*.mjs`, `scripts/auth-verify.ts`, `tests/integration/`, `tests/support/`, `tests/e2e/{admin,sign-in,add-shop}.spec.ts`, `package.json` scripts and database/auth dependencies, `.env.example`, `.github/workflows/ci.yml`, `docs/AUTH.md`, `docs/ROLES.md`. Other lanes do not edit these; if they must, they stack on the migration lane.

## Parallel work (owner message §6)

| Ticket | Decision | Why |
|---|---|---|
| 11 Map-to-profile tracer | **Split**: the MapLibre component, markers, clusters, selection, card and list fallback proceed now against a typed contract; the published-points query waits for 82 | The UI is provider-independent; the query needs a projection column and `lib/db` |
| 14 Precision-aware distance | **Waits for 82** | Ranking SQL and queries |
| 25 Publish, suppress, restore | **Waits for 82 and 84** | Writes, cache invalidation and admin actions |
| 89 Place search scope (D-045) | **Waits for 82** | Query change |
| 18, 21, 22 (map completeness, mini-map, basemap style) | Presentation parts may proceed after 11's UI portion; data parts wait | Same split as 11 |
| 17, 46 and other content pages | Independent | No database or auth |

## Owner inputs needed

1. **Neon organisation for the dedicated project.** The connected Neon account shows one organisation, "Ella" (Launch plan), and no Print Shop Atlas project. Confirm that "Ella" is not PREPTA's (or create a separate organisation); then ticket 88 creates project `print-shop-atlas` in an EU region (DP-28). Nothing has been created.
2. **Hosted Supabase:** whether any hosted Supabase project for Print Shop Atlas exists and holds data (ticket 85 needs read access only if it does).
3. Unchanged from before: SMTP provider (DP-29), Turnstile keys, production domain (D-001). Not needed for local work.
