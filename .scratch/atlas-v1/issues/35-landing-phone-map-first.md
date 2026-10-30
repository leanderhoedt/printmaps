# 35: Landing opens map-first on phones

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** ready-for-agent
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
