# Milestone B: the geographic discovery journey, reviewed (2026-11-07)

The owner asked for this review on 2026-11-07, once tickets 11 (live map), 14 (precision-aware distance), 15 (pagination, sort, API) and 25 (publish, suppress, restore) had landed: "the full geographic discovery journey on desktop and mobile in both themes, with real screenshots and a critical Markdown UX review". This is that review. It is critical on purpose: what works is listed briefly, what does not is ranked, with an owner or a ticket for each.

## How the screenshots were made

- **Build and server:** main at `e3eaa7c`, as a production build (`next build` and `next start` on :3100) against the local Neon-compatible stack with the labelled demo fixtures. Every shop is a demo shop, and the ribbon says so.
- **Capture:** one Playwright journey with reduced motion, in four projects: 1440×900 and 390×844, each light and dark. The script is `capture.spec.ts.txt` in this folder; it says how to run it again.
- **Files:** each file is `<state>--<project>.jpg`. Full resolution, JPEG quality 78; full-page shots are cut at 4,000 px, so the phone's `02b` ends before card 14, the page links and the footer.

| State | What the visitor does | Files |
|---|---|---|
| 01 | Opens `/explore` without a place | `01-explore-start--*.jpg` |
| 02 | Types "Gent" and searches: Ghent within 15 km, list and map | `02-ghent-results--*.jpg`, full page `02b-ghent-full--*.jpg` |
| 03 | Opens the cluster where Ghent's two city-level shops share the reference point: list popover | `03-cluster-list--*.jpg` |
| 04 | Reveals and selects Demo Print House 01's marker: popover, selected marker, selected card | `04-marker-selected--*.jpg` |
| 05 | Follows **View profile** from the popover | `05-profile--*.jpg` |
| 06 | Sorts by name everywhere, then **Show the next 5** (five a page through the link's `pageSize=5`, which no control sets, as in `pages.spec.ts`) | `06-sorted-page-2--*.jpg` |
| 07 | Searches Rotterdam: nothing within 15 km | `07-empty-scope--*.jpg` |
| 08 | Opens a city-level shop's profile | `08-city-level-profile--*.jpg` |
| 09 | The map library fails to load | `09-map-unavailable--*.jpg` |

**What the screenshots do not show:** keyboard focus, screen-reader output, the page without JavaScript, WebKit and Firefox. The e2e suite covers those: axe and overflow checks at 360, 390, 768, 1280 and 1440 in light and dark, the keyboard paths in `map.spec.ts`, `explore.spec.ts` and `pages.spec.ts`, and the `@journey` tests on WebKit and Firefox. Final run: 668 passed, 0 failed, 261 skipped (classified in E2E-SKIPS).

## What works

- **One search drives the list, the map and the API.**
  - The scope line states the scope: "14 shops within 15 km of Ghent · demo data" (its follow-up line is issue 4).
  - The empty scope (07) says plainly that nothing is near and offers the step that finds something.
- **Selection reads at a glance (04).**
  - The selected marker is vermilion with an ink ring and halo, and its card gets the vermilion rule and tint.
  - On phones, picking a marker scrolls the card into view under the map.
  - Both work in dark mode without separate colours.
- **Privacy is visible and calm.**
  - City-level shops carry the dashed badge, "Shown at city level. The exact address isn't public." and "≈ 4.7 km · approximate (city-level location)".
  - They share Ghent's reference point and open as a list rather than pretending to a position (03).
  - The stored-point scans find none: `tests/e2e/explore.spec.ts`, `map.spec.ts` and `api.spec.ts` (`storedPointsIn`), and `tests/integration/listings.test.ts` and `tests/e2e/publishing.spec.ts` (`pointIn`) after a precision change.
- **The profile (05, 08) is the strongest screen.**
  - It has a breadcrumb, the catalogue number, one primary action and the two signal cards.
  - The capability sheet labels each line with its provision and its evidence.
- **The map fails gracefully (09).**
  - The static atlas plate stays, the banner says the list still works, and every result is still listed.
- **Paging keeps its place (06).**
  - The numbering, the map's markers and the ordered list all continue from 6.
  - The link carries the order, so Back restores it.

## Issues, ranked

Each issue is handed to the ticket that owns it (a comment in that ticket, or new ticket 90 created by this review), or to the owner as a copy decision; this table is the review's finding, not a second tracker.

| # | Severity | Issue | Where | Recommendation | Owner / ticket |
|---|---|---|---|---|---|
| 1 | High | **At street zoom the map is a blank sheet.** The development base map (Natural Earth 1:10m) has no streets or labels below city scale. Cluster lists and selections at 30–100 m scale (03, 04) show markers floating on flat land, so a visitor cannot tell which street a shop is on. | 03, 04 | Decide the production tile provider, its key and its terms, then set `NEXT_PUBLIC_MAP_STYLE_URL` (the map already honours it). Until then, keep the development map for local work only. | Owner decision, then ticket 22 (launch blocker) |
| 2 | High | **After a search, results start late.** The eyebrow, the display heading, a three-line lede and the form stay on top. On a 390×844 phone the first card starts about 1,065 px down, about 1.3 screens: below the hero, the form, the results header and the 320 px map band (02b). At 1440×900 the count line sits at about 525 px and the first card at about 680 px, so only its top shows above the fold (02). | 02, 02b, 06, 09 | Once a search is active, collapse the hero to a compact search bar (results first). On phones, the map-first shell with the bottom sheet (D-026). | Ticket 28 (phones); ticket 90 (desktop, needs triage) |
| 3 | Medium | **The results header is dense and repeats itself.** Count, scope line, sort control and a three-line sort note sit in caption-size type above the list. The note repeats the lede's "listed by distance, then name, never by payment". | 02 | Keep the count and the scope line. Shorten the note to one line with the "How sorting works" link, and drop the sentence from the lede once results show. | Copy (owner); layout with ticket 90 |
| 4 | Medium | **The scope line's two numbers disagree on screen.** "3 more further away. Include 2 more shops up to 60 km away": 3 counts everywhere, 2 the next step. It is correct, but a visitor reads a contradiction. | 02 | For example "3 more further away, 2 of them within 60 km. Include them". The D-045 scope copy is provisional. | Copy (owner, D-045) |
| 5 | Medium | **Without a place, "Relevance" is really name order.** The select reads "Relevance" while the note says "Sorted by name" (01). With no place and no text, the order stays by name after ticket 12 too. | 01 | Without a place, show the order as **Name**, or label the default "Relevance (by name until you choose a place)". | Copy (owner, COPY §5 "Sort and pages") |
| 6 | Medium | **The cluster list popover is plain.** It shows small underlined links such as "13. Demo Home Studio 14": the list number, then a fixture name that has a number of its own. It is accessible (`expectAccessible` passes in `map.spec.ts` "shops on one point stay reachable"), but it is the weakest visual on the map. | 03 | Give each entry the card's badge, name and place line, at 44 px rows. | Ticket 18 |
| 7 | Medium | **"Not provided" on a card reads like an error.** It appears for listings with no recorded capability (02, 06). | 02, 06 | "No capabilities recorded yet", plus the nominate or correct link. | Copy (owner) |
| 8 | Medium | **The page links replace the list rather than append to it.** That deviates from COMPONENT-STATES "Show more", and it is recorded as a draft. It works without JavaScript and keeps the map consistent, but visitors expect "more" to add. | 06 | Owner choice. The phone sheet (28) can append in place if preferred. | Owner decision (COPY §5) |
| 9 | Low | **The empty scope shows no geography.** With nothing within 15 km, the panel replaces the map, so the visitor loses where Rotterdam is relative to the shops. | 07 | Keep the static plate with the searched place marked beside the panel. | Ticket 90 |
| 10 | Low | **The dark-mode attribution strip is heavy.** It is legible, but the grey box over the map edge draws the eye. | 02–04 dark | Lighter panel tint, or the credit in the map's margin. | Ticket 22 (with the production credit) |
| 11 | Low | **Popover actions are small text links.** "View profile · Website" in the map popover are small next to the card's actions. | 04 | Use the card's action style in the popover. | Ticket 18 |

## Open owner decisions this review depends on

1. The production map tiles (issue 1): provider, key, terms and attribution. These are already a recorded launch requirement.
2. Page links or an appending "Show more" (issue 8; COPY §5 "Sort and pages", note in COMPONENT-STATES §3).
3. The copy drafts (issues 3, 4, 5 and 7):
   - COPY §5 "Live map" and "Sort and pages";
   - COPY §14 "Admin: listings";
   - the "Not provided" wording (issue 7);
   - the scope line's two numbers (issue 4).
4. The D-045 scope copy: still provisional, to be validated with visitors.

## Verdict

The journey is correct, private and accessible: the tests say so, and the screenshots agree. It is not yet the polished first impression the brand asks for, for two reasons that are already planned:
- the empty development map at street zoom, which waits on the owner's tile decision;
- results that start late, which wait on tickets 28 (phones) and 90 (desktop).

Issues 3 to 7 are small copy and layout fixes: copy for the owner, layout with tickets 18, 28 and 90.
