# 61: Retention schedule and purge job

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** done
**Blocked by:** 39 (Claim decisions), 47 (Removal and privacy requests) (tickets 50 and 53 extend the purge to their stored files)
**Sources:** FR-051 (1–6) · docs/05 retention · TEST-SEAMS S9 · spec §8 scenario 14

**What to build:** Personal data is kept only as long as needed, then removed or pseudonymised automatically and provably.

**Demo:** Run the purge with the injected clock in the test suite and read the counts-only log.

## Boundaries
- **In:** `docs/operations/RETENTION.md` listing every personal-data class and period (claim evidence 90 days after decision, rejected submissions 180 days, abuse fingerprints 24 hours, notification emails 30 days after the last notice, unapproved media drafts 30 days, audit events kept pseudonymised); inactive owner accounts (notice after 23 months, deletion 30 days later unless they sign in; memberships end and audit actors are pseudonymised); `purge(now)` over database rows and storage objects; idempotent; counts-only logs; the scheduled job definition in the repo.
- **Out:** Activating the scheduler on hosting (66).

## Acceptance criteria
- [x] With an injected clock, period − 1 s survives and period + 1 s is gone, for every class (scenario 14).
- [x] A second run changes nothing.
- [x] Purged rows keep a stable pseudonym and no email or IP remains (test).
- [x] Logs contain counts only.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S9 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 07 (Claude, 2026-10-31):** purge `sign_in_requests` rows older than an hour on a schedule (today they go only on the next sign-in request), and unconfirmed `auth.users` accounts that never signed in, after the 60-minute link has expired. Access logs keep sign-in link URLs, which carry the address: set their retention (docs/AUTH.md).
- **Hand-off from ticket 10 (Claude, 2026-10-31):** `audit_events` keeps the operator's name in `actor`, and in `details.before.granted_by` for a changed role or membership. FR-051's pseudonymisation of audit events must cover both.
- **Hand-off from ticket 26 (Claude, 2026-10-31):** purge `nomination_requests` (per-IP and per-address HMAC keys) older than an hour on a schedule; today they go only on the next nomination. Set the retention of `consents` (the visitor's address for updates about one suggestion) and of rejected `submissions`.
- **Hand-off from ticket 47 (Claude, 2026-11-09):** `reports.requester_email` holds a removal or privacy requester's address (and an owner's account address for their removal request), kept only to send the decision notice. FR-051 "notification emails: 30 days after the last notice": purge it 30 days after the request is decided (or after its last resend from `/admin/reports/[id]`), and keep the decision and its audit events.
- **Lane `t61-retention-purge` (Claude, 2026-11-09, Node 24.14.1). Evidence per criterion:**
  - **Injected clock, every class:** migration 0023 `retention_purge(at)` (the database's clock by default; an earlier `at` for tests; a later one refused, 22023). `tests/integration/retention.test.ts` checks period − 1 s and + 1 s for fingerprints (1 hour, the rate-limit window), sign-in tokens, sessions and set-up codes (at expiry), unconfirmed accounts (24 hours), nomination addresses (30 days after the rejection or the live notice; 180 days for an approval never published), rejected nominations (180 days), requester addresses (30 days after the last notice, `reports.notice_at`), claim notes (90 days after the decision), and inactive owner accounts (a notice after 23 months, deletion 30 days later; a refreshed session cancels it).
  - **Second run:** "a second run at the same clock changes nothing".
  - **Stable pseudonym, no email or IP:** `forget_account` releases memberships (the label goes with the last owner), deletes the account (its sessions and IP addresses with it) and rewrites every audit event naming it to one fresh pseudonym (test: actor, subject and details carry the same one; nothing names the account). `forget_actor` / `pnpm roles forget-actor` does the same for a departed operator's name (ticket 10's hand-off; system labels, database roles and ids refused).
  - **Counts only:** `lib/retention.ts` logs and answers counts; the released listings go to the route only, which expires their pages (`tests/unit/retention-route.test.ts`).
  - **Migration:** 0023 carries its rollback; the new table has RLS; pgTAP allowlists name `retention_purger`'s columns and privileges and the new functions; the row policies repeat the time limits where a row carries one.
  - **Inputs:** the only new input is the scheduler's `Authorization` header, compared in constant time; without `CRON_SECRET` the route never runs (unit and `tests/e2e/retention.spec.ts`).
  - **Job definition:** `vercel.json` `crons` (hourly), `GET /api/cron/retention`; activation and the secret on the hosting: ticket 66.
- **Results:** see LANE-LOG `t61-retention-purge`.
- **FR states:** FR-051.1–6 done for every personal-data class that exists today. **Storage objects (FR-051.3) and media drafts:** no stored file exists yet; tickets 50 (media drafts) and 53 (claim documents) carry the purge extension as an acceptance criterion each. `docs/operations/RETENTION.md` lists every class.
