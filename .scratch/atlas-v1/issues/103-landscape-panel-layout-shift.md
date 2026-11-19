# 103: The landscape side panel moves when the page starts running (CLS 0.33–0.79 on landscape phones)

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent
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
- [ ] Every layout shift while Explore and the landing load sums under 0.1 at 844×390 and 740×360, light and dark
  (`docs/review/evidence/101-cls/layout-shifts.mjs`), recorded before and after.
- [ ] `landscape.spec.ts`, `phone-shell.spec.ts` and `landing.spec.ts` pass; a landscape layout-shift test like
  phone-shell's joins them.

## Verification
- The measurements above; standard gates (spec.md §6), the e2e at every width, two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
