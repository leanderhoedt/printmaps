# 92: Remove or redact one personal detail without removing the listing

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** done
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
- [x] Requesting one detail does not hide the listing; approving it removes only that detail from the profile, Explore, `/api/shops`, share images and the sitemap (integration + e2e).
- [x] No table the app reads keeps the erased value afterwards, including revisions and pending proposals (integration).
- [x] The same value is refused when proposed again, by an owner, a correction or an import (integration).
- [x] Audit events record the field kind, actor and time, never the value (test).
- [x] An editor can reject a request because the detail is business data (the shop's own name, business address or website), with a reason the requester receives; nothing changes on the listing (integration).
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output; pgTAP allowlists updated.

## Verification
- Standard gates (spec.md §6); security tests for the new write paths (S2/S4).

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Created from owner decision D-052 (Claude, 2026-11-09).** The privacy notice's wording about single-detail removal is flagged for legal review (D-010).
- **Lane `t92-personal-detail` (Claude, 2026-11-09, Node 24.14.1). Evidence per criterion:**
  - **One detail, listing stays; gone from profile, structured data and `/api/shops`:** `tests/e2e/personal-detail-publishing.spec.ts` (the visitor picks "The public email address", an editor approves, the page HTML and the API no longer carry it, the notice names the detail); `tests/integration/personal-detail.test.ts` (the public projection). Explore cards, share images and the sitemap never carry contact details or descriptions' contacts (only `lib/shops/profile.ts` and `json-ld.ts` read them), and the publishing tags expire on approval.
  - **No table the app reads keeps it:** the integration test reads every revision, request, proposal, erasure row and audit event of the listing after approval (including an approved owner proposal, another visitor report and a pending proposal written in capitals), and the national-form phone number inside the description.
  - **Refused when proposed again:** owner proposals in any field, written differently (case, spacing, `+32 (0)9`, `0032`, `09/…`), and a visitor correction (rejected at once, its value scrubbed). Imports: hand-off and an acceptance criterion in tickets 52 and 57 (`is_erased`).
  - **Audit:** kind of detail, actor and time; never the value (integration).
  - **Rejection:** the detail stays, a hidden listing comes back, the requester's notice carries the reason (integration); its mail "An editor decided to keep {detail}…".
  - **Inputs:** zod limits in the action, the database's checks again (fragments in the old text, not in the new; a reason naming the value refused), roles and RLS, pgTAP allowlists (`pnpm test:db` PASS).
- **Design (migration 0026):** a keyed hash (HMAC-SHA256, key only in the database) of the value's words, per listing; a value is refused when any run of its words is erased. For a description the editor names the personal data the redaction removes. When the listing no longer shows the detail, the value from its last revision is erased.
- **Ceilings, recorded for the owner:**
  - ~~"Other personal data" is not hashed or blocked~~ — **resolved by the owner's ruling of 2026-11-09 (D-059), lane `t92-other-data`:** the editor names the personal data and/or chooses "town only"; named values are blocked for the listing in every field and ingestion path and scrubbed; the business's name and website are refused as targets; vague values are refused (`tests/integration/personal-detail.test.ts`, migration 0027).
  - Personal data an editor does not name in a description is not blocked; phone numbers outside BE/NL/LU forms compare by their digits only.
  - The privacy notice's new sentence is a draft for legal review (D-010).
- **Results:** see LANE-LOG `t92-personal-detail`.
- **FR states:** FR-052.7 met locally (imports follow with 52 and 57).
- **Lane `t92-other-data` (Claude, 2026-11-09; D-059, the owner's ruling that other personal data may not stay unprotected).** Migration 0027: the editor names the personal data (up to 10 specific values) and/or chooses "town only" (the stored point is deleted, the listing marked `location_withheld_at`); named values are blocked for that listing only, in every field and ingestion path, and scrubbed from its text, aliases, revisions, requests, claims, suggestions and audit reasons; a named value shown as the public email or phone is removed with its revision; business words (the business's name and website, any place's names and aliases, specialties' names and aliases) are refused; vague values (one short word) are refused; the trail records how many values were named and whether town only was used. Ceilings, documented: a two-word generic phrase is the editor's judgement (per listing only); a short first name alone cannot be named; backups keep earlier copies until the restore window passes, and a restore follows RETENTION.md "Backups and branches". Evidence: `tests/integration/personal-detail.test.ts` (13), `tests/e2e/personal-detail-publishing.spec.ts` (other data, town only). Ingestion: tickets 50, 52 and 57 carry criteria; the restore drill is ticket 66's.

