# 82: Server data access on pg: public reads, nominations and caching

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 81
**Sources:** D-044 · ADR-0007 · ADR-0008 §2 · FR-006, FR-010, FR-011, FR-013, FR-015, FR-019, FR-020, FR-046, FR-048 · TEST-SEAMS S1, S2, S6

**What to build:** Every page and action reads and writes through `pg` pools bound to the least-privileged role for its job, with the same results, caching and fail-closed behaviour as today.

**Demo:** Explore, a profile, the 404 for an unpublished slug and a nomination all work on the new stack with the existing e2e tests unchanged.

## Boundaries
- **In:** `lib/db` (pools per role, typed queries, timeouts as ADR-0007 F8), ports of `lib/shops/*`, `lib/discovery/*`, `lib/gazetteer.ts`, `lib/nominations.ts`, `scripts/content-sync.ts`, `scripts/data-guard.ts`, Proxy's listing check; the public read boundary test rewritten for the new roles.
- **Out:** auth and sessions (83), staff MFA (84).

## Acceptance criteria
- [ ] Existing integration and e2e tests for explore, profile, share, nominations, gazetteer and taxonomy pass unchanged in intent.
- [ ] No browser bundle contains a database URL or credential (bundle scan).
- [ ] Each query runs under the role ADR-0008 assigns; a test proves `atlas_public` cannot read `shops` or write anything.

## Verification
- `pnpm test:integration`, `pnpm test:e2e`, the bundle secret scan.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
