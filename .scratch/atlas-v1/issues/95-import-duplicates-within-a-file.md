# 95: CSV import: possible duplicates within one file

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 57 (CSV import approve and rollback)
**Sources:** FR-036 (dedupe), FR-022 (a person decides ambiguous cases) · ticket 57 review (round 2, standards) · TEST-SEAMS S10

**What to build:** A file that lists the same business twice says so in the dry run, and the second row is imported only when an editor marks it as another business, as rows that may duplicate an existing listing already are.

**Demo:** Check a file whose rows 2 and 6 share a website: row 6 shows "May be the same business as row 2", with the "Not a duplicate" mark.

## Boundaries
- **In:** In the dry run and in the approval, a later row whose website host or name (legal forms aside) matches an earlier row of the same file, in the same country, or whose point is within 150 m of it (ticket 37's rules, `import_check` in migration 0034), is a possible duplicate of that row; it carries the same per-row mark; the approval skips it unless marked.
- **Out:** Duplicates of existing listings (52, 57); merging (31).

## Acceptance criteria
- [ ] A file with two rows of the same website shows the second as a possible duplicate of the first; without the mark only the first is imported, with it both are (integration).
- [ ] Chains with one website and different places are not refused, only marked for a decision.
- [ ] Migrations carry a documented rollback; pgTAP allowlists updated.

## Verification
- S10 integration tests; the dry-run e2e.
- Standard gates (spec.md §6).

## Definition of done
- [ ] Every acceptance criterion checked, with evidence under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Created from ticket 57's review (Claude, 2026-11-10):** a batch's rows are checked against the atlas, not against each other, so a file listing a business twice creates two drafts, and no staff page shows a draft's duplicate candidates (only nominations do), so FR-022's decision would not happen before publishing. Drafts are private and publishing is manual, so nothing wrong reaches the public meanwhile. P0 because FR-036's "dedupe" is a MUST.
