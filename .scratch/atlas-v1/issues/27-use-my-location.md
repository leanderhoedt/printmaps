# 27: "Use my location"

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 20 (Map-driven results)
**Sources:** FR-012 · COPY §5 (Locate button) · COMPONENT-STATES §3a (map controls) · docs/05 consent

**What to build:** Visitors can choose to centre results on where they are; nothing precise is stored, logged or shared.

**Demo:** Tap the locate control on /explore and allow or deny the browser prompt.

## Boundaries
- **In:** A locate control in the map controls that asks for browser permission only on tap; coordinates rounded to 2 decimals (about 1 km) before they reach the URL or the server; never logged; denied or unavailable location moves focus to the manual place input with a message.
- **Out:** Analytics never records location (44).

## Acceptance criteria
- [ ] No permission prompt appears without a tap (e2e).
- [ ] The URL and server receive at most 2 decimals (test); server logs contain no coordinates (logger test).
- [ ] A denial shows the message and focuses the manual place input.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E with mocked geolocation on Chromium and WebKit.
- WebKit, Firefox and the bundle budget apply once 02 has landed; until then these run on Chromium.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 20 (Claude, 2026-11-07):** a located visitor's view can go straight into the link as `bbox` (`exploreHref({ ...query, bbox })`); the page and the map then follow it like any view.
