# 11: Map-to-profile tracer: live map, marker, card, profile (early integrated slice)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 08 (Explore list)
**Sources:** FR-005 (desktop split, part), FR-009 (selected-shop journey, release-critical), FR-013, FR-014 (markers by precision, from ticket 14) · ADR-0006 (`next/dynamic`) · docs/03 mapping · owner D-025 ticket instructions ("Selected shop interaction") · TEST-SEAMS J1 · D-033 (early integrated map-to-profile slice)

**What to build:** An early, tested proof of the release-critical journey: on /explore a live MapLibre map shows the current results; selecting a marker reveals that shop's card with "View profile" and the website action, and the profile opens. The list keeps working if the map never loads.

**Demo:** Open /explore?place=ghent, select the D01 marker, follow View profile, then the website action.

## Boundaries
- **In:** MapLibre GL JS loaded with `next/dynamic` in a client leaf behind the static plate; a development style through `NEXT_PUBLIC_MAP_STYLE_URL` with a local fallback style; markers for the current result set from `lib/discovery` (bbox-capped); desktop split layout (list about 35–42%, map right); marker select highlights the card (`aria-current`) and opens a desktop popover with View profile and website; card select highlights the marker; simple stacking on phones (the full phone shell is 28).
- **Out:** Clustering, attribution polish, tiles-down banner, complete keyboard and screen-reader support, `select=` deep links (18); results that follow the map (20); production tiles (22).

## Acceptance criteria
- [x] E2E at 1440 and 390: search Ghent → select the D01 marker → the card shows View profile and the website action → the profile opens → the website link has safe attributes (J1 through the map). (`tests/e2e/map.spec.ts` "J1 through the map", `@journey`: every Chrome width in light and dark, WebKit iPhone 13 and Firefox 1280; the popover carries View profile and Website (`target=_blank`, `rel=noopener noreferrer`))
- [x] Selecting a card highlights its marker; selecting a marker marks its card `aria-current`. (pointing at or focusing a card rings its marker or the cluster holding it; a marker's selection marks the card (`map.spec.ts` selection and keyboard-focus tests))
- [x] With MapLibre blocked, the list and profile links still work without errors. (`map.spec.ts`: the MapLibre chunk is aborted; the page says "Map unavailable right now.", the profile link works, no page error)
- [x] Markers use the approved marker tokens; the map lives only in a client leaf and loads on demand within the bundle budget. (S1 marker and cluster utilities from tokens; `next/dynamic` client leaf; `/explore` first-load 199.2 kB gzip within its 211.5 kB limit (`pnpm budget`))
- [x] Markers follow ADR-0005: an exact listing at its published point, a city-level listing at its place's public reference point with the city-level marker style (ADR-0005 §1, §4), a hidden listing without a marker; an e2e test shows D10's marker at Ghent's reference point and checks the marker payload with `storedPointsIn` (`tests/e2e/helpers.ts`). (From ticket 14, 2026-11-06.) (migration 0007; `tests/integration/discovery.test.ts` \"Map markers\"; `map.spec.ts` D10 at 3.725, 51.054 and `storedPointsIn` over the page)
- [x] Markers come from the bbox-capped search, never a full-table query (test). (markers come from the scoped search, capped at 50 (migration 0007 `search_shops`); `map.spec.ts` counts one marker per listed result (14 for Ghent, not the 17 published). No bbox exists yet: ticket 20)
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it. (no new shadcn component; tokens only; client leaf with the list fallback; axe at 360–1440 in light and dark with a marker selected; keyboard: markers, clusters, list popover, Esc; 44px touch targets)

## Verification
- J1-map on Chromium, WebKit and Firefox; axe; bundle budget.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Neon migration (D-044, 2026-10-31): split.** The provider-independent portion may proceed now in its own lane: the MapLibre client component loaded with `next/dynamic`, markers, clusters, selection, the list fallback and the card, against a typed `MapShop` contract, tested with unit fixtures (never presented as public data). The query that feeds published points (a projection column and its read) waits for ticket 82, which owns `lib/db` and the schema.
- **Hand-off from ticket 14 (Claude, 2026-11-06):** the map's markers follow ADR-0005: an exact listing at its published point, a city-level listing at its place's public reference point (never its stored point), a hidden listing with no marker. The marker payload must pass the `STORED_POINTS` scan (`tests/e2e/helpers.ts`), and the map shows the current scope's results (ticket 89).
- **Built 2026-11-07 (Claude), lane `t11-live-map`.** MapLibre GL JS 6.15.0 over the development base map (Natural Earth 1:10m, public domain, `public/map/`; production tiles through `NEXT_PUBLIC_MAP_STYLE_URL`, ticket 22). Also, at the owner's request ("marker clustering where appropriate"), the COMPONENT-STATES clusters: 32/40/48 by count, zoom to their shops, a list popover where no zoom can part them. Hand-offs: 18 (`select=` links, keyboard path into a popover), 20 (camera in the URL, ADR-0005 §5 viewport rule not yet applied), 22 (tiles), 28 (phone shell, Map | List switch). Visual QA screenshots and review: LANE-LOG `t11-live-map`.
