# ADR 0002 — GitButler lanes per change, no worktrees

**Status:** Accepted. Explicit instruction from the project owner, 2026-10-29: "for any change it is ALWAYS in a new gitbutler lane and NEVER use worktrees".
**Date:** 2026-10-29

## Context
- The repo was initialised with GitButler (`but setup --init`). Work happens on the `gitbutler/workspace` branch with parallel lanes; the target is `gb-local/main`. No forge remote exists yet.
- The starter pack assumes worktrees in two places:
  - `prompts/02-IMPLEMENT.md` says `/implement-spec` "handles the dependency graph, worktrees, TDD and code review".
  - `docs/06` step 3 mentions waves "depending available worktrees".
- The installed `implement-spec` skill (mattpocock-skills 1.3.1, step 4) runs every implementer subagent "in its own worktree on its own branch" and merges into an integration branch.
- That contradicts the owner's rule.

## Decision
1. Every change (task or ticket) starts a **new GitButler lane**: `but commit -b <new-branch> …`. Follow-up commits for the same change go on that lane. Work never goes on another change's lane, the placeholder `lh-branch-1`, or `main`.
2. **No git worktrees.** No `git worktree`, no `but worktree`, no agent `isolation: "worktree"`, no `EnterWorktree`.
3. Use **`/implement` per ticket** instead of `/implement-spec`. Parallelism comes from independent lanes in the single workspace, not worktrees.
4. All VCS writes go through `but` (the `gitbutler` skill). Read-only `git log`/`git show` are fine.
5. `but land` (moving the target) happens only with explicit human approval, because it is "direct and not easily reversible".

## Alternatives considered
- **`/implement-spec` as shipped:** fastest fan-out, but violates the rule. Rejected.
- **One long-lived integration lane:** fewer lands, but mixes unrelated changes in one lane and contradicts "a new lane per change". Rejected.
- **Stacked branches for dependent tickets:** GitButler supports it, but stacked branches share one lane, which bends the rule. Use only if the owner asks.

## Consequences
- Dependent tickets wait until their parent lane is landed (or the owner opts into stacking). The rhythm is ticket → review → land (approved) → next.
- Reviews are per lane and stay small and atomic (`docs/06` definition of done).
- The GLOSSARY "Integration branch" now maps to `main` via landed lanes.
- `CLAUDE.md` § Version control carries the operational rule.

## Requirements affected
Process only. Supports FR traceability (spec §12) and `docs/06` "Git changes are reviewable and atomic". No product FR changes.

## Revisit trigger
The owner allows worktrees or stacking, or a forge remote with PR review is added (then lanes go through `but pr new`).
