# 85: Identity and data migration from Supabase

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** wontfix
**Blocked by:** 84
**Sources:** D-044 · ADR-0008 · FR-053.1–2 · docs/05

**What to build:** Whatever a Supabase project holds (accounts, roles, memberships, audit events, nominations and consents) can be moved to Neon once, with ids kept and nothing invented, or the move is documented as empty.

**Demo:** A dry run from the local Supabase fixtures into a fresh local Neon-shaped database reproduces the same rows and the S4 suite passes on them.

## Boundaries
- **In:** an export/import script over two explicit connections (dry run by default, row counts and checksums printed), account mapping to Better Auth users (verified emails, no passwords, no factors: staff re-enrol with set-up codes), a record of which hosted Supabase projects exist and what they hold.
- **Out:** production cutover (88).

## Acceptance criteria
- [ ] The dry run reports counts per table and refuses to write without `--apply`.
- [ ] Imported accounts have no factor and no session; roles and memberships match the source exactly.
- [x] If no hosted Supabase data exists, the ticket records that (evidence below). The script is not written: the owner ruled on 2026-11-06 "If there is no meaningful data to migrate: close Ticket 85 as `wontfix` with documented evidence. Do not build an unnecessary identity-import pipeline."

## Verification
- Integration test of the script against the two local databases.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **2026-10-31, no data to move on record:** no hosted Supabase project for Print Shop Atlas is recorded anywhere (STATUS, NEON-MIGRATION, LANE-LOG; nothing was ever deployed, CLAUDE.md forbids it without the owner). The local Supabase stack held only the labelled fixtures, which `db/seed.sql` already carries into the new schema with the same ids. So the export/import script is **not written**: it would move nothing. This departs from the criterion "the script stays for completeness" on purpose (no speculative code); it is the first thing to build if the owner names a hosted project with data. It would read that database over a plain Postgres connection, so removing the Supabase packages (ticket 87) does not stand in its way, and 87 no longer waits for this ticket.
- **Owner input needed:** whether a hosted Supabase project exists and what it holds. If none: close as `wontfix` (nothing to move). If one does: read-only access to it, then this ticket as written.
- **Closed as `wontfix`, 2026-11-06 (owner ruling: close with evidence if nothing meaningful exists).** Checked without changing any source:
  - **Hosted Supabase projects:** none for Print Shop Atlas. The git history (every branch) names no project ref or `*.supabase.co` host except the placeholder `abc.supabase.co` in old tests; `supabase/config.toml` only ever had the local `project_id = "print-shop-atlas"`; no Supabase CLI login exists on the development machine (`~/.supabase` holds no access token); `.env.local` only ever pointed at `127.0.0.1`. No Vercel project for the atlas exists either (Vercel team searched for "print" and "atlas": none), so nothing was ever deployed against a hosted database.
  - **The local Supabase database** (container `supabase_db_print-shop-atlas`, read-only queries): 5 accounts, all `@fixtures.example.test`, with 5 identities and 1 TOTP factor (the fixture admin's); 22 shops, all `is_demo`; 1 nomination, "DEMO NOMINATED Q7OD24" from an e2e run; 0 consents; the 2 seeded role assignments and 2 memberships; 86 audit events from test runs. Nothing real, nothing production-intended: only disposable fixtures, which `db/seed.sql` already carries with the same ids.
  - **Not confused with PREPTA:** no PREPTA Supabase project was looked for or touched; the only Supabase resources examined are this repository's history and its own local containers.
  - **Source kept:** the five local containers were stopped, not removed (their volume is kept), so the old stack can be started again for comparison.
