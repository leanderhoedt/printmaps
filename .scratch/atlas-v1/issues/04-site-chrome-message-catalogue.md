# 04: Site header, footer, maker credit and message catalogue

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 01 (Walking skeleton)
**Sources:** FR-002, FR-004, FR-030 (D-027 long attribution) · COPY §2, §4, §9 · COMPONENT-STATES §6 · D-029 and LOGO-SPEC wiring · spec §0.4 (internationalisation-ready) · COPY header ("strings ship from one message catalogue")

**What to build:** Every page shares the approved compact header, mobile menu and footer with the plain maker credit, and all interface copy comes from one message catalogue, so Dutch and French can be added later without touching components.

**Demo:** Open any page at 390 and 1440 px: header, mobile menu, footer with the long attribution, skip link; set demo mode to see the ribbon.

## Boundaries
- **In:** Header with the lockup and navigation, mobile menu (shadcn sheet or dialog), footer with the long attribution, PREPTA as plain text unless `NEXT_PUBLIC_PREPTA_URL` is configured (then a labelled outbound link with documented static UTM parameters only), skip link, favicon and Apple touch icon wiring from public/brand, "ILLUSTRATIVE · DEMO DATA" ribbon in demo mode, a message catalogue seeded from COPY.md. Navigation shows only routes that exist; each route ticket adds its own link. No theme switch.
- **Out:** Landing (23), legal pages (60), about (17).

## Acceptance criteria
- [ ] Header and footer match COMPONENT-STATES and the approved prototypes at 360/390/768/1280/1440 in light and dark (no redesign).
- [ ] The footer shows the COPY §2 long attribution; PREPTA is plain text without a configured URL, and with one it is a labelled link carrying only documented static UTM parameters.
- [ ] The skip link is the first focusable element; every chrome control has a visible focus ring.
- [ ] No chrome link points at a route that does not exist (e2e crawl).
- [ ] Favicon set wired as LOGO-SPEC §4 specifies.
- [ ] Chrome strings come from the message catalogue; a test fails on hard-coded user-facing strings in chrome components.
- [ ] The demo ribbon shows exactly when demo mode is on.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E chrome tests including J8 (maker credit on home and footer), axe, keyboard.
- Unit test for the catalogue rule.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
