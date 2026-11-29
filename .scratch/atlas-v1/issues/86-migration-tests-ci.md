# 86: Tests, CI and tooling on the new stack

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
**Blocked by:** 84
**Sources:** D-044 · ticket 02 · docs/06 · TEST-SEAMS

**What to build:** Every gate runs on the new stack from a fresh clone and in CI, so the regression suite proves parity before Supabase goes.

**Demo:** A fresh clone runs `pnpm bootstrap`, `pnpm check`, `pnpm test:integration`, `pnpm test:db`, `pnpm test:e2e`, `pnpm budget` and `pnpm secrets:scan` with exit 0.

## Boundaries
- **In:** `.github/workflows/ci.yml`, Playwright's web server env, the integration config, `db:advisors` replaced by pgTAP security checks, `pnpm auth:verify`, README "Local development", E2E-SKIPS updated.
- **Out:** hosted checks (88).

## Acceptance criteria
- [x] The fresh-clone run is recorded with exit codes (Comments).
- [x] CI runs the same scripts with the Docker stack (`.github/workflows/ci.yml`; not run on a hosted runner, see Comments).
- [x] No test is skipped or weakened to pass; any changed assertion is listed in LANE-LOG with its reason.

## Verification
- The fresh-clone run; a CI dry run if a runner is available, otherwise documented.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Fresh-copy run, 2026-10-31 (Claude, Node 24.14.1, lane tip `e7fc337`, without the owner's uncommitted `neon.ts`):** every tracked and new file of the lane copied into an empty scratch directory (no `node_modules`, `.next` or `.env.local`), then: `pnpm install --frozen-lockfile` 0 · `pnpm bootstrap` 0 · `pnpm check` 0 (253 unit) · `pnpm test:integration` 0 (104) · `pnpm test:db` 0 (50 pgTAP, PASS) · `pnpm test:e2e` 0 (564 passed, 136 skipped) · `pnpm budget` 0. `gitleaks dir` over the copy found 11 hits, all generated and untracked: Next's per-build preview and Server Action keys in `.next/` server output and the local secrets in `.env.local`; none in a tracked file. `pnpm secrets:scan` (git history) runs on the workspace before landing.
- **CI:** the workflow runs `pnpm bootstrap` and the same gates on GitHub's Ubuntu runner with Docker. Not run on a runner yet (no push without the owner); the fresh-copy run above is the dry run.
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
