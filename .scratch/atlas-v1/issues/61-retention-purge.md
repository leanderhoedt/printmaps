# 61: Retention schedule and purge job

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 39 (Claim decisions), 47 (Removal and privacy requests), 50 (Media upload and moderation), 53 (Claim evidence documents)
**Sources:** FR-051 (1–6) · docs/05 retention · TEST-SEAMS S9 · spec §8 scenario 14

**What to build:** Personal data is kept only as long as needed, then removed or pseudonymised automatically and provably.

**Demo:** Run the purge with the injected clock in the test suite and read the counts-only log.

## Boundaries
- **In:** `docs/operations/RETENTION.md` listing every personal-data class and period (claim evidence 90 days after decision, rejected submissions 180 days, abuse fingerprints 24 hours, notification emails 30 days after the last notice, unapproved media drafts 30 days, audit events kept pseudonymised); inactive owner accounts (notice after 23 months, deletion 30 days later unless they sign in; memberships end and audit actors are pseudonymised); `purge(now)` over database rows and storage objects; idempotent; counts-only logs; the scheduled job definition in the repo.
- **Out:** Activating the scheduler on hosting (66).

## Acceptance criteria
- [ ] With an injected clock, period − 1 s survives and period + 1 s is gone, for every class (scenario 14).
- [ ] A second run changes nothing.
- [ ] Purged rows keep a stable pseudonym and no email or IP remains (test).
- [ ] Logs contain counts only.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S9 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 07 (Claude, 2026-10-31):** purge `sign_in_requests` rows older than an hour on a schedule (today they go only on the next sign-in request), and unconfirmed `auth.users` accounts that never signed in, after the 60-minute link has expired. Access logs keep sign-in link URLs, which carry the address: set their retention (docs/AUTH.md).
- **Hand-off from ticket 10 (Claude, 2026-10-31):** `audit_events` keeps the operator's name in `actor`, and in `details.before.granted_by` for a changed role or membership. FR-051's pseudonymisation of audit events must cover both.
- **Hand-off from ticket 26 (Claude, 2026-10-31):** purge `nomination_requests` (per-IP and per-address HMAC keys) older than an hour on a schedule; today they go only on the next nomination. Set the retention of `consents` (the visitor's address for updates about one suggestion) and of rejected `submissions`.
- **Hand-off from ticket 47 (Claude, 2026-11-09):** `reports.requester_email` holds a removal or privacy requester's address (and an owner's account address for their removal request), kept only to send the decision notice. FR-051 "notification emails: 30 days after the last notice": purge it 30 days after the request is decided (or after its last resend from `/admin/reports/[id]`), and keep the decision and its audit events.
