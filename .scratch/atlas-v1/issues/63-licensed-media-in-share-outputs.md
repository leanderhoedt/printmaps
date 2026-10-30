# 63: Licensed logos and photos in share assets and social templates

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 43 (Editor social generator), 54 (Media on profiles), 55 (Owner share kit)
**Sources:** FR-018 ("with licensed shop logos only"), FR-016 (`allowed_uses` share_assets) · docs/04 (graphic inset of a licensed photo) · D-025 share templates · FR-041 ("approved image rights") · docs/04 ("shop logo/photo used only if approved")

**What to build:** Where a shop has approved media whose `allowed_uses` include share assets, share images and editor templates can show its logo or photo with credit.

**Demo:** For D23, generate share assets and an editor template with and without approved share media.

## Boundaries
- **In:** Logo and photo slots in the share renderer and editor templates, used only for media with `allowed_uses` including `share_assets`; credit included; unchanged fallback otherwise.
- **Out:** New templates.

## Acceptance criteria
- [ ] Only share_assets-allowed media appears (test with D23).
- [ ] Credit is included; outputs without such media are unchanged.
- [ ] Editors can choose approved images in the social generator; only media allowed for share assets are offered (FR-041).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 integration tests; visual review.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
