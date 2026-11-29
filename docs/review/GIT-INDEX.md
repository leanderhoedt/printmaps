# Raw Git index vs GitButler status (2026-10-31)

The owner asked why `but status` was clean after ticket 04 landed while `git status` listed staged changes (`MM`, `D `, `??`). This note records the read-only investigation.

## Findings

| Check (read-only, `GIT_OPTIONAL_LOCKS=0`) | Result |
|---|---|
| `git rev-parse HEAD^{tree} 74d3465^{tree}` | Equal (`96894a9`). `HEAD` was GitButler's workspace commit `176e69f`, whose only parent is `74d3465` (ticket 04, `main`) |
| Worktree vs `HEAD`, file by file (blob hashes of all 787 tracked files) | No difference. No file outside `HEAD` that is not ignored |
| `git ls-files -s` vs `git ls-tree -r HEAD` | The index held older blobs for 38 files and lacked 3 committed files (two dark evidence screenshots, `tests/unit/chrome-render.test.tsx`). That was the whole "staged" list; the 3 missing files showed as untracked |
| Which tree the index held | The 09:43 workspace commit `1606196`, built on `a2fa6f9`, ticket 04's first commit before the review fixes |
| `git reflog` | `HEAD` entries are only GitButler's "checkout workspace during apply-branch". After `but commit` and `but amend`, the lane refs moved without such a checkout |

## Conclusion

- **Not a real staged change.** Nothing in the index was newer than `HEAD`. Every "staged" entry was an older version of a file that is already committed.
- **GitButler-managed workspace state.** GitButler moves `HEAD` and the worktree with its own checkout. After a `but commit` or `but amend` that is not followed by such a checkout, it does not rewrite the index. The index then still describes the last checked-out workspace tree. This can recur after any commit or amend, until the next apply-branch checkout. `but` reads the worktree and its own lane data, not the index, so `but status` is correct.
- **Cleared itself:** the apply-branch checkout at 11:30, when the next lanes were created, rewrote the index; `git diff --cached HEAD` was then empty.
- **Impact:** only plain `git` commands that read the index are misled: `git status`, `git diff --cached` and `git commit`. ADR-0002 rule 4 ("All VCS writes go through `but`") rules out `git commit`. `but commit` builds trees from the worktree.

## Action

- No reset. Refreshing the index needs `git reset` or `git read-tree`, which are direct Git writes. ADR-0002 rule 4 and the owner's instruction of 2026-10-31 rule them out. The index is harmless, and GitButler rewrites it on its next workspace checkout.
- For status, use `but status`. To compare files, use `GIT_OPTIONAL_LOCKS=0 git diff HEAD --name-status` (worktree vs `HEAD`; it lists files missing from the index as deleted) or blob hashes, not `git status`. Without `GIT_OPTIONAL_LOCKS=0`, git may write a stat refresh to the index.
- Consistency at the start of this wave: the `HEAD` tree was the `74d3465` tree, the worktree matched it, and `but status` showed no lanes and no unassigned changes. STATUS and LANE-LOG name `74d3465` for ticket 04.
