# 96: Landing map and "In this view" past 50 published shops

**Priority:** P1 · **Milestone:** B · Discovery · **Size:** S
**Status:** needs-triage
**Blocked by:** none
**Sources:** D-072 (the view's own count, labelled as one) · FR-046 (50 rows a page) · review of lane `t35-counts-test` (2026-11-15)

**What to build:** The landing map draws the first search page only (`PAGE_SIZE` 50, `app/page.tsx` → `LandingMap`), and its desktop "In this view" panel counts within those markers. With more than 50 published shops the map leaves markers out and the panel's "{n} shops match in this view" undercounts. The landing's stable total is right (`page.total`). Pilot data is below 50, so nothing shows wrong today.

**Demo:** With 60 published shops, move the landing map over a place whose shops rank past 50: its markers show, and the panel counts them.

## Boundaries
- **In:** the landing map's markers and the panel's count from the whole published set in view (the view's own count from the server, as Explore counts a view, or every public marker), the stable total unchanged.
- **Out:** the social Print Map's 50-marker plate (lib/social/data.ts, its own `ponytail` note).

## Acceptance criteria
- [ ] With more than 50 published shops (labelled fixtures), the panel's count equals the search's count for the view.
- [ ] The headline and the stable total stay as D-072 asks.

## Comments
- Found by the two-axis review of lane `t35-counts-test` (Claude, 2026-11-15): existing behaviour since ticket 23, not this wave's change.
