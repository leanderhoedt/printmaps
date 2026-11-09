# Roles, memberships and the authorisation boundary

Tickets 10 and 16, FR-053, FR-024, FR-026, docs/03 "Authorization / security", D-034, D-037, D-043.

## Model

| Table | Holds | Who can read | Who can write |
|---|---|---|---|
| `role_assignments` | Editor and admin roles | The server, for the verified account (atlas_app reads; no visitor has database access) | Only `atlas_operator` through `pnpm roles`; never `atlas_public` or `atlas_app`, the role that handles requests (FR-053.1) |
| `shop_memberships` | Which account manages which shop | The server, for the verified account | Only `atlas_operator` today; ticket 39 adds the audited claim decision |
| `audit_events` | Every insert, update, delete and truncate of a role or membership, staff sign-ins, second-factor events and resets | `atlas_operator` (editors through later admin views); neither app role | Written by triggers, whoever makes the change. `atlas_app` and `atlas_operator` may insert other events (sign-ins, codes, resets; FR-053.6) but cannot set `db_role`, so their rows never pass for trigger-written ones; no login role can change or delete rows |

- A new account has no role and no membership (D-037).
- User metadata and app metadata confer nothing: roles come only from `role_assignments` (tested).
- Owners and editors write no listing table directly. Owner edits become reviewed proposals (FR-026, tickets 34 on). Editor actions become audited server actions behind MFA (ticket 16). So no write policy exists for any API role. *(Ticket 25, 2026-11-07: publishing, suppressing, restoring and the location precision go through `change_listing_status`, `change_listing_precision` and `staff_listings` (migration 0009), which `atlas_app` may execute. They run as `listing_publisher`, a NOLOGIN role that may update only a listing's status, precision, the status's reason and time, and they check in the database that the actor holds the editor or admin role and that the caller holds that account's live session token (from the last 12 hours, stepped up with a registered factor), which `atlas_app` can never read, before the change and its audit event (`listing.published`, `listing.suppressed`, `listing.restored`, `listing.precision_changed`, `db_role` `listing_publisher`) are written together. `atlas_app` still has no privilege on any listing table; `db/tests/listing_publisher.test.sql`.)* *(Ticket 32, 2026-11-07: the nominations queue and its decisions go through `staff_nominations`, `decide_nomination` and `nomination_live_notices` (migration 0012), which `atlas_app` may execute. They run as `nomination_reviewer`, a NOLOGIN role that may insert only draft listings without a map point, record a decision on a pending nomination, and read the address of a submitter who consented; it runs the same staff check first. The queue never returns an address; a rejection returns it to the Server Action only to send the reason, and `nomination_live_notices` returns it once, after the listing is published. Audit events `submission.approved` and `submission.rejected`, `db_role` `nomination_reviewer`; `db/tests/public_access.test.sql` pins the role's exact grants.)* *(Ticket 33, 2026-11-07: an account's claims go through `request_claim` and `own_claim` (migration 0013), which `atlas_app` may execute. They run as `claim_requester`, a NOLOGIN role that may insert a pending claim and read claims, a listing's claim-relevant columns and an account's address (to check the email-domain signal itself). Each first runs `check_account_session`, a security definer owned by `listing_publisher`, so session tokens stay readable by that one role; it proves the caller holds the account's live session. A claim grants no membership and changes no public row; `own_claim` returns only the caller's own claim. Audit event `claim.requested`, without the notes; `db/tests/public_access.test.sql` pins the role's grants.)* *(Ticket 39, 2026-11-07: claim decisions go through `staff_claims` and `decide_claim` (migration 0014), which `atlas_app` may execute. They run as `claim_reviewer`, a NOLOGIN role that may record a decision on a pending claim, mark a listing claimed, and grant or end a listing's membership; it runs `check_listing_staff` first. A listing keeps at most one owner: approving over an existing owner needs an override reason, and ends that membership. The membership trigger audits each change with the editor as actor (`app.actor`); the decision's own event is `claim.approved` or `claim.rejected`. `own_claim` now also returns the decision's date and reason to the claimant, never the internal note or the override. `db/tests/public_access.test.sql` pins the role's grants.)* *(Ticket 44, 2026-11-08: activity counts go through `record_activity` and `staff_activity` (migration 0015), which `atlas_app` may execute. They run as `activity_recorder`, a NOLOGIN role that may only add one to a day's count of an allowed event and dimension, and read the counts after `check_listing_staff`. `activity_counts` holds a day, an event, a dimension and a count, nothing else; `atlas_app` can neither read nor write it directly; `db/tests/public_access.test.sql` pins the role's grants.)* *(Ticket 38, 2026-11-09: a visitor's correction or problem report is inserted by `atlas_app` (migration 0016): a pending row of `reports` with its own columns only, the app making its id; it can read no report and no `shop_revisions`. The visitor's email is never stored: it only receives the receipt (5 an hour per address, shared with nominations). The queue and decisions go through `staff_reports` and `decide_report`, which run as `report_reviewer`, a NOLOGIN role that may record a decision on a pending report and, for an approved correction, update only a listing's name, website, postal code, description and `updated_at` (one column per correction, so the place trigger runs for a postal code only), writing the value before and after (as stored) to `shop_revisions`; it reads places and coverage areas for the place trigger, and runs `check_listing_staff` first. An evidence link and an applied website must be a public web address (the `web_address` domain: no IP literal, internal name or credentials). Audit events `report.created` (actor `public`, no visitor details), `report.approved` and `report.rejected` (`db_role` `report_reviewer`); `db/tests/public_access.test.sql` pins the role's grants.)* *(Ticket 48, 2026-11-09: an owner's listings go through `owner_shops`, `owner_claims`, `owns_shop`, `propose_owner_edit` and `confirm_owner_details` (migration 0018), which `atlas_app` may execute. They run as `owner_editor`, a NOLOGIN role that runs `check_account_session` and, to act, a membership of the listing (`check_shop_owner`, executable by no login role). It may read an account's memberships and claims and its listings' editable fields, insert or replace a pending owner proposal in `reports` (a correction with `owner_id`; only an owner's may name `public_email` or `public_phone`, a table check), and set a listing's `last_owner_update_at`. Nothing else an owner sends changes a listing: an editor decides each proposal in the ticket 38 queue, and `decide_report` (`report_reviewer`, now also allowed the contact columns and `last_owner_update_at`) publishes it as a revision. An approved contact proposal records the permission (D-042) and removes a contact detail stored without permission. Proxy answers 403 for a signed-in account that does not manage the listing (`owns_shop`). Audit events `report.proposed` and `listing.owner_confirmed` (actor the account); `db/tests/public_access.test.sql` pins the role's grants.)*
- Public reads go through the published projections only (D-034).

