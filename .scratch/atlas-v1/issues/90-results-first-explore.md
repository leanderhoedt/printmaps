# 90: Results first on Explore after a search (desktop and tablet)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** ready-for-agent
**Blocked by:** none (11, 15 and 89 have landed)
**Sources:** FR-005 · D-025 (approved Explore design: compact search bar, results at the top) · milestone B review, `docs/review/evidence/milestone-b-discovery/REVIEW.md` issues 2 (desktop), 3 (layout) and 9 · COMPONENT-STATES §2 and §3 · COPY §5

**What to build:** Once a search is active, Explore leads with the results: the hero collapses to a compact search bar, the results header is one short block, and an empty scope keeps its geography.

**Demo:** At 1440×900, search Ghent: the count and the first cards are above the fold. Search Rotterdam: the empty-scope panel sits beside the static plate with Rotterdam marked.

## Boundaries
- **In:**
  - With a search active (a place, text, a filter or a map view), replace the eyebrow, display heading and lede with a compact search bar, keeping the label visible.
  - Shorten the results header: count, scope line, sort, and the approved sort note behind "How sorting works", as on phones (no new copy). Any new wording is the owner's (COPY §5).
  - The empty-scope panel beside the static plate, with the searched place marked.
- **Out:** Phones: the map-first shell, ticket 28, owns the phone layout. Copy decisions: owner.

## Acceptance criteria
- [ ] At 1280 and 1440, the first result card starts above the fold after a search (e2e measures it).
- [ ] The empty scope shows the plate with the searched place.
- [ ] Meets ADR-0006 "Ticket requirements", with axe and overflow at 360/390/768/1280/1440 in light and dark.

## Verification
- e2e: the first card's top at 1280×800 and 1440×900 after a place, a text and a filter search; the empty-scope plate; axe and overflow at every width in light and dark.
- Standard gates (spec.md §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Created by the milestone B review (Claude, 2026-11-07):** at 1440×900 the count line sits at about 525 px and the first card at about 680 px under the full hero. Ticket 69 covers numbering, plates and the placeholder only, so this is its own ticket; priority waits for the owner.
- **Note from ticket 13 (Claude, 2026-11-07):** the filter row and applied pills now sit between the search form and the results, adding about 60–130 px before the first card; the compact header should hold them.
- **Priority P0 (owner request of 2026-11-09 to recommend and record it; Claude, 2026-11-09):** P0 covers the MUST requirements and what D-033 adds; here the basis is conformance to the owner-approved Explore design (D-025: a compact search bar with the results at the top; COMPONENT-STATES §2), which the full hero of ticket 08's unapproved draft does not meet, on FR-005's first discovery journey. Without it no MUST fails outright, so P1 would be defensible and the owner may lower it. Consequential scope: none beyond D-025; "search active" is clarified to include text and a map view, which already exist (tickets 12 and 20). The empty-scope plate (issue 9) may move to ticket 69 if it grows. Added to launch gate 68's blockers.

