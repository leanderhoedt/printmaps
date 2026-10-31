# 81: Baseline schema and security model on plain Postgres

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 80
**Sources:** D-044 · ADR-0008 §3 · ADR-0005 · ADR-0007 · FR-011, FR-014, FR-019, FR-049, FR-053.1, FR-054 · TEST-SEAMS S4

**What to build:** The whole database (shops, places, taxonomy, nominations, roles, memberships, audit, staff factors, projections, ranking) runs on plain Postgres + PostGIS with explicit least-privilege login roles instead of Supabase's anon, authenticated and service roles.

**Demo:** `pnpm db:reset` builds everything from the baseline; `pnpm test:db` proves the public role reads only the projections and the ranking function, and no role can write role assignments.

## Boundaries
- **In:** the ported baseline migration (every table, view, function, trigger, constraint and index of the eleven Supabase migrations), roles `atlas_public`, `atlas_app`, `atlas_operator` (login) and `projection_reader`, `ranking_reader` (NOLOGIN), grants and RLS as in ADR-0008's table, the seed and fixtures, the pgTAP suite ported and extended with negative-access tests for every role (including the `ranking_reader` least-privilege review).
- **Out:** Better Auth tables (83), staff MFA tables' new shape (84).

## Acceptance criteria
- [ ] Every pgTAP property of the Supabase suite holds on the new roles (projection column allowlists, function allowlist, no SECURITY DEFINER owned by a role that bypasses RLS, published-only, private points never public, contact provenance, catalogue numbers, ranking oracle).
- [ ] `ranking_reader` reads only what ranking needs and cannot log in or write (negative tests).
- [ ] The schema has no reference to `auth.uid()`, `auth.jwt()`, `anon`, `authenticated`, `service_role` or Supabase schemas.
- [ ] Rollback documented for the baseline.

## Verification
- `pnpm test:db` with the ported and new pgTAP files; a diff of the old and new object lists, recorded.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
