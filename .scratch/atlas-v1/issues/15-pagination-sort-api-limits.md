# 15: Pagination, sort and API limits

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 08 (Explore list)
**Sources:** FR-046, FR-008 (list sort), FR-011 (same backend; D-028 radius uses ranking distance) · docs/03 search API · COMPONENT-STATES §2 (Sort: Relevance · Distance · Name) · docs/05 (viewport DoS)

**What to build:** Long result lists page cleanly, visitors sort by relevance, distance or name, and the public API cannot be abused.

**Demo:** Open /explore?place=ghent&sort=name, page through results; call `/api/shops?pageSize=10000` and read the 400.

## Boundaries
- **In:** Cursor pagination on deterministic keys; a Show more or pagination control; the Sort native select (Relevance default · Distance · Name) in the URL; `/api/shops` from the same module with zod validation, caps on page size, bbox area and query length, and a `radiusKm` parameter using ranking distance; 400 responses with safe messages for invalid input.
- **Out:** A radius control in the UI (71), server-side clustering (72).

## Acceptance criteria
- [ ] Cursor pages are stable and non-overlapping across the fixture set (test).
- [ ] Sort changes the order as documented; Relevance is the default; the choice round-trips through the URL.
- [ ] Oversized page size, bbox or query, and invalid coordinates return 400 without internal details (test).
- [ ] `radiusKm` filters by ranking distance (D10 at its expected distance).
- [ ] The API returns public fields only.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests; API security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 89 (Claude, 2026-11-06):** the scope filter already exists as `search_shops(place, limit, within_km)` (migration 0006) and the Explore URL parameter `within` (15, 30, 60, all). The API's `radiusKm` should call the same function and the same `in_scope` rule, so list, map and API never disagree; keep `within` as the page parameter or rename both in one change.
- **Hand-off from ticket 14 (Claude, 2026-11-06):** `/api/shops` responses must pass the stored-point scan too: an integration or e2e test runs `storedPointsIn` (`tests/e2e/helpers.ts`) over the JSON for Ghent, Brussels and every scope (FR-014, ADR-0005).
