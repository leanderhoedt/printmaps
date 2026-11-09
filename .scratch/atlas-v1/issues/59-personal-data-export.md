# 59: Personal-data access export

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** done
**Blocked by:** 39 (Claim decisions), 47 (Removal and privacy requests)
**Sources:** FR-052 (6) · docs/05 data subject rights

**What to build:** When someone asks what the atlas holds about them, an admin exports everything linked to their email, and nothing about anyone else.

**Demo:** Export the personal data for the fixture owner email in /admin.

## Boundaries
- **In:** An admin-only (MFA) export by email covering account, claims, submissions, consents, memberships and notification records as a machine-readable file, with an audit event.
- **Out:** Deletion (61).

## Acceptance criteria
- [x] The export for U-OWNER1 contains their data and nobody else's (test).
- [x] An audit event is recorded.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S9 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane `t59-data-export` (Claude, 2026-11-09, Node 24.14.1). Evidence:**
  - **The export:** migration 0025 `personal_data_export(actor, token, address)`, run as `data_exporter` (no login, a row policy and column grant per table), for a stepped-up admin only (checked in Proxy, the route and the database). It returns one JSON document: the account, sign-in methods, sessions (IP address and browser), pending sign-in links (dates), activity, roles, second-factor and set-up-code dates (never secrets), listings managed and listings showing the address as public email, claims with the claimant's own notes and consents, owner proposals and requests, removal or privacy requests from the address, nominations with the nominator's own text and update address, notice dates, and the audit actions naming the account. Staff notes, the deciding editor, tokens, secrets and other people's data stay out; so do the hour-long rate-limit fingerprints.
  - **For U-OWNER1, and nobody else's:** `tests/integration/privacy-export.test.ts` (their listing, claim notes, request, nomination; no co-owner, other claimant, staff note, deciding editor, session token or factor secret; the exact top-level keys; an address with no account; editors and forged sessions refused; malformed addresses refused).
  - **Audit:** `privacy.exported` with the account found (or none) and never the address (test).
  - **Admin page and download:** `/admin/privacy` (admins only; Proxy answers 404 to editors), a same-origin POST to `/admin/privacy/export` answering a dated JSON attachment, `no-store`; `tests/e2e/privacy-export.spec.ts`.
- **FR states:** FR-052.6 done. Identity check before sending is the admin's (the page says so); legal review of what staff notes to disclose: D-010.
