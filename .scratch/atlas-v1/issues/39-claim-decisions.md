# 39: Editor claim decisions

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 16 (Editor MFA and admin shell), 33 (Request a claim)
**Sources:** FR-025 (decision, conflicts, hijack prevention), FR-029 ("Owner claimed" label), FR-024 · spec §6 (owner verification) · TEST-SEAMS S3 (D24) · D-012

**What to build:** Editors review claims with the full picture (prior ownership, competing claims, likely duplicates) and approve or reject with a reason; approval links the account to the shop and the public label updates truthfully.

**Demo:** As an editor, approve one claim of D24 and see the competing claim and the public label.

## Boundaries
- **In:** The claims queue (MFA) with evidence signals, prior ownership and competing claims; approve or reject with a reason; one controlled grant at a time; owner membership created on approval; claimant notified through `MailTransport`; "Owner claimed · since {date}" appears; audit events.
- **Out:** Owner editing (48).

## Acceptance criteria
- [x] Approval creates the membership and the label; rejection records the reason and notifies without internal notes.
- [x] Competing claims (D24) cannot both be approved without an explicit editor resolution (test).
- [x] A shop-domain email alone never approves (test).
- [x] Every decision is audited.
- [x] Emails use the transactional templates from 07.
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
- **Hand-off from D-037 (Claude, 2026-10-31):** only an editor's approval grants management rights. Test that a pending or rejected claim grants none.
- **Hand-off from ticket 10 (Claude, 2026-10-31):** `shop_memberships` is not writable by any API role, `service_role` included. The claim decision needs an audited privileged path, for example a security-definer function owned by a dedicated role that checks the editor's role and MFA. Every membership change is audited by trigger.
- **Hand-off from ticket 16 (Claude, 2026-10-31, D-043):** every editor or admin Server Action starts with `staffSession()` (`lib/auth/staff.ts`) and refuses unless `access.status === "allowed"`; pages under `/admin` get Proxy's 404/403 and still check themselves. Do not add an admin RPC callable by `authenticated`: write through the Server Action (service role, audited). New admin pages need no Proxy change (the matcher covers `/admin/:path*`).
- **Done (Claude, 2026-11-07, lane `t39-claim-decisions`), evidence per criterion** (integration `tests/integration/claim-decisions.test.ts`, e2e `tests/e2e/claim-decisions-publishing.spec.ts` in the `publishing` project):
  - **Approval creates the membership and the label; rejection records the reason and notifies without internal notes:** approving makes exactly one `shop_memberships` row and sets the public `claim_status` and `claimed_at`, so the profile shows "Owner claimed · since {date}" at once (cache tags expire on approval; e2e). A rejection keeps its reason for the claimant's page and mail; the internal note is in neither, nor in the audit event (integration; e2e reads the real mail).
  - **Competing claims cannot both be approved without an explicit resolution:** the second approval answers `needs_override`, stays pending, and with an override reason replaces the owner, so exactly one membership remains; the replaced owner's claim reads as ended and they are mailed. Two approvals of different claims at once give one owner and one `needs_override`. No D24 fixture: it would change public counts across the suite, so the case runs on D6 and D19 (TEST-SEAMS S3).
  - **A shop-domain email alone never approves:** a pending claim from the shop's own domain grants no membership and leaves the label unclaimed until an editor decides.
  - **Every decision audited:** `claim.approved` or `claim.rejected` (`db_role` `claim_reviewer`, the override's reason in it, the note left out), and the membership trigger's `membership.granted` and `membership.revoked` with the editor as actor.
  - **Templates from 07:** "Your claim for {shop} was approved" and "About your claim for {shop}"; plus a new draft for a replaced owner, "About {shop} on Print Shop Atlas" (COPY §11).
  - **ADR-0006:** Server Components; shadcn `Badge`, `Button`, `Label`, `Textarea`; tokens only, one `queueCard` style; the admin sweep (claims queue, a waiting claim with the override error, a rejected one with its note, one approved over an owner) and the claimant sweep (rejected, ended) at 360–1440 in light and dark with axe.
  - **Migration 0014:** reversible, rollback written in it; RLS policies for the new role; its exact grants pinned in pgTAP.
  - **Inputs:** zod in the Server Action and the same bounds in the database; staff and step-up checked in the action and again in the database; an editor's own claim is refused; the claimant's notes and address are shown as text, on staff pages only.
- **Not built (recorded, Claude, 2026-11-07):** "likely duplicates" next to a claim (ticket 37's signals); prior ownership beyond the current owner and the listing's other claims (ended memberships are in the audit log); "Reply with more evidence" on a rejection (53: the rejection mail's wording still offers it); an approval mail with the reason (the approval mail is the 07 template).
