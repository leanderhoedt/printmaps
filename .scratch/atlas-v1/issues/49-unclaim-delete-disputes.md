# 49: Unclaim, delete requests and ownership disputes

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 39 (Claim decisions)
**Sources:** FR-028, FR-025 (conflict management), FR-051 (pseudonymised audit) · docs/05

**What to build:** Owners can step back from a listing or ask for deletion, and editors resolve ownership disputes while keeping the legally required audit trail.

**Demo:** As an owner, unclaim a shop; as an editor, resolve a dispute.

## Boundaries
- **In:** Owner unclaim (membership ends, label removed); delete and correction requests routed to the queue; editor dispute resolution (revoke or transfer a membership with a reason); audit kept under the retention rules.
- **Out:** Account deletion by the retention job (61).

## Acceptance criteria
- [ ] Unclaiming removes "Owner claimed" from the profile.
- [ ] Disputes resolve with a reason and an audit event.
- [ ] Notices contain no internal notes.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
