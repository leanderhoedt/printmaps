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
   - *Amendment 2026-10-30 (D-033):* `/implement` can only be started by the owner. When the owner asks for autonomous implementation, Claude implements each ticket with the model-invoked `tdd` skill and `/code-review`, still one new lane per ticket and never a worktree.
4. All VCS writes go through `but` (the `gitbutler` skill). Read-only `git log`/`git show` are fine.
5. `but land` (moving the target) happens only with explicit human approval, because it is "direct and not easily reversible". **Amended 2026-10-29: see below.**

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

## Amendment — 2026-10-29: durable landing authorisation
**Status:** Accepted. Project owner answer to the landing question ("Option 1 — Land after green checks"), 2026-10-29.

- Claude may land completed, independent lanes without asking. Required beforehand:
  - acceptance criteria and relevant tests, lint, typecheck and build pass;
  - `/code-review` has no unresolved critical/high findings;
  - compatibility with the latest `main` is verified.
- Never bypass failing checks or weaken tests. Failures are fixed on the same lane and rerun. Blocked tickets are documented while independent work continues.
- Every landed lane is recorded in `docs/review/LANE-LOG.md` with ticket IDs, verification results, review findings and commit references.
- **Still requires the owner:** major changes to branding, logo, visual identity or positioning; major architecture changes; irreversible database migrations; production deployment. Landing never authorises deployment.
- The first application was `starter-pack-import` then `gate-a-review`, landed as `383949f` and `e673a41`/`d14c4b9`.

## Amendment — 2026-10-31: raw git is read-only, enforced by a hook
**Status:** Recorded by Claude on 2026-10-31 in answer to the owner's request ("Investigate the recurring use of raw git-index mutation commands and strengthen the GitButler workflow instructions"); the owner may change it.

- **What happened:** (1) Wave 2: plain `git status` and `git diff --cached` showed GitButler's stale index as "staged" work. That was a misreading, not a write (`docs/review/GIT-INDEX.md`), but plain git without `GIT_OPTIONAL_LOCKS=0` can refresh the index. (2) Wave 3, D-037 lane: a `git rm --cached` while a route file was replaced by a page: a real raw index write.
- **Root cause:** the rule listed six forbidden commands (`add`, `commit`, `checkout`, `merge`, `rebase`, `stash`), so `rm --cached` looked allowed, and a deletion felt like it needed staging, as in plain git. Nothing enforced the rule; it relied on recall.
- **Change:** raw git is read-only, prefixed with `GIT_OPTIONAL_LOCKS=0` (CLAUDE.md "Version control"). A deleted or replaced file needs no git command, because GitButler reads the worktree. A project PreToolUse hook parses each Bash command like a shell and blocks, before it runs, a git command that starts a command unless it is known to be read-only, and known write subcommands wherever `git` appears: chains, loops, `xargs`, `find -exec`, `$(…)` and backticks, `bash -c`, `sh -c` and `eval` strings, and heredocs a shell runs or expands. It also blocks `git status`, `git diff` and `git describe --dirty` without `GIT_OPTIONAL_LOCKS=0`. Text that only mentions git (commit messages, heredocs fed to cat or python, grep patterns) is not blocked. Tests: `tests/unit/guard-git.test.ts`.
- **Limit:** the hook guards Claude Code's Bash tool, in this project, for every agent and subagent. It does not guard a human terminal. Text piped into a shell, a script file, another binary, or a write subcommand missing from the hook's list when `git` is not the first word of a command would get past it. CLAUDE.md forbids those workarounds, and new write subcommands are added to the list as they come up.
