# 90: Results first on Explore after a search (desktop and tablet)

**Priority:** to be set by the owner · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** needs-triage
**Blocked by:** none (11, 15 and 89 have landed)
**Sources:** milestone B review, `docs/review/evidence/milestone-b-discovery/REVIEW.md` issues 2 (desktop), 3 (layout) and 9 · COMPONENT-STATES §2 and §3 · COPY §5

**What to build:** Once a search is active, Explore leads with the results: the hero collapses to a compact search bar, the results header is one short block, and an empty scope keeps its geography.

**Demo:** At 1440×900, search Ghent: the count and the first cards are above the fold. Search Rotterdam: the empty-scope panel sits beside the static plate with Rotterdam marked.

## Boundaries
- **In:**
  - With a place or a filter active, replace the eyebrow, display heading and lede with a compact search bar, keeping the label visible.
  - Shorten the results header: count, scope line, sort, and a one-line sort note with "How sorting works". The wording is the owner's (COPY §5).
  - The empty-scope panel beside the static plate, with the searched place marked.
- **Out:** Phones: the map-first shell, ticket 28, owns the phone layout. Copy decisions: owner.

## Acceptance criteria
- [ ] At 1280 and 1440, the first result card starts above the fold after a search (e2e measures it).
- [ ] The empty scope shows the plate with the searched place.
- [ ] Meets ADR-0006 "Ticket requirements", with axe and overflow at 360/390/768/1280/1440 in light and dark.

## Comments
- **Created by the milestone B review (Claude, 2026-11-07):** at 1440×900 the count line sits at about 525 px and the first card at about 680 px under the full hero. Ticket 69 covers numbering, plates and the placeholder only, so this is its own ticket; priority waits for the owner.
- **Note from ticket 13 (Claude, 2026-11-07):** the filter row and applied pills now sit between the search form and the results, adding about 60–130 px before the first card; the compact header should hold them.
