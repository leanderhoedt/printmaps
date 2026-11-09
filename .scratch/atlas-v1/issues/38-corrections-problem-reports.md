# 38: Suggest a correction and report a problem

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 25 (Publish, suppress, restore), 32 (Nomination review)
**Sources:** FR-021, FR-035 (corrections with revision history), FR-013 (write validation) · spec §8 scenario 4 · TEST-SEAMS S2 (C-XSS) · COPY §7 (freshness, "Suggest a correction")

**What to build:** Anyone suggests a fix or reports a problem on a listing; editors decide, and accepted corrections publish as a reviewed revision with history. The public page never changes directly.

**Demo:** Use Suggest a correction on a profile, approve it as an editor and see the revision.

## Boundaries
- **In:** `/report/[shopId]` with the types correction and report_problem (removal_privacy follows in 47); field, suggested value, evidence URL and optional contact; validation and rate limits; an editor queue with decision notes; an approved correction applies as a revision through the publishing service (with cache invalidation); "Suggest a correction" on profiles; C-XSS renders as text.
- **Out:** Privacy requests (47), owner edits (48).

## Acceptance criteria
- [x] Scenario 4: a malicious correction leaves the public page unchanged and the reviewer sees an audit trail.
- [x] An approved correction updates the profile with revision history; a rejected one changes nothing.
- [x] XSS payloads display as text in public and admin views.
- [x] Notices never include internal notes.
- [x] Emails use the transactional templates from 07.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 integration tests; e2e; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** a report that leads to removal uses `suppress` in `lib/listings.ts`; the suppressed queue at `/admin/listings` shows its reason and date (FR-034).
- **Done (Claude, 2026-11-09, lane `t38-corrections`), evidence per criterion:**
  - **Scenario 4:** a correction leaves the profile word for word the same until an editor decides, and the reviewer sees each report with its audit trail (`report.created` with actor `public` and no visitor details; `report.approved`/`report.rejected` with the editor, `db_role` `report_reviewer`, the reason and whether a note was kept): `tests/integration/reports.test.ts`, and over HTTP `tests/e2e/report-publishing.spec.ts` (the profile's main text compared before and after the reports).
  - **Approved correction with revision history; rejection changes nothing:** an approved name, website, postal code (normalised by the place trigger) or description changes the listing at once (cache tags expire) and writes `shop_revisions` with the value before and after as stored; a rejection, a problem report and a capability or "other" correction change nothing (integration). The editor's journey, from the profile link to the revised profile and back, is the publishing spec.
  - **XSS as text:** markup in a note and in an applied name or description is stored and shown as text in the admin and on the profile (integration, e2e: the profile heading has no `<b>`, no `onerror` ran). A website or evidence link that is not a public web address (`javascript:`, an IP literal, `localhost`, an internal name, credentials) is refused at the form (`isPublicWebsite`) and by the database (`web_address` domain), so it never reaches an editor or the profile (TEST-SEAMS C-XSS, docs/05 SSRF).
  - **Notices never include internal notes:** the only mail is the visitor's receipt at submission, before any decision; the note is shown only on the staff page.
  - **07 templates:** the receipt is `correctionReceivedMail` (COPY §11 "Correction received"), with the listing's name and nothing the visitor typed, at most 5 an hour per address (shared with nominations). The address itself is never stored.
  - **ADR-0006:** real shadcn `NativeSelect`, `Input`, `Textarea`, `Checkbox`, `Button`, `Breadcrumb`, `Badge`; tokens only; the form is the only client component (the profile link adds no JavaScript); axe and widths: `tests/e2e/report.spec.ts` (every width, light and dark) and the admin sweep in `tests/e2e/admin.spec.ts` (queue, a waiting report with its error state, an applied one with its revision).
  - **Migration:** 0016 is reversible with the rollback written in it; RLS on `reports` and `shop_revisions`; `db/tests/public_access.test.sql` pins `report_reviewer` and `atlas_app`'s new grants (the app inserts a pending report and reads none).
  - **Inputs:** zod and field rules in `lib/reports.ts` for the form, zod in the decision action, the staff check in the database, 5 reports an hour per client (own key), a honeypot, the Proxy's 404 for an id that is not a published listing.
- **Recorded, not built here:** a correction to a capability or "something else" is acknowledged, not applied: there is no structured way to change a capability yet (owner edits, 48), so the report page links to the listing's admin page. Revision history is shown on each report's page; a per-listing history view on `/admin/listings/[id]` is a follow-up (the queue keeps the waiting reports and the 50 latest decisions). The receipt uses the 07 "correction" wording for a problem report too (an owner copy call, COPY §7). Removal and privacy requests are ticket 47.

