# Retention schedule

Ticket 61 (FR-051, docs/05 "Data subject and business rights"). Every class of personal data the atlas keeps, how long,
and what removes it. The periods are FR-051's defaults; changing one is a reviewed change to migration code
(`public.retention_purge`, migration 0023) and to this table together. Legal review of the periods and of the privacy
notice: D-010.

## The job

- `purge(at)` (`lib/retention.ts`) sends the inactivity notices that are due, then runs `public.retention_purge(at)`,
  which removes or pseudonymises exactly what has expired at `at`. Running it twice changes nothing the second time.
- The database refuses a clock later than now (`22023`), so no caller can expire data early; tests pass earlier clocks.
- It logs and answers counts per class only: never an address, an id or a value.
- Schedule: `GET /api/cron/retention`, daily at 03:17 UTC (`vercel.json` `crons`), only with
  `Authorization: Bearer $CRON_SECRET`; without the secret it never runs. Activating it on the hosting is ticket 66.
- Tests: `tests/integration/retention.test.ts` (each class at its period − 1 s and + 1 s, a second run, the log, the
  roles), `tests/e2e/retention.spec.ts` (the route refuses without the secret).

## Classes

| Data | Where | Kept | Then |
|---|---|---|---|
| Abuse fingerprints (keyed hashes of IP and address) | `sign_in_requests`, `nomination_requests` | 24 hours after the request | deleted |
| Sign-in links | `auth.verification` | until they expire (60 minutes) | deleted |
| Sessions (IP address, browser) and their step-ups | `auth.session`, `staff_step_ups` | until they expire (7 days, staff 12 hours) | deleted |
| Staff set-up codes (hashed) | `staff_enrolment_codes` | until they expire | deleted |
| Accounts never confirmed | `auth.user` without a session, role or membership | 24 hours after the request | deleted |
| A visitor's address for updates on a suggestion | `consents` | 30 days after the decision or the "now listed" notice, whichever is later | deleted |
| Suggestions not added | `submissions` (rejected) | 180 days after the decision | deleted |
| A removal or privacy requester's address | `reports.requester_email` | 30 days after the last notice (the decision or a resend: `reports.notice_at`) | cleared; the request and its decision stay |
| Claim evidence (the claimant's notes) | `claims.notes` | 90 days after the decision | cleared; the claim and its decision stay |
| Inactive owner accounts | `auth.user` and everything that cascades from it | a notice after 23 months without signing in (`account_activity`); 30 days later, without a sign-in since | memberships released (the "Owner claimed" label goes with the last owner), the account deleted, audit events pseudonymised |
| Audit events | `audit_events` | kept | when an account is deleted, every event naming it (actor, subject, details) carries one fresh pseudonym instead |

Staff accounts are never deleted for inactivity: the operator manages them (`pnpm roles`, docs/ROLES.md). Audit actors
that are not accounts are role labels (`operator`, `public`, `seed`, `retention` as the nil uuid in release steps).

## Not yet covered (their tickets add their class here and to the job)

- Unapproved media drafts, 30 days: ticket 50 (media uploads).
- Claim evidence documents (stored files), 90 days after the decision: ticket 53.
- One personal detail erased on request, with its earlier stored values: ticket 92.

## Outside the database

- Hosting access logs carry request URLs (sign-in links hold an address until spent): set their retention at deployment
  (ticket 66, docs/AUTH.md).
- Mail provider logs: with the provider's terms (D-010, DP-29).
- Local development (Mailpit, test data): not personal data of anyone real; removed by the test suites.
