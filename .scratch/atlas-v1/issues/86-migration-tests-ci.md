# 86: Tests, CI and tooling on the new stack

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 84
**Sources:** D-044 · ticket 02 · docs/06 · TEST-SEAMS

**What to build:** Every gate runs on the new stack from a fresh clone and in CI, so the regression suite proves parity before Supabase goes.

**Demo:** A fresh clone runs `pnpm bootstrap`, `pnpm check`, `pnpm test:integration`, `pnpm test:db`, `pnpm test:e2e`, `pnpm budget` and `pnpm secrets:scan` with exit 0.

## Boundaries
- **In:** `.github/workflows/ci.yml`, Playwright's web server env, the integration config, `db:advisors` replaced by pgTAP security checks, `pnpm auth:verify`, README "Local development", E2E-SKIPS updated.
- **Out:** hosted checks (88).

## Acceptance criteria
- [ ] The fresh-clone run is recorded with exit codes.
- [ ] CI runs the same scripts with the Docker stack.
- [ ] No test is skipped or weakened to pass; any changed assertion is listed in LANE-LOG with its reason.

## Verification
- The fresh-clone run; a CI dry run if a runner is available, otherwise documented.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
