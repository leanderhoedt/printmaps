# 101: The phone results sheet moves after load (CLS 0.735 on Explore)

**Priority:** P1 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** done
**Blocked by:** none
**Why P1:** a measured miss of ticket 65's targets on phones (CLS ≤ 0.1, LCP ≤ 2.5 s); the page works, but its content jumps once after load. Treated as launch-blocking by the owner (2026-11-19); fixed on main `ecf07edc` (the owner reviews D-079, O-3).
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
- [x] The phone-shell, landing and landscape e2e specs pass unchanged (plus a new layout-shift test in phone-shell): the
  final full E2E on the landed tree, every run (Comments).

## Verification
- The Lighthouse runs above; standard gates (spec.md §6): `pnpm check`, the e2e at every width, two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Fix (Claude, 2026-11-19):** the server draws the phone Filters button and CSS's `scripting` media feature chooses it
  or the inline form; the sheet's top edge starts at the map band; the plate's phone layout applies from the first
  paint; the first measured height is not animated. Before and after, Lighthouse and per-size shift tables:
  `docs/review/evidence/101-cls/README.md`. Landscape phones still shift (both before and after): ticket 103.
- **E2E (Claude, 2026-11-19)** on the lane's first commit, every project: audit, explore, filters, landing, landscape,
  phone-shell and unified-search, 523 passed, 9 failed, 456 skipped by the projects' guards. The failures: the J6 axe of
  the claim evidence page at seven projects (an existing race with the page's streamed redirect; fixed in Proxy, lane
  `claim-evidence-signin-redirect`, then claims and audit 238 passed, 0 failed), and two that passed when run alone
  (an explore no-JavaScript test and the landing screenshots, both under nine parallel workers). The final full run
  covers the lane again.
- **Review (Claude, 2026-11-19), both axes:** fixed: a browser without the `scripting` media feature switches the
  filters once the page runs (the old fallback kept); the first measured height is unanimated only until it is drawn;
  a `view=list` link opens near-full from the server; a unit test keeps the CSS map band equal to `bandShare`; the
  evidence adds the scripts and the map's loading order, and states the trade-offs; docs/02 rule 9 amended. Ticket 103
  (landscape) made P0.
- **Final full E2E (Claude, 2026-11-19), main `ecf07edc`, Node 24.14.1, one worker, each run from a fresh build:** the
  phone-shell (with its layout-shift test), landing and landscape specs passed at every project that runs them, in all seven runs. Runs
  1, 2, 5, 6 and 7 passed whole; runs 3 and 4 had failures elsewhere, after database stalls (STATUS
  2026-11-19).
- **Closed (Claude, 2026-11-20), after the owner's O-3 of 2026-11-19:** D-079 approved (docs/02 rule 9's note now says
  so), on conditions. The phone shells' look, with their search row, is for a person to judge: `landing.spec.ts` takes screenshots light and dark and the evidence run keeps them; no test compares them. Held by tests at 360 and 390, light and dark, in every full run: the button's name,
  its sheet's keyboard use (Escape) and axe (`filters.spec.ts` "phones"); no jump when the page runs
  (`phone-shell.spec.ts` "load without moving", sum under 0.05). Landscape phones: ticket 103.
