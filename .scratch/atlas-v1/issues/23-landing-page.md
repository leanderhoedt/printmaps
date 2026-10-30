# 23: Landing page

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 04 (Site chrome), 08 (Explore list), 11 (Map-to-profile tracer), 13 (Capability filters)
**Sources:** FR-001, FR-003, FR-030 · COPY §3 (D-027 headline, 3-second test) · D-025 landing design · ADR-0003 · D-033 (landing must not wait for the phone sheet)

**What to build:** The front door states the promise, geography and maker within three seconds, offers search, process chips and a live preview of the atlas, and shows real counts only when real records exist.

**Demo:** Open / at 1440 and 390 px and search from the hero.

## Boundaries
- **In:** The approved H1 "Find the right print shop, not just the nearest one.", subhead, search into /explore, popular process chips, reassurance and attribution lines, a live atlas preview (map leaf from 11) on desktop and a responsive phone layout, the count "{n} print shops mapped in {region} · last updated {date}" or "Building the atlas, one shop at a time." when there are none, the coverage line (its Add a shop link arrives with 36); replaces the stack-check root page; no popups.
- **Out:** The phone map-first landing shell (35).

## Acceptance criteria
- [ ] Copy matches COPY §3 exactly; counts are computed from published listings, never hard-coded.
- [ ] Search submits to /explore with the parsed query.
- [ ] The preview loads on demand; the landing works without map JavaScript.
- [ ] The maker credit is visible (J8); the static atlas plate (SVG) or the headline is the LCP element, and the live map fades in afterwards (COMPONENT-STATES §3).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E at five widths; axe; bundle budget.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
