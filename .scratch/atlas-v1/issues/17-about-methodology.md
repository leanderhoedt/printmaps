# 17: About and methodology pages

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 04 (Site chrome)
**Sources:** FR-043, FR-030, FR-032 · COPY §2, §9, §12 · ADR-0005 (distance limits) · docs/05 (public explainers)

**What to build:** Visitors can read who builds the atlas, how shops get in, how ranking works with its complete list of inputs, and what every label means.

**Demo:** Open /about and /methodology.

## Boundaries
- **In:** `/about` and `/methodology` from Markdown in `content/`: the FR-011 formula and exhaustive input list, label meanings (spec §6), spotlight rules, D-028 distance with its limitations, PREPTA ownership, how to correct or request removal; "Who builds Print Shop Atlas" with the COPY §9 text marked pending PREPTA confirmation; maker credit; navigation and footer links.
- **Out:** Press (46), legal pages (60).

## Owner blockers
- Production only: PREPTA confirms its product description (COPY §9, D-008); the text stays marked pending until then. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [ ] Both pages render from content files; a content lint rejects COPY §12 phrases such as "independent" as a claim.
- [ ] Methodology lists every ranking input and states that claim status, PREPTA relationship, media, completeness, capability count and recency are never inputs.
- [ ] The maker credit is visible on both pages (J8).
- [ ] Headings are semantic and axe is clean.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E J8 subset; content lint test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
