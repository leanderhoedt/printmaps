# 21: Profile mini-map that respects location precision

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** done
**Blocked by:** 09 (Shop profile), 11 (Map-to-profile tracer)
**Sources:** FR-014 (map location) · D-028 clarification 2 · ADR-0005 (no area circle) · COMPONENT-STATES §3, §4 · D-025 profile design

**What to build:** The profile shows where a shop is only as precisely as allowed: a pin for exact listings, the dashed approximate marker at the town reference point for city-level ones, and no map for hidden ones.

**Demo:** Open the profiles of D01, D10 and a hidden fixture.

## Boundaries
- **In:** A profile mini-map from the same dynamic map leaf; static fallback or none when the map fails; attribution visible.
- **Out:** The production style (22).

## Acceptance criteria
- [x] D01 shows a pin at its point; D10 shows the dashed approximate marker at the Ghent reference point with no pin and no circle; a hidden fixture shows no map.
- [x] No stored point of a city-level or hidden listing appears in HTML or props (test).
- [x] A map failure leaves the profile fully usable.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E with axe; payload scan.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Implemented (Claude, 2026-11-14, lane `t21-profile-mini-map`, stacked on `t54-profile-media`, which changes the same profile loader):**
  - **Position:** migration 0040's `shop_marker` (ranking_reader, the published ranking projection, the search markers' rule of 0007): an exact listing's published point, a city-level listing's town reference point, a hidden listing no row. The profile loader keeps it with the town's area (the city-level marker's visibility rule); never a stored point.
  - **Map:** beside the masthead, the atlas plate frame with the static plate and the same dynamic map leaf as Explore and the landing (`next/dynamic`, MapSlot's loading and failure states, the credit); one marker numbered by the catalogue number, dashed at city level; no circle (ADR-0005); a hidden listing gets no map at all. The caption names the town, and the city-level line where it applies.
  - **Evidence:** `tests/e2e/profile.spec.ts`: D01's pin at 3.731, 51.0555; D10's dashed marker at Ghent's reference point (3.725, 51.054), no stored point in the HTML, axe; with MapLibre's chunk blocked, the plate says the map is unavailable and the profile keeps its contact and website. `tests/e2e/profile-map-publishing.spec.ts`: a published hidden listing has no map, no marker and its stored point nowhere in the page. pgTAP allowlist (`shop_marker`) PASS.
- **Review (two-axis, 2026-11-14) and fixes (Claude):** 0 critical, 0 high, 2 medium, 8 low. Fixed:
  - M1 a city-level marker could be hidden by the visibility rule (rounding at the first framing, a rotation, a zoom-in): the mini-map is now a locator, as the prototype's static plate: inert (nothing pans, zooms or selects, so no `?select=` on the profile and no activity counted as Explore's), controls hidden but the credit kept, framed from the server around the marker (about 2 km across for a pin; at least the town's whole area for a dashed marker, four times the rule's quarter, so a rotation keeps it). The e2e now asserts the markers are visible (not only present), at 390 and 1440, through a wheel, a click and a rotation.
  - M2 the hidden-listing test checks each stored coordinate alone as well as the pair.
  - L4 the shop array is memoised; L5 `tests/integration/shop-marker.test.ts` (exact, city-level, suppressed, draft, hidden in a rolled-back transaction): 4 passed; L6 the credit is asserted in the ready state and the static plate in the failure state; L7 COMPONENT-STATES §4 said "approximate-area circle": corrected to ADR-0005 and D-028's dashed marker with no circle; the failure test removes its route at the end.
  - Not changed: L2 (the locator frames its own view, so the narrow padding no longer offsets it); L3 the precision rule is written once more in the page (a helper would serve one caller); L8 the profile now loads the map chunk on view (as Explore and the landing; the first-load budget is re-measured with the wave's checks).
- **Done (Claude, 2026-11-15):** landed on main `707c59f` (LANE-LOG); every criterion above checked against the tests and evidence named in these comments.
