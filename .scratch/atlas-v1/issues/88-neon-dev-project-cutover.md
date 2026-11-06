# 88: Neon development project, cutover and rollback runbook

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
**Blocked by:** 87
**Sources:** D-044 · ADR-0008 · docs/06 release rules · owner message §2, §7, §8

**What to build:** A dedicated Neon development project for Print Shop Atlas runs the migrations, PostGIS and the hosted checks, and a runbook says exactly how to cut over and how to roll back, without touching production or PREPTA.

**Demo:** `pnpm db:migrate` against the Neon development branch succeeds; the hosted checklist runs with recorded results; the runbook is reviewed.

## Boundaries
- **In:** the dedicated project (in the organisation the owner names), PostGIS enabled, login roles and their passwords stored outside the repo, migrations and seed (fixtures only on development branches), the hosted MFA and auth checks, connection pooling settings, branch-per-preview notes, cutover and rollback steps.
- **Out:** production deployment, live credentials, deleting Supabase resources (owner only).

## Acceptance criteria
- [x] The project exists in the organisation the owner chose, separate from PREPTA; no PREPTA project is read or changed. (`print-maps` in Prepta, D-048; its own branches and credentials; the org holds no other project; nothing organisation-wide changed; Ella never used.)
- [x] Migrations, pgTAP and the auth checks pass against the Neon development branch, with results recorded (not claimed without running). (docs/review/NEON-CUTOVER.md "Results": 0001–0005, pgTAP 58/58, integration 111/111, e2e 515 passed with 49 configuration-blocked runs listed, `auth:verify` 13/13.)
- [x] The rollback procedure restores the previous release and data path, and is written before any cutover (NEON-CUTOVER §6).

## Verification
- The hosted run's commands and exit codes in LANE-LOG; the runbook in `docs/review/NEON-CUTOVER.md`.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Done 2026-11-06 for the development branch** (owner ruling 2026-11-06: org Prepta, project `print-maps`, development branch authorised, production not). Lanes `neon-tooling`, `auth-db-role` and `t88-neon-dev` (LANE-LOG). The privilege review the owner asked for (§5) became D-047: Better Auth's own role, and factor registration only through the set-up code (migrations 0003, 0004).
- **Handed to ticket 66 (production readiness):** browser sign-in and MFA, SMTP and Turnstile on a deployment (docs/AUTH.md hosted checklist), the production branch, its credentials and who holds the operator's, and NEON-CUTOVER §§4–5. Nothing was deployed and no live credential was switched.
