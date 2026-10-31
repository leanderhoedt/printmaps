# 16: Editor and admin MFA with the admin shell

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 10 (Roles and RLS)
**Sources:** FR-053 (3–7) · docs/05 (no hard-coded super-admin) · TEST-SEAMS S4 (editor with and without MFA) · spec §8 scenario 16

**What to build:** Editors and admins can only moderate with a second factor, so a stolen mailbox cannot take over the atlas.

**Demo:** Sign in as the fixture editor without TOTP and open /admin (403); enrol TOTP and open it again.

## Boundaries
- **In:** TOTP enrolment and challenge (Supabase MFA); assurance level AAL2 checked server-side on every `/admin` page, server action and admin RPC; admin sessions ≤ 12 hours; audit events for sign-in, factor changes and role changes; a documented lost-factor recovery procedure (never email-only); a fixture TOTP secret for tests; a noindex `/admin` shell that lists queues as later tickets add them.
- **Out:** Queue contents (32, 39 and others).

## Acceptance criteria
- [ ] An editor without a verified second factor gets 403 on admin pages, actions and RPCs; with TOTP verified the action is allowed (scenario 16).
- [ ] Sessions older than 12 hours must re-authenticate.
- [ ] Audit events exist for sign-in, enrolment, factor removal and role change.
- [ ] The recovery procedure is documented.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S4 integration tests with AAL1 and AAL2 sessions; e2e enrolment and challenge with the fixture secret.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 10 (Claude, 2026-10-31):** add the server's role-check helper: it reads `role_assignments` with the user's verified session, and metadata never counts. Editor writes run as audited server actions. If any write runs under RLS instead, grant it `coverage_areas` (ticket 05 note).
