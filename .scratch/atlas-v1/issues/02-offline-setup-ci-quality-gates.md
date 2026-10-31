# 02: Reproducible offline setup, CI workflow and early quality gates

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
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
- [x] `next build` succeeds with the network disabled.
- [x] Following the README in a fresh clone reproduces database, migrations, seed, `pnpm check`, build and e2e (scenario 13); commands and exit codes are recorded in STATUS.
- [x] `.env.example` lists every variable from docs/03 with a comment and no secret values.
- [x] The CI workflow runs the docs/06 matrix (format, lint, types, unit, integration, e2e + axe, build, dependency audit, secret scan) against a disposable database.
- [x] Playwright has WebKit-mobile and Firefox projects; journey-tagged specs run on them and the existing design-system suite still passes.
- [x] A budget script fails when first-load JS of a public route exceeds the recorded baseline plus tolerance; the baseline is documented.
- [x] Dependency audit and secret scan run locally through `pnpm` scripts and report no high or critical issue (or documented exceptions).

## Verification
- Run the README path in a fresh clone (build offline); record exit codes.
- Validate the workflow file syntax.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

- **Lane `t02-offline-setup-ci` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **Offline build:**
    - Fonts come through `next/font/local` from `app/fonts`; provenance and OFL licences are in `app/fonts/README.md`.
    - `pnpm build` passes in a macOS sandbox that denies every outbound connection except loopback (`scripts/no-network.sb`). In it, curl exits 7 and Node `fetch` fails with EPERM. Loopback must stay on: Turbopack talks to its loader processes over 127.0.0.1, and with loopback denied the build fails ("binding to a port").
    - The CI mechanism was checked on Linux: a privileged Debian container, `unshare --net`, loopback up. External network was unreachable and the build exited 0.
  - **Fresh clone:** the README commands ran exactly, in a fresh clone of the lane branch. Every step exited 0 (STATUS): `pnpm install --frozen-lockfile`, browsers, `pnpm bootstrap`, `pnpm check` (43 unit), `pnpm test:integration` (15), `pnpm test:db` (13), `pnpm db:advisors`, the offline build, `pnpm budget`, `pnpm test:e2e` (134 passed), `pnpm audit:deps`, `pnpm secrets:scan`.
  - **Environment:** `tests/unit/env-example.test.ts` checks:
    - every variable the code reads is listed (dot, bracket and destructured forms, root configs included);
    - every variable docs/03 names is listed, including `DEMO_MODE=true` spellings, and the README names every one;
    - no value is filled in except three local defaults.
    - Red check: removing two variables fails it. The MFA comment now states that MFA is off until ticket 16.
  - **CI:** `.github/workflows/ci.yml`.
    - Actions are pinned to commit SHAs, checked against their tags by the review; the gitleaks image is pinned by digest.
    - Runs on push, pull request and nightly; it never cancels a run on `main`.
    - It runs `pnpm bootstrap` as the README does, the network-less build with loopback up, the budget, browsers and e2e.
    - `actionlint` 1.7.7 exits 0 on it and flags a deliberately broken file. It has not run on GitHub: owner blocker, no git remote.
  - **Browsers:** projects `webkit-iphone-13` and `firefox-1280x800` run the tests tagged `@journey` (J1, J5 and J6 on the profile and the 404 page). The design-system suite passes, with font family names now taken from the font constants. On WebKit the keyboard test uses Option+Tab, as Safari does.
  - **No ambient network (TEST-SEAMS ground rules):** `tests/e2e/fixtures.ts` aborts any browser request that is not for localhost and fails the test. ESLint stops specs from taking `test` or `expect` straight from `@playwright/test`. Red checks: a throwaway spec that fetched example.com failed, and one that imported `test` directly failed lint.
  - **Budget:** `scripts/js-budget.mjs` (`pnpm budget`) takes every page route and its first-load chunks from Next's `.next/diagnostics/route-bundle-stats.json`: the HTML `<script>` set minus the `noModule` polyfill, which modern browsers never fetch. It sums their gzip size and fails above the tolerance or for a route without a baseline. Baselines are per route in `docs/review/js-budget.json`. `--update` only adds missing routes, so it cannot absorb a regression; `--update-all` rewrites every baseline. Red checks: a lowered baseline and a route without a baseline both exit 1, and after `--update` a lowered baseline stays lowered.
  - **Audit and secrets:**
    - `pnpm audit:deps` reports 1 low (`deepmerge`, through the shadcn CLI) and 1 moderate (`minimatch`, through the shadcn CLI and through ESLint and its TypeScript tooling). Both are development tooling, not in the app's runtime bundle, and neither is high or critical.
    - `pnpm secrets:scan` (gitleaks 8.30.1): no leaks in the history.
  - **Also:** `pnpm db:migrate` applies new migrations without a reset; TEST-SEAMS §5 now lists the real commands; ADR-0006 choice 11 is marked done.
- **FR states:**
  - FR-050 partly done: setup, environment variables, migrations, CI file and seed. The `DEMO_MODE` and published-`is_demo` guards are ticket 06; the deployment checklist is ticket 66.
  - FR-045: budget gate in place.
  - FR-004: keyboard and axe checks now also run on WebKit and Firefox.
