# 103: The landscape side panel moves when the page starts running (CLS 0.33–0.79 on landscape phones)

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** done
**Blocked by:** none
**Why P0:** launch-blocking, as ticket 101 (owner 2026-11-19, "a launch-blocking performance problem"); found while fixing ticket 101: on landscape phones (D-031) Explore and the landing shift once when the page
runs, far above the 0.1 target; 101's change made Explore at 844×390 worse (0.27 → 0.40). Portrait phones, which
Lighthouse measures, are fixed (101).
**Sources:** `docs/review/evidence/101-cls/README.md` "Not fixed here" · D-031 (and refinement 10) · ticket 34 ·
COMPONENT-STATES §3a

**What to build:** Lay out the landscape side panel from the first paint as it will be once the page runs, so nothing
moves; keep D-031's views (both, full map, full list) and its rule that a cramped panel opens the full map.

**Demo:** Explore and the landing at 844×390 and 740×360, light and dark: every layout shift while they load sums
under 0.1, and the panel, its views and the cramped rule behave as before.

## Boundaries
- **In:** the landscape panel's first-paint layout (CSS with the `scripted:` variant, a server hint for the view, or
  both); the landscape layout-shift test.
- **Out:** changing D-031's design, its views or the cramped rule; portrait phones (ticket 101).

## What is known (Claude, 2026-11-19)

| Size | Explore before 101 | after 101 | Landing before 101 | after 101 |
|---|---|---|---|---|
| 844×390 | 0.273 | 0.395 | 0.452 | 0.333 |
| 740×360 | 0.786 | 0.786 | 0.481 | 0.347 |

- The panel's CSS is keyed on `data-land` and `data-view`, which `results-shell.tsx` sets only after hydration, and
  on `--panel-top`/`--band-top`, which it measures. The `scripted:` variant and the server-drawn Filters button of
  ticket 101 are the pattern; the cramped rule (the page measures the panel and may choose the full map) is the part
  CSS cannot know before, so it needs a CSS approximation by height, or the server's view hint, or an accepted single
  shift on the smallest screens.
- `atlas-map.tsx` reads `[data-land]`, and `landscape.spec.ts` asserts the attributes: changing when they are set
  touches both.

## Acceptance criteria
The owner's of 2026-11-19 (section 4, "highest priority"), then this ticket's own.
- [x] CLS ≤ 0.1, preferably near zero, in representative landscape tests at 844×340, 844×390, 667×375 and the other
  short landscape sizes of the test matrix, light and dark: 0 in all 240 measured cases (Comments). One rarer case
  stays above: a List view kept only in the tab's session, on a full load of a link without it, 0.30: for the owner's decision, R-103 (`docs/review/OWNER-DECISIONS-2026-11-19.md`), not accepted on the owner's behalf.
- [x] The shift's sources found with browser instrumentation on production builds (one shift per page: the plain layout
  replaced by the panel when the page ran; Comments).
- [x] Stable first-paint CSS and reserved geometry rather than correction after the page runs.
- [x] The panel's behaviour, map-first intent, accessible controls, map and list in step, touch scrolling, no horizontal
  overflow, no clipped controls kept: `landscape.spec.ts` on its three projects and the shell specs on every project.
- [x] Lighthouse CLS, LCP and performance before and after; screenshots and layout-shift evidence.
- [x] Repeated production-build measurements and a two-axis review (then this ticket closes): the probes and Lighthouse on the lane's builds and again on the final tree (main `3b16232f`), the e2e on every project in the final regression; review and re-reviews (Comments).
- [x] Every layout shift while Explore and the landing load sums under 0.1 at 844×390 and 740×360, light and dark,
  recorded before and after.
- [x] `landscape.spec.ts`, `phone-shell.spec.ts` and `landing.spec.ts` pass; a landscape layout-shift test like
  phone-shell's joins them.
- Not claimed: real phones (ticket 67).

## Verification
- The measurements above; standard gates (spec.md §6), the e2e at every width, two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Fix (Claude, 2026-11-19 and 20), lane `t103-landscape-first-paint`, D-080:** the side panel's CSS applies from the
  first paint whenever scripts run (the page has no `noscript > style`) and the shell has a map (`data-has-map`, from
  the server). After the spec review, the map lies under the whole shell and the panel over its left side
  (`--map-cover-left` keeps markers, popovers, the credit and the failure note beside it), so a view change shows or
  hides the panel and never moves the map; the shell's height and the panel's top are known to CSS before the page
  measures them. Evidence: `docs/review/evidence/103-landscape-cls/README.md`.
- **Measured:** every layout shift at ten landscape sizes (568–932 px), three pages (the landing, Explore, the "Use my
  location" view), light and dark, demo and production chrome, with and without a 21px bottom safe area: 240 cases,
  all 0 (before: 0.28–0.80; the near-me view 0.64–1.09). Lighthouse mobile in landscape, before and after alternating on one host: performance
  63–84 → 99–100, CLS 0.320–0.795 → 0.000, Explore's LCP at 667×375 4.06 → 0.92 s, TBT unchanged. Left and recorded: a
  notice above the panel 0.017–0.023, a list link on a cramped screen 0.057, a session-only List view on a full load
  0.30; Safari 15.4–16's filter controls; browsers without `:has()` keep the plain layout.
- **Reviews:** two-axis review (standards: no hard violation; spec: two high, fixed by the change of approach) and re-reviews (a high, popovers under the panel; mediums: the failure note, the loading credit, the cover never reaching the map as calc() text, markers hidden on the desktop landing; all fixed with tests). Recorded rather than
  fixed: the camera is not re-framed after Map → both; a 180° rotation's side inset; the cooperative-gesture message
  is centred on the whole map.
- **Runs on the final tree** (main `3b16232f` with lane `t104-caveat-once-per-visit`, 2026-11-20): the 240 cases again, all 0; Lighthouse in landscape, 18 runs, performance 100 and CLS 0.000 in each (evidence README "On the final tree"). Full e2e on main `3b16232f` (STATUS 2026-11-20): run 2 1720 passed, 0 failed, with the landscape, phone-shell and landing specs; run 1's three timeouts came during the Mac's idle sleep, one of them this ticket's 568×270 loading test (recorded, not erased).

## Comment (Claude, 2026-11-22): R-103 resolved

- **The owner's ruling:** "Explicit URL view selection wins. A fresh Explore link without a view parameter uses the
  approved mobile map-first default. User-selected view state remains consistent during active navigation." (D-081)
- **Change** (lane `r103-view-per-visit`, main `60e52437`): the view is kept in the page's memory for the visit
  (`lib/map/shell.ts`), not `sessionStorage`, so a page load starts from its link as the server draws it; the search
  carries a List view in its link. Red tests first: `landscape.spec.ts` and `phone-shell.spec.ts` (a search, a
  suggestion, Back and Forward, a profile then Back, a fresh link, links that name the view).
- **Measured** (`docs/review/evidence/103-landscape-cls/r103/`, 12 sizes, light and dark): a fresh link after List,
  before 0.27–0.43 on split landscape sizes and 0.17–0.21 in portrait (wider than the 0.30 recorded), after 0
  everywhere. Lighthouse after (30 runs): the landing and Explore at 844×390, 667×375 and 844×340, CLS 0.000 in all
  21 and performance 100 in 20 (one cold first run 78: blocking time 933 ms); list links 100, CLS 0.000 at 844×390
  and 390×844, 0.057 at 667×325. Left: a link naming the list on a cramped screen, 0.012–0.057.
