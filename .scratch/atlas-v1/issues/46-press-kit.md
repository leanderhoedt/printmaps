# 46: Press kit page

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 17 (About and methodology)
**Sources:** FR-044 · COPY §2, §9 (press: long attribution, creator credit) · docs/04 marketing release acceptance

**What to build:** Journalists, creators and partners find a one-sentence description, the maker disclosure, approved images and attribution guidance in one linkable place.

**Demo:** Open /press and download the logo files.

## Boundaries
- **In:** `/press` from Markdown in `content/`: one-sentence description, long attribution, downloadable approved logo files from public/brand, approved images only, attribution guidance, link to the methodology.
- **Out:** The launch note (68).

## Acceptance criteria
- [ ] The page renders from content; the maker disclosure is visible (J8).
- [ ] Downloads are the approved files; no unlicensed shop image appears.
- [ ] No "independent" claim (content lint).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E with axe; content lint.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
