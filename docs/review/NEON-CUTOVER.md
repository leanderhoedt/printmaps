# Neon: development project, cutover and rollback (ticket 88)

D-044, D-047, D-048, ADR-0008, docs/06 release rules. Written 2026-10-31, **before any cutover**. Steps 1–3 ran on the `dev` branch on 2026-11-06 (Results below); steps 4–5 need a deployment, which is not authorised.

## Scope and limits

- One **dedicated** Neon project for Print Shop Atlas: `print-maps` (`orange-unit-66879651`, AWS Frankfurt) in the **Prepta** organisation (`org-weathered-leaf-88167306`), as the owner ruled on 2026-11-06 (D-048). Its own project, branches and credentials; no other PREPTA project, database, branch or credential is read or changed, no organisation-wide setting is changed, and the Ella organisation is never used.
- Development branches only. A production branch, production deployment, live credentials or deleting any Supabase resource needs the owner (CLAUDE.md, owner message §7).
- No production data exists on Supabase (ticket 85): the cutover moves code and schema, not data.

## Neon tooling

- **Neon CLI** (`neon`, operator machines only), signed in to the Prepta organisation. `.neon` (gitignored) pins the local context: organisation `org-weathered-leaf-88167306`, project `orange-unit-66879651`, a branch.
- **`neon.ts`** + `@neon/config` (dev dependency): the CLI's policy, `neon config plan` / `apply`. It keeps Neon Managed Auth off and gives throwaway branches a 7-day TTL. The app and CI never read it.
- **Not used:** `@neon/env` (removed; it injects the owner role's connection string, against the per-role URLs of ADR-0008) and Neon Managed Auth.
- The app reads only the `DATABASE_URL_*` variables of `.env.example`; CI runs on the Docker stack and needs no Neon account.

## Owner inputs

1. ~~The Neon organisation~~: Prepta, project `print-maps` (owner, 2026-11-06, D-048).
2. ~~The region~~: AWS Frankfurt (`aws-eu-central-1`), set when the project was created.
3. Who holds the operator credentials (`atlas_operator`) for production, outside the repository: open.

## 1. Create the development project

1. The project exists: `print-maps`, Postgres 18. Check the policy first: `neon config plan --project-id orange-unit-66879651 --branch main` must report no changes (Neon Managed Auth off). Default branch `main` stays empty of fixtures; branch `dev` (`neon branches create --name dev --parent main`, so it gets no TTL) holds fixtures and checks.
2. Keep the generated owner role (`neondb_owner`) as the migration owner: its connection string is `DATABASE_URL_ADMIN`, operator and CI only.
3. Record the project id, region and branch ids in STATUS (ids, never passwords).

## 2. Migrate and seed the `dev` branch

Run from a directory whose `.env.local` holds the branch's settings (the operator's own copy, never committed): `DATABASE_URL_ADMIN` and `DATABASE_URL_OPERATOR` on the direct host, `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP` and `DATABASE_URL_AUTH` on the pooled host (`-pooler`), each with its own random password, `?sslmode=verify-full`, and the branch's own `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY` and `ABUSE_HMAC_SECRET`. Get the owner's URL with `neon connection-string dev --role-name neondb_owner` (never printed into logs).

```sh
pnpm db:migrate                                     # direct host; each file recorded with its checksum
pnpm db:passwords                                   # each login role gets the password its DATABASE_URL_* carries
pnpm db:seed --fixtures-on <dev direct host>        # labelled fixtures + the fixture admin's sealed factor; dev only
DEMO_MODE=true pnpm content:sync --demo-on <dev direct host>   # demo taxonomy live on dev only (D-035)
pnpm data:guard                                     # must FAIL on dev, listing the fixtures (the guard works)
```

- The migrations create the extensions (`postgis`, `unaccent`, `pgcrypto` in schema `extensions`) and the roles; `neondb_owner` creates them (it has CREATEROLE) and takes membership of the owner roles it needs.
- `db:reset` and `db:env` refuse non-local hosts; `db:seed` and `content:sync --demo-on` refuse any host but the one named on the command line, so production can never receive fixtures from a stray environment.
- If an applied migration file changes, the runner refuses (checksum). On `dev`, start again with `neon branches reset dev --parent`, then this step.

## 3. Hosted checks on `dev` (results recorded, not claimed)

