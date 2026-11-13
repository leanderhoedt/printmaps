# ADR-0010: An import rollback deletes untouched drafts that were never public

**Status:** Approved by the owner on 2026-11-12 with conditions (D-063); proposed by Claude on 2026-11-10 (ticket 57)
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

## The owner's conditions (2026-11-12) and how they are met (migration 0036)

| Condition | Where |
|---|---|
| Delete only records created by the affected batch | `import_rollback` reads `shops.import_batch_id = <batch>`; the delete policy also requires a draft of an import |
| Never delete a listing that existed before the import | an import never changes or claims an existing listing; only its own drafts carry its batch id |
| Never delete one independently edited, claimed, referenced or otherwise changed | "touched" also counts a nomination that points at it and an erased detail, besides owners, claims, reports, proposals, revisions, renames, merges, other evidence and an edit after its last status change; each delete and suppression also compares `updated_at` with what the rollback read, so a listing changed meanwhile is left alone |
| Minimal audit evidence: batch, counts, operator | `import.rolled_back` (actor, batch, deleted count, suppressed and kept ids, the reason); each suppression's own `listing.suppressed` |
| No unnecessary personal data in rollback records | the batch's `rollback` record holds counts and ids; names are read live when staff view it; 0035's records (which kept names) are rewritten to ids |
| Erasure and suppression protections kept | a listing with an erased detail is kept (its erasure would go with it); imports refuse erased values and town-only points |
| Idempotent and safe against concurrent changes | a second rollback returns the recorded result; rollbacks and approvals run one at a time (an advisory lock); the batch's listings are locked before the rollback reads them, so a claim, report, nomination or erasure being written commits first and is seen, and one written later waits |
| Published listings suppressed, not deleted | an untouched published listing is suppressed as ticket 25 suppresses one, and can be restored |
