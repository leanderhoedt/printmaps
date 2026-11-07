# 33: Request a claim

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 09 (Shop profile), 10 (Roles and RLS)
**Sources:** FR-025 (request), FR-014 (claim action), FR-024 · COPY §8 (entry, evidence, consent, competing claim) · D-025 claim-flow design · D-012 · BRAND-VALIDATION §6 (neutrality line)

**What to build:** A shop owner claims an unclaimed profile, explains their link to the business and follows the review status.

**Demo:** Open an unclaimed profile, choose Claim it, sign in and submit evidence; open the claim status page.

## Boundaries
- **In:** "Own this shop? Claim it." on unclaimed profiles; sign-in (07); the entry explainer; the evidence step (role at the business; an email at the shop's website domain as a signal only; a phone callback to the shop's public number on record, never a number the claimant supplies); consent (claim updates required; news optional and unchecked); the stepper Requested → Evidence → Editor review → Decision; `/dashboard/claims/[id]`; the competing-claim notice (D24).
- **Out:** Document upload (53), the decision (39).

## Acceptance criteria
- [x] A claim stays pending and nothing public changes (scenario 6, part).
- [x] A shop-domain email never approves a claim on its own (test).
- [x] A competing claim shows the COPY notice to both parties without any public change.
- [x] Copy and consent behaviour match COPY §8.
- [x] The claim entry step shows "You never need PREPTA to claim, edit or be listed." (BRAND-VALIDATION §6, FR-031).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 integration tests; e2e claim flow; axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from D-037 (Claude, 2026-10-31):** the owner's release-blocking test list includes claim initiation. A signed-in user starts a claim that stays `pending` and grants no membership and no write access to the listing.
- **Done (Claude, 2026-11-07, lane `t33-request-a-claim`), evidence per criterion** (integration `tests/integration/claims.test.ts`, e2e `tests/e2e/claims.spec.ts`):
  - **Pending, nothing public changes (scenario 6 part):** a claim is `pending`, grants no `shop_memberships` row, leaves `public_shops` identical and the profile's text unchanged in the browser; migration 0013 lets `claim_requester` insert only a pending claim.
  - **A shop-domain email never approves:** the account at the website's host gets `domain_email=true` and the claim stays pending with the listing unclaimed; the box ticked from another address records `false`. The database decides it from the verified address, not the form.
  - **Competing claim:** with two accounts' claims pending, each claimant's page shows "Another request for this business is under review…" and never the other's claim or identity (integration both ways; e2e from one side); nothing public changes.
  - **COPY §8:** the approved D-025 words for the entry, the sign-in step, evidence, consents and the received and competing states; "Email me about this claim" is required (the form, and the database refuses a claim without it), the news box unticked and optional. Claude's drafts are marked in COPY §8 "Built pages".
  - **Neutrality line:** "Free. You never need PREPTA to claim, edit or be listed." on the entry step.
  - **ADR-0006:** Server Components with the shadcn `Breadcrumb`, `Button`, `Checkbox`, `Label`, `NativeSelect`, `Textarea`, `Badge`; one `ClaimLayout`; axe and the overflow check at 360–1440 in light and dark on entry, sign-in, evidence (error state) and the received state; the form by keyboard; 44px targets measured on a phone.
  - **Migration 0013:** reversible, rollback written in it; RLS on `claims`; the role's exact grants in `db/tests/public_access.test.sql`.
  - **Inputs:** zod in the Server Action and the same bounds in the database; the account's live session checked again in the database by its token; the hidden listing id must match the page's slug; at most 5 pending claims per account (sign-in itself is rate-limited, D-037); notes rendered as text, never in the audit log.
- **Also built:** sign-in carries a same-site `next` through the mailed link (`safeNext`, dot segments refused); the Proxy answers 404 for a claim page of a claimed or unpublished listing.
- **Not built (recorded, Claude, 2026-11-07):** document upload and "Add more evidence" after submitting (53); the decision and memberships (39); the design's notes counter ("96 / 600"; the field stops at 600); the design's second competing sentence about adding a note (no way to add one until 53); an owner dashboard index listing an account's claims (the mail and the received page link each claim).
- **Hand-off to 39:** decide `public.claims` (status `pending` → `approved` or `rejected`); `claims_one_pending` allows one pending claim per account and listing; reuse `check_listing_staff` by EXECUTE; the received mail promises an email with the decision (`claimApprovedMail`, `claimNotApprovedMail`).
