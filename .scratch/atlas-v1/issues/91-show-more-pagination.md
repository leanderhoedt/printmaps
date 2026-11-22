# 91: "Show more" pagination on Explore

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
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
- [x] Without JavaScript, Show more is a link to the next page; pages concatenate to the full list without a repeat or a gap (e2e).
- [x] With JavaScript, Show more appends; the address and history follow; Back, Forward and reload restore a correct list (e2e).
- [x] Filters, text, sort and view survive every append; a new search starts over (e2e).
- [x] Focus and the announcement follow COMPONENT-STATES; axe clean at 360/390/768/1280/1440 in light and dark.
- [x] Map markers match the shown cards after appends.
- [x] SEO: Show more is a plain link crawlers follow; cursor pages stay `noindex, follow` with the canonical of their search (ticket 30), so no duplicate page is indexed (e2e).

## Verification
- Standard gates (spec.md §6) and the e2e above.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Created from owner decision D-051 (Claude, 2026-11-09).**
- **Lane `t91-show-more` (Claude, 2026-11-09, Node 24.14.1). Evidence per criterion** (`tests/e2e/pages.spec.ts`):
  - **Without JavaScript:** Show more is a plain link to the next cursor page; following it from page to page gives the full list once, in order ("Show more links walk the whole list without a repeat or a gap", "Apply sends the chosen order, and the page links work").
  - **With JavaScript:** Show more appends in place (`components/discovery/result-pages.tsx`); the address follows each page; Back shows the list as it was, Forward again, a reload shows the page in the link with its range and Back to the start ("Show more appends five at a time…").
  - **Search state:** order, text (`q`), a filter and, on phones, the list view survive appends; changing the order starts over; Show more from a page opened by link appends from there ("…keeps the search's order and filters…", "…keeps text, a filter and the phone's list view…").
  - **Focus and announcement:** the first new card's link takes focus without moving the page (the list scrolls inside the phone sheet); "{n} more shops shown, {from} to {to}." is announced; axe and overflow clean after the appends at 360, 390, 768, 1280 and 1440 in light and dark.
  - **Map:** the map shows every shown card (its status counts them all); the "no marker" note counts every shown card.
  - **SEO:** a later page is `noindex` (follow as the site's rule, ticket 30) with the canonical of its search, without the cursor.
  - `/api/shops` unchanged.
- **Also:** the phone sheet now keeps a view the link named in the session, so Show more and the next search keep the list view (it was lost before, with page links too). Copy: "Show more" (the owner's word) and the announcement are recorded in COPY §5 as Claude's drafts.
- **Results:** see LANE-LOG `t91-show-more`.


## Comment (Claude, 2026-11-22)

R-103 (D-081): the view is now kept for the visit in the page's memory, not in the session's storage. Show more, the
next search (which carries `view=list` in its link) and the other navigations keep it as before; a fresh link without
a view opens map-first.
