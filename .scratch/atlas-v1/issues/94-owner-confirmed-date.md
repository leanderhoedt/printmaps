# 94: "Confirm details are current" records an owner-confirmed date

**Priority:** P0 · **Milestone:** D · Participation · **Size:** S
**Status:** done
**Blocked by:** 93 (Owner-update date)
**Sources:** owner decision D-058 (2026-11-09) · D-054 · FR-024, FR-029 · ticket 48

**What to build:** An owner's confirmation that their details are current gets its own date on the profile and the owner's page, apart from the date of the last approved owner edit, the editorial check, capability evidence and source verification.

**Demo:** As an owner, confirm the details: the profile shows "details confirmed by the owner {today}" while "last owner update" keeps its date.

## Boundaries
- **In:** `shops.owner_confirmed_at`, set only by `confirm_owner_details` (the owner's own check, an audit event); the public projection and the owner's page show it with its own label; the owner role may no longer write the owner-update date.
- **Out:** Reconfirmation reminders (78).

## Acceptance criteria
- [x] Confirming sets the owner-confirmed date only; the owner-update, editorial-check and evidence dates stay (integration).
- [x] Only the listing's owner can confirm; a stranger, another owner and a dead session cannot; the confirmation is audited (integration).
- [x] The profile and the owner's page show the dates with distinct labels (e2e).
- [x] Migrations carry a documented rollback; pgTAP allowlists updated.

## Verification
- Standard gates (spec.md §6).

## Definition of done
- [x] Every acceptance criterion checked, with evidence under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Created from the owner's D-058 ruling (Claude, 2026-11-09), lane `t94-owner-confirmed-date`.** Migration 0024; `tests/integration/owners.test.ts` "dates the owner's confirmation today, for the owner only, and moves no other date" (and the app role cannot write either date directly); `tests/e2e/owner-publishing.spec.ts` (after confirming, "last owner update 05 Jan 2026 · details confirmed by the owner {today}"; after the editor approves, "last owner update {today}"); pgTAP allowlists name `owner_confirmed_at`. Copy drafts in COPY §8 (owner tools) and the profile's freshness line. Existing `last_owner_update_at` values set by earlier confirmations stay as they are (local demo data only).
