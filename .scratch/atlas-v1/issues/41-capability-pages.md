# 41: Capability pages

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 40 (City pages)
**Sources:** FR-039 (capabilities), FR-042, FR-037 (definitions) · spec §3

**What to build:** Pages per process or finishing explain the craft in plain words and list eligible shops, giving specialty searches a strong landing point.

**Demo:** Open /capabilities/risograph and an inactive capability (404).

## Boundaries
- **In:** `/capabilities/[slug]` for active taxonomy values with their approved definitions; eligible shops ordered by the FR-011 ranking (no editorial boosts); index and sitemap only with ≥ 3 published shops, otherwise noindex; internal links; honest JSON-LD; shared eligibility logic with 40.
- **Out:** Link previews (42).

## Acceptance criteria
- [ ] An active capability with ≥ 3 shops is indexable; an inactive one answers 404; one with fewer shops is noindex.
- [ ] Ordering follows FR-011 exactly.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S6 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
