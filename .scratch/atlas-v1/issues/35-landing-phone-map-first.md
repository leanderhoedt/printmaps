# 35: Landing opens map-first on phones

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** in-progress
**Blocked by:** 23 (Landing page), 28 (Phone map-first shell)
**Sources:** FR-005 (D-026: phones open /explore and the landing map map-first) · COMPONENT-STATES §3a (the landing adds a compact H1) · D-025 landing phone design

**What to build:** On phones the landing opens on the live map with the results sheet, the compact H1 and the search above it, reusing the explore shell.

**Demo:** Open / at 390×844 and at 844×390.

## Boundaries
- **In:** The landing phone shell in portrait (sheet) and landscape (side panel, search row first, then the compact H1), reusing 28 and 34; the rest of the landing follows below the shell; desktop landing unchanged.
- **Out:** Any behaviour beyond the explore shell.

## Acceptance criteria
- [ ] Portrait phones open with map, sheet at half and the compact H1; map-band thresholds met.
- [ ] Landscape shows the side panel with the search row first, then the compact H1.
- [ ] Content below the shell stays reachable; page scroll is never trapped.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- J10 landing subset; axe; screenshots.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Implemented (Claude, 2026-11-14, lane `t35-landing-phone`, stacked on `t34-landscape`), reusing Explore's shells (28, 34):**
  - **Shell:** the landing's map section is a `ResultsShell` with `layout="landing"`: from md (not landscape) the page keeps ticket 23's framed plate and hides the shell's head and list; on phones the live map fills the first screen. The head is the count (a status, as Explore, with a visually hidden "Search results" heading the cards follow) and the list is the first page of Explore's default search, the same shops as the markers (one read per request, `cache`).
  - **Portrait:** the compact H1 (`t-h3` size) and the search sit above the map; the eyebrow, subhead and aside give way on phones (the prototype hides them in the shells); the sheet opens at half; the plate's rulers, caption and "Explore the map" step aside in the shells, as the prototype. Phones narrower than 375px or shorter than 700px get the compact inline "Search" label (COMPONENT-STATES §2).
  - **Landscape:** the side panel of 34: the search row first, then the compact H1 (`min(--fs-h3, 2.3vw)`), then the count and the cards; the map on the right.
  - **Below the shell:** how the atlas works, the cities and the facts follow; the page scrolls past the shell (never trapped).
  - **Without JavaScript:** phones keep the framed static plate with the cards following (`landingNoScript`, as Explore's no-JS style).
  - **Evidence:** `tests/e2e/landing.spec.ts`: portrait at 390×844 and 360×780 light and dark (sheet at half, map band ≥ 45%/40%, H1 above the search above the map, count and cards, a wheel over the headline scrolls the page to "How the atlas works", axe, no overflow); landscape at 844×390, 667×375 and 740×360 on Chromium light and dark and WebKit (search row, then H1, then count; map ≥ 60%; no overflow; below-shell content reachable; axe); ticket 23's tests at every width (the plate's "Explore the map" checked from 768). Screenshots: `docs/review/evidence/35-landing-phone/` (portrait 390 and 360, landscape 844 and 667, light and dark); ticket 23's landing screenshots regenerated.
