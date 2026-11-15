# 97: At 844×340 a first wheel over the side panel can scroll the page (dark theme)

**Priority:** P1 · **Milestone:** B · Discovery · **Size:** S
**Status:** done (2026-11-15; the cause is in the test's setup, not the app: see Comments)
**Blocked by:** none
**Why P1:** intermittent, on landscape phones only, and the page stays usable (the panel scrolls on the next wheel); it keeps the full E2E run from being clean.
**Sources:** D-031 (landscape side panel) · ticket 34 · `tests/e2e/landscape.spec.ts` ("844×340: … nothing overlapping")

**What to build:** Find why, intermittently, a wheel over the landscape side panel scrolls the window instead of the panel, and fix it in the product (not by retrying in the test).

**Demo:** `--repeat-each=30` of the 844×340 landscape test in light and dark: every run passes.

## Boundaries
- **In:** the cause in the landscape shell (results-shell, globals.css) or the map's load path; the fix; the evidence.
- **Out:** changing the test's assertions.

**Evidence (Claude, 2026-11-15, Node 24.14.1, Chromium):**
- The full E2E run on the workspace: 1 failure of 8 runs of the test (1440x900-dark); `elementFromPoint` at the wheel's point is a card link inside `[data-shell-list]` (`inList=true`), the panel was a scroll box (polled), and the window moved 377 px, its whole scroll range.
- With a two-frame wait before the wheel (lane `e2e-landscape-wheel`, not landed): `--repeat-each=15` on 1440x900-light and -dark: light 15 of 15 passed, dark 13 of 15 (2 failed, the same way). So it is not only a paint delay, and it shows in the dark theme only.
- Hypotheses not yet tested: the panel's scroll container is replaced (re-mounted) while the wheel arrives, after the map's style (dark) loads and frames the markers; or a layout change in the dark style's load path. `overscroll-behavior: contain` is set (globals.css) but acts only once the panel is the latched scroller.

## Acceptance criteria
- [x] The cause found and fixed; the test's assertions unchanged. **Deviation:** the cause is not in the app (Google Chrome under Playwright's mid-test viewport override), so the fix is in the test's setup; a real Chrome window resize never showed it (Comments).
- [x] `--repeat-each=30` of the 844×340 test passes on light and dark: 60 of 60, twice (Comments).

## Verification
- The acceptance criteria's tests; standard gates (spec.md §6): `pnpm check`, the e2e at every width, two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met (gates in `docs/review/LANE-LOG.md`, lane `t97-landscape-investigation`).

## Comments
- **Investigation (Claude, 2026-11-15, owner's instruction to test Chrome, WebKit and Firefox):** a probe (`docs/review/evidence/97-landscape-wheel/probe.mjs`) repeats the test's interaction against a production build at 844×340: load Explore, wait for the map and a scrollable panel, mark the panel element, wheel 400 px over its middle, then read `window.scrollY`, the panel's `scrollTop` and whether the panel element was replaced. **200 runs, 0 failures** (`results-2026-11-15.jsonl`): Chromium, Firefox and WebKit, light and dark, 20 each; two Chromium-dark probes at once (load); Chromium light and dark with the e2e fixtures' routing (every request through Playwright, no HTTP cache). In every run the page stayed put, the panel scrolled, and the panel element was never replaced.
  - Those 200 runs used Playwright 1.64.1's bundled browsers (Chromium 156.0.8078.4) at a page made at 844×340. The failing projects (`1440x900-light`/`-dark`) use **Google Chrome** (`channel: "chrome"`) and a page made at 1440×900 that the test resized (`open()` → `setViewportSize`), after measuring the layout. The first write-up's classification ("not a user-facing defect … only under load", "the next wheel undoes") rested on the wrong browser and path and is withdrawn; the second claim was never measured.
- **Cause (Claude, 2026-11-15, Node 24.14.1, Google Chrome 157.0.8103.52, Playwright 1.64.1, production build on :3100, local Docker stack):** the probe gained the failing path's conditions (`CHANNEL=chrome`, `RESIZE=1`, `MEASURE=1`, `ROUTE=1`; `results-2026-11-15-chrome.jsonl`, conditions and browser version in each line), N=25 each:
  - Google Chrome, context 1440×900 resized with `setViewportSize`: **dark 5 of 25 failed, light 5 of 25 failed**; rerun later on another build: dark 1 of 25. Each failure: `scrollY` 377 (the page's whole range), the panel's `scrollTop` 0, the panel the same element (never replaced), `overflow-y: auto`, `overscroll-behavior: contain`, one scroll event. So not dark-only, and not a paint delay.
  - Google Chrome made at 844×340 (no resize), same measurements and routing: **0 of 25**.
  - Bundled Chromium with the resize: **0 of 25**.
  - A real Chrome window resize (`probe-window.mjs`: CDP `Browser.setWindowBounds`, no viewport emulation; `results-2026-11-15-window.jsonl`): before load, light and dark **0 of 25 each**; after load (a user resizing an open page), light and dark **0 of 25 each**; before load with the measurements and routing, light and dark **0 of 25 each**. 150 runs, 0 failures.
  - So the wheel goes to the page only when Google Chrome's page was given a new size by Playwright's DevTools metrics override after it was made at another size. The app's layout, theme and map load path do not cause it.
- **Fix (test setup only, assertions unchanged):** the 844×340 and other split-view tests now make their page at their size (`test.describe` + `test.use({ viewport })`), and `open()` calls `setViewportSize` only when the size differs. The two-frame wait (formerly lane `e2e-landscape-wheel`, commit moved into this lane) did not help and is removed again. Results after the fix: `--repeat-each=30 --workers=2` on `1440x900-light` and `-dark`: **60 passed, 0 failed**, with the wait and again without it; the whole landscape spec: 33 passed, 117 skipped (other projects' widths), 0 failed.
- **Classification:** not a user-facing defect. People can scroll the panel in Google Chrome, Chromium, Firefox and WebKit at 844×340, light and dark, including after a real window resize. Not a release blocker.
- **Residual, not verified:** real phones in landscape (touch, not wheel), added to ticket 67's device checks; desktop Chrome with a physical trackpad or mouse at a small window (the CDP window resize used a synthetic wheel). Whether Playwright or Chrome should change the override's behaviour is out of scope.
