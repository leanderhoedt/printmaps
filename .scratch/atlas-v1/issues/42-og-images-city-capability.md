# 42: Link-preview images for city and capability pages

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 29 (Link previews: home and shop), 41 (Capability pages)
**Sources:** FR-040 (city, category) · docs/04 (Open Graph)

**What to build:** City and specialty pages unfurl with branded previews that show real counts.

**Demo:** Open the preview images of /places/be/ghent and /capabilities/risograph.

## Boundaries
- **In:** Preview images for places and capabilities through the renderer; counts straight from the database; pages that answer 404 get no image; cache tags.
- **Out:** Instagram templates (43).

## Acceptance criteria
- [ ] 1200×630 PNG; counts equal the page queries (test).
- [ ] A page that answers 404 gets a 404 image response.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 and S6 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
