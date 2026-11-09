# 93: An approved owner edit dates the profile's "last owner update"

**Priority:** P0 · **Milestone:** D · Participation · **Size:** S
**Status:** ready-for-agent
**Blocked by:** none (48 has landed)
**Sources:** owner decision D-054 (2026-11-09) · FR-024, FR-029 · ticket 48

**What to build:** When an editor approves an owner's proposed edit and it is published, the profile's "Last owner update" date becomes that day.

**Demo:** As an owner, propose a new description; as an editor, approve it; the profile's last owner update shows today, and the editorial review date is unchanged.

## Boundaries
- **In:** Set `last_owner_update_at` when an approved owner proposal is applied (in the same transaction as the change); keep it apart from the last editorial review (`last_checked_at`), capability evidence dates and source verification; the profile label never implies the owner's edit was checked.
- **Out:** Owner capability edits (51), which follow the same rule when they land.

## Acceptance criteria
- [ ] Approving an owner proposal sets the date; rejecting it, or an editor's own correction, does not (integration).
- [ ] The editorial review date and evidence dates are unchanged (integration).
- [ ] The profile shows the new date with the existing "Owner reported" wording (e2e).

## Verification
- Standard gates (spec.md §6).

## Definition of done
- [ ] Every acceptance criterion checked, with evidence under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Created from owner decision D-054 (Claude, 2026-11-09).**
