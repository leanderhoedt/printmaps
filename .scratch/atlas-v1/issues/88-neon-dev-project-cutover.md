# 88: Neon development project, cutover and rollback runbook

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** needs-info
**Blocked by:** 87
**Sources:** D-044 · ADR-0008 · docs/06 release rules · owner message §2, §7, §8

**What to build:** A dedicated Neon development project for Print Shop Atlas runs the migrations, PostGIS and the hosted checks, and a runbook says exactly how to cut over and how to roll back, without touching production or PREPTA.

**Demo:** `pnpm db:migrate` against the Neon development branch succeeds; the hosted checklist runs with recorded results; the runbook is reviewed.

## Boundaries
- **In:** the dedicated project (in the organisation the owner names), PostGIS enabled, login roles and their passwords stored outside the repo, migrations and seed (fixtures only on development branches), the hosted MFA and auth checks, connection pooling settings, branch-per-preview notes, cutover and rollback steps.
- **Out:** production deployment, live credentials, deleting Supabase resources (owner only).

## Acceptance criteria
- [ ] The project exists in the organisation the owner chose, separate from PREPTA; no PREPTA project is read or changed.
- [ ] Migrations, pgTAP and the auth checks pass against the Neon development branch, with results recorded (not claimed without running).
- [ ] The rollback procedure restores the previous release and data path, and is written before any cutover.

## Verification
- The hosted run's commands and exit codes in LANE-LOG; the runbook in `docs/review/NEON-CUTOVER.md`.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
