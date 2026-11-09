# 48: Owner dashboard and reviewed profile edits

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 38 (Corrections and reports), 39 (Claim decisions), 44 (Aggregate analytics)
**Sources:** FR-026, FR-027 (copy URL without PREPTA opt-in) · docs/05 (owner account email separate from public business email; owner reconfirmation) · spec §6 owner verification step 5 · TEST-SEAMS S3, S4

**What to build:** Approved owners manage their shops in one place: see claim states, propose updates to contact fields, description and website, confirm the details are still current, and see which changes need review.

**Demo:** As the D01 owner, propose a new description and confirm the details are current; approve it as an editor.

## Boundaries
- **In:** `/dashboard` (owned shops and claim states); proposed edits to public business email and phone (only with permission, never the account email by default), description and website (validated); "Confirm details are current" (updates the last owner update date); proposals go to the editor queue and publish as revisions after approval (`OWNER_AUTOPUBLISH_FIELDS` stays empty); copy profile URL; a slot for the PREPTA panel (56).
- **Out:** Capability edits (51), media (50).

## Acceptance criteria
- [x] An owner sees only their own shops (S4); another owner gets 403 through a direct API call (scenario 5).
- [x] A proposal never changes the public page before approval; approval publishes a revision (scenario 6, part).
- [x] The interface marks which changes require review.
- [x] Reconfirming updates the profile freshness note.
- [x] Approving a claim records the aggregate `listing_claim_approved` event (44).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 and S4 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Done (Claude, 2026-11-09, lane `t48-owner-dashboard`), evidence per criterion:**
  - **Own shops only (S4); 403 for another owner (scenario 5):** `owner_shops` returns only the account's memberships (U-OWNER1: D01; U-OWNER2: D05; a stranger: none), and every owner function runs the session and membership check (`tests/integration/owners.test.ts`: another owner, a stranger and a forged session are refused). Over HTTP, Proxy answers 403 with the branded refusal page for a signed-in account on a listing it does not manage, both for the page and for a direct POST to it, and redirects a signed-out one to sign in (`tests/e2e/dashboard.spec.ts`, every project). An action posted to another path is refused by the database (no row is written; integration).
  - **No public change before approval; approval publishes a revision (scenario 6, part):** a proposal leaves `public_shops` unchanged; an editor approves it in the ticket 38 queue ("Owner proposal · {field}"), and it applies as a revision with the value before and after (integration; `tests/e2e/owner-publishing.spec.ts` in the `publishing` project: the description appears on the profile only after approval). `OWNER_AUTOPUBLISH_FIELDS` stays empty: nothing publishes without review.
  - **Marks what needs review:** every field on the owner's page says "Reviewed before it’s published", and a waiting proposal shows as "Waiting for review: …" (e2e).
  - **Reconfirming updates the freshness note:** "Confirm details are current" dates `last_owner_update_at` today and expires the profile's cache; the profile's "last owner update" shows it at once (e2e, publishing).
  - **`listing_claim_approved`:** the claim decision action counts it on approval; `tests/e2e/claim-decisions-publishing.spec.ts` sees today's count rise by one.
  - **ADR-0006:** shadcn `Input`, `Textarea`, `Button`, `Badge` (through `ReviewBadge`) and the existing `ShareButtons`; tokens only; the proposal form is the only new client component and reads only its own namespace (`tests/unit/client-copy.test.ts`); axe and widths on every project for the dashboard, the owner page and the 403 page.
  - **Migrations:** 0017 (two enum values, with the type-rebuild rollback written in it) and 0018 (reversible, rollback written in it); RLS on every table touched; `db/tests/public_access.test.sql` pins `owner_editor` and the new `report_reviewer` reads.
  - **Inputs:** each proposal is validated in the app (`proposalError`, the database's own rules) and again in `propose_owner_edit` (field, length, public web address, email and phone forms); the account email is never prefilled; contact details are shown only with the owner's permission.
- **Contact details (D-042, one permission and source for both):** an approved owner contact proposal is the shop's permission, dated when the owner sent it, with source `self_report`. Because the permission covers both details, a lone proposal applies only when the other detail is empty or already the owner's; otherwise the editor gets "needs both", and the owner's proposals for both apply together. No detail is shown without the owner's say, and none is deleted (review finding; see LANE-LOG).
- **Ownership changes:** an owner sees and replaces only their own waiting proposals; a former owner's (after an override) cannot be applied ("stale") and is rejected by an editor (integration).
- **Recorded, not built here:** withdrawing or clearing a public contact detail (an owner can replace one, not remove it: a follow-up, with FR-028's requests, ticket 49); capability edits (51), media (50), the share kit (55) and the PREPTA panel (56, its slot is in the page). An approved owner proposal also dates the last owner update (the day it went live); the owner may prefer the confirmation alone to set it.

