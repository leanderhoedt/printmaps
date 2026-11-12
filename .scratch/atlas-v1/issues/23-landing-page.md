# 23: Landing page

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** in-progress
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
- **Implemented (Claude, 2026-11-12, lane `t23-landing`):** `app/page.tsx` replaces the stack-check page with the D-025 landing: the COPY §3 eyebrow, H1 (sized to its column, as the prototype's `min(--fs-h1, 10.4cqi)`), subhead, search (label, placeholder and "Search the atlas" from COPY §3, into Explore with the parsed query; `SearchForm`'s `landing` variant), the reassurance line; popular processes (active process terms with published shops, most first, each counted as Explore's filter finds them, linking to `/explore?process=…`); "Start with a city" (places with published shops, linking to their place pages, whose lists match the counts); the count line from published listings (`lib/landing.ts`: "{n} print shops mapped in Belgium · demo data · last updated {date}", or "Building the atlas, one shop at a time." with none); the coverage line with Add a shop; the attribution with PREPTA's link once configured (`MakerName`, shared with the footer). The live preview is the map leaf of ticket 11 (`LandingMap`, MapLibre on demand) over the static plate, in the D-025 plate frame (column letters, row numbers, the plate caption), with "Explore the map". Phones order hero, map, then where to start (the D-025 phone design); ticket 35 makes them map-first. Metadata: the approved OG title as the page title, the subhead as the description (also the site's default, replacing "Stack check"), canonical `/`, the existing home preview image. The headline is the LCP; data streams in under Suspense.
  - Evidence: `tests/e2e/landing.spec.ts` (copy, the preview's map ready and its link, axe and overflow at every width in light and dark; the count equal to the database's; search, a process and a place lead into the atlas; without JavaScript the form searches and the plate shows; title, description, OG and canonical; the headline or plate is the largest paint), screenshots in `docs/review/evidence/23-landing/` (1440 desktop, 390 portrait, 844 landscape; light and dark). Specs that visit `/` (chrome, explore, design system, legal, press, add a shop, sign-in, removal): 484 passed with the landing spec. JS budget: `/` re-baselined from 192.0 to 216.0 kB gzip (the search box with suggestions and the map loader), the other routes unchanged.
  - Not in the preview yet: the design's "In this view" list panel over the map. A list there would have to follow the map; Explore has it, and ticket 35 brings the shell to the landing.
