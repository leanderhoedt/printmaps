# 15: Pagination, sort and API limits

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 08 (Explore list)
**Sources:** FR-046, FR-008 (list sort), FR-011 (same backend; D-028 radius uses ranking distance) · docs/03 search API · COMPONENT-STATES §2 (Sort: Relevance · Distance · Name) · docs/05 (viewport DoS)

**What to build:** Long result lists page cleanly, visitors sort by relevance, distance or name, and the public API cannot be abused.

**Demo:** Open /explore?place=ghent&sort=name, page through results; call `/api/shops?pageSize=10000` and read the 400.

## Boundaries
- **In:** Cursor pagination on deterministic keys; a Show more or pagination control; the Sort native select (Relevance default · Distance · Name) in the URL; `/api/shops` from the same module with zod validation, caps on page size, bbox area and query length, and a `radiusKm` parameter using ranking distance; 400 responses with safe messages for invalid input.
- **Out:** A radius control in the UI (71), server-side clustering (72).

## Acceptance criteria
- [x] Cursor pages are stable and non-overlapping across the fixture set (test).
- [x] Sort changes the order as documented; Relevance is the default; the choice round-trips through the URL.
- [x] Oversized page size, bbox or query, and invalid coordinates return 400 without internal details (test).
- [x] `radiusKm` filters by ranking distance (D10 at its expected distance).
- [x] The API returns public fields only.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests; API security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 89 (Claude, 2026-11-06):** the scope filter already exists as `search_shops(place, limit, within_km)` (migration 0006) and the Explore URL parameter `within` (15, 30, 60, all). The API's `radiusKm` should call the same function and the same `in_scope` rule, so list, map and API never disagree; keep `within` as the page parameter or rename both in one change.
- **Hand-off from ticket 14 (Claude, 2026-11-06):** `/api/shops` responses must pass the stored-point scan too: an integration or e2e test runs `storedPointsIn` (`tests/e2e/helpers.ts`) over the JSON for Ghent, Brussels and every scope (FR-014, ADR-0005).
- **Done (Claude, 2026-11-07, lane `t15-pagination-api`).** Evidence per criterion:
  - Cursor pages: migration `0008_search_pages.sql` (keyset after the last row's ranking distance, normalised name and id); `tests/integration/discovery.test.ts` "Pages, sort and box" (pages of two concatenate to the whole list in five orders and scopes; continue correctly when listings are suppressed between pages; a page past the end keeps the scope total); `tests/e2e/api.spec.ts` (the same over HTTP); `tests/e2e/pages.spec.ts` (pages of five numbered on, never repeating).
  - Sort: `components/discovery/sort-form.tsx` (shadcn `NativeSelect`, `next/form`, Apply without JavaScript, a pending status); `tests/e2e/pages.spec.ts` (Name reorders and goes in the link, focus stays, Back restores relevance; Distance disabled without a place; Apply without JavaScript). Relevance equals the distance order until ticket 12 adds its tier.
  - 400s: `parseApiQuery` (zod, `lib/discovery/query.ts`); `tests/unit/discovery-query.test.ts` and `tests/e2e/api.spec.ts` (page size 51 and 10000, place of 81 characters, a 10° × 10° box, latitude 91, west past east, swapped and malformed numbers, `radiusKm` 80, unknown and inherited parameters, facets and `q`, repeats, forged cursors; no internal detail in any answer).
  - `radiusKm`: `tests/e2e/api.spec.ts` (city-level D10 leaves Brussels' search one km short of its expected distance and joins one km past it; the default equals Explore's 15 km).
  - Public fields only: the exact key list per item and the stored-point scan (`storedPointsIn`) over Ghent at every radius, Brussels, a name sort, a box and no place (ticket 14 hand-off).
  - ADR-0006: shadcn `NativeSelect` and `Button`, tokens only, `"use client"` only for the Sort form, search on the server; axe and overflow at every width on a later page; screenshots at 1440 light and 390 dark (LANE-LOG).
  - Migration: reversible by recreating 0007's function (documented rollback); no new table; pgTAP allowlist updated.
  - Efficiency: `docs/review/evidence/15-pagination/search-scale.md` (21 ms for the default search at 5,000 shops, 82 ms at 20,000; GIST deferral recorded in docs/03).
  - Draft for the owner: page links instead of an appending "Show more" (COPY §5 "Sort and pages", note in COMPONENT-STATES §3).

