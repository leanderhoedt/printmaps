# 80: Local Postgres + PostGIS stack, migration runner and scripts

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
**Blocked by:** 79
**Sources:** D-044 · ADR-0008 §1 · ADR-0002 · docs/06

**What to build:** One command starts a local Postgres with PostGIS and pgTAP plus a mail catcher, applies version-controlled migrations and seeds, so development and CI no longer need the Supabase CLI.

**Demo:** `pnpm bootstrap` on a clean machine: containers up, migrations applied, seed loaded, `.env.local` written; `pnpm db:migrate` twice changes nothing the second time.

## Boundaries
- **In:** `compose.yaml` (Postgres 17 + PostGIS 3.5 + pgTAP image, Mailpit), `db/migrations/` and a runner recording file name and checksum (refuses an edited applied file), `pnpm db:start|stop|reset|migrate|env`, `pnpm test:db` through `pg_prove`. Row types (`db:types`) move to ticket 82 with the queries that use them.
- **Out:** the schema itself (81).

## Acceptance criteria
- [x] `pnpm bootstrap` works from a fresh clone with only Docker and Node 24. (fresh-copy run, ticket 86 comments: `pnpm bootstrap` 0)
- [x] An applied migration that is edited makes the runner fail with its file name.
- [x] `pnpm test:db` runs pgTAP files against the local database and fails on a failing test. (51 tests PASS; exit 1 with `Result: FAIL` when an allowlist differed (2026-11-01, LANE-LOG `neon-migration`))
- [x] No Supabase CLI command remains in these scripts (`db:types` and `db:advisors` go in 82 and 86). (`tests/unit/env-example.test.ts` "no Supabase dependency")

## Verification
- A fresh-clone run with exit codes recorded; a negative test for an edited migration.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Progress (Claude, 2026-10-31, Node 24.14.1):** `compose.yaml` (Postgres 17.11 from the official multi-architecture image with PGDG's PostGIS 3.7.0 and pgTAP 1.3.4, Mailpit v1.31.3; ports 55432, 55025, 55125 beside the old stack's); `scripts/db.ts` (`migrate`, local-only `reset` and `env`, `test` through `pg_prove`); `tests/integration/db-migrate.test.ts` red then green (3: order and once, edited file refused by name, failing file rolled back). `postgis/postgis` has no arm64 image, hence the official image plus packages. Neon's PostGIS version is checked in ticket 88 (local 3.7.0). The fresh-clone criteria close when 81 provides the baseline and seed.
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
