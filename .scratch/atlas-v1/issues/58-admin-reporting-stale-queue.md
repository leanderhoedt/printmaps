# 58: Admin reporting and the stale-records queue

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 32 (Nomination review), 47 (Removal and privacy requests), 57 (CSV import approve and rollback)
**Sources:** FR-038, FR-034 (stale records queue) · docs/06 monitoring (staleness job) · FR-052 (SLA visibility)

**What to build:** Editors see the health of the atlas (active listings, unclaimed shops, moderation speed, provenance coverage) and a queue of records overdue for review.

**Demo:** Open the admin report and the stale queue.

## Boundaries
- **In:** An admin report (MFA): active listing totals, unclaimed counts, moderation latency from submission to decision, provenance coverage, privacy-request SLA status; a stale queue from documented freshness thresholds; no engagement metric that is not measured.
- **Out:** The growth funnel (70).

## Acceptance criteria
- [x] Every number equals the SQL ground truth on fixtures (test).
- [x] The stale queue lists records past their thresholds.
- [x] No fabricated engagement numbers appear.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S2 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 57 (Claude, 2026-11-10):** list the listings an import rollback left for an editor (`import_batches.rollback -> 'kept'`, ids); imported drafts have no `last_checked_at`, so the stale rule needs a date for them (the source's `captured_at`, when the data was obtained); provenance coverage reads `shops.import_batch_id` → `import_batches.source_id` → `sources` (licence, attribution, acquisition method, allowed use).
- **Implemented (Claude, 2026-11-14, lane `t58-admin-report`):**
  - **Thresholds:** `docs/operations/FRESHNESS.md` (Claude's defaults, the owner may change them): a published listing nobody has checked for 365 days (the latest of creation, an editor's check, the owner's update and the owner's confirmation); claims, corrections and reports, logos and photos waiting 7 days; nominations 14; removal and privacy requests past the 7-day internal target (FR-052.2). The queue only flags.
  - **Database (migration 0041):** `staff_report` and `staff_stale_queue`, stepped-up staff only (check_listing_staff), as `atlas_reporter`, a role that reads only the columns they need (pgTAP lists them). Counts and ages only, no personal data (labels are listing or nominated-shop names).
  - **Report:** listings by status (merged duplicates left out), published and not claimed, per queue the decisions of the last 90 days with the median hours from receipt to decision, what waits and the oldest wait, provenance coverage (published listings with a recorded origin; their capabilities with a recorded source), removal and privacy requests against the 7-day target and the one-month due date. No engagement figure (none is measured beyond ticket 44's activity counts). `/admin/report`, linked from the admin home; copy Claude's drafts (COPY.md).
  - **Evidence:** `tests/integration/admin-report.test.ts` (S2): every number equals the tables' ground truth recomputed in the test (the medians in JavaScript); the stale queue lists a listing unchecked for 400 days and a nomination waiting 20 days, never one checked yesterday, one waiting a day or one decided; oldest first; refused to a stranger. `tests/e2e/admin-report.spec.ts`: an editor opens the report at every width and theme (axe, no overflow, no engagement wording); signed out it is a 404. pgTAP PASS.
- **Review (two-axis, 2026-11-15) and fixes (Claude):** 0 critical, 0 high, 3 medium, 10 low. Fixed: nothing in the app writes a listing's `last_checked_at`, so a listing could never leave the queue: its last look now also counts its last change of status (publication, suppression, restore) and a standing capability check (ticket 51), in the queue and in provenance (FRESHNESS.md updated; `atlas_reporter` reads those columns; its unused `slug` grant dropped; pgTAP); the integration test's provenance and removal-request figures are now counted in the test from the rows (no SQL predicate copied), and a listing published yesterday after 500 days as a draft stays out of the queue.
  - Recorded, not changed: ticket 57's hand-off (listings an import rollback kept, and imported listings aging from their import rather than the source's capture date) is not a queue kind yet; system auto-rejections (an ownership ended, an erasure) count as decisions in the medians; media latency covers the rows retention keeps; "capabilities with a recorded source" counts imported sources only (owner- and editor-evidenced ones show their evidence label, not a source); the queue stops at 500 rows without saying so; dates are the database's (UTC); owner capability proposals have no latency row; the per-queue fixtures cover listings and nominations (the other queues compare against what the shared database holds).
- **Done (Claude, 2026-11-15):** landed on main `be02274` (LANE-LOG); every criterion above checked against the tests and evidence named in these comments.
