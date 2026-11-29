# 95: CSV import: possible duplicates within one file

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** done
**Blocked by:** 57 (CSV import approve and rollback)
**Sources:** FR-036 (dedupe), FR-022 (a person decides ambiguous cases) · ticket 57 review (round 2, standards) · TEST-SEAMS S10

**What to build:** A file that lists the same business twice says so in the dry run, and the second row is imported only when an editor marks it as another business, as rows that may duplicate an existing listing already are.

**Demo:** Check a file whose rows 2 and 6 share a website: row 6 shows "May be the same business as row 2", with the "Not a duplicate" mark.

## Boundaries
- **In:** In the dry run and in the approval, a later row whose website host or name (legal forms aside) matches an earlier row of the same file, in the same country, or whose point is within 150 m of it (ticket 37's rules, `import_check` in migration 0034), is a possible duplicate of that row; it carries the same per-row mark; the approval skips it unless marked.
- **Out:** Duplicates of existing listings (52, 57); merging (31).

## Acceptance criteria
- [x] A file with two rows of the same website shows the second as a possible duplicate of the first; without the mark only the first is imported, with it both are (integration).
- [x] Chains with one website and different places are not refused, only marked for a decision.
- [x] Migrations carry a documented rollback; pgTAP allowlists updated.

## Verification
- S10 integration tests; the dry-run e2e.
- Standard gates (spec.md §6).

## Definition of done
- [x] Every acceptance criterion checked, with evidence under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Created from ticket 57's review (Claude, 2026-11-10):** a batch's rows are checked against the atlas, not against each other, so a file listing a business twice creates two drafts, and no staff page shows a draft's duplicate candidates (only nominations do), so FR-022's decision would not happen before publishing. Drafts are private and publishing is manual, so nothing wrong reaches the public meanwhile. P0 because FR-036's "dedupe" is a MUST.
- **Implemented (Claude, 2026-11-13, lane `t95-import-decisions`):** migration 0036 and `lib/imports`, on `/admin/imports`, under the owner's rulings of 2026-11-12 (possible duplicates, D-063, D-064):
  - **Within one file** (`import_file_matches`): a later row sharing an earlier row's website host or name (legal forms, case and accents aside), with a similar spelling in the same place (trigram similarity ≥ 0.6), or within 150 m; the preview shows each match's reasons and the fields the two rows disagree on. A match is never treated as proof: a chain shares a website, a branch a name.
  - **Decisions:** each possible duplicate (of a listing, of an earlier row, or both) offers "a duplicate: don't import it" (the default), "another location of the same business" or "a different business"; the decision carries what the preview showed, and the approval skips the row as stale if the atlas or the file now shows more. Decisions are kept with the batch; nothing is merged; every imported row is a private draft.
  - **Approving once:** a key over the file, its columns, the decisions and the source; a retry or a second click returns the first result (`repeated`); approvals and rollbacks run one at a time, so two batches never both create one business.
  - **D-063's conditions** in the rollback (ADR-0010 lists each), and **D-064**: until its conditions are built, imports store no email or phone.
  - Evidence: `tests/integration/import-apply.test.ts` (identical rows; another spelling; case and a legal form; a branch elsewhere, imported when said so; conflicting values listed; a row like D01 and an earlier row; a decision on less than the preview now shows is stale; an approval twice applied once; two approvals at once create one set; no email or phone stored; a rollback keeps a draft a nomination points at or one with an erasure, and returns its record a second time), `tests/e2e/imports-publishing.spec.ts` (the decision select), `docs/review/evidence/95-import/file-matches-scale.md` (5,000 rows in one city: 330 ms).
- **After review (Claude, 2026-11-13):** spec and standards reviews found no critical issue; their high and medium findings are fixed on the lane:
  - The approval form sends the decisions as one compact field, and `seen` as 16 hex digits of a hash, so a file near the 900 KB limit with many possible duplicates still fits the action's 1 MB (ceiling: thousands of rows decided by hand beside a 900 KB file; split it).
  - An approval applies only the columns that were checked (the mapping changed since needs a new check). The key includes the check's time: a tab sent again after its batch was rolled back is refused, and a new check imports the file anew.
  - A row the editor skipped stays skipped even when nothing matches it any more.
  - Each draft keeps its row number (`shops.import_row`); the batch keeps each decision with what the editor saw.
  - `import_file_matches` is staff only and capped at 5,000 rows, as `import_check`; a shared website or name is a window (five nearest earlier rows), and a row lists its ten nearest matches: 5,000 rows sharing one website take 116 ms instead of passing the 2 s limit (evidence note, with the remaining ceiling for one-point files).
  - The rollback locks the batch's listings before it reads them, so a claim, report, nomination or erasure being written is seen; 0035's rollback records are rewritten to ids only; the importer can no longer write contact columns (D-064).
  - "Differs" compares the place as read ("Gent" and "Ghent" are one place).
  - Not compared, recorded in D-065: street address and business number (the import has neither column); a similar name only within one place and its first eight letters.
- **Re-review (Claude, 2026-11-13):** no critical or high. Fixed: a decision no longer carries over to a new check (the rows are keyed by the check, so each starts again at "skip"); an approval refused as "changed" checks the file again with the editor's columns, which stay on screen; the column help says email and phone are checked and shown but not imported yet (D-064); stale comments; a test of an accepted decision on a row like a listing and an earlier row (the database's hash equals the app's); a pgTAP check that the importer cannot write contact details. Left as is: a row whose email or phone matches an erased value is still refused although neither would be stored (fails safe; the D-064 lane revisits it). The 0035 rollback-record rewrite was checked by hand in a rolled-back transaction (a 0035-shaped record became `{deleted, suppressed: [id], kept: [id]}`).
- **Landed (Claude, 2026-11-13):** lane `t95-import-decisions` (`a0b44f5`, `3348615`, `7aa2757`) by `but land` after two review rounds with no open critical or high finding; `docs/review/LANE-LOG.md`.
