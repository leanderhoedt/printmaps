# Roles, memberships and the authorisation boundary

Ticket 10, FR-053.1–2, FR-024, FR-026, docs/03 "Authorization / security", D-034, D-037.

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

## Tests

- `tests/integration/authorization.test.ts` (TEST-SEAMS S4) uses real sessions for the fixture accounts U-ADMIN, U-EDITOR, U-OWNER1, U-OWNER2 and U-STRANGER (`supabase/seed.sql`):
  - every insert, update and delete on every table is refused for anon and each account;
  - a stranger, or the shop's own owner, cannot modify a shop through a direct API call (scenario 5): refused for lack of a write privilege, and RLS has no write policy either;
  - each account reads only its own roles and memberships;
  - metadata saying admin confers nothing;
  - the service role cannot write roles;
  - the CLI grants and revokes, with audit events.
- `supabase/tests/roles.test.sql` asserts the privileges in the database: no role writes for `anon`, `authenticated` or `service_role`; no membership or audit writes for the public roles; the audit log append-only; an audit event for each change.
