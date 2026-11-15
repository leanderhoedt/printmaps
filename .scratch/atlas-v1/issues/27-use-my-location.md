# 27: "Use my location"

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** done
**Blocked by:** 20 (Map-driven results)
**Sources:** FR-012 · COPY §5 (Locate button) · COMPONENT-STATES §3a (map controls) · docs/05 consent

**What to build:** Visitors can choose to centre results on where they are; nothing precise is stored, logged or shared.

**Demo:** Tap the locate control on /explore and allow or deny the browser prompt.

## Boundaries
- **In:** A locate control in the map controls that asks for browser permission only on tap; coordinates rounded to 2 decimals (about 1 km) before they reach the URL or the server; never logged; denied or unavailable location moves focus to the manual place input with a message.
- **Out:** Analytics never records location (44).

## Acceptance criteria
- [x] No permission prompt appears without a tap (e2e).
- [x] The URL and server receive at most 2 decimals (test); server logs contain no coordinates (logger test).
- [x] A denial shows the message and focuses the manual place input.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E with mocked geolocation on Chromium and WebKit.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 20 (Claude, 2026-11-07):** a located visitor's view can go straight into the link as `bbox` (`exploreHref({ ...query, bbox })`); the page and the map then follow it like any view.
- **Implemented (Claude, 2026-11-14, lane `t27-use-my-location`):**
  - **Control:** "Use my location" (title "Use my location (asks permission; nothing is stored)", COPY §5) stacks with the zoom in the shared map leaf, on Explore and the landing (not the profile's mini-map). The browser is asked only on a press (`getCurrentPosition`, low accuracy, cached up to 10 minutes).
  - **Precision:** the position is rounded to 2 decimals (about 1 km) in the page, and only a view of about 7 km a side around it, every edge in 2 decimals, is passed on: Explore keeps its filters and text and drops the searched place; the landing goes into Explore. Nothing more precise leaves the browser; nothing is stored or logged.
  - **Refused or unavailable:** an info toast "Your location isn’t available. Type a city or postal code instead." (Claude's draft, COPY §5) and focus moves to the search box.
  - **Evidence:** `tests/e2e/locate.spec.ts` (journeys, Chromium and WebKit): no Geolocation call on loading Explore or the landing; allowed: the link holds `bbox=3.68,51.02,3.78,51.08` for a position of 51.05432, 3.72578, filters kept, no request carries a coordinate with more than 2 decimals; refused: the message and the focused search box. `tests/integration/locate-logs.test.ts`: a failing search around a location logs the failure without its coordinates.
  - **Note:** a browser that leaves the permission prompt unanswered gives no answer at all (the request's timeout counts only once permission is given), so nothing happens until the visitor answers it; Firefox under automation behaves so, and the refusal e2e runs on Chromium and WebKit only.
- **Review (two-axis, 2026-11-15) and fixes (Claude):** 0 critical, 0 high, 2 medium, 6 low. Fixed: locating from a distance-sorted search drops the sort (it needs the place the view replaces) and the selection (it may be outside the view), e2e from `sort=distance`; the logger test now runs the real gazetteer and facets, checks the search received the 2-decimal view and makes the search fail as the database does under load, so the route's own log is what is tested; the button keeps focus while the browser answers (no `disabled`) and shows the spinner; zoom and locate keep their page order in the compact row (Tab follows what is seen).
  - Not changed, recorded: a visitor outside the map's bounds gets an empty view ("No perfect match") rather than a message; the 2-decimal view is in the link, so hosting access logs hold it (FR-012 allows 2 decimals; "nothing is stored" is true of the position); FR-012's "near me anchor" is a view around the visitor, with no distance order from the point (a departure the owner may decide); the landing's allowed and refused paths share Explore's code and are tested there.
  - **Framing (found by the e2e, 2026-11-15):** with Use my location the right-hand control column is taller, and at 390 portrait it reached the Liège marker (axe target-size): markers are now framed left of the whole column (76px, as the prototype's `visibleBox`), except on compact phones, where the controls join the switch row and the old 64px stays (wider there merged D06 into a cluster at 360). e2e: the map, landing, phone-shell, map-select, map-results, landscape, Explore, locate and profile specs at every width (511 passed) and again at the phone widths and WebKit (113 passed, 0 failed).
- **D-071 follow-up (owner ruling 2026-11-15; Claude), lane `t27-near-me`:** a view made by Use my location carries `near=1` (no coordinate of its own; only with a view; dropped when the visitor moves the map). Explore labels it "Near you: a view about {km} km across, around your approximate position (rounded to about 1 km)." with **Widen the search** (the view doubled; absent at the widest view); filters, Clear all and the empty state keep the label. Default about 7 km (the 0.1° view), opt-in only, rounding and no storing or logging as before, the ranking unchanged (the view's centre is the rounded position).
  - **Evidence:** `tests/e2e/locate.spec.ts`: denied (refused prompt), unavailable (no position), nothing nearby (the empty view, labelled, with Widen and Show all), allowed and expanded (7 km, then 14 km after Widen), Clear all keeps the label; unit tests for `near`'s parsing and the width.
  - **Review (two-axis, Claude, 2026-11-15):** 0 critical, 0 high; 1 medium fixed (filters and Clear all lost the label); lows fixed (no Widen at the widest view; the label computed once; `boxKm2`'s doc) or recorded (no test that moving the map drops `near`; Widen and the empty state's Zoom out may sit side by side).
