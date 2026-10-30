# 71: Radius and language facets in the filter UI

**Priority:** P2 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** needs-triage
**Blocked by:** 14 (Precision-aware distance), 20 (Map-driven results)
**Sources:** spec §3 (additional facets) · FR-011 (radius uses ranking distance; the API parameter exists from 15) · FR-007
**Why P2:** The approved filter design (COPY §5, COMPONENT-STATES §2) has no radius or language control, and the API already supports radius (15).

**What to build:** Visitors filter by distance from a manually entered place and by listed languages.

**Demo:** Defined at triage.

## Boundaries
- **In:** To be scoped when triaged.
- **Out:** Everything else.

## Acceptance criteria
- [ ] Provisional: a radius control filters by ranking distance from a manually entered place (FR-011).
- [ ] Provisional: a language facet uses listed languages only when known.
- [ ] Final scope, criteria and verification are confirmed at triage.

## Verification
- Defined at triage.

## Definition of done
- [ ] Triaged with the owner: scope, criteria, verification and priority confirmed; then re-prioritised to P0 or P1 and set to `ready-for-agent`.

## Comments
