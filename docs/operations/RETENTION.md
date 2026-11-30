# Retention schedule

Ticket 61 (FR-051, docs/05 "Data subject and business rights"). Every class of personal data the atlas keeps, how long,
and what removes it. The periods are FR-051's defaults or shorter; changing one is a reviewed change to
`public.retention_purge` (migration 0023) and to this table together. Legal review of the periods and of the privacy
notice: D-010.

## The job

- `purge(at?)` (`lib/retention.ts`) sends the inactivity notices that are due, then runs `public.retention_purge`,
  which removes or pseudonymises exactly what has expired. Running it twice changes nothing the second time.
- Its clock is the database's (`now()`). Tests pass an earlier instant; the database refuses a later one (`22023`), and
  the row policies repeat the time limits against `now()` where a row carries one (fingerprints, tokens, sessions,
  set-up codes, rejected nominations, claim notes), so no caller can expire data early. The inactivity notice is
  always dated by the database, never by the caller.
- It logs and answers counts per class only: never an address, an id or a value. The listings whose last owner it
  released go back to the route alone, which expires their public pages (`revalidateTag(…, { expire: 0 })`).
- Schedule: `GET /api/cron/retention` at minutes 17 and 47 of every hour (`vercel.json` `schedules`, a Vercel
  Schedule with a path target), only with `Authorization: Bearer $CRON_SECRET`; without the secret it never runs.
  Activating it on the hosting is ticket 66. Why not a Cron Job (owner 2026-11-28, D-082): Vercel's Hobby plan allows
  Cron Jobs once a day only, which would let a fingerprint live up to about 48 hours. Schedules may run hourly or more often
  on Hobby, but always up to 15 minutes late (jitter). Every 30 minutes, a fingerprint lives at most 24 h 45 min,
  under the 25 h an hourly Cron Job allowed. The same file works on Pro. A Schedule in a Preview deployment starts
  inactive: `vercel schedules enable retention --user <id>` for the CLI's deployments (STAGING-CONFIG §2). A run can
  repeat after an outage; `purge` is idempotent. Test: `tests/unit/vercel-config.test.ts`.
- Tests: `tests/integration/retention.test.ts` (each class at its period − 1 s and + 1 s, the inactivity notice and a
  returning owner, an operator's name, a second run, the log, the roles), `tests/unit/retention-route.test.ts` (the
  secret, the answer, the cache), `tests/e2e/retention.spec.ts` (the route refuses without the secret).

## Classes

