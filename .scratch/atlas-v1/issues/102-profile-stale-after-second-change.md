# 102: A profile can keep showing the first of two quick changes (found by the final regression)

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent (fixed on lane `t102-profile-freshness`; closes when its review and the final full E2E pass)
**Blocked by:** none
**Why P0:** FR-048 ("stale caches do not expose suppressed records") and the privacy promise: if the second change were an erasure of a personal detail, a stale profile would keep showing it. Until the cause is known, a release cannot rely on profile freshness after back-to-back changes.
**Sources:** the full E2E of 2026-11-18 on main `db727d30` (STATUS 2026-11-18, LANE-LOG) · ADR-0007 (invalidation with `updateTag`) · FR-048 · ticket 31, 47 (corrections, erasures)

**What to build:** Find why, after two changes to one listing within a few seconds, the profile sometimes shows the first change, and make the second always visible at once.

**Demo:** The publishing project inside a full E2E run passes, three times in a row.

## Boundaries
- **In:** the cause (cache handlers, `updateTag`, the profile's caching, timing under load); the fix in the app or its configuration; a test that reproduces it if one can be made.
- **Out:** changing Next.js itself (report it upstream with the evidence if the cause is there).

## What is known (Claude, 2026-11-18)
- In the full run, three publishing tests failed the same way: the first change showed on the profile, the second (made seconds later, with "Checked." / "Approved and applied" confirmed) did not: `capability-updates-publishing.spec.ts:26` (an editor's check after an owner's update), `owner-publishing.spec.ts:25` (the owner's confirmation after an approved description), `report-publishing.spec.ts:36` (a correction approved after another).
- Run alone they pass: the publishing project 14 of 14; the three tests repeated 5 times, 15 of 15. Hypothesis, not established: it needs the server process to have served much of the suite first (about 1,700 tests in 29 minutes); run 2 of the full suite passed, so it is intermittent even then.
- The actions call `updateTag` for `shop:<id>` and `shops:list` whenever the database says "done"; no server error was logged.
- Ruled out by reading Next.js 16.4.5: the `use cache` entries and the tag expirations use the same clock and the render's start time; the tag map is unbounded. The page-level cache stamps entries at write time (`lastModified: Date.now()`), a real race, but profiles' per-slug content renders per request from `use cache`, so it should not apply; to be confirmed.
- A second full run with `NEXT_PRIVATE_DEBUG_CACHE=1` was started to record the cache's decisions at the failing moments.

## Acceptance criteria
Replaced 2026-11-19 by the owner's list ("Ticket 102 may close only when: …"). The old third criterion (three full E2E
runs in a row) was set while the failure was intermittent and unexplained; the publishing project now runs under the
clock shift that makes it fail on every change, so one run's pass is meaningful, and the project ran three times in a
row on its own.
- [x] The cause is established with evidence: Next.js 16.4.5's `"use cache"` handler compares tag expirations its
  file-system cache writes with `Date.now` against entry times on the monotonic clock; a wall clock 1.5 s behind
  reproduces run 1 exactly (`docs/review/evidence/102-freshness/README.md`).
- [x] A focused regression fails before the fix and passes after it: the publishing project on the shifted server, 6 of
  14 failed before, 18 of 18 after (with the new spec); the three tests of run 1 at −1.5 s, 3 failed before, 3 passed
  after.
- [x] Repeated rapid-update tests pass: the publishing project three runs in a row, each from a fresh build, 18 passed
  each.
- [ ] Public and private data boundaries remain correct: the full E2E and `pnpm test:integration` on the final tree.
- [x] Privacy suppression is never undone by stale state: suppression through a change, an erased address through a
  later change, on both server instances (`profile-freshness-publishing.spec.ts`, `personal-detail-publishing.spec.ts`).
- [ ] Browser-level profile tests pass: the full E2E on the final tree.
- [ ] A two-axis review and re-review find no unresolved high or critical problem.

## Verification
- The full E2E; standard gates (spec.md §6), two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Run 2 (Claude, 2026-11-19 09:07–09:36 UTC), same tree, `NEXT_PRIVATE_DEBUG_CACHE=1`:** 1,673 passed, 0 failed; the publishing project passed. The cache's debug lines were not captured: Playwright's `webServer` drops the server's stdout by default (set `stdout: 'pipe'` for the next diagnostic run). So the failure is intermittent: 3 of the publishing project's second-change tests in run 1, none in run 2.
- **Cause and fix (Claude, 2026-11-19):** the `"use cache"` layer served the old entry (debug log: `get … found` with an
  entry older than the change, after `updateTags` ran). Next.js mixes two clocks in the tag check (mechanism, layer by
  layer, reproduction table and cost: `docs/review/evidence/102-freshness/README.md`). The profile now reads live
  (ADR-0007 amendment of 2026-11-19); `tests/unit/runtime-cache.test.ts` keeps runtime-invalidated data out of
  `"use cache"`; the publishing project runs on a second server with its wall clock 20 s behind
  (`tests/e2e/clock-skew.cjs`) and reads the first as another instance. Whether run 1's trigger was a clock correction
  is likely but not shown: the natural drift measured here is a few milliseconds in 22 minutes, and macOS kept no log
  of its time daemon for that window.

