# 36: Add a shop: entry points on explore and the landing page

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** done
**Blocked by:** 08 (Explore list), 23 (Landing page), 26 (Nominate a shop)
**Sources:** FR-006 (zero-result state with the nominate-shop CTA), FR-020 · COPY §3 (coverage line), §5 (zero results)

**What to build:** Visitors who find nothing, or notice the atlas is still incomplete, are invited to add a shop from the places where that happens.

**Demo:** Open /explore?place=ghent&process=gravure (no results) and follow Add a shop; on / follow the coverage line.

## Boundaries
- **In:** The "Add a shop" action in the explore zero-results state ("No perfect match. Try fewer filters, or suggest a printer we've missed.") and the link in the landing coverage line ("We're starting in Belgium. Help us map what we're missing. Add a shop").
- **Out:** The nomination form (26).

## Acceptance criteria
- [x] Zero results on /explore show Clear filters and Add a shop, which opens /add-shop (COPY §5).
- [x] The landing coverage line links to /add-shop (COPY §3).
- [x] Both work without JavaScript and by keyboard.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E on explore and landing; axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Note from ticket 08 (Claude, 2026-10-31):** the empty result already offers [Add a shop] (COPY §5, COMPONENT-STATES §3); this ticket keeps the other entry points on Explore and the landing.
- **Note from ticket 23 (Claude, 2026-11-13):** the landing's coverage line already links "Add a shop" to /add-shop, and the "How the atlas works" band links Add a shop and For shop owners.
- **Verified (Claude, 2026-11-14, lane `t36-add-a-shop-entry-points`):** both entry points existed (Explore's zero results, `components/discovery/no-results.tsx`; the landing's coverage line, ticket 23). Added `tests/e2e/add-shop.spec.ts` "Ticket 36": `/explore?process=digital&region=walloon-region` shows "No perfect match.", "Try fewer filters, or suggest a printer we've missed.", Clear filters (`/explore`) and Add a shop (`/add-shop`), axe, and Add a shop opens the form by keyboard; the landing's coverage line opens it by keyboard; without JavaScript both are plain links that open it.
- **Done (Claude, 2026-11-15):** landed on main `8c275ea` (LANE-LOG); every criterion above checked against the tests and evidence named in these comments.
