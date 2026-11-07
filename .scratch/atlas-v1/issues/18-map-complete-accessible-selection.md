# 18: Map completeness and accessible selection

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** done
**Blocked by:** 11 (Map-to-profile tracer)
**Sources:** FR-009, FR-010, FR-047, FR-008 (select parameter) · CONSISTENCY-AUDIT K-11 · COMPONENT-STATES §3 (markers, popover, controls) · TEST-SEAMS J3, J5 · docs/05 accessibility contract

**What to build:** The map behaves like a finished product: dense areas cluster, attribution is always visible, selection works fully by keyboard and screen reader, shared links reopen the selected shop with its filters, and the list takes over when tiles fail.

**Demo:** Block tiles in dev tools and use the list; Tab to a marker, press Enter, press Esc; open a `?select=` link with filters.

## Boundaries
- **In:** Clustering (co-located D18/D19 stay selectable at maximum zoom), cluster click zooms in, sensible bounds; attribution never covered; the tiles-down banner "Map unavailable right now. The list still works and shows every result." (J3); keyboard: Tab to markers, Enter selects, Esc in the popover returns focus to the marker; accessible marker names with shop and place; selection announced; card select recentres only when the marker is off-screen; `select=` deep links restore the selection and keep filters; a suppressed or unknown `select` is handled identically (K-11).
- **Out:** Results that follow the map (20), the phone shell (28), the production style (22).

## Acceptance criteria
- [x] J3: with tiles aborted the banner shows, the list still filters and a profile opens.
- [x] J5 subset: keyboard reaches a marker, selects it and Esc returns focus; screen-reader names include shop name and place.
- [x] `?select=<id>&process=…` reopens with the shop selected and filters intact; `select` of D15 or an unknown id behaves identically.
- [x] D18 and D19 remain individually selectable at maximum zoom.
- [x] Attribution is visible in every state.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E on Chromium, WebKit and Firefox; axe.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 11 (Claude, 2026-11-07):** built in 11 at the owner's request ("marker clustering where appropriate"): screen-space clusters (ink, 32/40/48 by count, 44px on touch) that zoom to their shops and, where no zoom can part them, open the list popover; Esc returns focus to the marker or cluster; the "Map unavailable" note; marker names "{n}. {shop}, {place}". Left here: `select=` deep links; the keyboard path into an open popover (it opens with `focusAfterOpen: false`, so its links come after every marker in tab order); arrow-key movement between markers; completeness checks against the list.
- **Hand-off from ticket 15 (Claude, 2026-11-07):** Explore pages by cursor and the map shows only the current page's markers, numbered on from the page's first position (`mapShops(shops, from)`); a `select=` link to a shop on a later page must open that page or keep the selection out of the map.
- **Hand-off from the milestone B review (Claude, 2026-11-07, `docs/review/evidence/milestone-b-discovery/REVIEW.md` issues 6 and 11):** the cluster list popover shows plain small links ("13. Demo Home Studio 14"); give each entry the card's badge, name and place line at 44 px rows, and give the popover's View profile and Website the card's action style.
- **Hand-off from ticket 20 (Claude, 2026-11-07):** the map now outlives navigation within one search (`atlas-map.tsx`: one effect makes the map, one rebuilds the markers, one shows the link's view), and a visitor's move pushes `bbox` into the link. Selection is not in the link yet: `select=` (restored by Back and Forward, framing a city-level shop so it counts) belongs here.
- **Hand-off from ticket 28 (Claude, 2026-11-07):** on phones the results sheet covers the bottom of the map. When a card is selected, a marker under the sheet should count as off-screen for "recentres only when the marker is off-screen" (COMPONENT-STATES §3a "Sync"). The sheet's top is `--sheet-h` on `.results-shell`, and the map's view inset is `paddingFor` in `atlas-map.tsx`. A tapped marker already raises the sheet to half and brings up its card (`SELECT_EVENT`, `lib/map/shell.ts`).
- **Done (Claude, 2026-11-07, lane `t18-map-select`), evidence per criterion** (in `tests/e2e/map-select.spec.ts` unless named):
  - **J3:** with the base map's GeoJSON aborted, the note and credit show, the list filters and a profile opens (`@journey`, Chrome, WebKit and Firefox).
  - **J5 subset:**
    - Enter on a marker takes focus into its popover, and on a cluster that lists, into its list. On phones at the 25% rule's zoom, central Ghent is one cluster: cluster, list, shop.
    - Esc, and the popover's × from the keyboard, give focus back.
    - Names read "{n}. {shop}, {place}", and the selection is announced ("Selected: …").
    - Also covered in `map.spec.ts`.
  - **`select=`:** a link reopens its shop selected with its filters. Back brings back each entry's own selection. An unknown id and suppressed D15 make the same page, after hydration and on the wire, against a same-id control (K-11): the map reads `select` from the link itself and the server never handles it.
  - **D18 and D19:** selected one by one from their cluster's list at the closest zoom.
  - **Attribution:**
    - the static credit while the map loads, the live credit when ready, and the credit in the note when the map fails;
    - above the phone sheet at every snap (`phone-shell.spec.ts` J10).
  - **ADR-0006:** no new component; tokens only; axe at every width in the existing map tests and here. A card's keyboard focus brings an off-screen marker into view, quietly and above the phone's sheet.
- **Limits recorded (Claude, 2026-11-07):**
  - A `select=` for a city-level shop that a `bbox` link's view leaves out under the 25% rule selects nothing: that shop is not on the map. The note and its Zoom out still name it. §3 asks that such a link frame the map to include it; that waits for a view-and-select rule from the owner (the view and the selection disagree).
  - Any error from the development base map's GeoJSON makes the map unavailable. A production style's tiles are ticket 22's to judge.

