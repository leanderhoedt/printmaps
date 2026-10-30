# 55: Owner share kit in the dashboard

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 45 (Share assets from public data), 48 (Owner dashboard)
**Sources:** FR-027 (owner downloads without PREPTA opt-in), FR-018 · docs/04 (marketing flywheel step 3, "Find us on Print Shop Atlas") · D-025 share templates · D-033 (owners share branded profiles)

**What to build:** Claimed owners download their branded "Find us on Print Shop Atlas" images in all three formats from the dashboard and preview exactly what viewers will receive.

**Demo:** As the D01 owner, open the share kit, preview and download the three formats.

## Boundaries
- **In:** A dashboard share kit on the renderer from 45 (4:5, 9:16, 1200×630), a preview before download, copy profile URL, no PREPTA or marketing opt-in, the `social_export_created` event.
- **Out:** Logos and photos (63).

## Acceptance criteria
- [ ] The owner of D01 downloads three PNGs at exact sizes; non-owners get 403.
- [ ] No marketing opt-in is required (test).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 and S3/S4 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
