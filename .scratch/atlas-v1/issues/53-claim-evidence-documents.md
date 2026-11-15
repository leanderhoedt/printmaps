# 53: Private claim evidence documents

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 33 (Request a claim)
**Sources:** FR-025 (supporting evidence), FR-051 (claim evidence deleted 90 days after the decision) · COPY §8 (private upload note) · docs/05 (private evidence leakage) · docs/03 media

**What to build:** Claimants add a private document as evidence; only editors can see it, and it is deleted 90 days after the decision.

**Demo:** Attach a document to a claim; try to open its URL signed out (denied); open it as an editor.

## Boundaries
- **In:** An optional document upload in the claim evidence step (type checked by bytes, size limits); a private bucket with short-lived signed URLs for editors only; guest, owner and stranger access denied; decision dates recorded for the retention job.
- **Out:** Running the purge (61).

## Acceptance criteria
- [x] A decided claim's documents and their stored files are gone 90 days after the decision, and kept at 90 days − 1 s (S9, ticket 61's purge extended).
- [x] Guests and other users cannot fetch the file (S4/S5 test); editors reach it only through a signed URL.
- [x] Upload validation matches 50 (type by bytes, size).
- [x] The decision date is recorded for the 90-day purge.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S5 integration tests; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 61 (Claude, 2026-11-09):** FR-051 "claim evidence: 90 days after decision" and S9 "+91d after a decision deletes claim evidence objects": the purge clears `claims.notes` today; this ticket's stored documents must go with them. Extend `public.retention_purge` (migration 0023) and `lib/retention.ts` to delete the documents and their stored objects 90 days after the decision, with the period − 1 s / + 1 s test, and add the class to `docs/operations/RETENTION.md`. Acceptance criterion: "A decided claim's documents and their stored files are gone 90 days after the decision, and kept at 90 days − 1 s (S9)."
- **Built (Claude, 2026-11-15), lane `t53-claim-evidence` (stacked on `d068-safeguards` for the pgTAP allowlist):** migration 0043 `claim_documents` (RLS; what the file is and where it is, never its content), `claim_document_check` before a file is read and `claim_document_add` (the claimant's own pending claim, at most three, one add per claim at a time), `own_claim_documents` (names only), `staff_claim_documents` and `staff_claim_document_file` (stepped-up staff), `claim_documents_purge` (90 days after the decision, files deleted in the same transaction) and `claim_document_orphans` (files no row names), the export's `claim_documents_sent`. `lib/claim-documents.ts`: a PDF checked by its first bytes and kept as sent, a JPEG or PNG made anew without metadata (as ticket 50), at most 4 MB; an editor opens one through a link signed for that document and that editor, valid five minutes, served `private, no-store`, nosniff, sandboxed, a PDF as a download.
  - **Where:** the upload is on the claim's own page (`/dashboard/claims/{id}`, while pending), not inside the evidence step: a document needs the claim's id, which exists only once the claim is sent. The evidence step says so ("After you submit, you can add up to three private documents…"). The editor's claim review page lists them.
  - **Ownership:** a document is evidence an editor weighs; nothing approves a claim on a document or an email alone (owner ruling 2026-11-15; the copy says "it never proves ownership by itself").
  - **Rate:** no per-hour limit: an upload needs a signed-in claimant, the database refuses anyone else before the file is read, and each account has at most five pending claims of three documents. **PDFs** are kept as sent (no PDF sanitiser or virus scanner is in the stack; docs/05 asks for scanning "if available"): private, staff-only and deleted 90 days after the decision.
  - **Retention:** RETENTION.md row; a row that goes with its account or claim (cascade) leaves a file that the same job deletes once it is an hour old and no row names it.
  - **Evidence:** `tests/integration/claim-documents.test.ts` (6): types by bytes (a fake PNG, a GIF named .pdf, an oversized PDF refused and not stored), the limit of three, a stranger refused, the claimant sees names only, links for another editor or document, forged or expired refused, the file refused to the claimant and a stranger, the response headers, the export, not after a decision, kept at 90 days − 1 s and gone with files at + 1 s, the orphan sweep; `tests/e2e/claims.spec.ts`: a document added on the claim page and listed, the editors' route 404 to the claimant and signed out; pgTAP allowlists; `privacy-export.test.ts`.
  - **Review (two-axis, Claude, 2026-11-15):** 0 critical, 0 high; mediums fixed (the file was read before the database checked the caller; files left by a cascade; duplicated media helpers; the e2e); lows fixed or recorded (the `[id]` segment of the editors' route is not read: any claim id serves a document id to staff, who may read every claim; no audit event when an editor opens a document).
- **Done (Claude, 2026-11-15):** landed on main `50ad38e1`, `2754380a`, `dbf940f1`, `d9bec615`, `e2b7d603` (LANE-LOG); every criterion above checked against the tests and evidence named here: `pnpm test:integration` 402 passed, pgTAP PASS, `pnpm check` exit 0, `claims.spec.ts` at every project (the document section, axe) passed on 2026-11-15. No new shadcn component (Input, Label, Button); tokens only.
