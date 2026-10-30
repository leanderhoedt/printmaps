# 02: Reproducible offline setup, CI workflow and early quality gates

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 01 (Walking skeleton)
**Sources:** FR-050, FR-045, FR-004 · docs/06-QUALITY-AND-OPERATIONS.md (CI acceptance matrix) · ADR-0006 choice 11 (fonts) · TEST-SEAMS ground rules (no ambient network), §5 commands · spec §8 scenario 13 · D-033 (incremental security, accessibility, performance and browser checks)

**What to build:** A new contributor goes from a clean checkout to green checks without network access, and every later ticket inherits automated security, accessibility, performance and cross-browser gates from day one instead of waiting for a final audit.

**Demo:** In a fresh clone with the network off for the build: follow the README local install; then `pnpm check` and `pnpm test:e2e`.

## Boundaries
- **In:** Fonts through `next/font/local` with the OFL files (no network at build time); `.env.example` naming every variable in docs/03 "Config and environment"; README local-install path (Docker, Supabase local, migrate, seed, check, build, e2e); a CI workflow file running format, lint, typecheck, unit, integration on a disposable database, build, e2e with axe, dependency audit and secret scan; Playwright WebKit (mobile) and Firefox projects for specs tagged as journeys; a first-load JavaScript budget for public routes that fails on regressions.
- **Out:** Production environment validation (66), Lighthouse measurement (65).

## Owner blockers
- Production only: a git remote for CI runs (IMPLEMENTATION-PATH §3): the workflow is committed but cannot run until one exists. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [ ] `next build` succeeds with the network disabled.
- [ ] Following the README in a fresh clone reproduces database, migrations, seed, `pnpm check`, build and e2e (scenario 13); commands and exit codes are recorded in STATUS.
- [ ] `.env.example` lists every variable from docs/03 with a comment and no secret values.
- [ ] The CI workflow runs the docs/06 matrix (format, lint, types, unit, integration, e2e + axe, build, dependency audit, secret scan) against a disposable database.
- [ ] Playwright has WebKit-mobile and Firefox projects; journey-tagged specs run on them and the existing design-system suite still passes.
- [ ] A budget script fails when first-load JS of a public route exceeds the recorded baseline plus tolerance; the baseline is documented.
- [ ] Dependency audit and secret scan run locally through `pnpm` scripts and report no high or critical issue (or documented exceptions).

## Verification
- Run the README path in a fresh clone (build offline); record exit codes.
- Validate the workflow file syntax.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
