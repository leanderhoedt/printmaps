# 08: Explore list: place search with neutral, deterministic ranking (works without JavaScript)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** done
**Blocked by:** 06 (Demo fixtures and guards)
**Sources:** FR-006 (place/name), FR-008 (URL state), FR-010, FR-011 (without text), FR-013 (cards), FR-032 (D-027 invariance), FR-045, FR-046 (part) · TEST-SEAMS S1, J4 · COMPONENT-STATES §3 · COPY §5

**What to build:** Visitors search a place on /explore and get a server-rendered list of published shops ordered by distance to the place's reference point, then name, then id: never by payment, claims or PREPTA. Each card offers "View profile" and, where a verified website exists, a separate website action. It works with JavaScript disabled.

**Demo:** With JavaScript disabled, open /explore?place=ghent and follow View profile on the first card.

## Boundaries
- **In:** The `lib/discovery` deep module (`parseQuery`, `serializeQuery`, `searchShops`) that every surface uses; a native GET form; place parsing through the gazetteer; exact listings ranked by distance → normalised name → id; cards (name, place, up to three specialties (COMPONENT-STATES §3) with provision and evidence labels, View profile, website action); result count with "· demo data" in demo mode; zero-result state with Clear filters; malformed parameters dropped with the COPY notice; ranking reads a projection without claim, PREPTA, media, completeness or recency columns; ranking-invariance tests in CI.
- **Out:** Text ranking (12), filters (13), city-level distances (14), pagination and sort (15), map (11), the Add a shop CTA (36).

## Acceptance criteria
- [x] With JavaScript disabled, `/explore?place=ghent` lists published Ghent fixtures in the documented order; D15 and D17 never appear (J4).
- [x] `parseQuery(serializeQuery(q))` equals `q` (property test); malformed parameters show "Some filters in this link weren't recognised and were skipped." and are dropped.
- [x] Invariance test: changing claim status, PREPTA relationship, media, completeness, capability count or recency on fixtures never changes the order; the projection has none of those columns.
- [x] Cards: "View profile" links the canonical profile; the website action appears only for a validated public website, opens in a new tab with `rel="noopener noreferrer"` and is labelled with the shop name.
- [x] Evidence labels use spec §6 wording; no bare "verified" or tick without its label.
- [x] Zero results show "No perfect match." with Clear filters (Add a shop arrives with 36).
- [x] The list renders as a Server Component; no client JavaScript is needed for it.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests on the database; J4; keyboard path search → first card → profile.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

**2026-10-30, Claude:** ticket 01 added the branded 404 page. Once /explore exists, this ticket adds the approved search form and Explore link to it (`validation/profile/gone.html`, COPY §13).
- **Hand-off from ticket 07 (Claude, 2026-10-31):** extend the e2e "visitors browse without a session" (tests/e2e/sign-in.spec.ts) to `/explore`: discovery sets no cookie.
- **Lane `t08-explore-list` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **No JavaScript (J4):** `/explore?place=ghent` lists the published Ghent shops in ranking order: D01 first, D01 < D07 < D09 < D03, then city-level D14 and D10. D15, D16, D17, D20 and D22 never appear. `/explore` is a blocking route (`instant = false`), so the whole list is in the first HTML; the GET form submits without JavaScript (e2e `tests/e2e/explore.spec.ts`, journey: Chrome, WebKit, Firefox).
  - **Round trip and malformed links:** `parseQuery(serializeQuery(q))` equals `q` for every place and a seeded walk of 25 queries; malformed or unknown parameters are dropped with the COPY notice, and parsing never throws (`tests/unit/discovery-query.test.ts`, e2e).
  - **Invariance:** approving a claim on D07, adding five owner-reported capabilities to D03, and changing D10's description and dates leave the order unchanged; moving D14's private point changes no output (the ADR-0005 perturbation test). The ranking source exposes exactly `id, location_precision, name, place_id, published_point` (pgTAP test 4); claim, PREPTA, media, completeness and recency columns are not in it (`tests/integration/discovery.test.ts`).
  - **Cards:** "View profile" links the canonical profile and covers the whole card; the website action appears only for a valid public website, opens in a new tab with `rel="noopener noreferrer"` and is named "Website of {shop} (opens in a new tab)" (e2e).
  - **Evidence labels:** from `lib/shops/capability-labels.ts` (spec §6 wording); no bare "verified" (e2e).
  - **Zero results:** `components/discovery/no-results.tsx`: "No perfect match.", Clear filters when there is a query to clear, Add a shop, and the contour field (unit test `tests/unit/no-results.test.tsx`). On the page it shows only when nothing is published, because a place is an anchor, not a filter (FR-011); filters (13) make it reachable in e2e.
  - **Server Component:** the list and cards are Server Components; the only client code is the search form's pending state.
  - **ADR-0006:** shadcn Input, Label and Button; the card is a domain component on the `panel` surface with the shared `marker` utility; brand tokens only; axe clean and no overflow at 360/390/768/1280/1440, light and dark; keyboard path search → first card → profile (e2e); 44px targets on phones.
  - **Migration and RLS:** `20261031210000_discovery_ranking.sql` (rollback documented); a `ranking_reader` owner so `projection_reader` still cannot read stored points (ADR-0007 amendment); pgTAP allowlists updated; `pnpm test:integration` covers the seam.
- **Beyond the ticket, on purpose:** the ranking distance for city-level and hidden listings (ADR-0005 §2, R·f(d/R) with the oracle table) is implemented here, because ADR-0005 rules out every interim order (city-level last, or the raw centre distance). The card shows "≈ X km · approximate (city-level location)". Ticket 14 keeps markers, the payload scan and its own tests.
- **FR states:** FR-010, FR-011 (place ranking), FR-013 (cards) and FR-032 done; FR-006 and FR-008 partial (place only; text search 12, filters 13); FR-045 and FR-046 partial.
- **Review fixes (Claude, 2026-10-31):** two-axis `/code-review` of `cdd01e1`; findings and outcomes in LANE-LOG. In short:
  - the search is capped at 50 rows with the total (FR-046), and capability rows are read in pages;
  - the list is not cached until ticket 25 can invalidate it (FR-048);
  - `ranking_reader` is pinned in pgTAP and has a security-review addendum;
  - every search gets a canonical link in its metadata (`?place=Gand` → `<link rel="canonical" href="/explore?place=ghent">`); a server redirect cannot work here without JavaScript, because the shell has already streamed; tracking parameters are ignored;
  - demo cards say "demo position"; hidden listings get their own line;
  - the loading state follows COMPONENT-STATES §1 and resets after back navigation;
  - the 404 page has the search form and "Start from Explore" (ticket 01 hand-off);
  - `/explore` sets no cookie (ticket 07 hand-off).
