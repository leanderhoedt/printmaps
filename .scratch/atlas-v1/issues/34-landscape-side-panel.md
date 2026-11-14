# 34: Landscape side panel (D-031) in the app

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** in-progress
**Blocked by:** 28 (Phone map-first shell)
**Sources:** FR-005 (D-031) · COMPONENT-STATES §3a (owner's ten refinements, verbatim, and the prototype reference) · TEST-SEAMS J10 (landscape) · validated renders in docs/brand/review/shots · owner D-025 ticket instructions ("Functional landscape layout for phones and tablets")

**What to build:** Phones in landscape get a compact results panel on the left and a dominant live map on the right, implemented in the app exactly as validated in the D-031 prototype (no redesign).

**Demo:** Open /explore at 844×390, 667×375 and 740×360; rotate from portrait to landscape.

## Boundaries
- **In:** Trigger: landscape with height ≤ 500px; panel `clamp(248px, 34vw, 320px)` plus the left safe-area inset; map ≥ 60% of the width where feasible; compact header and one search row with Filters and Map | List; compact cards that keep the first capability's evidence label and the city-level note; Map | List expands either view and returns to both; full-map/full-list fallback when the panel cannot show the count and the first card down to its capability, or the map would get less than 150px; safe areas through a test hook; rotation keeps camera, selection, filters and query; one-finger pan only for touch pointers. The §3a prototype choices are confirmed here unless the owner vetoes them.
- **Out:** Real devices (67).

## Acceptance criteria
- [ ] J10 landscape at 844×390, 667×375 and 740×360: panel plus map ≥ 60%, no overlaps, panel scrolling never pans the map.
- [ ] Browser-chrome heights 844×340, 667×325, 740×304 and 568×270 fall back to full views; nothing opens on "0 shops".
- [ ] With 47/47/21 emulated insets, controls, rulers, logo and dialogs stay clear.
- [ ] Rotation keeps state and the same map instance.
- [ ] Compact cards show evidence labels and city-level notes.
- [ ] Tablets keep the tablet layout without overlaps in portrait (768×1024) and landscape (1024×768).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- Landscape e2e on Chromium and WebKit; axe on two landscape states; screenshots.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 28 (Claude, 2026-11-07):** the portrait shell (`components/discovery/results-shell.tsx`) applies under `max-width: 767px` (`PHONE`, `lib/map/shell.ts`).
  - Safe areas: the sheet pads `env(safe-area-inset-bottom)`, but that reads 0 until the viewport is `viewport-fit=cover`, a site-wide choice left here with the §3a test hook.
  - Rotation: the snaps re-size on resize, but the map keeps the view insets it was made with.
- **Implemented (Claude, 2026-11-14, lane `t34-landscape`), as the validated D-031 prototype (`docs/brand/validation/landing/landing.css`, `atlas-map.js`):**
  - **Trigger and variants:** landscape and at most 500px tall, whatever the width (`LANDSCAPE`, the `land:` Tailwind variant); the portrait sheet is now `sheet:` (portrait phones, or below md and taller than 500px), so a short landscape phone below md gets the panel, never the sheet (`lib/map/shell.ts`, `app/globals.css`).
  - **Layout (`.results-shell[data-land]`, globals.css):** the panel `clamp(248px, 34vw, 320px)` plus the left inset, the live map on the right (≥ 60% at 667–844px); the search row heads the panel (label for screen readers, the placeholder shows, an icon Search button); Filters (its icon, named "Filters") and the Map | List switch sit on the map beside it; the header is 48px; the panel's head is the count (the widened-scope note and the sort follow the cards, as phones place the sort note); compact cards in the split (name and place one line each, the first capability with its provision and evidence label, a city-level shop's note; the full list shows whole cards in columns); zoom top right, the credit bottom right, the scale steps aside.
  - **Map | List:** neither pressed while both show; pressing one side shows it alone, pressing it again returns to both; `view=list` in the link and the session as in portrait.
  - **Fallback (refinement 10):** the full map, with Map | List between full views, when the panel cannot show the count and the first card down to its capability and provision (measured in the split, remembered), or the map's clear height (inside its framing: the switch row and the credit) is under 150px: 844×340, 667×325, 740×304 and 568×270 fall back; 844×390, 667×375 and 740×360 split.
  - **Rotation:** the same React tree, so the same map instance (a `data-instance` test hook), camera, selection, filters and query; the map re-reads its framing and gestures on resize (one finger pans in either shell).
  - **Safe areas:** `--inset-l/-r/-b` default to `env(safe-area-inset-*)` and are the test hook; the header, the panel, the map controls and the Filters sheet clear them. `viewport-fit=cover` is not set: without it browsers inset the page themselves, and a site-wide change (the top inset in portrait) is left for real-device validation (ticket 67).
  - **Evidence:** `tests/e2e/landscape.spec.ts` (the three split sizes with geometry, no overlaps, scroll never pans, axe and overflow; the four chrome heights falling back, never "0 shops"; the switch's three states and the link; 47/47/21 insets; rotation; tablets 768×1024 and 1024×768) on Chromium light and dark and WebKit; with the phone-shell, Explore, filters, map-results, results-first and unified-search specs at every width: 330 passed, 0 failed. Screenshots: `docs/review/evidence/34-landscape/`.
