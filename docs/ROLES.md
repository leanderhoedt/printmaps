# Roles, memberships and the authorisation boundary

Tickets 10 and 16, FR-053, FR-024, FR-026, docs/03 "Authorization / security", D-034, D-037, D-043.

## Model

| Table | Holds | Who can read | Who can write |
|---|---|---|---|
| `role_assignments` | Editor and admin roles | A signed-in user, own rows only | Nobody through the API: not `anon`, not `authenticated`, not the request-handling `service_role` (FR-053.1). Only `pnpm roles` over the privileged connection |
| `shop_memberships` | Which account manages which shop | A signed-in user, own rows only | Nobody through the API, `service_role` included. Only the privileged connection today; ticket 39 adds the audited claim decision |
| `audit_events` | Every insert, update, delete and truncate of a role or membership (more events with later tickets) | No API role (editors through ticket 16's admin views) | Written by triggers, whoever makes the change. `service_role` may insert other events (sign-ins, FR-053.6) but cannot set `db_role`, so its rows never pass for trigger-written ones; it can neither change nor delete rows |

- A new account has no role and no membership (D-037).
- User metadata and app metadata confer nothing: roles come only from `role_assignments` (tested).
- Owners and editors write no listing table directly. Owner edits become reviewed proposals (FR-026, tickets 34 on). Editor actions become audited server actions behind MFA (ticket 16). So no write policy exists for any API role.
- Public reads go through the published projections only (D-034).

## Changing a role

```sh
ROLES_DATABASE_URL='postgresql://…' ROLES_ACTOR='your name' pnpm roles grant someone@example.com editor
ROLES_DATABASE_URL='postgresql://…' ROLES_ACTOR='your name' pnpm roles revoke someone@example.com editor
ROLES_DATABASE_URL='postgresql://…' pnpm roles list
```

- The person must have signed in once at `/login`, so that the account exists.
- `ROLES_DATABASE_URL` is a privileged Postgres connection: the `postgres` database user. Locally, `pnpm db:env` writes the stack's connection into `.env.local`, which is local only. In production, use the hosted project's direct connection string for `postgres`, set only in the operator's shell for the command. It never goes in a deployed app's environment, CI secrets or the repository.
- `ROLES_ACTOR` names the operator in the audit event. It defaults to the shell user.
- Each grant or revocation runs in one transaction with its audit event (`role.granted`, `role.revoked`). If nothing changes, the CLI says so and writes no event.
- The CLI never prints its connection string, not even when the URL is malformed.
- The first admin is granted the same way, by whoever holds the database credentials. There is no default account and no default password. Editors and admins then enrol a second factor (ticket 16) before any editor page or action works.

## Two-step verification for editors and admins (ticket 16, D-043)

- Every `/admin` page, action and Proxy decision needs: an editor or admin role, a TOTP factor **registered with a set-up code**, a session raised to AAL2 with a code, and a sign-in less than 12 hours old. An editor or admin without that gets 403 and is sent to `/admin/mfa`; anyone without a role gets the ordinary 404; after 12 hours the person is signed out and signs in again.
- **Set-up codes.** `pnpm roles grant` prints one for a new editor or admin; `pnpm roles setup-code <email>` prints a fresh one (it replaces any earlier code); `pnpm roles reset-mfa` prints one after a reset. A code is 12 letters and digits, works once and expires after 24 hours. **Give it to the person in person, by phone or by video, never by email**: the email inbox is exactly what the second factor protects against.
- **First enrolment.** The person signs in at `/login`, opens `/admin`, follows "Continue to two-step verification", enters the set-up code, scans the QR code and enters the first code from the app. Then `pnpm roles list` shows "two-step on".
- **Why the code.** Anyone holding the mailbox can sign in and add a factor straight through Supabase Auth, but without the set-up code it is never registered and never opens `/admin`. If `/admin/mfa` says "Finish setting up" and the person did not add an authenticator, reset (below).
- **Each admin sign-in** asks for the current 6-digit code. An account has one authenticator (Supabase Auth allows one factor); should another, unregistered one ever appear, `/admin` stays closed until it is registered with a set-up code or reset.

### Lost or changed authenticator: reset

Never by email alone.

1. The person asks an admin (not through the site's forms).
2. The admin confirms who is asking by a channel other than that mailbox: a video call or meeting with someone who knows them, or a call to a number on record. Write down how in the operator log.
3. The operator with the privileged connection runs:

   ```sh
   ROLES_DATABASE_URL='postgresql://…' ROLES_ACTOR='your name' pnpm roles reset-mfa someone@example.com
   ```

   It removes every second factor of the account and ends all its sessions in one transaction, writes `mfa.reset` (and `mfa.removed` per registered factor) naming the operator, and prints a new set-up code.
4. The admin gives the code to the person by the same out-of-band channel; the person enrols again at once; the operator checks `pnpm roles list` shows "two-step on".

If the person cannot be identified, revoke the role instead (`pnpm roles revoke`).

## Tests

- `tests/integration/authorization.test.ts` (TEST-SEAMS S4) uses real sessions for the fixture accounts U-ADMIN, U-EDITOR, U-OWNER1, U-OWNER2 and U-STRANGER (`supabase/seed.sql`):
  - every insert, update and delete on every table is refused for anon and each account;
  - a stranger, or the shop's own owner, cannot modify a shop through a direct API call (scenario 5): refused for lack of a write privilege, and RLS has no write policy either;
  - each account reads only its own roles and memberships;
  - metadata saying admin confers nothing;
  - the service role cannot write roles;
  - the CLI grants and revokes, with audit events.
- `tests/integration/staff-mfa.test.ts` (TEST-SEAMS S4, scenario 16) uses real AAL1 and AAL2 sessions: the editor without a factor is refused; a factor added straight through Supabase Auth leaves the AAL2 session refused until it is registered with the set-up code; removal through Supabase Auth removes the registration, audited; the fixture admin (factor with the fixture secret in `supabase/seed.sql`) is refused at AAL1, a wrong code fails, the right one allows, and the decision expires after 12 hours; Supabase Auth refuses to add or remove a factor at AAL1; a factor without a role confers nothing and no session grants itself a role; `reset-mfa` removes factors, ends sessions at once and audits.
- `supabase/tests/staff_factors.test.sql`: set-up code rules (wrong, another account's, expired, reused), privileges, and the audit trigger.
- `tests/e2e/admin.spec.ts`: 404 signed out, 403 then enrolment with a set-up code (a wrong code says so) then 200, the challenge with a wrong and a right code, and the audit trail; the ordinary 404 for an account without a role; every admin state axe-clean and without overflow at 360 to 1440 in light and dark.
- `supabase/tests/roles.test.sql` asserts the privileges in the database: no role writes for `anon`, `authenticated` or `service_role`; no membership or audit writes for the public roles; the audit log append-only; an audit event for each change.
