# Neon: development project, cutover and rollback (ticket 88)

D-044, ADR-0008, docs/06 release rules. Written 2026-10-31, **before any cutover**. Nothing here has been run against Neon yet: every hosted step below is PENDING until its result is recorded in LANE-LOG and STATUS.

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

```sh
# Direct (unpooled) connection for DDL; the migration runner records each file with a checksum.
DATABASE_URL_ADMIN='postgresql://neondb_owner:…@ep-….neon.tech/neondb?sslmode=require' pnpm db:migrate
```

- The baseline creates the extensions (`postgis`, `unaccent`, `pgcrypto` in schema `extensions`) and the roles `projection_reader`, `ranking_reader` (no login) and `atlas_public`, `atlas_app`, `atlas_operator` (login, no password yet). If Neon refuses an extension or a role attribute, stop and record it; do not edit an applied migration.
- Give each login role a long random password, stored only in the secret store and the deployment's environment:
  `alter role atlas_public password '…'; alter role atlas_app password '…'; alter role atlas_auth password '…'; alter role atlas_operator password '…';`
  (`pnpm db:reset` and `db:env` refuse non-local hosts on purpose.)
- Fixtures on `dev` only, never `main`: `psql "$DATABASE_URL_ADMIN" -f db/seed.sql`, then `DATABASE_URL_ADMIN=… pnpm content:sync` and `pnpm data:guard` (the guard must report the labelled fixtures and nothing else).

## 3. Hosted checks on `dev` (results recorded, not claimed)

| Check | Command | Pass |
|---|---|---|
| Security model | `pg_prove -d "$DATABASE_URL_ADMIN" db/tests/*.sql` (needs `pgtap` on Neon; if unavailable, record it and run the S4 integration suite instead) | 50 tests, `Result: PASS` |
| S4 boundary and auth rules | `.env.local` pointed at the `dev` branch (`DATABASE_URL_*` per role), `pnpm test:integration` | exit 0 |
| PostGIS parity | the discovery and gazetteer suites inside `pnpm test:integration` (distance order, coverage, place search) | exit 0 |
| Pooled connections | the app's `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP` and `DATABASE_URL_AUTH` use Neon's pooled host (`-pooler`); one page load and one sign-in through a preview | no "prepared statement" or timeout errors in the logs |
| Endpoints and cookies | `AUTH_VERIFY_URL=<preview origin> pnpm auth:verify` | 13 checks, 0 failed |
| Sign-in and MFA | docs/AUTH.md "Verification", hosted checklist | each box ticked with date |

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

## Results

| Date | Step | Command | Exit / result |
|---|---|---|---|
| — | — | Not run: waiting for the owner's Neon organisation (owner input 1) | PENDING |
