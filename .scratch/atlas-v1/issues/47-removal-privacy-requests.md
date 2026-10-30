# 47: Removal and privacy requests

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 38 (Corrections and reports)
**Sources:** FR-052 (1–5), FR-019 (temporary suppression behaves as suppressed), FR-049 · spec §8 scenario 15 · docs/05 data subject and business rights · D-010

**What to build:** Anyone asks for a listing to be removed or their data to be handled in at most two interactions; editors hide the listing instantly while deciding, and requesters get clear notices without internal notes.

**Demo:** From a profile, file a removal request without an account; apply temporary suppression as an editor; read the decision notice.

## Boundaries
- **In:** The `removal_privacy` type on `/report/[shopId]`, at most two interactions from every published profile and linked from the footer and /contact; a priority queue with a visible due date (one month; internal target 7 days); one-action temporary suppression through the publishing service; acknowledgement and decision notices through `MailTransport` without internal notes; a reason and an audit event for every decision; no account needed.
- **Out:** Data export (59), retention (61).

## Acceptance criteria
- [ ] Scenario 15 end to end: a request without an account → temporary suppression → the profile answers exactly like a never-existing slug → a decision notice without internal notes.
- [ ] The two-interaction rule is tested from a profile.
- [ ] The due date is visible and the queue sorts by it.
- [ ] Emails use the transactional templates from 07.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 and S6 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
