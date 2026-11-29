# 28: Phone map-first layout with the results sheet (D-026)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** done
**Blocked by:** 20 (Map-driven results)
**Sources:** FR-005 (D-026) · COMPONENT-STATES §3a (default, snaps, gestures, containment, sync, controls, view switch, motion, accessibility, short height) · COPY §5 (view switch, sheet handle) · TEST-SEAMS J2, J10 (portrait) · D-025 baseline

**What to build:** On phones /explore opens on the live map with the results sheet at half height; the sheet snaps, the list scrolls without moving the map, and a Map | List switch keeps everything in place.

**Demo:** Open /explore at 390×844: drag the sheet, use the handle by keyboard, switch Map | List, reload.

## Boundaries
- **In:** The portrait shell (100dvh) with peek, half and near-full snaps; drag with velocity snapping on the handle and header; the non-gesture handle "Resize results" (tap, Enter or Space cycles; arrow keys move); list scroll never pans the map and page scroll is never trapped; controls stay above the sheet edge (right-edge stack, or the switch row on screens narrower than 375px or shorter than 700px); Map | List (existing segmented control) without re-initialising the map; the view in the URL and in session memory, never overriding an explicit deep link; map band ≥ 45% at 812px tall and up, ≥ 40% at 700px and below; focus order search → filters → switch → list → map; reduced motion.
- **Out:** Landscape (34), the landing on phones (35).

## Acceptance criteria
- [x] J2: toggle + in-house + reload gives the identical URL and result IDs, with `view=list` restored.
- [x] J10 portrait: opens on the map with the sheet at half at 320/360/375/390/430 and 375×560; map-band thresholds met.
- [x] Gestures, handle keys and the switch work; list scrolling never moves the map (touch tests on Chromium and WebKit mobile).
- [x] The same map instance survives every switch (test).
- [x] Reduced motion makes snaps instant.
- [x] Tapping a marker opens the sheet to at least half with that shop's card marked `aria-current`, showing View profile and the website action (FR-009); e2e on the phone projects.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- Touch e2e suites; axe; screenshots compared with the approved prototype.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 11 (Claude, 2026-11-07):** on phones the map is a 320px band between the count and the cards, controls bottom right, the credit bottom left under the scale, a selection centred so its popover fits. The Map | List switch, the bottom sheet and its detents are this ticket's; on a narrow map the credit can still sit over a marker after centring.
- **Hand-off from the milestone B review (Claude, 2026-11-07, `docs/review/evidence/milestone-b-discovery/REVIEW.md` issue 2):** after a search on a 390×844 phone, the first result card starts about 1,065 px down (hero, form, results header, 320 px map band); the map-first shell should open on results.
- **Hand-off from ticket 20 (Claude, 2026-11-07):** on phones the list already follows every move of the map (no toggle; `ExploreMap` checks `(max-width: 767px)`), with `bbox` in the link and Back restoring the view; the shell's sheet should read the "in this view" count line and the city-level note rows the page already renders.
- **Second hand-off from ticket 20 (Claude, 2026-11-07, after review):** the map applies the 25% rule to city-level markers and will not zoom a cluster past it. On the current 390 px phone band (about 254 × 144 px unobstructed), the closest zoom that keeps Ghent's city-level shops counted holds all of central Ghent in one cluster, whose list scrolls inside the map (`docs/review/evidence/20-map-results/04-cluster-list--390x844-dark.jpg`). The map-first shell's larger map parts it. The view and its count use the unobstructed map (`paddingFor` in `atlas-map.tsx`), so the switch row's inset belongs there.
- **Implementation (Claude, 2026-11-07, lane `t28-phone-shell`):**
  - `components/discovery/results-shell.tsx` (client) holds the stage, the sheet (handle, head, scrolling list) and the Map | List switch (`SegmentedControl`, COPY §5 "Show results as").
  - The page still renders the head, the cards and the map on the server, and the map keeps its `next/dynamic` slot. From md the sheet is `display: contents`, so the md and lg grid is unchanged.
  - Snaps:
    - peek: the count and the first card's top edge;
    - half: the first card whole, or an empty view's actions;
    - near-full: an 88px strip for the switch row and the credit.
  - They are measured once per screen. The map band's share wins: 45% of a screen 812px or taller, 40% at 700px and below.
  - The controls ride the sheet's edge. The zoom joins the switch row at near-full and on narrow (< 375px) or short (< 700px) screens.
  - The view and its framing use the map above the sheet at half (`paddingFor`). One finger pans in the shell.
  - `view=list` lives in the link, written in place and again after each navigation, and in session memory. A link naming its view wins. The page builds its links without it.
  - When the map fails, the sheet stands near-full under the note. Without JavaScript, phones get the plain list.
