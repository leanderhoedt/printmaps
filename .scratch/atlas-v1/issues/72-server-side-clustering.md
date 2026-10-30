# 72: Server-side clustering above 500 points

**Priority:** P2 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** needs-triage
**Blocked by:** 18 (Map completeness)
**Sources:** IMPLEMENTATION-PATH SL2 · FR-046 · TEST-SEAMS S1 (aggregates above 500 points)
**Why P2:** The pilot scale (100–200 shops) with bbox-capped queries (15, 20) already meets FR-046.

**What to build:** Dense areas are clustered on the server so the client never loads more than a bounded set of points. The TEST-SEAMS S1 check "more than 500 points → aggregates" moves here; until then FR-046 is met by the caps in 15 and 20.

**Demo:** Defined at triage.

## Boundaries
- **In:** To be scoped when triaged.
- **Out:** Everything else.

## Acceptance criteria
- [ ] Provisional: above 500 points in a view the server returns aggregates instead of points (TEST-SEAMS S1).
- [ ] Final scope, criteria and verification are confirmed at triage.

## Verification
- Defined at triage.

## Definition of done
- [ ] Triaged with the owner: scope, criteria, verification and priority confirmed; then re-prioritised to P0 or P1 and set to `ready-for-agent`.

## Comments
