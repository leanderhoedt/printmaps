# Freshness thresholds (ticket 58)

**Status:** Claude's defaults (2026-11-14, ticket 58, FR-034 "stale records queue", docs/06 "Staleness job"); the owner
may change any of them. They decide what the admin report's "Waiting too long" lists (`staff_stale_queue`, migration
0041). The queue only flags: nothing is removed, hidden or changed automatically (docs/06: "reports, not automatically
removes businesses without policy").

| Record | Past its threshold when | Days | Why this default |
|---|---|---|---|
| Published listing | nobody has looked at it since: the latest of its creation, its last change of status (its publication, a suppression or a restore), an editor's check (the listing's own date or a standing capability check, ticket 51), the owner's last update and the owner's confirmation (D-058) | 365 | Print shops change equipment and services slowly; a yearly look keeps "last checked" honest. |
| Claim | it has waited for a decision | 7 | An owner is waiting to manage the listing. |
| Nomination | it has waited for a decision | 14 | Nominations need research; the nominator was told an editor checks it. |
| Correction or report | it has waited for a decision | 7 | A visitor reported something wrong on a public page. |
| Removal or privacy request | it has waited past the internal target (FR-052.2) | 7 | The internal target; the legal due date is one month, shown in the report. |
| Logo or photo | it has waited for review | 7 | Unapproved uploads are deleted 30 days after upload (RETENTION.md). |

The report also counts, from the same records: listings by status, published listings not claimed, moderation latency
per queue (decisions in the last 90 days, the median hours from receipt to decision, what waits and the oldest wait),
provenance coverage, and the removal and privacy requests against their deadlines. No engagement figure appears there:
the atlas measures none beyond the activity counts (ticket 44).
