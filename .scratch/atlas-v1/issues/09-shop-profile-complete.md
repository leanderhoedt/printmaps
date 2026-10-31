# 09: Shop profile: the complete public profile

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 06 (Demo fixtures and guards)
**Sources:** FR-014 (core), FR-015, FR-029 (display), FR-042 (profile metadata) · spec §6 labels · COMPONENT-STATES §4 · COPY §6, §7 · D-025 profile design

**What to build:** The public profile shows what a visitor needs to judge a shop truthfully: capabilities with provision and dated evidence labels, separate ownership and review signals, freshness, explicit gaps and a safe website link.

**Demo:** Open /shops/demo-print-house-01 and /shops/demo-quick-print-10 at 390 and 1440 px.

## Boundaries
- **In:** Masthead (catalogue number, name, location-precision line), capability table (Capability · Group · Provision mark + word · Evidence label + date with the §6 tooltip; legend; stacked rows on phones), "Owner claimed · since {date}" and "Capabilities reviewed: {n} of {m} · {date}" as two separate signals computed from data, freshness note, "Not provided" for gaps, the city-level line "Shown at city level. The exact address isn't public.", branded media placeholder, metadata from real fields only, canonical URL, honest `LocalBusiness` JSON-LD with real fields only. The profile and its states read their copy from the message catalogue (`messages/en.json`, ticket 04).
- **Out:** Claim CTA (33), correction link (38), share action (24), mini-map (21), media (54), removal link (47).

## Acceptance criteria
- [ ] D01 shows its five capabilities with the right provision, evidence and date; D10 and D14 show the city-level line and no coordinates in HTML or JSON-LD.
- [ ] Claimed fixtures show "Owner claimed · since 14 Aug 2026"; the review count is a fact count, never a badge, percentage or stars, and the two signals never merge.
- [ ] Tooltips are focusable, close on Esc and use §6 wording.
- [ ] Contact email and phone appear only when permission and provenance allow (fixtures cover both cases).
- [ ] JSON-LD validates and omits unknown fields; no description claims more than the source evidence.
- [ ] Screenshots at 390 and 1440 match the approved profile design.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S6 HTTP assertions; e2e with axe; screenshots attached to the ticket.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
