# 47: Removal and privacy requests

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** done
**Blocked by:** 38 (Corrections and reports)
**Sources:** FR-052 (1–5), FR-019 (temporary suppression behaves as suppressed), FR-049 · spec §8 scenario 15 · docs/05 data subject and business rights · D-010

**What to build:** Anyone asks for a listing to be removed or their data to be handled in at most two interactions; editors hide the listing instantly while deciding, and requesters get clear notices without internal notes.

**Demo:** From a profile, file a removal request without an account; apply temporary suppression as an editor; read the decision notice.

## Boundaries
- **In:** The `removal_privacy` type on `/report/[shopId]`, at most two interactions from every published profile and linked from the footer and /contact; a priority queue with a visible due date (one month; internal target 7 days); one-action temporary suppression through the publishing service; acknowledgement and decision notices through `MailTransport` without internal notes; a reason and an audit event for every decision; no account needed.
- **Out:** Data export (59), retention (61).

## Acceptance criteria
- [x] Scenario 15 end to end: a request without an account → temporary suppression → the profile answers exactly like a never-existing slug → a decision notice without internal notes.
- [x] The two-interaction rule is tested from a profile.
- [x] The due date is visible and the queue sorts by it.
- [x] Emails use the transactional templates from 07.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 and S6 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Done (Claude, 2026-11-09, lane `t47-removal-privacy`), evidence per criterion:**
  - **Scenario 15 end to end:** `tests/e2e/removal-publishing.spec.ts` (`publishing`): a visitor without an account asks for a listing's removal from its profile; an editor hides it in one action ("Hide the listing", the publishing service's suppression); its profile answers 404 with the same main content as a never-existing slug; the editor approves with a reason and an internal note; the requester's decision mail carries the reason and never the note. `tests/integration/removal.test.ts` covers the database side: the hide and the decision's own hide or restore run in one transaction each, a rejected request restores only a listing it hid itself, and a listing something else hid is never restored.
  - **Two interactions from a profile:** "Request removal or a privacy change" (1) opens the form with the request chosen, and Send (2) files it (`tests/e2e/removal.spec.ts`, every project); the footer's "Removal and privacy" leads to `/removal`.
  - **Due date visible, queue sorted by it:** the database sets it one month after receipt; the queue lists waiting removal requests first by due date, with the 7-day internal target and an overdue marker (integration, the admin sweep).
  - **07 templates:** COPY §11 drafts "Removal request received", "approved" and "declined", sent through `MailTransport`; a decided request's notice can be sent again.
  - **ADR-0006:** shadcn controls, tokens only, no new client code beyond the existing report form; axe and widths on every project.
  - **Migrations:** 0020 (an enum value, with its rollback) and 0021 (reversible, its rollback written in it); `db/tests/public_access.test.sql` pins the new grants.
  - **Inputs:** an address and a reason are required; the form's rate limits and the receipt's recipient limit apply; only a removal request keeps an address (a table check), never readable by the app role or shown to staff.
- **Recorded, open for the owner:** a partial privacy change (one detail rather than the whole listing) can only be met by hiding the listing or by a correction; erasing a single detail on request needs an editor tool and a decision (docs/05, FR-019 "privacy-driven erasure → 404"). `/removal` is a new route for the footer link (spec §5 puts the privacy entry point on `/contact`, ticket 60, which will link here). The address's purge after the last notice is handed to ticket 61.

