# 08: Explore list: place search with neutral, deterministic ranking (works without JavaScript)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 06 (Demo fixtures and guards)
**Sources:** FR-006 (place/name), FR-008 (URL state), FR-010, FR-011 (without text), FR-013 (cards), FR-032 (D-027 invariance), FR-045, FR-046 (part) · TEST-SEAMS S1, J4 · COMPONENT-STATES §3 · COPY §5

**What to build:** Visitors search a place on /explore and get a server-rendered list of published shops ordered by distance to the place's reference point, then name, then id: never by payment, claims or PREPTA. Each card offers "View profile" and, where a verified website exists, a separate website action. It works with JavaScript disabled.

**Demo:** With JavaScript disabled, open /explore?place=ghent and follow View profile on the first card.

## Boundaries
- **In:** The `lib/discovery` deep module (`parseQuery`, `serializeQuery`, `searchShops`) that every surface uses; a native GET form; place parsing through the gazetteer; exact listings ranked by distance → normalised name → id; cards (name, place, up to three specialties (COMPONENT-STATES §3) with provision and evidence labels, View profile, website action); result count with "· demo data" in demo mode; zero-result state with Clear filters; malformed parameters dropped with the COPY notice; ranking reads a projection without claim, PREPTA, media, completeness or recency columns; ranking-invariance tests in CI.
- **Out:** Text ranking (12), filters (13), city-level distances (14), pagination and sort (15), map (11), the Add a shop CTA (36).

## Acceptance criteria
- [ ] With JavaScript disabled, `/explore?place=ghent` lists published Ghent fixtures in the documented order; D15 and D17 never appear (J4).
- [ ] `parseQuery(serializeQuery(q))` equals `q` (property test); malformed parameters show "Some filters in this link weren't recognised and were skipped." and are dropped.
- [ ] Invariance test: changing claim status, PREPTA relationship, media, completeness, capability count or recency on fixtures never changes the order; the projection has none of those columns.
- [ ] Cards: "View profile" links the canonical profile; the website action appears only for a validated public website, opens in a new tab with `rel="noopener noreferrer"` and is labelled with the shop name.
- [ ] Evidence labels use spec §6 wording; no bare "verified" or tick without its label.
- [ ] Zero results show "No perfect match." with Clear filters (Add a shop arrives with 36).
- [ ] The list renders as a Server Component; no client JavaScript is needed for it.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests on the database; J4; keyboard path search → first card → profile.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

**2026-10-30, Claude:** ticket 01 added the branded 404 page. Once /explore exists, this ticket adds the approved search form and Explore link to it (`validation/profile/gone.html`, COPY §13).
- **Hand-off from ticket 07 (Claude, 2026-10-31):** extend the e2e "visitors browse without a session" (tests/e2e/sign-in.spec.ts) to `/explore`: discovery sets no cookie.
