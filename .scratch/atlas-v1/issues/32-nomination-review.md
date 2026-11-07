# 32: Editor review of nominations

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 16 (Editor MFA and admin shell), 25 (Publish, suppress, restore), 26 (Nominate a shop)
**Sources:** FR-034 (nominations queue), FR-035 (decisions with notes, audit), FR-023 (notifications without internal notes) · spec §8 scenario 3 · TEST-SEAMS S2

**What to build:** Editors work through nominations in a queue, approve them into draft listings or reject them with a reason, and submitters who asked are told the outcome.

**Demo:** Submit a nomination, then approve it as an editor in /admin and find the draft listing.

## Boundaries
- **In:** The nominations queue in `/admin` (MFA); a detail view with the submission and private notes; approve creates a draft listing with place, self-report source and provenance; reject requires a reason; decision notifications through `MailTransport` only with consent and never with internal notes; audit events.
- **Out:** Duplicate signals (37); publishing is 25.

## Acceptance criteria
- [x] Scenario 3 (part): submitting twice never makes anything public; approval creates a draft that stays private until published.
- [x] Rejection requires a reason; the notice contains no internal note (test).
- [x] Every decision records actor, time and reason.
- [x] Non-editors get 403 (S4).
- [x] Decision emails use the templates from 07; when the approved listing is published, a submitter who opted in gets "Your print shop profile is live on Print Shop Atlas" (COPY §11).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 integration tests; e2e editor flow.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 26 (Claude, 2026-10-31):** the queue reads `submissions` (status `pending`), with `possible_duplicate_of` linking an identical earlier suggestion, and `consents` for the visitor's address when they asked for updates. Each nomination has an audit event `submission.created` (actor `public`). Decision mails exist as templates (D-037).
- **Update from ticket 26 (Claude, 2026-10-31):** show `hinted_shop_id` (the listing the duplicate hint named, which the visitor said is a different shop) next to `possible_duplicate_of`.
- **Hand-off from ticket 16 (Claude, 2026-10-31, D-043):** every editor or admin Server Action starts with `staffSession()` (`lib/auth/staff.ts`) and refuses unless `access.status === "allowed"`; pages under `/admin` get Proxy's 404/403 and still check themselves. Do not add an admin RPC callable by `authenticated`: write through the Server Action (service role, audited). New admin pages need no Proxy change (the matcher covers `/admin/:path*`).
- **Hand-off from ticket 25 (Claude, 2026-11-07):** publishing an accepted nomination is `publish` in `lib/listings.ts` (from `pending`, with a reason; it refuses an exact listing without a point), followed by `updateTag` on `publicTags`, as `app/admin/listings/actions.ts` does.
- **Done (Claude, 2026-11-07, lane `t32-nomination-review`), evidence per criterion** (integration in `tests/integration/nomination-review.test.ts`, the editor journey in `tests/e2e/nomination-publishing.spec.ts`, the `publishing` project):
  - **Scenario 3 (part):** an approval makes a city-level draft with no map point, absent from `public_shops`, the search and its profile URL (404) until an editor publishes it; submitting twice was ticket 26's (`nominations.test.ts`).
  - **Rejection needs a reason; the notice has no internal note:** a 2-character reason or a note over 2,000 is `invalid` and nothing changes; the decision hands the Server Action an address and no note; the e2e reads the real mail: the reason, no note, no visitor text (D-040).
  - **Actor, time and reason:** `decided_by`, `decided_at`, `decision_reason` on the nomination, and one audit event `submission.approved` or `submission.rejected` (`db_role` `nomination_reviewer`, the note left out). Two editors at once make one decision.
  - **Non-editors:** the database refuses a stranger and an editor without a step-up (`refused`); the app role cannot update submissions, read consents or insert listings. In the browser, an account without a role gets the ordinary 404 at `/admin/nominations` (`admin.spec.ts`), and staff without a step-up get 403 from the Proxy, as for all of `/admin`: that is D-043's reading of S4 (ticket 16), not a separate 403 for non-staff.
  - **Mails:** the rejection uses a new template, "About your suggestion" (COPY §11, Claude's draft: 07 had none for it); publishing a nominated draft sends "Your print shop profile is live on Print Shop Atlas", once (`nomination_live_notices` marks it in the same statement).
  - **ADR-0006:** Server Components; shadcn `Badge`, `Button`, `Label`, `Textarea`; tokens only; the admin sweep runs axe and the overflow check at 360–1440 in light and dark on the queue, a waiting nomination with an error, a decided one with its note, and a listing just approved with a failed notice.
  - **Migration 0012:** reversible, with the rollback written in it; RLS policies for the new role; its exact grants in `db/tests/public_access.test.sql`.
  - **Inputs:** zod on the Server Action (uuid, decision, reason 3–500, note ≤ 2,000), the same bounds in the database; staff and step-up checked in the action and again in the database; visitor text rendered as text; redirects carry only validated ids and fixed keys.
- **Recorded, not built (Claude, 2026-11-07):**
  - **No `sources` row for the draft.** Listings have no source column (sources attach to capabilities, places and contact data). The draft's provenance is its nomination, `submissions.shop_id`, with the audit event; the listing page does not show it yet. TEST-SEAMS' `shop_revisions` row belongs to corrections (38): an approval creates a listing rather than changing one.
  - **Notices go at most once.** "Profile live" is marked told before it is sent, so a failed send is not retried; the editor sees "could not be sent". A failed rejection mail cannot be resent either. A resend tool waits for a mail provider (DP-29).
  - **An approval sends nothing until the listing is published**, though the received mail promises word "when there is a decision". The owner may want an approval mail.
  - "Profile live" names the shop to the unverified address. By then the name is an editor's approved, published listing name, not the visitor's words, so D-040 holds.
  - The pages read the whole queue (waiting plus the 50 latest decisions): an older decision's page, and a duplicate link to it, is a 404 until the queue pages.
- **Hand-off to 37 (duplicate detection):** the queue shows `possible_duplicate_of` and `hinted_shop_id`; fuzzy signals go next to them on the nomination page. **To 38:** the listing revisions table. **To 39:** reuse `check_listing_staff` by EXECUTE (it now runs as its owner), as `nomination_reviewer` does.
