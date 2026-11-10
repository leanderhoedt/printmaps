# 57: CSV import: approve with provenance and roll back by batch

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 25 (Publish, suppress, restore), 52 (CSV import preview)
**Sources:** FR-036 (approve, source and attribution capture, rollback) · docs/05 listing source requirements · TEST-SEAMS S10

**What to build:** Editors import a checked batch with full provenance and can undo the whole batch if something is wrong.

**Demo:** Approve valid.csv, then roll the batch back.

## Boundaries
- **In:** Approving a previewed batch creates draft listings (by default) with a `sources` record (licence, attribution, acquisition method, date), capabilities with `imported` evidence and a batch id; publishing goes through 25; rollback by batch id, or a compensating action for rows already published, with audit events.
- **Out:** Scraping (forbidden), OSM import (D-009/DP-25).

## Owner blockers
- Production only: a licensed starter dataset (D-009) for real imports; tests use fixture CSVs. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] Approving valid.csv (row 5, a possible duplicate of D01, marked "not a duplicate" by the editor, FR-022) creates six draft listings with provenance; their evidence reads "Imported from {source} · {date}".
- [x] Rollback removes or compensates the batch and leaves other data untouched (test).
- [x] Approve and rollback are audited.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.
- [x] A value erased from a listing on request (ticket 92, D-052) is refused for that listing, with a clear reason: `public.is_erased(listing, value)` (integration).
- [x] Applying or rolling back an import never restores a value erased on request, nor a point deleted with "town only": a rollback skips those fields and says so (integration).
- [x] Applying an import never sets a point on a listing marked "town only" (`location_withheld_at`), and a rollback never restores one deleted that way (integration).

## Verification
- S10 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 92 (Claude, 2026-11-09, D-052, FR-052.7):** a value erased from a listing on request must not come back through an import. Before a row's email, phone or description is staged or applied to an existing listing, call `public.is_erased(listing, value)` (migration 0026; true when any run of the value's words is a value erased from that listing) and refuse the row's value with a clear reason ("removed from this listing at someone's request"). Owned by `report_reviewer`; grant execute to the import role. Test: an erased email in a CSV row is refused (ticket 92's acceptance criterion "refused … by an import").
- **Hand-off from ticket 52 (Claude, 2026-11-10):**
  - **Bind approval to the checked file:** the preview returns `fileSha256`; approving must recompute it from the file sent with the approval, read the rows with the same mapping, and refuse when it differs.
  - **The source must be valid to approve:** the preview runs with an invalid source (a dry run writes nothing) and lists the fields; approval refuses until `readSource` passes, and checks the same rules again in SQL.
  - **Duplicates are a human decision (FR-022):** a row with candidates is skipped unless the editor marks that row "not a duplicate" for approval. valid.csv's row 5 is a deliberate candidate of D01, so "approving valid.csv creates six draft listings" needs that mark (or five drafts and one skipped row). Record which in the ticket before building.
  - **Formula cells:** such a row is refused, never staged; nothing to store.
  - **Contact details (D-042):** a listing shows an email or phone only with a recorded permission and its source; an import does not give one. Keep imported contacts hidden (`contact_permission_on` null), or leave them out: a decision for the owner, since docs/05 asks to keep only necessary, justified fields.
  - Reuse `import_check` (one call per batch) for the re-check; it is the catalogue_importer's.
  - Lengths: the source's limits are zod's (UTF-16 units), the rows' are code points; the SQL re-check counts with `char_length` (code points), so a source text near a limit can differ by an emoji's second unit: check in SQL with the same rule the table's constraints use.
