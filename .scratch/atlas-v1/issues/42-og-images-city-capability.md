# 42: Link-preview images for city and capability pages

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** done
**Blocked by:** 29 (Link previews: home and shop), 41 (Capability pages)
**Sources:** FR-040 (city, category) · docs/04 (Open Graph)

**What to build:** City and specialty pages unfurl with branded previews that show real counts.

**Demo:** Open the preview images of /places/be/ghent and /capabilities/risograph.

## Boundaries
- **In:** Preview images for places and capabilities through the renderer; counts straight from the database; pages that answer 404 get no image; cache tags.
- **Out:** Instagram templates (43).

## Acceptance criteria
- [x] 1200×630 PNG; counts equal the page queries (test).
- [x] A page that answers 404 gets a 404 image response.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 and S6 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Built (Claude, 2026-11-15), lane `t42-og-city-capability`:** `app/places/[country]/[city]/opengraph-image.tsx` and `app/capabilities/[slug]/opengraph-image.tsx`, 1200×630 PNGs drawn by `listCard` (lib/og/image.tsx) on the ink card of the approved og-city design, on the same ground and crop marks as the home and shop cards. The card says the page's own eyebrow ("Places", "Process" or "Finishing"), title and count line; the count comes from the page's own query (`placeShops`, `capabilityShops` in lib/discovery/search.ts, shared by page and image); the demo stamp shows in demo mode or when a counted listing is a demo one; the title takes the largest size at which it fits two lines (`titleFit`).
  - **404s:** an unknown place, a place without published shops, an unknown or inactive term answer 404 for the image as for the page (the Proxy first, then the route); an alias of a place redirects its image to the place's (308, the Proxy now keeps the sub-path). A capability with no shops has a page and an image ("No published shop is listed with it yet.").
  - **Cache tags (Boundaries):** not used. Lists are read at request time (ADR-0007 amendment of 2026-11-07: no per-instance list cache), so the image is drawn from the database on each request, with ImageResponse's `public, max-age=0, must-revalidate`.
  - **Demo text:** the ticket's demo names `/capabilities/risograph`; risograph is inactive (taxonomy, row 6 of TAXONOMY-OWNER-APPROVAL-2026-11-15.md), so its page and image are 404s (tested). `/capabilities/digital` shows the image.
  - **Departures from the approved og-city design, for the owner:** no OpenStreetMap plate behind the card (the tile and map-data decision, ticket 22, is open; the home and shop cards have no plate either); the eyebrow is the page's ("Places") rather than "Plate 01 · Ghent · 51.05° N 3.72° E"; no second figure ("3 shops print offset or digital in-house"), only the page's count; the credit is in paper rather than grey on the ink card. Copy recorded as Claude's drafts in COPY §10.
  - **Evidence:** `tests/integration/og.test.ts` (counts equal the page queries and the public projections; the title fit); `tests/e2e/og.spec.ts` (PNG signature and 1200×630, `og:image` from the configured origin on both pages, the 404s, the alias redirect); rendered images `docs/review/evidence/42-og/place-be-ghent-1200x630.png`, `capability-digital-1200x630.png`.
  - **Review (two-axis, Claude, 2026-11-15):** 0 critical, 0 high; 2 medium fixed (a long title could show part of a third line; the demo stamp only followed demo mode); lows: the list queries moved out of the Proxy's imports; a third title-fit heuristic (recorded); the design departures above.
- **Done (Claude, 2026-11-15):** landed on main `b4473d08`, `610fc967`, `84d830af` (LANE-LOG); every criterion above checked against the tests and evidence named here: `pnpm check` exit 0, `pnpm test:integration` 396 passed, `og.spec.ts`, `places.spec.ts`, `capabilities.spec.ts`, `seo.spec.ts` passed at every project on 2026-11-15; `pnpm budget` exit 0. No new shadcn component; tokens only.
- **Follow-up (owner 2026-11-15: compare with the approved og-city; Claude), main `afa8ffbb`, `d268c3b7`, `8a6bfb65`:** the city preview now has the stylised map plate, the coordinates eyebrow, the second figure ("report offset or digital in-house", from the same search), "Counts from demo fixtures" and the grey credit. Side by side and the approval items (the plate until tiles, no plate number, the figure's wording, the wordmark's weight): `docs/review/evidence/42-og/COMPARISON.md`. Review: 0 high; 1 medium fixed (markers that fell beyond the plate).
- **Owner decisions of 2026-11-18 (Claude):** plate approved temporarily; eyebrow without plate number, the gazetteer's point (tested); figures "N shops listed · N shops report offset or digital printing in-house" ("demo" in the figure for demo data; a 0 figure left out); wordmark Space Grotesk 700 in every preview and on the social templates; S1 pins for exact positions, dashed tiles without a notch for city-level ones; the maker credit stacked under the wordmark at 14 px (36 px wordmark) after a rendered comparison; OSM attribution determined from provenance, with a `data:guard` check. Evidence: `docs/review/evidence/42-og/COMPARISON.md`, `qa/` (browser-rendered thumbnail sheets).
