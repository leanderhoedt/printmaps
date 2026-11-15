# 65: Accessibility, privacy and performance audit

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 15 (Pagination, sort, API limits), 18 (Map completeness), 19 (Unified specialty search), 21 (Profile mini-map), 22 (Production basemap), 27 (Use my location), 31 (Renames, merges, archive), 34 (Landscape side panel), 35 (Landing map-first on phones), 36 (Add-a-shop entry points), 42 (Link previews: city and capability), 46 (Press kit), 49 (Unclaim, delete, disputes), 51 (Owner capability edits), 53 (Claim evidence documents), 56 (PREPTA owner panel), 58 (Reporting and stale queue), 60 (Contact, privacy, terms), 62 ("Serves the trade" filter), 63 (Licensed media in share assets)
**Sources:** FR-004, FR-045, FR-033 (J7) · docs/05 accessibility contract (WCAG 2.2 AA, manual assistive technology) · docs/03 performance budgets · TEST-SEAMS J5–J9 · ADR-0006 (remove `/design-system`)

**What to build:** A final pass confirms WCAG 2.2 AA, no cookies, fast phone loads and no stack-check pages, verifying the gates every ticket ran along the way.

**Demo:** Run the audit suite and read the recorded Lighthouse and axe results.

## Boundaries
- **In:** Axe with no serious or critical violation on every public route (J6); the full keyboard journey (J5); reduced motion (J9); no cookies or third parties (J7); maker credit (J8); manual VoiceOver/TalkBack notes (labelled as simulated where no device is available); Lighthouse mobile measurements on fixtures (targets: performance 90+, accessibility 95+, LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms) recorded exactly as measured; `/design-system` and the stack-check page removed from production builds.
- **Out:** Real devices (67).

## Acceptance criteria
- [ ] J5–J9 pass on all public routes; results are recorded.
- [ ] Lighthouse numbers are recorded with their conditions; misses are documented with follow-up tickets, never rounded up.
- [x] `/design-system` is unreachable in production builds. Done as a gate, not a removal: any build whose site URL is not local answers 404 (`designSystemServed`, `tests/unit/demo-mode.test.ts`); a local production build (the e2e suite) still serves it, because ADR-0006 still asks for new shadcn components on it. Removing or replacing it (ADR-0006: "removed or replaced by the SL3 brand foundation before public release") stays open.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- Suite run plus a recorded report.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Progress (Claude, 2026-11-15):** `/design-system` answers 404 in any build whose site URL is not local (lane `t65-design-system-gate`; `tests/unit/demo-mode.test.ts` "serves the component catalogue to a local build only"; the e2e suite still checks it on its local build). Axe ran in every spec that calls it in the final full E2E on main `867e70fb` (1421 passed, 2 failed after database timeouts under host load, 1159 skipped, 14 did not run; LANE-LOG). **Not done:** recorded J5–J9 results, Lighthouse mobile measurements (no Lighthouse run in this environment), VoiceOver and TalkBack notes; ticket 22 (the production basemap) still blocks the map's part. Status unchanged.
