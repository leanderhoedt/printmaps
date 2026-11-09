# 92: Remove or redact one personal detail without removing the listing

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 47 (Removal and privacy requests), 38 (Corrections and reports)
**Sources:** owner decision D-052 (2026-11-09) · FR-052, FR-019, FR-051 · docs/05 "Data subject and business rights" · ticket 47 hand-off

**What to build:** A person can ask for one personal detail on a listing (a personal email address, a personal phone number, a named contact person, other personal data shown publicly) to be removed or redacted; an editor approves it, the detail disappears everywhere it was published, and it cannot quietly come back.

**Demo:** On a demo listing, request removal of its public email from `/removal`; an editor approves; the profile, Explore, the API, share images and the sitemap no longer carry it; an owner proposal with the same address is refused.

## Boundaries
- **In:**
  - `/removal` asks whether the request is about the whole listing or one detail, and which (public email, public phone, a named person in the description, other personal data with a description).
  - The editor's decision clears or redacts that field only: the listing stays published, and business data (the shop's name, business address, website) is untouched unless decided separately.
  - Earlier stored values of the same field (`shop_revisions`, waiting proposals and reports) are scrubbed, so the value survives nowhere the app reads.
  - Cached pages, search results, the API, share images and the sitemap are refreshed at once (the publishing service's tags).
  - A suppression record (a keyed hash of the normalised value, the field and the listing; never the value) makes later owner proposals, corrections and imports with the same value fail with a clear reason.
  - The audit trail keeps which kind of detail was removed, when and by whom, never the value; the requester's address follows ticket 61's 30-day rule.
- **Out:** Legal wording of the privacy notice (legal review, D-010).

## Acceptance criteria
- [ ] Requesting one detail does not hide the listing; approving it removes only that detail from the profile, Explore, `/api/shops`, share images and the sitemap (integration + e2e).
- [ ] No table the app reads keeps the erased value afterwards, including revisions and pending proposals (integration).
- [ ] The same value is refused when proposed again, by an owner, a correction or an import (integration).
- [ ] Audit events record the field kind, actor and time, never the value (test).
- [ ] An editor can reject a request because the detail is business data (the shop's own name, business address or website), with a reason the requester receives; nothing changes on the listing (integration).
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output; pgTAP allowlists updated.

## Verification
- Standard gates (spec.md §6); security tests for the new write paths (S2/S4).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Created from owner decision D-052 (Claude, 2026-11-09).** The privacy notice's wording about single-detail removal is flagged for legal review (D-010).
