# 48: Owner dashboard and reviewed profile edits

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 38 (Corrections and reports), 39 (Claim decisions), 44 (Aggregate analytics)
**Sources:** FR-026, FR-027 (copy URL without PREPTA opt-in) · docs/05 (owner account email separate from public business email; owner reconfirmation) · spec §6 owner verification step 5 · TEST-SEAMS S3, S4

**What to build:** Approved owners manage their shops in one place: see claim states, propose updates to contact fields, description and website, confirm the details are still current, and see which changes need review.

**Demo:** As the D01 owner, propose a new description and confirm the details are current; approve it as an editor.

## Boundaries
- **In:** `/dashboard` (owned shops and claim states); proposed edits to public business email and phone (only with permission, never the account email by default), description and website (validated); "Confirm details are current" (updates the last owner update date); proposals go to the editor queue and publish as revisions after approval (`OWNER_AUTOPUBLISH_FIELDS` stays empty); copy profile URL; a slot for the PREPTA panel (56).
- **Out:** Capability edits (51), media (50).

## Acceptance criteria
- [ ] An owner sees only their own shops (S4); another owner gets 403 through a direct API call (scenario 5).
- [ ] A proposal never changes the public page before approval; approval publishes a revision (scenario 6, part).
- [ ] The interface marks which changes require review.
- [ ] Reconfirming updates the profile freshness note.
- [ ] Approving a claim records the aggregate `listing_claim_approved` event (44).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 and S4 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
