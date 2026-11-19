# 101: The phone results sheet moves after load (CLS 0.735 on Explore)

**Priority:** P1 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** ready-for-agent
**Blocked by:** none
**Why P1:** a measured miss of ticket 65's targets on phones (CLS ≤ 0.1, LCP ≤ 2.5 s); the page works, but its content jumps once after load.
**Sources:** ticket 65 (Lighthouse, `docs/review/evidence/65-lighthouse/LIGHTHOUSE-2026-11-18.md`) · COMPONENT-STATES §3a (the phone shells) · ticket 28 (results sheet)

**What to build:** On phones, Explore and the landing render the map shell and its results sheet at their final size from the server, so nothing moves when the script measures them.

**Demo:** Lighthouse mobile on `/explore?place=ghent` and `/`: CLS ≤ 0.1, and Explore's LCP ≤ 2.5 s, on the same conditions as ticket 65's record.

## Boundaries
- **In:** CSS defaults for `--shell-h` and `--sheet-h` that match the script's first measurement (for example from `dvh` and the header's height), or another way to render the final layout on the server; the same at the landing's phone shell.
- **Out:** changing the approved sheet design or its snaps.

## Acceptance criteria
- [ ] CLS ≤ 0.1 on `/explore?place=ghent` and `/` (Lighthouse mobile, three runs, median), recorded with conditions.
- [ ] Explore's LCP measured again; ≤ 2.5 s or the cause recorded with its own ticket.
- [ ] The phone-shell, landing and landscape e2e specs pass unchanged.

## Verification
- The Lighthouse runs above; standard gates (spec.md §6): `pnpm check`, the e2e at every width, two-axis `/code-review`.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
