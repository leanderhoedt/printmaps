# 10: Roles, row-level security and the authorization boundary

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 07 (Magic-link sign-in)
**Sources:** FR-053 (1–2), FR-049, FR-024 (role checks), FR-026 (owner scope) · TEST-SEAMS S4 · docs/03 authorization · docs/05 minimum security controls · spec §8 scenario 5

**What to build:** Every permission is enforced in the database and on the server: roles cannot be granted through the app or user metadata, and public reads only ever see published data.

**Demo:** Run `pnpm test:integration` (S4 matrix); grant a role with the CLI and see the audit event.

## Boundaries
- **In:** A role-assignments table that `anon`, `authenticated` and the request-handling server role cannot write (DB-privilege test); a role-grant CLI over a separate privileged connection (documented); RLS on every table (public reads only through published projections; owner and editor scopes); fixture users U-ADMIN, U-EDITOR, U-OWNER1, U-OWNER2 and U-STRANGER with memberships; an S4 harness using real JWTs.
- **Out:** MFA and the admin UI (16), owner workflows (33 onward).

## Acceptance criteria
- [ ] DB-privilege test: application roles cannot insert, update or delete role assignments.
- [ ] `role=admin` in user metadata confers nothing (test).
- [ ] The CLI grants and revokes roles and writes an audit event.
- [ ] For anon, stranger, owner and editor JWTs, every table's read/write matrix matches the documented policy (S4); a stranger cannot modify another owner's shop through a direct API call (scenario 5).
- [ ] Public reads never return unpublished rows or private columns.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S4 integration suite.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 05 (Claude, 2026-10-31):**
  - `shops_place_check` validates every shop write with the writer's rights (security invoker, D-034). It reads `places` and `coverage_areas`.
  - `coverage_areas` has RLS with no policy and no grant, so today only the service role and postgres can read it.
  - A role that writes shops under RLS (editors) needs SELECT on `coverage_areas` and a policy. Without the grant, every shop write fails with 42501 (permission denied); with the grant but no policy, every map point fails with "outside the coverage countries".
- **Hand-off from D-037 (Claude, 2026-10-31):** the owner asked for tests of unauthorised attempts to modify listings. A first test (a newly registered owner's session cannot write `shops`, `shop_capabilities` or `public_shops`) is in `tests/integration/sign-in.test.ts`. The full anon, stranger, owner and editor matrix belongs here.
