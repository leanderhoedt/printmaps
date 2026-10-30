# 03: Taxonomy from `content/` with an idempotent sync

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 01 (Walking skeleton)
**Sources:** FR-037 · spec §3 (filter taxonomy) · ADR-0004 · D-018 · TEST-SEAMS S8 · COPY §6

**What to build:** Editors maintain processes, products and finishing in version-controlled files; a tested sync puts them into the database with stable IDs, and profiles show labels from the synced data.

**Demo:** Edit a label in `content/taxonomy`, run `pnpm content:sync` twice (the second run reports no change) and reload a profile.

## Boundaries
- **In:** `content/taxonomy` files with ids, labels, definitions, NL/FR aliases, sort order and active flag; the Offset group (offset_sheetfed + offset_web); `pnpm content:sync` (idempotent, stable IDs, fails on unknown keys and on active values without an approved definition); profile capability names from the synced taxonomy.
- **Out:** Place-alias collision check (05), search use of aliases (19), capability pages (41).

## Acceptance criteria
- [ ] The candidate processes, product tags and finishing tags of spec §3 exist; only values with an approved definition are active.
- [ ] A second `pnpm content:sync` run changes nothing (test).
- [ ] Unknown keys and active values without a definition fail the sync with a clear message (test).
- [ ] Renaming a label keeps the id stable (test).
- [ ] Group metadata lets "Offset" mean sheetfed OR web (consumed by 13).
- [ ] Profile capability names come from the synced taxonomy.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- Integration tests for idempotency and failure modes (S8).
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
