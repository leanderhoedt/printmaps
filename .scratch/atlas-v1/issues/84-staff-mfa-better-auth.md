# 84: Staff MFA, set-up codes and admin guard on the new stack

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 83
**Sources:** D-044 · D-043 (approved with conditions) · D-046 · ADR-0008 §4 · FR-053.3–7 · TEST-SEAMS S4 · scenario 16

**What to build:** Editors and admins step up their magic-link session with an authenticator code before any admin page or action, with every ticket 16 guarantee kept and the outage ruling added.

**Demo:** The ticket 16 e2e scenario passes on the new stack; stopping the database while an admin is signed in gives a 503, while a signed-out visitor still gets the 404.

## Boundaries
- **In:** app-owned TOTP (secrets encrypted with `MFA_ENCRYPTION_KEY`, ±1 step, no code reuse within its window), set-up codes (short-lived, single-use, account-bound, audited), step-up bound to the Better Auth session, 12-hour admin session, `pnpm roles grant|revoke|list|setup-code|reset-mfa` over `atlas_operator`, Proxy's 404/403/503 rules, audit events for sign-ins, codes, registrations, removals, resets and role changes, docs/ROLES.md updated (hand-over channels per D-043's conditions).
- **Out:** queue contents (32, 39).

## Acceptance criteria
- [x] Every ticket 16 acceptance criterion holds on the new stack (unit, integration, e2e ported). (`tests/unit/staff-access.test.ts`, `tests/integration/staff-mfa.test.ts`, `tests/e2e/admin.spec.ts`)
- [x] A TOTP code cannot be used twice within its window (test). (`tests/unit/totp.test.ts` and `staff-mfa.test.ts` "a code works once …" (race and stale read))
- [x] A step-up belongs to one session: another session of the same account is not stepped up (test). (`staff-mfa.test.ts`)
- [x] Verified staff get 503 with retry when the database or auth backend fails; unauthorised visitors get the ordinary 404 (D-046, tests). (`staff-mfa.test.ts`, `tests/integration/proxy-unavailable.test.ts`; a signed-in non-staff account also gets 503 during an outage (documented residual, D-046))
- [x] Every privileged change writes an audit event through code we own (no third-party path changes factors or sessions). (`db/tests/staff_factors.test.sql` (trigger), `staff-mfa.test.ts` (reset), `tests/e2e/admin.spec.ts` (audit trail))

## Verification
- `pnpm test`, `pnpm test:integration`, `pnpm test:db`, `pnpm test:e2e` (admin spec).
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Progress (Claude, 2026-10-31, Node 24.14.1):** app-owned TOTP (`lib/auth/totp.ts`, RFC vectors, ±1 step, a used step refused), secrets sealed with AES-256-GCM (`lib/auth/secret-box.ts`), QR codes drawn on the server (`uqr`, no dependencies); `readStaffSession(auth, db, headers)` reads Better Auth's session, roles, the factor and this session's step-up; the step-up is bound to one session (a second session of the same account is not stepped up; sign-out and reset end it); five code attempts an hour per account and twenty per address; set-up codes via `public.setup_code_valid` and `register_staff_factor`; Proxy answers 503 when the staff check is unavailable (D-046), 404 for non-staff, 403 for staff without a factor, and ends the session after 12 hours; `pnpm roles` on `atlas_operator`. The "finish set-up" state is gone: every factor is ours, so none can appear outside the app. Fixture: U-ADMIN's factor sealed with the local key by `pnpm db:reset`. A bug found by the e2e: account audit events were never written (a parameter used as text and uuid); fixed, and the e2e checks the sequence. Tests: unit (totp 4, secret box 2, staff access 8), integration staff MFA 6 and authorisation 9, pgTAP staff factors 12, e2e admin on Chrome, WebKit and Firefox plus the width sweep.
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
