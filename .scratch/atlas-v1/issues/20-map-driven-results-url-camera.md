# 20: Results follow the map, camera in the URL, back and forward

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** done
**Blocked by:** 11 (Map-to-profile tracer), 14 (Precision-aware distance)
**Sources:** FR-005 (viewport updates results), FR-008 (viewport rounded to 3 decimals, back/forward), FR-011 (D-028 viewport inclusion; normal search always includes city-level listings) · ADR-0005 §5 · COPY §5 · TEST-SEAMS S1 (viewport cases)

**What to build:** Panning the map updates the "in this view" results; camera, filters and selection live in the URL so back, forward and shared links restore exactly what was on screen, and city-level shops are never silently dropped.

**Demo:** Pan the map and watch "in this view"; zoom in until the city-level note appears and use Zoom out; use back and forward.

## Boundaries
- **In:** The unobstructed-box count "{n} shops match in this view"; the "Update results when the map moves" toggle; viewport rounded to 3 decimals in the URL; history entries with back/forward restoring filters, selection, viewport and sort; the viewport empty state (No shops in this view · Zoom out · Show all {n}); the D-028 25% rule with the city-level note row and one-tap Zoom out; place and text searches, list fallbacks and the API without bbox always include matching city-level listings.
- **Out:** Phone geometry (28), geolocation (27); selection in the link (`select=`, 18: "`select=` deep links restore the selection and keep filters"). Reconciled 2026-11-07 after the spec review: Back and Forward here restore filters, viewport and sort, and the selection once 18 puts it in the link.

