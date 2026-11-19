# 101: The phone results sheet moves after load (CLS 0.735 on Explore)

**Priority:** P1 (treated as launch-blocking, owner 2026-11-19) · **Milestone:** E · Launch readiness · **Size:** S
**Status:** ready-for-agent (fixed on lane `t101-phone-shell-cls`; closes when it lands and the final full E2E passes)
**Blocked by:** none
**Why P1:** a measured miss of ticket 65's targets on phones (CLS ≤ 0.1, LCP ≤ 2.5 s); the page works, but its content jumps once after load.
**Sources:** ticket 65 (Lighthouse, `docs/review/evidence/65-lighthouse/LIGHTHOUSE-2026-11-18.md`) · COMPONENT-STATES §3a (the phone shells) · ticket 28 (results sheet)

**What to build:** On phones, Explore and the landing render the map shell and its results sheet at their final size from the server, so nothing moves when the script measures them.

**Demo:** Lighthouse mobile on `/explore?place=ghent` and `/`: CLS ≤ 0.1, and Explore's LCP ≤ 2.5 s, on the same conditions as ticket 65's record.

## Boundaries
- **In:** CSS defaults for `--shell-h` and `--sheet-h` that match the script's first measurement (for example from `dvh` and the header's height), or another way to render the final layout on the server; the same at the landing's phone shell.
- **Out:** changing the approved sheet design or its snaps.

## Acceptance criteria
- [x] CLS ≤ 0.1 on `/explore?place=ghent` and `/` (Lighthouse mobile, three runs, median), recorded with conditions:
  0.735 → 0.000 and 0.198 → 0.000 (`docs/review/evidence/101-cls/README.md`).
- [x] Explore's LCP measured again: 0.92 s (three runs), its element now a line that stays (before: the filter form's
  help text, hidden once the page ran).
- [ ] The phone-shell, landing and landscape e2e specs pass unchanged (plus a new layout-shift test in phone-shell).

## Verification
- The Lighthouse runs above; standard gates (spec.md §6): `pnpm check`, the e2e at every width, two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
- **Fix (Claude, 2026-11-19):** the server draws the phone Filters button and CSS's `scripting` media feature chooses it
  or the inline form; the sheet's top edge starts at the map band; the plate's phone layout applies from the first
  paint; the first measured height is not animated. Before and after, Lighthouse and per-size shift tables:
  `docs/review/evidence/101-cls/README.md`. Landscape phones still shift (both before and after): ticket 103.

