# 69: Consistency polish from the visual review

**Priority:** P1 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 11 (Map-to-profile tracer), 19 (Unified specialty search), 23 (Landing page)
**Sources:** FR-005, FR-006, FR-009 · docs/brand/VISUAL-REVIEW.md round 2 (P3 row) · IMPLEMENTATION-PATH "Remaining prototype weaknesses" and release classification
**Why P1:** The IMPLEMENTATION-PATH release classification lists the VISUAL-REVIEW P3 polish as not release-blocking.

**What to build:** Small inconsistencies found in the prototypes stay out of the app: marker numbers mean one thing everywhere, plate numbers match, and the search placeholder never truncates awkwardly beside a chip.

**Demo:** Compare marker and card numbers on explore and landing; type a place and look at the placeholder at 360 px.

## Boundaries
- **In:** One numbering rule for map markers and cards on discovery views; consistent plate numbering across landing, explore, profile and social assets; placeholder and chip layout in the search field.
- **Out:** Items already covered elsewhere: `select=` keeps filters (18), camera in the URL (20).

## Acceptance criteria
- [ ] Marker and card numbers follow one documented rule on every discovery view.
- [ ] Plate numbers match across pages and social assets.
- [ ] The search placeholder stays readable next to a chip from 360 to 1440 px.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E screenshots at five widths.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from the milestone B review (Claude, 2026-11-07, `docs/review/evidence/milestone-b-discovery/REVIEW.md` issues 2, 3 and 9):** on desktop the first result card starts at about 680 px under the full hero after a search: collapse the hero to a compact search bar once results show; shorten the results header (copy with the owner); keep the static plate with the searched place beside the empty-scope panel.
