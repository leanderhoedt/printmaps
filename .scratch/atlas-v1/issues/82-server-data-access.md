# 82: Server data access on pg: public reads, nominations and caching

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 81
**Sources:** D-044 · ADR-0007 · ADR-0008 §2 · FR-006, FR-010, FR-011, FR-013, FR-015, FR-019, FR-020, FR-046, FR-048 · TEST-SEAMS S1, S2, S6

**What to build:** Every page and action reads and writes through `pg` pools bound to the least-privileged role for its job, with the same results, caching and fail-closed behaviour as today.

**Demo:** Explore, a profile, the 404 for an unpublished slug and a nomination all work on the new stack with the existing e2e tests unchanged.

## Boundaries
- **In:** `lib/db` (pools per role, typed queries, timeouts as ADR-0007 F8), ports of `lib/shops/*`, `lib/discovery/*`, `lib/gazetteer.ts`, `lib/nominations.ts`, `scripts/content-sync.ts`, `scripts/data-guard.ts`, Proxy's listing check; the public read boundary test rewritten for the new roles.
- **Out:** auth and sessions (83), staff MFA (84).

## Acceptance criteria
- [x] Existing integration and e2e tests for explore, profile, share, nominations, gazetteer and taxonomy pass unchanged in intent. (`pnpm test:integration` 0 (108), `pnpm test:e2e` 0 (564 passed))
- [x] No browser bundle contains a database URL or credential (bundle scan). (`tests/e2e/shop-profile.spec.ts` bundle scan covers every `DATABASE_URL_*` password and the server secrets)
- [x] Each query runs under the role ADR-0008 assigns; a test proves `atlas_public` cannot read `shops` or write anything. (`tests/integration/authorization.test.ts` (S4) and `db/tests/public_access.test.sql` allowlists)

## Verification
- `pnpm test:integration`, `pnpm test:e2e`, the bundle secret scan.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Progress (Claude, 2026-10-31, Node 24.14.1):** `lib/db/pool.ts` (pools for `atlas_public` and `atlas_app`, 2-second statement timeout, 5-second connect, dates as text); `lib/db/types.ts` hand-written enums checked against the schema (`tests/integration/db-types.test.ts`, replaces `db:types`); ported `lib/gazetteer.ts`, `lib/shops/profile.ts`, `lib/shops/listing-status.ts`, `lib/discovery/search.ts` (no paging needed without PostgREST's row cap), `lib/nominations.ts`, `app/add-shop/actions.ts`, `scripts/content-sync.ts` and `scripts/data-guard.ts` (migration owner's connection), `lib/demo-mode.ts` (checks the database URLs). Tests ported (each red on the old client, green on the new): integration discovery 7, fixtures 7, gazetteer 17, nominations 13, public read boundary 4 (REST-only checks dropped: there is no browser-facing database API; the bundle scan now covers every database password and server secret), taxonomy sync 18, db-types 1; e2e explore, profile, shop-profile, share and add-shop pass on the new database (292 passed). The auth modules keep the old generated types in `lib/db/supabase-types.ts` until tickets 83–84 (deleted in 87).
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