| Data | Where | Kept | Then |
|---|---|---|---|
| Abuse fingerprints (keyed hashes of IP and address) | `sign_in_requests`, `nomination_requests` | 1 hour, the rate-limit window (FR-051 allows 24 hours) | deleted |
| Sign-in links | `auth.verification` | until they expire (60 minutes) | deleted |
| Sessions (IP address, browser) and their step-ups | `auth.session`, `staff_step_ups` | until they expire (7 days, sliding with use) | deleted |
| Staff set-up codes (hashed) | `staff_enrolment_codes` | until they expire | deleted |
| Accounts never confirmed | `auth.user` without a session, role or membership | 24 hours after the request | deleted |
| A visitor's address for updates on a suggestion | `consents` | 30 days after the visitor heard back: the decision for a rejection, the "now listed" notice for an approval; an approval never published, 180 days after the decision | deleted |
| Suggestions not added | `submissions` (rejected) | 180 days after the decision | deleted |
| A removal or privacy requester's address | `reports.requester_email` | 30 days after the last notice (the decision or a resend, `reports.notice_at`) | cleared; the request and its decision stay |
| Values erased on request (ticket 92, D-052; other personal data and "town only" from 0027): keyed hashes (HMAC-SHA256 of the value's words, with a key only the database holds; since 0053 one per form of the value (D-086): its words as before, and a phone number's international form and its national form when that has 8 digits or more), never the value; a home address's stored point is deleted, not hashed | `erased_details` | as long as the listing: the hash is what stops the value returning (D-052) | deleted with the listing; pseudonymous personal data, listed in a personal-data export for the address (0025, 0026); legal review (D-010) |
| Claim evidence (the claimant's notes) | `claims.notes` | 90 days after the decision | cleared; the claim, its decision and the editors' notes stay as the record of the decision |
| Inactive owner accounts | `auth.user` and what cascades from it | no activity (a sign-in or a session refreshed by use, `account_activity`) for 23 months, then a notice; 30 days later, still without activity | memberships released (the "Owner claimed" label goes with the last owner), the account deleted, audit events pseudonymised |
| Logos and photos not approved (waiting or rejected), with their stored files (ticket 50) | `media_assets` and the media store's private area | 30 days after upload | deleted, row and file, by `media_purge` in its own transaction after the other classes (a failed file deletion keeps the rows for the next run, and the job reports `media_drafts_failed`); an approved image stays until it is withdrawn, when its row and both files go at once |
| Claim evidence documents (ticket 53), with their stored files in the evidence store | `claim_documents` and the evidence store | 90 days after the claim's decision; the row also with the claim or the claimant's account | deleted, row and file, by `claim_documents_purge` in its own transaction after media (a failed file deletion keeps the rows for the next run, and the job reports `claim_documents_failed`); then the job deletes every evidence file older than an hour that no row names (`claim_document_orphans`: a row gone with its account or claim, or an add that failed half way) |
| Privacy removals and their reviews (D-068): the listing, the request (its id until the request is purged), the approving and reviewing staff ids, the review's reason (it may not name an erased value, and is overwritten if one is erased later) | `privacy_removals` | as long as the listing: the record is the lock | deleted with the listing |
| Audit events | `audit_events` | kept (FR-051) | an account's deletion rewrites every event naming it (actor, subject, details) to one fresh pseudonym; a departed operator's name likewise, by `pnpm roles forget-actor`; a value erased on request (ticket 92) is replaced in the reasons of its listing's events |
| Operators' names | `audit_events.actor`, `role_assignments.granted_by`, `shop_memberships.granted_by`, `staff_enrolment_codes.created_by` | while the operator works on the atlas (accountability) | `pnpm roles forget-actor <name>` when they leave (docs/ROLES.md) |

Exceptions, on purpose:

- Staff accounts are never deleted for inactivity: the operator manages them (`pnpm roles`, docs/ROLES.md).
- An account with an open request of its own (an owner's removal request) waits until it is decided.
- Open items keep their personal data until an editor decides them: pending claims (notes), nominations (the update
  address) and removal or privacy requests (the address). Removal and privacy requests carry a due date one month out
  (FR-052); the stale-records queue (ticket 58) shows the others that wait too long.
- System actors in the trail: `public`, `seed`, `operator` (the role, not a person), `retention`, and the nil uuid,
  which stands for this job in membership releases.

## Not yet covered (their tickets add their class here and to the job)

- One personal detail erased on request, with its earlier stored values: ticket 92.

## Outside the database

- Hosting access logs carry request URLs (sign-in links hold an address until spent): set their retention at deployment
  (ticket 66, docs/AUTH.md).
- Mail provider logs: with the provider's terms (D-010, DP-29).
- Local development (Mailpit, test data): no real person's data; the test suites remove what they make.

**Backups and branches.** The database provider (Neon) keeps restorable history for the project's restore window, and a
branch copied from production carries its data. Data deleted or erased by the atlas stays in that history and in such
branches until the window passes or the branch is deleted; the atlas cannot erase it sooner. Branches copied from
production are made only when needed and deleted after use. A restore never goes straight to the live site:
1. Restore into a new branch, which serves nothing yet.
2. From the current database, export everything decided or received in removal and privacy requests since the restore
   point: the requests (with their requester's address while it is kept), the keyed hashes and town-only marks
   (`erased_details`, `shops.location_withheld_at`), and the current, already scrubbed text of the listings they
   concern (the listing, its revisions, requests, claims and suggestions, and the reasons in its audit events).
3. Write that into the restored branch: the hashes and marks, then the scrubbed text over the restored copies; check
   each restored listing's fields with `public.is_erased`, and delete a withheld listing's point.
4. Requests still waiting in the export are waiting again in the branch; an editor decides them.
5. Only then does the branch become the live database. The restore drill (ticket 66) runs this procedure.

