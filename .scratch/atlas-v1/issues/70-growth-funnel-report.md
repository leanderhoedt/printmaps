# 70: Growth funnel report

**Priority:** P1 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 44 (Aggregate analytics), 58 (Reporting and stale queue)
**Sources:** docs/04 marketing flywheel ("measure conversion at each stage") · spec §1 success metrics · FR-033
**Why P1:** Baseline measurement is P0 (44); stage-by-stage reporting refines it once traffic exists.

**What to build:** Editors see aggregate conversion between flywheel stages (search → profile → website; claim → enrichment → share → referral visits) without tracking individuals.

**Demo:** Open the funnel report in /admin.

## Boundaries
- **In:** An admin report computing stage-to-stage ratios from the aggregate counters; documented definitions; no per-person joins.
- **Out:** Any identifier-based tracking (forbidden by FR-033).

## Acceptance criteria
- [ ] Ratios come from aggregates only; definitions are documented.
- [ ] No query joins events to people (test).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S9 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
