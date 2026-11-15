# 97: At 844×340 a first wheel over the side panel can scroll the page (dark theme)

**Priority:** P1 · **Milestone:** B · Discovery · **Size:** S
**Status:** needs-triage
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
- [ ] The cause found and fixed in the app; the test's assertions unchanged.
- [ ] `--repeat-each=30` of the 844×340 test passes on light and dark.

## Verification
- The acceptance criteria's tests; standard gates (spec.md §6): `pnpm check`, the e2e at every width, two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