| Check | Command | Pass |
|---|---|---|
| Security model and PostGIS | pgTAP from the local db container, with `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` exported in the operator's shell (never typed on the command line): `docker compose exec -T -e PGHOST -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGSSLMODE=verify-full -e PGSSLROOTCERT=system db sh -c 'pg_prove /tests/*.sql'` | 58 tests, `Result: PASS` |
| S4 boundary, sign-in, staff MFA, PostGIS search and gazetteer | `pnpm test:integration` with `.env.local` on `dev` | 111 passed |
| Public journeys | `pnpm test:e2e` with `.env.local` on `dev` and `DEMO_MODE` off | every explore, profile, share, nomination and visibility test passes; sign-in, admin and the demo ribbon are configuration-blocked (below) |
| Pooled connections | the run above uses the pooled host for the three app roles | no prepared-statement, startup-parameter or timeout error in the logs |
| Endpoints and cookies | `pnpm build && pnpm start -p 3200` on `dev`, then `AUTH_VERIFY_URL=http://localhost:3200 pnpm auth:verify` | 13 checks, 0 failed |
| Sign-in and MFA in the browser | docs/AUTH.md "Verification", hosted checklist | needs Turnstile keys and SMTP on a deployment: PENDING |

**Configuration-blocked, not failed:** with `DEMO_MODE` off (it only runs against local databases, ticket 06) the sign-in form needs Cloudflare Turnstile, so every browser test that signs in answers "The security check didn't go through" (sign-in and admin specs, 37 runs), and the demo ribbon test expects the local demo (12 runs). Sign-in, magic links, sessions, roles, set-up codes, step-ups and MFA are verified on `dev` by the integration suite instead, which uses a stand-in for the bot check and the local Mailpit.

## 4. Preview deployments

- One Neon branch per preview (from `dev`, `neon checkout <name>`: `neon.ts` gives it a 7-day TTL), so fixtures and test sessions never mix. Set its own `DATABASE_URL_*` and `NEXT_PUBLIC_SITE_URL` (its own origin; the admin refusal page is fetched from it, D-043).
- The deployment environment never holds `DATABASE_URL_ADMIN` or `DATABASE_URL_OPERATOR`.
- Delete the branch with the preview.

## 5. Cutover (owner approval; there is no production yet)

When a production release is approved (docs/06), in this order:

1. Create a Neon restore point (snapshot or a named branch `pre-cutover-<date>`) of the production branch.
2. Run `pnpm db:migrate` against the production branch (no seed, no fixtures: `pnpm data:guard` must pass with `DEMO_MODE=false`).
3. Set the production environment: `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP`, `DATABASE_URL_AUTH` (pooled), `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ABUSE_HMAC_SECRET`, Turnstile keys, SMTP, `NEXT_PUBLIC_SITE_URL` (docs/AUTH.md "Production configuration").
4. Deploy, then run §3's `auth:verify` and the sign-in and MFA checks against production.
5. Grant the first admin with `pnpm roles grant` from the operator's shell; the admin enrols with the set-up code (docs/ROLES.md).

## 6. Rollback

Written before any cutover, as ticket 88 requires.

- **App:** redeploy the previous production build (the host keeps it), or `but` revert the lane and redeploy. The previous build's environment must be kept until the new release is accepted.
- **Database:** migrations are forward-only. To undo one, restore the production branch to the §5 restore point (Neon branch restore or point-in-time restore) and redeploy the matching build. Rows written after the restore point are lost; export `nominations` and `audit_events` written since then first (`psql … \copy`) and record them.
- **Development branches:** delete and recreate from `main`, then §2.
- **Back to Supabase:** not a rollback path. No Supabase project holds production data, and the Supabase code is removed (ticket 87); restoring it means reverting the `neon-migration` lane, which needs the owner.
- **Secrets:** rotating `BETTER_AUTH_SECRET` signs everyone out; losing `MFA_ENCRYPTION_KEY` forces `pnpm roles reset-mfa` for every editor and admin. Back both up in the secret store before cutover.

## 7. Local stack and Neon: the differences

| | Local and CI (Docker) | Neon `dev` |
|---|---|---|
| Postgres | 18.6 (`postgres:18-bookworm`) | 18.6 |
| PostGIS / pgTAP | 3.7.0 / 1.3.4 (PGDG) | 3.6.4 / 1.3.3 |
| Migration role | `postgres`, superuser | `neondb_owner`: no superuser, CREATEROLE, BYPASSRLS; it takes membership of the roles it switches to or makes owners (migrations, pgTAP) |
| Login-role passwords | `pnpm db:env` | `pnpm db:passwords` from the operator's `.env.local` |
| Fixtures and demo taxonomy | `pnpm db:reset` | `pnpm db:seed --fixtures-on`, `content:sync --demo-on` |
| Demo mode (ribbon, Turnstile stand-in) | on | off: it needs local databases |
| Connections | direct, `sslmode` off (the db container carries the CA bundle only to reach Neon with `verify-full`) | TLS (`sslmode=verify-full`); app roles through the pooler; round trips of tens of milliseconds, so two tests that loop over many statements allow 30 seconds |
| Mail | Mailpit | Mailpit in these runs; SMTP needs the owner's provider (DP-29) |

## Results

| Date | Step | Command | Exit / result |
|---|---|---|---|
| 2026-11-06 | Verify | `neon me`, `neon orgs list`, `neon projects get orange-unit-66879651` | Prepta (`org-weathered-leaf-88167306`), project `print-maps`, AWS Frankfurt, Postgres 18; the org holds no other project; Neon Managed Auth not configured (`neon config plan`: no changes) |
| 2026-11-06 | 1 | `neon branches create --name dev --parent main` | `br-weathered-haze-b9u9fe8s`, no TTL; `main` untouched |
| 2026-11-06 | 2 | migrate, passwords, seed, content sync (after `neon branches reset dev --parent` once, when 0003's comment changed after it was applied; 0005 applied on top after the second review) | 0001–0005 applied; 22 shops (17 published), 5 places, 36 terms (5 active), exactly as locally; `data:guard` exit 1 listing the fixtures (expected) |
| 2026-11-06 | 3 | pgTAP (`verify-full`) | 58/58, PASS |
| 2026-11-06 | 3 | `pnpm test:integration` | 111/111 (with 0005) |
| 2026-11-06 | 3 | `pnpm test:e2e` (with 0001–0004) | 515 passed, 49 configuration-blocked (above), 136 skipped as E2E-SKIPS |
| 2026-11-06 | 3 | `pnpm auth:verify` against a production build on `dev` | 13/13 |
| — | 3 | browser sign-in, MFA, SMTP, Turnstile on a deployment | PENDING (no deployment authorised; ticket 66) |
