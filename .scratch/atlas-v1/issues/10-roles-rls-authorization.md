# 10: Roles, row-level security and the authorization boundary

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 07 (Magic-link sign-in)
**Sources:** FR-053 (1–2), FR-049, FR-024 (role checks), FR-026 (owner scope) · TEST-SEAMS S4 · docs/03 authorization · docs/05 minimum security controls · spec §8 scenario 5

**What to build:** Every permission is enforced in the database and on the server: roles cannot be granted through the app or user metadata, and public reads only ever see published data.

**Demo:** Run `pnpm test:integration` (S4 matrix); grant a role with the CLI and see the audit event.

## Boundaries
- **In:** A role-assignments table that `anon`, `authenticated` and the request-handling server role cannot write (DB-privilege test); a role-grant CLI over a separate privileged connection (documented); RLS on every table (public reads only through published projections; owner and editor scopes); fixture users U-ADMIN, U-EDITOR, U-OWNER1, U-OWNER2 and U-STRANGER with memberships; an S4 harness using real JWTs.
- **Out:** MFA and the admin UI (16), owner workflows (33 onward).

## Acceptance criteria
- [x] DB-privilege test: application roles cannot insert, update or delete role assignments.
- [x] `role=admin` in user metadata confers nothing (test).
- [x] The CLI grants and revokes roles and writes an audit event.
- [x] For anon, stranger, owner and editor JWTs, every table's read/write matrix matches the documented policy (S4); a stranger cannot modify another owner's shop through a direct API call (scenario 5).
- [x] Public reads never return unpublished rows or private columns.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S4 integration suite.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 05 (Claude, 2026-10-31):**
  - `shops_place_check` validates every shop write with the writer's rights (security invoker, D-034). It reads `places` and `coverage_areas`.
  - `coverage_areas` has RLS with no policy and no grant, so today only the service role and postgres can read it.
  - A role that writes shops under RLS (editors) needs SELECT on `coverage_areas` and a policy. Without the grant, every shop write fails with 42501 (permission denied); with the grant but no policy, every map point fails with "outside the coverage countries".
- **Hand-off from D-037 (Claude, 2026-10-31):** the owner asked for tests of unauthorised attempts to modify listings. A first test (a newly registered owner's session cannot write `shops`, `shop_capabilities` or `public_shops`) is in `tests/integration/sign-in.test.ts`. The full anon, stranger, owner and editor matrix belongs here.
- **Lane `t10-roles-rls` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion** (design: `docs/ROLES.md`):
  - **Role assignments not writable by application roles:** migration `20261031180000_roles_memberships.sql` revokes every write on `role_assignments` from `anon`, `authenticated` and `service_role`. Tests: `supabase/tests/roles.test.sql` (privileges) and `tests/integration/authorization.test.ts` (the service role's insert is refused).
  - **Metadata confers nothing:** the integration test sets `role: admin` in the stranger's user and app metadata; the stranger still has no role row and still cannot write.
  - **CLI with audit event:** `pnpm roles grant|revoke|list` (`scripts/roles.ts`) runs over `ROLES_DATABASE_URL`, a separate privileged connection.
    - Triggers audit every insert, update, delete and truncate of roles and memberships, with the operator as actor.
    - The service role cannot write memberships, and it cannot forge a trigger-written audit row (`db_role`).
    - The CLI never prints its connection string.
    - Tested in pgTAP and in integration.
  - **Fixture accounts and the data guard:** `pnpm data:guard` also reports any fixture account outside the local demo.
  - **S4 matrix with real JWTs:**
    - Fixture accounts U-ADMIN, U-EDITOR, U-OWNER1 (D01), U-OWNER2 (D05) and U-STRANGER are in `supabase/seed.sql`, with roles and memberships.
    - For anon and each account, every insert, update and delete on every table is refused.
    - Scenario 5: a stranger, or the owner, cannot change D01 through the client or a crafted PATCH (403), and D01 is unchanged.
    - Each account reads only its own roles and memberships. The audit log is unreadable.
  - **Public reads:** never an unpublished row or a private column, for anon or any account (integration), with the column allowlist per role in pgTAP.
  - **Migration, RLS:** the rollback is documented (it drops role data; export first). RLS is on, with select-own policies only.
  - **Inputs:** none public; the CLI validates the role and the account.
- **Not here:** the claims table and claim initiation (ticket 33), membership grants by an editor's decision (ticket 39), MFA and admin views (ticket 16). The D-037 hand-offs are in those tickets.
- **FR states:** FR-053.1 and FR-053.2 done (MFA, 053.3–7: ticket 16). FR-024 role checks: the role data and its boundary are done; the server's role-check helper comes with the first editor page (ticket 16). FR-026: owners read only their own membership rows so far; reading their shop's records and proposing edits come with tickets 48 and 34.
- **Ticket 05 hand-off:** still open. No role writes shops under RLS yet, so `coverage_areas` needs no grant. It is passed on to ticket 16.
