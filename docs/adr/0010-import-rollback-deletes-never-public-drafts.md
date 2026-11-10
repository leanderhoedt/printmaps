# ADR-0010: An import rollback deletes untouched drafts that were never public

**Status:** Accepted by Claude (2026-11-10, ticket 57), for the owner to confirm or overturn (D-063)
**Context:** FR-036 ("rollback by batch ID or compensating action"); ticket 57 ("Rollback removes or compensates the batch"); TEST-SEAMS S10 and assumption A-14 ("Rollback suppresses batch records unchanged since import; edited or claimed records are flagged for review"). The documents disagree on what happens to a record that was never published: "suppressed" is a state only a published listing can take (ticket 25: published → suppressed), and a suppressed or archived record still counts as a duplicate candidate (ticket 37 reads every status).

## Decision

Rolling back a batch (migration 0035 `import_rollback`):

- a listing of the batch that nobody has touched and that was never published (still a **draft**) is **deleted**, with its imported evidence;
- an untouched listing that was **published** is **suppressed**, as ticket 25 suppresses one (status reason, audit event, public caches expired), so its public pages answer as an unknown slug (D-061);
- a **touched** listing (an owner, a claim, a report, a proposal, a revision, a rename, a merge, other evidence, or an edit after its last status change) is left as it is and named under the batch for an editor.

The batch keeps its source, the file's SHA-256 and the counts; the audit keeps the ids, never row values.

## Why

The usual reason to roll a batch back is a wrong or broken file, and the next step is importing the corrected one. A kept draft would match every row of the corrected file as a possible duplicate (same name, website and point), and each would need an editor's "not a duplicate" mark. A draft was never public, so deleting it hides nothing anyone has seen, and the CSV and its source record can recreate it. A published listing is suppressed instead, so what the public saw is withdrawn the way every other withdrawal is, and can be restored.

## Consequences

- TEST-SEAMS S10 and A-14 read "suppressed" for published records; for never-public drafts this ADR applies. Both carry a note.
- Ticket 58's stale-records queue should list the listings a rollback left for an editor (`import_batches.rollback.kept`); until then `/admin/imports` names them.
- To keep never-public drafts instead (archived, never published again), change `import_rollback` and accept the duplicate marks on re-import.
- "Touched" cannot see every edit: an edit that leaves no trace of its own (a precision change on a draft) followed by a publish looks untouched, so a rollback suppresses that listing rather than leaving it. A suppression can be restored, so the failure is a hidden listing, never a lost one. An edit to a draft that is not published afterwards is seen (`updated_at`), so no edited draft is deleted.
