# 67: Real-device validation on iOS and Android browsers (human)

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-human
**Blocked by:** 18 (Map completeness), 19 (Unified specialty search), 34 (Landscape side panel), 35 (Landing map-first on phones), 36 (Add-a-shop entry points)
**Sources:** FR-005 (real devices, D-025), FR-009 · owner D-025 ticket instructions ("Real-device validation") · COMPONENT-STATES §3a validation matrix · TEST-SEAMS J10

**What to build:** The atlas is tried on real iPhones and Android phones before launch, and what works and what does not is written down honestly.

**Demo:** Follow the device checklist on an iPhone and an Android phone.

## Boundaries
- **In:** IOS Safari and Android Chrome (plus a second browser on each where possible): bottom-sheet gestures, map panning, pinch zoom, search, filters, marker selection, Map | List switching, landscape with notches and dynamic toolbars, VoiceOver and TalkBack; responsive screenshots; accessibility checks; a results table with device, OS and browser versions; limitations documented; untested cases never reported as passed. Uses a build on the local network or an owner-approved preview.
- **Out:** Fixes (one new ticket per finding).

## Acceptance criteria
- [ ] Results are recorded per device and browser for every listed interaction.
- [ ] Screenshots are attached and every failure becomes a ticket.

## Verification
- Human checklist; Claude prepares the checklist and the build.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked by the person who did the work, with evidence under `## Comments`.
- [ ] Claude records the result in STATUS and LANE-LOG in a new lane; nothing is reported as passed that was not performed. Status `done`.

## Comments
- **From ticket 97 (Claude, 2026-11-15):** in landscape (about 844×390), check that the side panel scrolls by touch and the page does not move. The automated cause of 97 was Playwright's viewport override in Google Chrome, not the app; real phones were not tried.
