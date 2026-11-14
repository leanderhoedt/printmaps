# D-064: proposed handling of imported contact details (for legal review)

**Status.** The owner's conditions (2026-11-12) stand, and the owner ruled on 2026-11-13 to keep withholding imported
email addresses and telephone numbers until the provenance, purpose, legal-basis and retention requirements below are
approved. Today the CSV import reads and checks these columns (and refuses a value erased from a listing), shows them
to the editor in the dry run, and **stores none of them**: `import_apply` has no contact columns, and the importer
role cannot write them (migration 0036; pgTAP checks it). Business data (name, place, website, description,
capabilities) imports as before. Nothing below is approved; it is the exact handling Claude proposes for counsel and
the owner to accept, revise or refuse.

## 1. What would be stored, and what never

| Item | Proposal |
|---|---|
| Fields | A business email address and a business telephone number per imported row, nothing else (no named contact person, no personal mobile marked as such, no social profiles). |
| Where | A private table (`imported_contacts`: listing, field, value, source batch, row, captured date, purpose, legal basis, review date), not the listing's public columns. Row-level security: editors only; never readable by the public role, the API, search, map results, exports to third parties or share images. |
| Not ingested | Rows whose source lacks a recorded licence and allowed use; values the listing refuses (an erased detail, D-052/D-059); values that look personal (a first and last name in the local part, for example `jan.peeters@…`) unless the editor confirms they are the business's own; free-mail domains are allowed but flagged. |
| Public display | Never from an import. A contact detail reaches a profile only through D-042's existing path: the owner gives it (or confirms the imported one) with its permission recorded; until then the imported value stays private. |

## 2. Purpose and legal basis (counsel decides)

| Question | Proposal for counsel |
|---|---|
| Purpose | One purpose only: to let an editor contact the business about its own listing (inviting it to check or claim it, or asking about a reported capability). Never marketing, never PREPTA's sales, never shared. |
| Basis | Legitimate interests (GDPR Art. 6(1)(f)) for business contact details published by the business itself; a balancing test recorded per source. For sole traders the address is personal data (docs/05): the same basis, with the information duty below. Counsel to confirm or replace. |
| Information duty | Art. 14 notice at the first contact (the editor's first message names the source and the purpose and links the privacy notice) or within one month, whichever is earlier; the privacy notice gains a section on imported business contacts (L-rows, counsel). |
| Objection | One reply or the removal page stops all use and erases the value (as D-052: an HMAC kept so it never returns). |

## 3. Provenance, retention and review

| Item | Proposal |
|---|---|
| Provenance | Per value: the batch (source name, licence, acquisition method, allowed use, captured date) and the row number, as listings already keep. |
| Retention | Deleted 12 months after import unless the owner has confirmed it (then D-042's rules apply) or an editor recorded a contact under the purpose; reviewed at the review date recorded per batch (default 6 months). Added to `docs/operations/RETENTION.md` and the retention job. |
| Editor control | An editor can discard any single imported value (deleted, audited without the value). |
| Audit | Counts and ids only, never the values (as imports today). |
| Rollback | A batch rollback deletes its imported contacts with the batch's drafts (D-063's conditions apply). |
| Export | The personal-data export (FR-052.6) lists imported contacts held for the requester's address or number. |

## 4. What Claude builds once approved, and what stays blocked

Built after approval: the private table and its RLS, the import's storage of the two fields with the checks above, the
editor's discard, the retention class, the export entry, tests (pgTAP for the role's privileges; integration for each
refusal and the retention period). Blocked until then: any storage of imported contacts. Not proposed at all:
publishing an imported contact without the owner's permission.
