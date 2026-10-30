# 59: Personal-data access export

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 39 (Claim decisions), 47 (Removal and privacy requests)
**Sources:** FR-052 (6) · docs/05 data subject rights

**What to build:** When someone asks what the atlas holds about them, an admin exports everything linked to their email, and nothing about anyone else.

**Demo:** Export the personal data for the fixture owner email in /admin.

## Boundaries
- **In:** An admin-only (MFA) export by email covering account, claims, submissions, consents, memberships and notification records as a machine-readable file, with an audit event.
- **Out:** Deletion (61).

## Acceptance criteria
- [ ] The export for U-OWNER1 contains their data and nobody else's (test).
- [ ] An audit event is recorded.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S9 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
