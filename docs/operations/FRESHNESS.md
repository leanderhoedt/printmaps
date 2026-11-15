# Freshness thresholds (ticket 58)

**Status:** approved by the owner on 2026-11-15 as **operational alerts** (ticket 58, FR-034 "stale records queue",
docs/06 "Staleness job").

**What these thresholds are, and are not.** Each is a staleness and escalation alert for editors: past it, a record is
listed under "Waiting too long" so someone looks at it. None is a promised completion time, a service level or a legal
deadline, and no page tells a visitor, an owner or a requester that anything is resolved within these days. They decide what the admin report's "Waiting too long" lists (`staff_stale_queue`, migration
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

## Removal and privacy requests: triage, deadlines, escalation

These are handled under docs/05 and FR-052, apart from the alert above:

1. **Early triage (within the 7-day alert).** An editor reads each request, confirms what it concerns (the whole listing
   or one detail), hides the listing while deciding when that is warranted (ticket 47), and asks for anything missing.
   The 7 days are when an untriaged request starts being listed as waiting too long, not a resolution time.
2. **The statutory deadline is tracked separately.** Each request carries its own due date (`reports.due_on`, one
   month after receipt, as the GDPR's Art. 12(3) response period; counsel confirms whether and when an extension
   applies, and the requester is then told within the first month). The atlas report shows, apart from the alert:
   requests past the 7-day target, requests past their due date, the next due date, and decisions made after their due
   date in the last 90 days.
3. **Escalation before a deadline is at risk** *(the two weeks are Claude's proposed procedure, within the owner's
   ruling "escalate before it is at risk"; the owner may change them)*. A request still open two weeks before its due date goes to an admin
   (the report's "Next due date"; the admin decides or records why an extension is needed). Nothing is escalated
   automatically by email yet: the report is read at each editors' review (manual procedure, docs/operations/RUNBOOK.md
   once ticket 66 writes it).
4. **What the requester is told.** The acknowledgement says the request was received and that an editor reviews it; it
   promises no completion time beyond the legal response period counsel approves (legal copy L-rows).