- **Limits recorded (Claude, 2026-11-07):**
  - On a very short screen with the demo ribbon (375×560, 320×568), the band's 40% wins over the first card. At half the count and the sort show, and the card is a short drag away; without the ribbon (production) it fits.
  - `env(safe-area-inset-bottom)` is in the sheet's padding but stays 0 until the viewport is `viewport-fit=cover`. That is a site-wide choice, handed to 34 (landscape and safe areas) with the §3a test hook.
  - Playwright cannot send touch moves to WebKit. The touch scroll and swipe tests run in Chrome (DevTools gestures); WebKit runs the handle, the drag (pointer) and J2. Real iOS and Android before launch (§3a validation matrix).
  - Tapping a card recentres the map only when its marker is off-screen (§3a "Sync"); a marker under the sheet counts as off-screen. Handed to 18 (card selection, `select=`).
- **Hand-off to 34 (Claude, 2026-11-07):** the shell is portrait-only (`max-width: 767px`); landscape phones at 768px and up get the wide layout. Rotation re-sizes the snaps (resize), while the map keeps the insets it was made with.
- **Done (Claude, 2026-11-07), evidence per criterion** (all in `tests/e2e/phone-shell.spec.ts` unless named):
  - **J2:** process, in-house and List, then a reload: the same link, the same result ids, List restored (`@journey`, WebKit too).
  - **J10 portrait:** 320×568, 360×780, 375×812, 390×844, 430×932 and 375×560. Each opens at half with the map band's share, and the controls stay above the sheet at every snap.
  - **Gestures, keys and the switch:**
    - the handle by keyboard; a drag up; a flick down;
    - a touch scroll on the list (Chrome);
    - a swipe on the head moves the sheet, not the page;
    - Map | List.
  - **The same map:** the canvas element is the same after the switches.
  - **Reduced motion:** the snap is instant, with a transition of 0s.
  - **Marker tap:** the sheet goes to half, the card is `aria-current` and in view, and View profile and Website show in the popover.
  - **ADR-0006:**
    - the brand `SegmentedControl` (shadcn Toggle), tokens only (`rounded-t-xl`, `ease-atlas`, `shadow-e1`);
    - MapLibre still through `next/dynamic`; the map unavailable, no JavaScript and empty-view states;
    - axe and no overflow at half and near-full on the four phone projects, and the wide layouts unchanged (full suite).
  - **Screens:** `docs/review/evidence/28-phone-shell/` (390 light and 360 dark: half, peek, List, marker and card, empty view, map unavailable).
  - **Gates on `45d83f7`:**
    - `pnpm check` 0 (298 unit);
    - `pnpm test:db` PASS (67);
    - `pnpm test:integration` 0 (146);
    - full e2e 814 passed, 501 skipped (classified), 0 failed;
    - `pnpm budget` 0, with `/explore` re-baselined on purpose (LANE-LOG);
    - `pnpm secrets:scan` no leaks.
  - **Review:** two axes and a confirmation pass, with no critical or high left (LANE-LOG).

