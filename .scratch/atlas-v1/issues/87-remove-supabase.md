# 87: Remove Supabase from the codebase

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** S
**Status:** done
**Blocked by:** 86 (85 dropped 2026-10-31: a later import reads Supabase over plain Postgres and needs nothing this ticket removes; see 85)
**Sources:** D-044 · ADR-0008 · CLAUDE.md stack · docs/03

**What to build:** No runtime, script, dependency, env name or current doc depends on Supabase; history and decisions keep their records.

**Demo:** `grep -ri supabase` finds only historical records (ADRs, DECISIONS, LANE-LOG, STATUS history) and the migration script.

## Boundaries
- **In:** remove `@supabase/*` and the `supabase` CLI, `supabase/` (its migrations archived under `docs/review/archive/` or removed, recorded), Supabase env names from `.env.example`, `db-env.mjs` and docs; update CLAUDE.md, docs/03, ADR-0006's stack line note, AUTH.md, ROLES.md, README.
- **Out:** deleting any hosted Supabase resource (owner only).

## Acceptance criteria
- [x] No Supabase package or import remains (test: `tests/unit/env-example.test.ts` "no Supabase dependency").
- [x] The env-example test passes with the new names only.
- [x] CLAUDE.md and docs/03 describe the Neon and Better Auth stack.

## Verification
- `pnpm check`, the full gates, and the grep recorded.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Done 2026-10-31:** removed `@supabase/supabase-js`, `@supabase/ssr` and the `supabase` CLI (and its `allowBuilds` entry), `supabase/` (its migrations live on squashed in `db/migrations/0001_baseline.sql`; the originals stay in git history, so no archive copy), `lib/db/supabase-types.ts`, `lib/db/service-client.ts`, `lib/db/public-client.ts`, `scripts/db-env.mjs`, `scripts/db-advisors.mjs`. Rewrote docs/AUTH.md for Better Auth; updated `.env.example`, README, CLAUDE.md, docs/03, docs/06, ROLES, GAZETTEER, TEST-SEAMS, E2E-SKIPS, D-043, prompts/02; ADR-0006 and ADR-0007 carry a "superseded in part / ported" note. `staffAccess` no longer models Supabase's `aal`/`amr` claims: it takes the sign-in time and this session's step-up (unit tests rewritten for the same rules; the pending-factor case is gone because a factor now exists only in our table, one per account).
- **Grep (2026-10-31):** `grep -rli supabase` outside `node_modules` finds only historical records (tickets, spec, DECISIONS, STATUS, LANE-LOG, review notes, ADR-0006/0007/0008, `docs/review/stack-validation/README.md`), the baseline migration's header, a pgTAP comment explaining which Supabase advisor check it replaces, `docs/AUTH.md`'s history line and `scripts/auth-verify.ts`, which probes that no Supabase-style endpoint is served. No hosted Supabase resource was touched.
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
