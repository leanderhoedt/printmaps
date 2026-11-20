# 104: Count the browser's street-tile failures as a daily signal

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** done
**Blocked by:** none
**Why P0:** the owner's direction N-5 (2026-11-19) asks for tile-loading errors as one of the signals; the others (the Worker's analytics, an uptime check, latency, the tested fallback) are in the RUNBOOK; this one was not built when the ticket was filed.
**Owner's direction:** 2026-11-19 (N-5): "Do not replace application monitoring with assumptions about the tile host. Use
tile-loading errors as one useful signal, alongside: actual tile requests and responses, application-level failures,
availability checks, measured latency, user-visible fallback behavior." Before this ticket, a tile failure in a visitor's browser was logged only in that browser's console (`components/discovery/atlas-map.tsx`), so no one saw it.
**Sources:** RUNBOOK "Monitoring and alerting" (the Tiles row) · ticket 22 · ticket 44 (the activity beacon) · D-057

**What to build:** When a visit's street tiles first fail, the browser sends one activity beacon `map_tiles_failed`
with the kind of failure only (`http`, `network` or `other`; no URL, no tile coordinates, nothing about the visitor;
amended 2026-11-20 after the owner's "distinguish genuine tile failures" and the reviews), counted per day like every
other event and shown on the staff activity page; the server logs a count at most once a minute. No new endpoint: the
beacon's bounds, same-origin check and pool guard apply.

**Demo:** With the tile host blocked, Explore sends one `map_tiles_failed` beacon and the staff activity page counts it.

## Boundaries
- **In:** the event name, its database check, the browser's one beacon per visit, the staff count, the RUNBOOK row.
- **Out:** alert thresholds (set with the tile host at staging); tile URLs, coordinates or anything about the visitor.

## Acceptance criteria
- [x] The event is on the list in `lib/activity-events.ts` and in the database's own check (migration 0047, its
  rollback stated), with pgTAP (`db/tests/activity_check.test.sql`) and unit tests (`tests/unit/tile-failures.test.ts`).
- [x] A simulated tile outage in the e2e sends exactly one beacon per visit; the sheet and the list keep working
  (`tests/e2e/basemap.spec.ts`: none on success; one for HTTP, network and partial failures, after zooming, a new
  style and another map; cancelled tiles not counted; the beacon's endpoint down).
- [x] The staff activity page shows the count; the RUNBOOK Tiles row names it as implemented.

## Verification
- Standard gates (spec.md §6), the e2e, two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Built (Claude, 2026-11-19 and 20), lane `t104-tile-failure-count`:** `lib/map/tile-failure.ts` (the kind, an
  abort not a failure), `components/discovery/atlas-map.tsx` (once per visit: a new map per search does not count the
  same outage again), `lib/activity.ts` and `app/api/activity/route.ts` (counted; a log line `map_tiles_failed` with
  counts by kind at most once a minute per process), migration 0047, the staff page's label and its caveat that the
  counts are indicative (O-5), docs/04's dictionary. Tests: unit 6, integration (stored by kind, other details refused),
  pgTAP 6, e2e 5. Two-axis review and re-review: the findings fixed (once per visit; typed dimensions; the abort test
  proves tiles were cancelled; docs/04).
- **Still to verify on the hosted tile Worker** (RUNBOOK "Tiles"): that a real outage shows both on the staff page and
  in the log line; the alert thresholds; that the Worker's own analytics and this count agree in kind.
- **Not counted, recorded:** a provider's own style (`NEXT_PUBLIC_MAP_STYLE_URL`, DP-16) names its sources itself, so
  its tile failures after the map is ready are not counted (the atlas's own style is the planned one, MAP-TILES.md).