- **Implemented (Claude, 2026-11-10, lane `t57-import-apply`):** migration 0035 and `lib/imports/batches.ts`, on `/admin/imports`. Decisions taken with the safe defaults of the hand-off above, for the owner to change:
  - **Duplicates:** a row with a possible duplicate is skipped unless the editor ticks "Not a duplicate: import it" on that row (FR-022). valid.csv's row 5 (D01) is ticked in the tests, so approving valid.csv creates six drafts; unticked, five and one skipped.
  - **Contact details (D-042):** kept on the draft, never shown: `contact_permission_on` stays empty until an editor records a permission. The alternative, leaving them out, is the owner's call.
  - **Approving:** the file must be the one checked (SHA-256), the source must pass `readSource` and is checked again in SQL (kinds, lengths, a date not after today in Belgium); the rows are read again and checked again by `import_check`; each row becomes a private draft (`exact` with a point, `city` without), its capabilities `imported` evidence of the batch's source dated when the data was obtained ("Imported from {source} · {date}" on a profile once published); every skipped row is named with its reason (place, postal code, point, a removed detail or withheld point, an unmarked duplicate). An import never changes an existing listing. Audited without values.
  - **Rolling back** (once, with a reason, behind a confirmation): untouched drafts are deleted, untouched published listings suppressed (their public caches expire at once); a listing someone has owned, claimed, reported, proposed for, revised, merged, given other evidence or edited since is left as it is and named under the batch. Audited.
  - Evidence: `tests/integration/import-apply.test.ts` (six drafts with source, licence, acquisition method, allowed use, `imported` evidence and its date, the label; nothing public changed; the audit without values; the duplicate skipped without the mark; invalid.csv's database-only problems skipped with reasons and the rest never sent; another file refused; an OpenStreetMap source refused by the database; a rollback deleting four drafts, suppressing a published one and keeping an owned one, D01 untouched, refused the second time, audited; the batches list; staff with step-up only), `tests/e2e/imports-publishing.spec.ts` (an editor checks valid.csv, ticks row 5, imports six drafts, sees the batch, rolls it back through the confirmation; axe and overflow at 390 and 1440), `db/tests/public_access.test.sql` (the importer's new grants). valid.csv's row 3 point moved 1 km from D12 (it was a proximity candidate by accident).
- **Review round 1 (Claude, 2026-11-10), spec axis:** one high fixed: publishing (ticket 25) bumps `updated_at`, so every published imported listing counted as touched and a rollback never suppressed one; "edited" now means after the last status change, a rename (a past slug) counts, and the test publishes through `change_listing_status`. Mediums: the approval's error states now show without a preview; the deletion of never-public drafts, where S10 and A-14 say "suppressed", is recorded as ADR-0010 and D-063 for the owner (a kept draft would make each row of a corrected file a duplicate); tests for approving never bringing back an erased value or a point for a town-only listing, even when marked. The "rollback skips those fields and says so" criterion holds by construction: an import never updates an existing listing, and an erasure or a town-only change is an edit, so such a listing is kept and named. Lows: each suppression is audited as ticket 25 audits one, with the batch; the rollback's audit names the ids; the journey sweeps every width in light and dark; the six-drafts criterion names the mark. Hand-off to 58 below.
- **Hand-off to ticket 58 (Claude, 2026-11-10):** the stale-records queue should list the listings a rollback left for an editor (`import_batches.rollback -> 'kept'`, ids); imported drafts have no `last_checked_at`, so the freshness rule needs one for them (the source's `captured_at`, the date the data was obtained, is the honest default); provenance coverage reads `shops.import_batch_id` → `import_batches.source_id` → `sources`.
- **Review round 2 (Claude, 2026-11-10):** both axes, no critical or high. Fixed from it: a capability check (even withdrawn) counts as touched; ADR-0010 says what "touched" cannot see (an untraced edit then a publish: suppressed, never lost); the batch call takes a pool only and closes a connection a timeout left busy; a ponytail note on rows that share a name. The standards axis's medium, a file that lists a business twice, is ticket 95 (P0, before launch gate 68): drafts are private and publishing manual, so nothing wrong reaches the public meanwhile.
- **Landed (Claude, 2026-11-10):** lane `t57-import-apply` (LANE-LOG). Checks on Node 24.14.1: `pnpm check` 0; `pnpm test:integration` 324 passed (34 files) at round 1, and the import tests 13 passed on the final tree; `pnpm test:db` PASS; e2e: the journey (publishing project, every width in light and dark) passed on the final tree; the dry run and the admin pages at 1440 passed after round 1. The batch calls at 5,000 rows: `docs/review/evidence/57-import/batch-scale.md`. ADR-0006: shadcn Checkbox, Button, Textarea, AlertDialog (ConfirmSubmit), the shared FormField and AlertBanner; tokens only; the page a Server Component with one client form.
