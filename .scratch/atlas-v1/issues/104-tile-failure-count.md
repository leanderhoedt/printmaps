# 104: Count the browser's street-tile failures as a daily signal

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** ready-for-agent
**Blocked by:** none
**Why P0:** the owner's direction N-5 (2026-11-19) asks for tile-loading errors as one of the signals; the others (the Worker's analytics, an uptime check, latency, the tested fallback) are in the RUNBOOK, this one is not built yet.
**Owner's direction:** 2026-11-19 (N-5): "Do not replace application monitoring with assumptions about the tile host. Use
tile-loading errors as one useful signal, alongside: actual tile requests and responses, application-level failures,
availability checks, measured latency, user-visible fallback behavior." Today a tile failure in a visitor's browser is
logged only in that browser's console (`components/discovery/atlas-map.tsx`), so no one sees it.
**Sources:** RUNBOOK "Monitoring and alerting" (the Tiles row) · ticket 22 · ticket 44 (the activity beacon) · D-057

**What to build:** When a page's street tiles first fail, the browser sends one activity beacon `map_tiles_failed`
(no dimension, no URL, no tile coordinates, nothing about the visitor), counted per day like every other event and
shown on the staff activity page. No new endpoint: the beacon's bounds, same-origin check and pool guard apply.

**Demo:** With the tile host blocked, Explore sends one `map_tiles_failed` beacon and the staff activity page counts it.

## Boundaries
- **In:** the event name, its database check, the browser's one beacon per page, the staff count, the RUNBOOK row.
- **Out:** alert thresholds (set with the tile host at staging); tile URLs, coordinates or anything about the visitor.

## Acceptance criteria
- [ ] The event is on the list in `lib/activity-events.ts` and in the database's own check (a new, reversible
  migration with its rollback), with pgTAP and unit tests.
- [ ] A simulated tile outage in the e2e (as `phone-shell.spec.ts` does) sends exactly one beacon per page; the sheet
  and the list keep working.
- [ ] The staff activity page shows the count; the RUNBOOK Tiles row names it as implemented.

## Verification
- Standard gates (spec.md §6), the e2e, two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
