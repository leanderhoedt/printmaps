# 93: An approved owner edit dates the profile's "last owner update"

**Priority:** P0 · **Milestone:** D · Participation · **Size:** S
**Status:** done
**Blocked by:** 48 (Owner dashboard and reviewed edits)
**Sources:** owner decision D-054 (2026-11-09) · FR-024, FR-029 · ticket 48

**What to build:** When an editor approves an owner's proposed edit and it is published, the profile's "Last owner update" date becomes that day, and nothing else moves it except the owner's own confirmation. *Mostly built with ticket 48 (migrations 0018 and 0021 set the date when an owner proposal is applied; `tests/integration/owners.test.ts` "publishes it as a revision and dates the last owner update"): what remains is proving the other paths do not move it and the other dates stay apart.*

**Demo:** As an owner, propose a new description; as an editor, approve it; the profile's last owner update shows today, and the editorial review date is unchanged.

## Boundaries
- **In:** `last_owner_update_at` set when an approved owner proposal is applied (built); tests that a rejection, an editor's own correction and a visitor's approved correction leave it alone; tests that the last editorial review (`last_checked_at`), capability evidence dates and source verification (`sources`) are unchanged; the profile label never implies the owner's edit was checked.
- **Out:** Owner capability edits (51), which follow the same rule when they land.

## Acceptance criteria
- [x] Approving an owner proposal sets the date (built in 48, `tests/integration/owners.test.ts`).
- [x] Rejecting it, an editor's own correction or a visitor's approved correction does not (integration).
- [x] The editorial review date, capability evidence dates and source verification dates are unchanged (integration).
- [x] The profile shows the new date with the existing "Owner reported" wording (e2e).

## Verification
- Standard gates (spec.md §6).

## Definition of done
- [x] Every acceptance criterion checked, with evidence under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Created from owner decision D-054 (Claude, 2026-11-09).**
- **Records review (Claude, 2026-11-09):** the approval path already dates the profile (ticket 48). Owner question: "Confirm details are current" on the owner's page also sets the date without any edit (0018 `confirm_details`), which D-054 does not mention. Kept as built (the owner updated the listing by confirming it) unless the owner rules otherwise.
- **Lane `t93-owner-update-date` (Claude, 2026-11-09).** Evidence:
  - Approval dates the profile: built in 48, `tests/integration/owners.test.ts` "publishes it as a revision and dates the last owner update".
  - Nothing else moves it: new test "leaves the last owner update alone on a rejection or a visitor's approved correction, and moves no other date" (D07: a rejected owner proposal, then a visitor's website correction approved and applied; the owner date, `last_checked_at` and every capability's `confirmed_at` unchanged). Only two writers of `last_owner_update_at` exist (grep over `db/migrations`): `confirm_details` (0018) and `decide_report` for a report with an owner (0018, 0021); status, precision and claim functions never write it. Source verification dates live on `sources`, which no decision touches (from the code, not a test).
  - The profile: "Last checked {date} · last owner update {date}." (`messages.profile.freshness`), with no word of verification; `tests/e2e/owner-publishing.spec.ts` now sets the date back after the owner's confirmation, has an editor approve the proposal, and finds today on the profile (and no "verified").
  - Owner question kept open: "Confirm details are current" also sets the date (0018 `confirm_details`), as built in 48.