## Changing a role

```sh
DATABASE_URL_OPERATOR='postgresql://atlas_operator:…' ROLES_ACTOR='your name' pnpm roles grant someone@example.com editor
DATABASE_URL_OPERATOR='postgresql://atlas_operator:…' ROLES_ACTOR='your name' pnpm roles revoke someone@example.com editor
DATABASE_URL_OPERATOR='postgresql://atlas_operator:…' pnpm roles list
```

- The person must have signed in once at `/login`, so that the account exists.
- `DATABASE_URL_OPERATOR` is the operator's own login role, `atlas_operator` (ADR-0008): it may grant and revoke roles and memberships, issue set-up codes and reset factors, and nothing else. Locally, `pnpm db:env` writes it into `.env.local`, which is local only. On Neon, use the operator role's connection string, set only in the operator's shell for the command. It never goes in a deployed app's environment, CI secrets or the repository.
- `ROLES_ACTOR` names the operator in the audit event. It defaults to the shell user.
- Each grant or revocation runs in one transaction with its audit event (`role.granted`, `role.revoked`). If nothing changes, the CLI says so and writes no event.
- The CLI never prints its connection string, not even when the URL is malformed.
- The first admin is granted the same way, by whoever holds the database credentials. There is no default account and no default password. Editors and admins then enrol a second factor (ticket 16) before any editor page or action works.

## Two-step verification for editors and admins (ticket 16, D-043)

