# 89: Place search with a city/nearby scope and an option to widen

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 82
**Sources:** D-045 (owner ruling) · ADR-0005 · D-028 · FR-010, FR-011, FR-046 · ticket 71 (radius facet)

**What to build:** A city search shows the shops in that city and nearby, not every shop in the country, with a clear way to widen the search, while ranking stays neutral and approximate distances stay honest.

**Demo:** Search Ghent: only shops within the default scope appear, with the count and "Show shops further away"; widening adds the next ring.

## Boundaries
- **In:** a defined default scope (the place's area plus a nearby radius, documented), a widen control that is a link (works without JavaScript, URL state), counts per scope, city-level and hidden listings placed by their ADR-0005 ranking distance (never their private point), empty-scope state that offers to widen.
- **Out:** the full radius facet (71).

## Acceptance criteria
- [x] The default scope and its widening steps are documented and tested against fixtures. (15 → 30 → 60 km → everywhere: `lib/discovery/query.ts` `SCOPES`, migration `0006_search_scope.sql`, content/pages/methodology.md "Which shops a place search includes", COPY §5; tests: `tests/integration/discovery.test.ts` "Place-search scope", `tests/unit/discovery-query.test.ts`, `tests/e2e/explore.spec.ts`.)
- [x] No shop outside the scope appears by default; widening is reproducible from the URL. (`?place=ghent&within=30|60|all`, links that work without JavaScript; the default stays out of the link and the canonical URL.)
- [x] Ranking inside the scope is unchanged (invariance tests still pass); private points never decide inclusion. (Every step reproduces the unscoped order; a city-level listing's stored point moved into Brussels does not bring it into a Brussels search; a place's own shops are always in.)

## Verification
- `pnpm test:integration` (discovery), `pnpm test:e2e` (explore).
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane:** its own lane once ticket 82 has landed (it needs the new data access).
- **Built 2026-11-06 (Claude), lane `t89-place-search-scope`.** `search_shops(place, limit, within_km)` returns the scope's matches and `search_scope_counts(place, steps)` how many shops each step reaches (a step that adds none is skipped by the widen link); a shop is in scope when it is in the searched place or its ranking distance (ADR-0005) is within the radius. Explore says "{n} shops within {km} km of {place}", "{n} more further away." with the widen link, and an empty scope offers to widen (copy: Claude's draft in COPY §5). The radius facet stays with ticket 71.
- **Landed 2026-11-06** (lane `t89-place-search-scope`; checks, review findings and outcomes in LANE-LOG).
