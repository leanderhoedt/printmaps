# 24: Share a profile: copy link and native share

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 09 (Shop profile)
**Sources:** FR-018 (copy link, Web Share), FR-014 (share action), FR-027 (copy URL) · COPY §7 (share strings) · docs/04 marketing flywheel

**What to build:** Anyone shares a shop profile in one tap: copy its link or open the phone's share sheet, with a text-only share card when images are not wanted.

**Demo:** On a profile use Copy link, and Share… on a phone browser.

## Boundaries
- **In:** "Share this profile" on the profile (Copy link; Share… where `navigator.share` exists), feedback through `lib/toast`, a text-only share card (name, place, confirmed capabilities, canonical URL), no PREPTA opt-in.
- **Out:** Share images (45), the owner kit (55).

## Acceptance criteria
- [ ] Copy link copies the canonical URL and announces success through a status message.
- [ ] Share… appears only where supported; cancel and failure are handled quietly.
- [ ] Share text uses real fields only and no contact data.
- [ ] Keyboard and screen-reader users can complete both actions.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E (clipboard permission in Chromium; share stub); axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
