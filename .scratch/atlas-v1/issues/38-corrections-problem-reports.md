# 38: Suggest a correction and report a problem

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 25 (Publish, suppress, restore), 32 (Nomination review)
**Sources:** FR-021, FR-035 (corrections with revision history), FR-013 (write validation) · spec §8 scenario 4 · TEST-SEAMS S2 (C-XSS) · COPY §7 (freshness, "Suggest a correction")

**What to build:** Anyone suggests a fix or reports a problem on a listing; editors decide, and accepted corrections publish as a reviewed revision with history. The public page never changes directly.

**Demo:** Use Suggest a correction on a profile, approve it as an editor and see the revision.

## Boundaries
- **In:** `/report/[shopId]` with the types correction and report_problem (removal_privacy follows in 47); field, suggested value, evidence URL and optional contact; validation and rate limits; an editor queue with decision notes; an approved correction applies as a revision through the publishing service (with cache invalidation); "Suggest a correction" on profiles; C-XSS renders as text.
- **Out:** Privacy requests (47), owner edits (48).

## Acceptance criteria
- [ ] Scenario 4: a malicious correction leaves the public page unchanged and the reviewer sees an audit trail.
- [ ] An approved correction updates the profile with revision history; a rejected one changes nothing.
- [ ] XSS payloads display as text in public and admin views.
- [ ] Notices never include internal notes.
- [ ] Emails use the transactional templates from 07.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 integration tests; e2e; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** a report that leads to removal uses `suppress` in `lib/listings.ts`; the suppressed queue at `/admin/listings` shows its reason and date (FR-034).
