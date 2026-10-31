# 89: Place search with a city/nearby scope and an option to widen

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 82
**Sources:** D-045 (owner ruling) · ADR-0005 · D-028 · FR-010, FR-011, FR-046 · ticket 71 (radius facet)

**What to build:** A city search shows the shops in that city and nearby, not every shop in the country, with a clear way to widen the search, while ranking stays neutral and approximate distances stay honest.

**Demo:** Search Ghent: only shops within the default scope appear, with the count and "Show shops further away"; widening adds the next ring.

## Boundaries
- **In:** a defined default scope (the place's area plus a nearby radius, documented), a widen control that is a link (works without JavaScript, URL state), counts per scope, city-level and hidden listings placed by their ADR-0005 ranking distance (never their private point), empty-scope state that offers to widen.
- **Out:** the full radius facet (71).

## Acceptance criteria
- [ ] The default scope and its widening steps are documented and tested against fixtures.
- [ ] No shop outside the scope appears by default; widening is reproducible from the URL.
- [ ] Ranking inside the scope is unchanged (invariance tests still pass); private points never decide inclusion.

## Verification
- `pnpm test:integration` (discovery), `pnpm test:e2e` (explore).
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane:** its own lane once ticket 82 has landed (it needs the new data access).
