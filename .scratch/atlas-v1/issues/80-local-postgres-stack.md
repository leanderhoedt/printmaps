# 80: Local Postgres + PostGIS stack, migration runner and scripts

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 79
**Sources:** D-044 · ADR-0008 §1 · ADR-0002 · docs/06

**What to build:** One command starts a local Postgres with PostGIS and pgTAP plus a mail catcher, applies version-controlled migrations and seeds, so development and CI no longer need the Supabase CLI.

**Demo:** `pnpm bootstrap` on a clean machine: containers up, migrations applied, seed loaded, `.env.local` written; `pnpm db:migrate` twice changes nothing the second time.

## Boundaries
- **In:** `compose.yaml` (Postgres 17 + PostGIS 3.5 + pgTAP image, Mailpit), `db/migrations/` and a runner recording file name and checksum (refuses an edited applied file), `pnpm db:start|stop|reset|migrate|env|types`, `pnpm test:db` through `pg_prove`, generated row types.
- **Out:** the schema itself (81).

## Acceptance criteria
- [ ] `pnpm bootstrap` works from a fresh clone with only Docker and Node 24.
- [ ] An applied migration that is edited makes the runner fail with its file name.
- [ ] `pnpm test:db` runs pgTAP files against the local database and fails on a failing test.
- [ ] No Supabase CLI command remains in these scripts.

## Verification
- A fresh-clone run with exit codes recorded; a negative test for an edited migration.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
