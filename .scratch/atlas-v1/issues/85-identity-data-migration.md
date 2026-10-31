# 85: Identity and data migration from Supabase

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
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
- [ ] If no hosted Supabase data exists, the ticket records that and the script stays for completeness.

## Verification
- Integration test of the script against the two local databases.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
