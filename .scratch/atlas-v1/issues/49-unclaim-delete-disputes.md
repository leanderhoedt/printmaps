# 49: Unclaim, delete requests and ownership disputes

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** done
**Blocked by:** 39 (Claim decisions)
**Sources:** FR-028, FR-025 (conflict management), FR-051 (pseudonymised audit) · docs/05

**What to build:** Owners can step back from a listing or ask for deletion, and editors resolve ownership disputes while keeping the legally required audit trail.

**Demo:** As an owner, unclaim a shop; as an editor, resolve a dispute.

## Boundaries
- **In:** Owner unclaim (membership ends, label removed); delete and correction requests routed to the queue; editor dispute resolution (revoke or transfer a membership with a reason); audit kept under the retention rules.
- **Out:** Account deletion by the retention job (61).

## Acceptance criteria
- [x] Unclaiming removes "Owner claimed" from the profile.
- [x] Disputes resolve with a reason and an audit event.
- [x] Notices contain no internal notes.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Done (Claude, 2026-11-09, lane `t49-unclaim-disputes`), evidence per criterion:**
  - **Unclaiming removes "Owner claimed":** an owner's "Step back" (confirmed) ends their membership and marks their claim ended; with no owner left the listing is unclaimed and its profile's cache expires (`tests/integration/unclaim.test.ts`: with two owners the label stays, with the last one it goes; `tests/e2e/unclaim-publishing.spec.ts`).
  - **Disputes resolve with a reason and an audit event:** on a listing's admin page, "Owners" lists them; an editor ends one with a reason, or gives it to another account by its address (`claim.ownership_ended`, `claim.ownership_transferred` with the reason; the membership trigger names the editor). The former owner is emailed the reason (COPY §11 draft "Ownership ended by an editor"), a new owner is told ("Ownership granted"); integration and e2e.
  - **Notices contain no internal notes:** the decision takes a reason only, which the form says is emailed; there is no note.
  - **Delete and correction requests routed to the queue:** an owner's "Ask for this listing to be removed" files a problem report marked as theirs ("Owner’s request" in the queue); corrections go through ticket 48's proposals and ticket 38's form.
  - **Audit under the retention rules:** every step is audited with the account id as actor; pseudonymising on account deletion is ticket 61.
  - **ADR-0006:** the shared `ConfirmSubmit` (shadcn AlertDialog, now in `components/forms`), shadcn `Input`, `Textarea`, `Button`; tokens only; no new client code; axe on every project (the owner page in `dashboard.spec.ts`, the listing page in the admin sweep).
  - **Migration:** 0019 is reversible, with its rollback written in it; `db/tests/public_access.test.sql` pins the new functions and `claim_reviewer`'s reports columns; the app role cannot delete a membership or run the shared step.
- **Also fixed in review:** one listing lock for every release (no deadlock with an editor's decision, no label left with no owner); a former owner's waiting proposals are closed when the ownership ends; a step back that releases nothing is refused; the claimant's page says "Your management of the listing ended on {date}."
- **Recorded:** a removal request from a former owner can only be rejected in the queue (ticket 48's "stale"); ticket 47 adds the removal and privacy request type with its own queue and deadlines.

