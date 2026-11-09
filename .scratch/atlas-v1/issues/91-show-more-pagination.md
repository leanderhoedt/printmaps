# 91: "Show more" pagination on Explore

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 15 (Pagination, sort, API limits), 12 (Text search)
**Sources:** owner decision D-051 (2026-11-09) · FR-008, FR-010, FR-046 · COMPONENT-STATES §3 Pagination · ticket 15 (cursor pages)

**What to build:** The list ends with an accessible **Show more** that appends the next results in place, while every state stays a real, shareable link that works without JavaScript.

**Demo:** Search Ghent with `pageSize=5`, press Show more twice (15 cards, focus on the first new card, the address updated), go Back and Forward, reload, then repeat with JavaScript off.

## Boundaries
- **In:**
  - The Show more control is a link to the next cursor page (`?…&cursor=`), so it works without JavaScript and crawlers follow it. With JavaScript it fetches the next page and appends its cards, keeping the shown ones (no duplicates, no gaps: keyset cursors, ticket 15).
  - The address follows each append (history entry), so Back and Forward restore the appended list and reload shows a correct page: a cursor link renders its page with "Showing {from}–{to} of {total}" and **Back to the start**, as today.
  - Filters, text (ticket 12), sort and the map view carry over; a changed search starts at the first page.
  - The map shows the markers of every shown card (the same results contract as the list).
  - Focus moves to the first appended card and the live region announces "{n} more shops shown".
  - `/api/shops` keeps its `nextCursor` contract unchanged.
- **Out:** Infinite scroll (not approved); server-side aggregates past 500 points (72).

## Acceptance criteria
- [ ] Without JavaScript, Show more is a link to the next page; pages concatenate to the full list without a repeat or a gap (e2e).
- [ ] With JavaScript, Show more appends; the address and history follow; Back, Forward and reload restore a correct list (e2e).
- [ ] Filters, text, sort and view survive every append; a new search starts over (e2e).
- [ ] Focus and the announcement follow COMPONENT-STATES; axe clean at 360/390/768/1280/1440 in light and dark.
- [ ] Map markers match the shown cards after appends.
- [ ] SEO: Show more is a plain link crawlers follow; cursor pages stay `noindex, follow` with the canonical of their search (ticket 30), so no duplicate page is indexed (e2e).

## Verification
- Standard gates (spec.md §6) and the e2e above.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Created from owner decision D-051 (Claude, 2026-11-09).**
