# 79: Neon migration plan, dependency inventory and ADR-0008

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
**Blocked by:** none
**Sources:** D-044 · ADR-0008 · owner message 2026-10-31 §1–§9

**What to build:** A recorded decision, a complete inventory of what depends on Supabase, and the ticket graph for the move, so nobody builds on the old stack by accident.

**Demo:** Read ADR-0008, `docs/review/NEON-MIGRATION.md` (inventory, file ownership, parallel-work rules) and tickets 80–89.

## Boundaries
- **In:** ADR-0008, D-044–D-046, the inventory of every Supabase dependency (packages, scripts, migrations, SQL roles and functions, app modules, tests, docs, env names), file ownership for the migration lane, which tickets may continue in parallel, and the owner inputs needed.
- **Out:** code changes (80 on).

## Acceptance criteria
- [x] The inventory lists every file, script, package, env name and SQL object that names Supabase, with the ticket that replaces it.
- [x] Tickets 80–89 cover every row of the inventory and every item of the owner's §8 verification list.
- [x] Parallel tickets are classified (independent, split, wait) with reasons.

## Verification
- `python3 docs/review/tools/check-tickets.py`; the inventory checked with `grep` (commands in the document).
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Evidence (Claude, 2026-10-31):** ADR-0008, D-044–D-046, `docs/review/NEON-MIGRATION.md` (inventory, ownership, parallel-work table, owner inputs); tickets 80–89; 11 split, 14 and 25 blocked on 82/84, 68 depends on 87–89; `check-tickets.py` exit 0. Status stays `in-progress` until the lane lands.
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
