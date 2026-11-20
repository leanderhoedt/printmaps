# 102: A profile can keep showing the first of two quick changes (found by the final regression)

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** done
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
The owner's list of 2026-11-19 ("Ticket 102 may close only when: …"), then this ticket's own.
- [x] **The cause is established with evidence** (owner O-1, 2026-11-19: accepted with this qualification).
  **Confirmed:** the original failure was reproducible (run 1's three tests at its three assertions); shifting the wall
  clock reproduced the stale profile; in that condition the old `"use cache"` entry was served after the invalidation
  (the cache's own log); reading the committed database state removed the reproduced failures. **Not confirmed:** the
  event that put the clocks apart in the original run; it is not claimed. `docs/review/evidence/102-freshness/README.md`.
- [x] A focused regression fails before the fix and passes after it: the publishing project on the shifted server, 6
  of 14 failed before and 18 of 18 passed after (with the new spec); the three tests of run 1 at −1.5 s, 3 failed
  before and 3 passed after; the new tests on the old loader (Comments).
- [x] Repeated rapid-update tests pass: the publishing project three runs in a row, each from a fresh build, 18 passed
  each (before the review fixes; again after them, Comments).
- [x] Public and private data boundaries remain correct: the full E2E and `pnpm test:integration` on the final tree
  (Comments, final regression).
- [x] Privacy suppression is never undone by stale state: suppression through a change, an erased address through a
  later change (page, other server and database), on both servers.
- [x] Browser-level profile tests pass: the full E2E on the final tree (Comments, final regression).
- [x] A two-axis review and re-review find no unresolved high or critical problem (Comments).
- [x] A second change to a listing shows on its profile at once, also after a long-running server (simulated by the
  shifted clock); an erasure most of all.
- [x] The three tests pass inside a full E2E run, three runs in a row: runs 5, 6 and 7 of the final regression
  (Comments).

## Verification
- The full E2E; standard gates (spec.md §6), two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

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

- **Review round 1 (Claude, 2026-11-19), both axes:** no critical or high finding on standards; on spec, the cause
  criterion was unticked (trigger unproven) and this ticket's own criteria restored. Fixed: the extra browser context
  gets the fixtures' rules (`guardContext`); the profile is read as "exact" only when the whole profile is in; the late
  answer's delivery is awaited; tests reset their listing; the link preview is compared on both servers after a change
  it shows; the erasure check reads the database; shared helpers; the guard follows `publicTags` and the profile read;
  ADR-0007's changed lines are marked, D-078 recorded; the cache log lines that name the stale layer are kept
  (`cache-log-excerpt.txt`). Runs: on the old loader, the new spec's 4 tests and both personal-detail tests (one extended) failed, 6 of 6; the publishing project
  on the fix, three runs in a row from fresh builds, 18 passed each (12:25–12:29 UTC).
- **Re-review (Claude, 2026-11-19), both axes:** no critical, high or medium finding left. Fixed from it: an
  editor-then-owner test (the owner spec runs owner then editor), the capability reset between tests, messages on the
  byte-for-byte preview check, ADR wording (places are cached for a day). The new test failed on the old loader; the
  publishing project then passed 19 of 19. Open by design: the late-answer test records whether the router delivered
  or dropped the held answer (either is correct); the cause criterion waits for the owner.
- **Final regression (Claude, 2026-11-19), main `ecf07edc`, Node 24.14.1, one worker, each run from a fresh build:**
  seven full runs, 13:25–16:56 UTC. Runs 1, 2, 5, 6 and 7 exit 0, 1,684 passed and 0 failed each, the publishing project 19 of 19
  each; runs 5, 6 and 7 in a row. Runs 3 and 4 failed elsewhere (2 and 1 tests: the
  Explore no-JavaScript list, the share kit's sign-in, the add-shop duplicate hint) after the database stalled: its log shows a 21-row indexed
  lookup and the duplicate check cancelled at the 2 s statement timeout, and the app logged connections not opened within 2 s; what stalled
  it is not established (load does not predict it). The publishing project waits for every other project,
  so it did not run in those two; run alone on the same tree right after run 3, it passed 19 of 19 (and the failed
  tests 10 of 10). These tests passed in every full run that reached them. `pnpm test:integration` on main `ecf07edc`
  (17:04 UTC): exit 0, 46 files, 429 tests (STATUS 2026-11-19).
- **Closed (Claude, 2026-11-20), after the owner's O-1 and O-2 of 2026-11-19** (D-078 accepted; the cause accepted with
  the qualification above). The caching layers, checked so that none brings back an earlier profile:
  - **CDN and browser HTTP cache:** a profile answers `Cache-Control: private, no-cache, no-store, max-age=0,
    must-revalidate` (production build, 2026-11-20), so no shared or browser cache keeps it. Seen on the local build only: the hosted platform's own cache is to be checked on staging (STAGING-DECISIONS S-13, ticket 102's freshness checks against two function instances).
  - **Next.js on the server:** no `"use cache"` for profiles (`tests/unit/runtime-cache.test.ts` fails if one comes
    back); the profile renders per request; the prerendered shell `.next/server/app/shops/[slug].html` holds no shop
    data (no shop name in it).
  - **Link previews:** `public, max-age=0, must-revalidate`; the in-process copies are keyed by the drawn content, so a
    changed or withdrawn profile gives another key (N-3).
  - **The browser's router:** a navigation to a profile fetches it (Next.js 16: "Pages are not cached by default");
    tested by link, reload and direct load on both servers. **Residual, recorded:** Back or Forward within one tab
    shows the profile as that tab last showed it, until a reload or a new navigation (Next.js: pages "are reused during
    browser back/forward navigation"); the freshness test records it ("Forward after a change in another tab": the
    earlier state). Never older than what that tab already displayed, never another tab or visitor.
  - Regression coverage kept, in the publishing project of every full run: quick consecutive and overlapping changes,
    a late older answer, suppression and erasure through a change (`profile-freshness-publishing.spec.ts`,
    `personal-detail-publishing.spec.ts`), renames and merges (`listing-history-publishing.spec.ts`: the old
    addresses answer 308 and 410 at once), owner then editor and editor then owner, direct loads, client navigation,
    cold and warmed caches, on two servers with different clocks.
