# 58: Admin reporting and the stale-records queue

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 32 (Nomination review), 47 (Removal and privacy requests), 57 (CSV import approve and rollback)
**Sources:** FR-038, FR-034 (stale records queue) · docs/06 monitoring (staleness job) · FR-052 (SLA visibility)

**What to build:** Editors see the health of the atlas (active listings, unclaimed shops, moderation speed, provenance coverage) and a queue of records overdue for review.

**Demo:** Open the admin report and the stale queue.

## Boundaries
- **In:** An admin report (MFA): active listing totals, unclaimed counts, moderation latency from submission to decision, provenance coverage, privacy-request SLA status; a stale queue from documented freshness thresholds; no engagement metric that is not measured.
- **Out:** The growth funnel (70).

## Acceptance criteria
- [ ] Every number equals the SQL ground truth on fixtures (test).
- [ ] The stale queue lists records past their thresholds.
- [ ] No fabricated engagement numbers appear.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S2 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 57 (Claude, 2026-11-10):** list the listings an import rollback left for an editor (`import_batches.rollback -> 'kept'`, ids); imported drafts have no `last_checked_at`, so the stale rule needs a date for them (the source's `captured_at`, when the data was obtained); provenance coverage reads `shops.import_batch_id` → `import_batches.source_id` → `sources` (licence, attribution, acquisition method, allowed use).