## Acceptance criteria
- [x] S1 viewport cases: a 50 km² view includes the city-level listing; 30 km² excludes it with `cityLevelOutside`; a reference point outside the view excludes it.
- [x] The note row reads as COPY §5 and its Zoom out restores the listing; counts never drop silently.
- [x] Back and forward restore the full state in the link: filters, viewport and sort (e2e; selection with 18's `select=`); malformed viewport parameters are handled gracefully.
- [x] Panning never triggers a full-table scan (capped bbox query; EXPLAIN recorded).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 11 (Claude, 2026-11-07):** the map frames the current results and never changes them; camera state is not in the URL. Known gap until this ticket: ADR-0005 §5's viewport rule (a city-level marker only while 25% of its town is in view) is not applied, so city-level markers show at every zoom.
- **Hand-off from ticket 15 (Claude, 2026-11-07):** `search_shops` takes a `bbox` (west, south, east, north) and already applies the ADR-0005 §5 rule for city-level and hidden listings (reference point inside, box ≥ 25% of the place's land area); the box still orders by the searched place, or by name without one, so "distance from the centre of the map view" (COPY §5 sort note) needs an anchor at the view centre here. `/api/shops` refuses boxes over 25 square degrees: the widest map view (`MAP_BOUNDS`, about 99 square degrees) must fall back to a search without a box. The box's `total` leaves out the city-level listings the 25% rule drops and does not count them; the list note ("1 more shop in {place} is listed at city level. Zoom out to include it.", ADR-0005 clarification 5) needs that count from the database.
- **Implementation note (Claude, 2026-11-07):** results follow the map through the link: a visitor's settled move (drag, wheel, zoom buttons) pushes `bbox` (3 decimals) as a history entry when "Update results when the map moves" is on (always on phones); the server renders the view's results; Back and Forward move the map to the link's view. In a view the view is the scope (the place anchors the distance only). Without a place, a view orders by distance from its centre (FR-011). Recorded, not built here: selection in the link (`select=`, ticket 18); the camera's zoom level in the link (the box stands for it).
- **Review fixes (Claude, 2026-11-07):** the two-axis review found these, all fixed on this lane.
  - Run as its definer, the box search read every published listing. The row policy keeps PostGIS `&&` from being an index condition, and the earlier EXPLAIN had run as `postgres`. Migration 0011 now finds the candidates through a btree on `exact_lat`/`exact_lng` (published exact points only) and the places' GIST, then reads them through the view by id. New evidence, as the definer: `docs/review/evidence/20-map-results/box-plan.md`.
  - An empty view now keeps the map and the notes.
  - A view wider than 25 square degrees leaves the link, and the search runs without it. The map keeps its camera rather than refitting to the new results.
  - A view applied from the link never interrupts a gesture.
  - The view and its framing use only the map the controls leave clear (COMPONENT-STATES §3).
  - Zoom-out boxes are rounded outward, and a box that rounding closes up is dropped as malformed.
  - `/api/shops` answers `cityLevelOutside` with a box (TEST-SEAMS S1).
  - Focus that sat on a marker or cluster comes back to the same shop, or to the map, when the results follow the map.
  - The note's link reads "Zoom out to include it/them".
- **Re-review fixes (Claude, 2026-11-07):** spec, one high (the quiet cluster zoom, see Decisions) and two mediums; standards, two mediums. All fixed on this lane.
  - SQL: `view_holds_place` holds the 25% rule once for both functions. `search_view_city_level` re-checks the coordinates as `search_shops` does. A perturbation test moves D10's and D14's stored points through four views.
  - Docs: docs/03's PostGIS line and D-049 record the btree.
  - Map: the insets are fixed when the map is made. A view from the link waits only for the visitor's own move.
  - Page:
    - an empty view with no match anywhere is the zero-results state, and Zoom out shows only when it widens the view;
    - the status line reads the city-level notes;
    - applying filters or Clear all keeps the view, and the phone sheet counts within it.
- **Decisions recorded (Claude, 2026-11-07):**
  - A cluster's zoom is the visitor's move, and the results follow it. The re-review found the first, quiet version left a city-level marker on one street block and the count stale. It zooms no closer than keeps its own city-level members at a quarter of their place, and lists its shops where that zoom cannot part them.
  - The map applies the 25% rule to its markers as well: with the toggle off, a city-level marker leaves once its town is under a quarter in view. Framing results zooms out until their towns are a quarter in view (ADR-0005 §5: "a new search … frames the map so matching city-level listings are included").
  - Only the popover's centring on a narrow map stays quiet, a small automatic pan.
  - A selection, an open cluster list and keyboard focus survive the results following the map.
  - "Show all {n}" counts once, and only for an empty view.
  - Phone geometry (the switch row inset) comes with 28, and landscape with 34.
  - Follow-up for STATUS: every search is slower than ticket 15 measured, by about 2 to 4 times on its fixture, with or without this ticket. Ticket 13's per-row `listing_matches` is the likely cause; not measured.
- **Done (Claude, 2026-11-07), evidence per criterion:**
  - **S1 viewport cases.** `tests/integration/discovery.test.ts` "Results in a view (ticket 20)": the 50 and 30 km² views, the view without the reference point, filters, the view-centre order, and the stored-point perturbation through four views. `tests/e2e/api.spec.ts` covers `cityLevelOutside` and the box as the scope.
  - **The note row and Zoom out.** `tests/e2e/map-results.spec.ts`: the note and its Zoom out; zooming in past a quarter of Ghent and back in one step, with the count equal to the cards before and after; the city-level marker under the rule with the toggle off; the note read by the status line. Screens: `docs/review/evidence/20-map-results/*.jpg`.
  - **Back and Forward.** `map-results.spec.ts`:
    - panning (`@journey`, Chrome and Firefox);
    - a view with its filters, Clear all and sort;
    - the widest view leaving the link;
    - a malformed view;
    - a cluster's zoom in the link.
  - **No full-table scan.** `docs/review/evidence/20-map-results/box-plan.md`: plans as the definer at 20,000 shops, and D-049.
  - **ADR-0006.** The follow toggle is the shadcn `Checkbox` and `Label` with `checkboxLabel`, and the empty view uses the shadcn `Button`; tokens only; MapLibre through `next/dynamic` with the list fallback. Axe and no overflow at all ten Chrome projects (light and dark) cover the views, the note and the empty view. The keyboard paths are the toggle, the zoom buttons, focus kept across new results and Enter on a cluster.
  - **Migrations.** Migration 0011 carries its rollback (new columns, indexes and two functions; no new table). `pnpm test:integration` covers the seam, and pgTAP covers the column allowlist.
  - **Gates on the lane tip:**
    - `pnpm check` 0 (293 unit);
    - `pnpm test:db` PASS (67);
    - `pnpm test:integration` 0 (146);
    - full e2e 762 passed, 417 skipped (classified in E2E-SKIPS), 0 failed;
    - `pnpm budget` 0 (`/explore` 209.0 kB of 211.5 kB);
    - `pnpm secrets:scan` no leaks;
    - `pnpm audit:deps` 0.
  - **Review.** Two axes, a re-review, and a confirmation pass with no critical or high left (`docs/review/LANE-LOG.md`).
- **Handed on:**
  - **28:** on a 390 px phone, the 25% rule's closest zoom keeps all of central Ghent in one cluster, whose list scrolls inside the map. The map-first shell's larger map is the fix.
  - **18:** `select=`.
  - **A follow-up for STATUS:** `listing_matches` runs once per row even without filters.

