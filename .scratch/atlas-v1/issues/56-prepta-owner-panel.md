# 56: PREPTA resource panel for shop owners

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 44 (Aggregate analytics), 48 (Owner dashboard)
**Sources:** FR-031, FR-033 (static UTM, no identifiers), FR-032 · COPY §9 (panel copy and condition) · D-008 · docs/04 brand disclosure and commercial boundaries · D-033 (owners discover PREPTA tools through transparent, optional integration)

**What to build:** Claimed owners discover relevant PREPTA tools through a clearly labelled, optional panel in their dashboard. It is never required, and never appears in search, the map or profiles.

**Demo:** With `NEXT_PUBLIC_PREPTA_URL=https://prepta.example` and approved content, open the owner dashboard; remove either and reload.

## Boundaries
- **In:** An owner-only dashboard panel labelled "Provided by PREPTA" with the COPY §9 text, shown only when `NEXT_PUBLIC_PREPTA_URL` is configured and approved PREPTA product content is present (FR-031: "only after verified working URL and product claims are supplied"); the dashboard itself is open only to approved owners; an outbound link with documented static UTM parameters only; the `prepta_resource_opened` aggregate event (44); no effect on claiming, editing, publishing or ranking.
- **Out:** Any PREPTA placement elsewhere (forbidden by COPY §9).

## Owner blockers
- Production only: a verified PREPTA URL and approved product copy (D-008); the panel stays hidden until supplied. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [ ] TEST-SEAMS S8: without the variable the panel is absent; with the test-only `https://prepta.example` and approved content it shows "Provided by PREPTA"; with approved content missing it is absent.
- [ ] The link carries only the documented UTM parameters, with no user, shop or session identifier (FR-033).
- [ ] Ranking-invariance tests still pass and no PREPTA string appears in search, map or profile main content (test).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S8 config-gate test; S1 invariance; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
