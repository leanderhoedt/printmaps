# 32: Editor review of nominations

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 16 (Editor MFA and admin shell), 25 (Publish, suppress, restore), 26 (Nominate a shop)
**Sources:** FR-034 (nominations queue), FR-035 (decisions with notes, audit), FR-023 (notifications without internal notes) · spec §8 scenario 3 · TEST-SEAMS S2

**What to build:** Editors work through nominations in a queue, approve them into draft listings or reject them with a reason, and submitters who asked are told the outcome.

**Demo:** Submit a nomination, then approve it as an editor in /admin and find the draft listing.

## Boundaries
- **In:** The nominations queue in `/admin` (MFA); a detail view with the submission and private notes; approve creates a draft listing with place, self-report source and provenance; reject requires a reason; decision notifications through `MailTransport` only with consent and never with internal notes; audit events.
- **Out:** Duplicate signals (37); publishing is 25.

## Acceptance criteria
- [ ] Scenario 3 (part): submitting twice never makes anything public; approval creates a draft that stays private until published.
- [ ] Rejection requires a reason; the notice contains no internal note (test).
- [ ] Every decision records actor, time and reason.
- [ ] Non-editors get 403 (S4).
- [ ] Decision emails use the templates from 07; when the approved listing is published, a submitter who opted in gets "Your print shop profile is live on Print Shop Atlas" (COPY §11).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 integration tests; e2e editor flow.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 26 (Claude, 2026-10-31):** the queue reads `submissions` (status `pending`), with `possible_duplicate_of` linking an identical earlier suggestion, and `consents` for the visitor's address when they asked for updates. Each nomination has an audit event `submission.created` (actor `public`). Decision mails exist as templates (D-037).
- **Update from ticket 26 (Claude, 2026-10-31):** show `hinted_shop_id` (the listing the duplicate hint named, which the visitor said is a different shop) next to `possible_duplicate_of`.
- **Hand-off from ticket 16 (Claude, 2026-10-31, D-043):** every editor or admin Server Action starts with `staffSession()` (`lib/auth/staff.ts`) and refuses unless `access.status === "allowed"`; pages under `/admin` get Proxy's 404/403 and still check themselves. Do not add an admin RPC callable by `authenticated`: write through the Server Action (service role, audited). New admin pages need no Proxy change (the matcher covers `/admin/:path*`).
- **Hand-off from ticket 25 (Claude, 2026-11-07):** publishing an accepted nomination is `publish` in `lib/listings.ts` (from `pending`, with a reason; it refuses an exact listing without a point), followed by `updateTag` on `publicTags`, as `app/admin/listings/actions.ts` does.
