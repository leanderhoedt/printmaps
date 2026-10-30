# 43: Editor social asset generator (Instagram templates)

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 13 (Capability filters), 16 (Editor MFA and admin shell), 29 (Link previews: home and shop)
**Sources:** FR-041, FR-040 (1080×1350, 1080×1920, 1200×630 templates) · docs/04 (Instagram formats, content series, editorial safeguards) · COPY §10 · D-025 social designs · D-033 (useful templates without the photo pipeline)

**What to build:** Editors create Instagram-ready posts and stories (city "Print Map" covers, "Finishing Finder" features, story covers and shop spotlights) from live data without a developer, and download real image files.

**Demo:** As an editor, create a Print Map city cover and a story, and download them.

## Boundaries
- **In:** An admin generator (MFA) with the COPY §10 templates (The Print Map — No. {nn}; Finishing Finder: {Finishing}; Story/Reel cover; shop spotlight); headline input within brand rules; city or shop selection; stylised map illustration (no photos needed); counts only from the database; export at 1080×1350, 1080×1920 (safe areas) and 1200×630 as PNG or JPEG; the footer "Counts from Print Shop Atlas, {date} · A project by PREPTA"; demo watermark in demo mode; spotlights only for shops chosen per the methodology rules (editor choice or shop opt-in, never commercial relationship).
- **Out:** Photo insets (63).

## Acceptance criteria
- [ ] Every template exports bytes at exact sizes (S5) with numbers equal to the database queries.
- [ ] Capabilities appear only with their evidence labels; no unsupported claim.
- [ ] Non-editors get 403; MFA is required.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S5 integration tests; visual review.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