- Every `/admin` page, action and Proxy decision needs: an editor or admin role, a TOTP factor **registered with a set-up code**, a correct code entered in this session, and a sign-in less than 12 hours old. An editor or admin without that gets 403 and is sent to `/admin/mfa`; anyone without a role gets the ordinary 404; after 12 hours the person is signed out and signs in again.
- **Set-up codes.** `pnpm roles grant` prints one for a new editor or admin; `pnpm roles setup-code <email>` prints a fresh one (it replaces any earlier code); `pnpm roles reset-mfa` prints one after a reset. A code is 12 letters and digits, works once and expires after 24 hours. **Hand it over by a channel other than the person's mailbox: in person, by phone, by video or another channel the operator has verified; never by email** (D-043): the mailbox is exactly what the second factor protects against.
- **First enrolment.** The person signs in at `/login`, opens `/admin`, follows "Continue to two-step verification", enters the set-up code, scans the QR code and enters the first code from the app. Then `pnpm roles list` shows "two-step on".
- **Why the code.** Anyone holding the mailbox can sign in, but without the set-up code no factor is ever registered and `/admin` stays closed. Factors exist only in our own table (ADR-0008), so none can be added behind the app's back.
- **Each admin sign-in** asks for the current 6-digit code. An account has one authenticator (one row per account); a code works once, and five tries an hour per account are allowed.

### Lost or changed authenticator: reset

Never by email alone.

1. The person asks an admin (not through the site's forms).
2. The admin confirms who is asking by a channel other than that mailbox: a video call or meeting with someone who knows them, or a call to a number on record. Write down how in the operator log.
3. The operator runs, with the operator connection:

   ```sh
   DATABASE_URL_OPERATOR='postgresql://atlas_operator:…' ROLES_ACTOR='your name' pnpm roles reset-mfa someone@example.com
   ```

   It removes every second factor of the account and ends all its sessions in one transaction, writes `mfa.reset` (and `mfa.removed` per registered factor) naming the operator, and prints a new set-up code.
4. The admin gives the code to the person by the same out-of-band channel; the person enrols again at once; the operator checks `pnpm roles list` shows "two-step on".

If the person cannot be identified, revoke the role instead (`pnpm roles revoke`).

## Tests

- `tests/integration/authorization.test.ts` (TEST-SEAMS S4) uses real Better Auth sessions for the fixture accounts (`db/seed.sql`) and the real login roles:
  - every insert, update and delete on the listing, reference and authorisation tables is refused for `atlas_public` and `atlas_app`;
  - only `atlas_auth` (Better Auth) reads or writes accounts, sessions and sign-in tokens, and it reaches no `public` table;
  - nothing lets a stranger, or the shop's own owner, change a shop (scenario 5): no endpoint exposes the database, and the app roles have no write privilege;
  - each account's staff decision comes from its own role assignments;
  - a profile field saying admin confers nothing;
  - the app role cannot write roles;
  - the CLI grants and revokes as `atlas_operator`, with audit events naming the operator.
- `tests/integration/staff-mfa.test.ts` (TEST-SEAMS S4, scenario 16) uses real Better Auth sessions: the editor without a factor is refused; a factor counts only once registered with the set-up code; only the stepped-up session is let in, not a second session of the same account; sign-out ends the step-up; the fixture admin's factor (`pnpm db:reset` seals the fixture secret) holds; the decision expires after 12 hours; a factor without a role confers nothing and no app role grants one; `reset-mfa` removes the factor, ends every session at once, audits and issues a new code; an unreadable staff table gives "unavailable" (503, D-046), never a 404.
- `db/tests/staff_factors.test.sql`: set-up code rules (wrong, another account's, expired, reused), privileges, and the audit trigger.
- `tests/e2e/admin.spec.ts`: 404 signed out, 403 then enrolment with a set-up code (a wrong code says so) then 200, the challenge with a wrong and a right code, and the audit trail; the ordinary 404 for an account without a role; every admin state axe-clean and without overflow at 360 to 1440 in light and dark.
- `db/tests/roles.test.sql` asserts the privileges in the database: no role or membership writes for `atlas_public` or `atlas_app`; only `atlas_operator` grants and revokes; the audit log append-only; an audit event for each change.
