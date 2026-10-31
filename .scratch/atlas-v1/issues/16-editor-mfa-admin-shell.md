# 16: Editor and admin MFA with the admin shell

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 10 (Roles and RLS)
**Sources:** FR-053 (3–7) · docs/05 (no hard-coded super-admin) · TEST-SEAMS S4 (editor with and without MFA) · spec §8 scenario 16

**What to build:** Editors and admins can only moderate with a second factor, so a stolen mailbox cannot take over the atlas.

**Demo:** Sign in as the fixture editor without TOTP and open /admin (403); enrol TOTP and open it again.

## Boundaries
- **In:** TOTP enrolment and challenge (Supabase MFA); assurance level AAL2 checked server-side on every `/admin` page, server action and admin RPC; admin sessions ≤ 12 hours; audit events for sign-in, factor changes and role changes; a documented lost-factor recovery procedure (never email-only); a fixture TOTP secret for tests; a noindex `/admin` shell that lists queues as later tickets add them.
- **Out:** Queue contents (32, 39 and others).

## Acceptance criteria
- [x] An editor without a verified second factor gets 403 on admin pages, actions and RPCs; with TOTP verified the action is allowed (scenario 16).
- [x] Sessions older than 12 hours must re-authenticate.
- [x] Audit events exist for sign-in, enrolment, factor removal and role change.
- [x] The recovery procedure is documented.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S4 integration tests with AAL1 and AAL2 sessions; e2e enrolment and challenge with the fixture secret.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 10 (Claude, 2026-10-31):** add the server's role-check helper: it reads `role_assignments` with the user's verified session, and metadata never counts. Editor writes run as audited server actions. If any write runs under RLS instead, grant it `coverage_areas` (ticket 05 note).
- **Lane `t16-editor-mfa-admin` (Claude, 2026-10-31, Node 24.14.1). TDD at four seams: the pure decision (`lib/auth/staff-access.ts`, `tests/unit/staff-access.test.ts`), the database rules (`supabase/tests/staff_factors.test.sql`), the real Supabase Auth sessions (`tests/integration/staff-mfa.test.ts`, S4) and the HTTP and browser surface (`tests/e2e/admin.spec.ts`); each written red, then green. Evidence per criterion:**
  - **403 without a second factor, allowed with TOTP (scenario 16):** an editor or admin gets 403 on every `/admin` page until a TOTP factor is registered with the operator's set-up code and entered this session (e2e: 403, enrolment, 200; integration). Server Actions read the same check themselves and answer "failed" (no HTTP status in a Server Action, as D-040). Anyone without a role gets the ordinary 404, with a missing page's headers (docs/03: never reveal the admin area). A factor added straight through Supabase Auth, without the set-up code, never counts, and an unregistered factor beside a registered one blocks access; Supabase Auth allows one factor per account and refuses to remove one at AAL1 (integration). There is no admin RPC: editor writes are Server Actions that call `staffSession()` (hand-offs in tickets 25, 32 and 39).
  - **12 hours:** the decision expires 12 hours after sign-in (`amr`), unit and integration; Proxy then signs the person out and sends them to `/login` (the branch is three lines in `proxy.ts`; no e2e waits 12 hours).
  - **Audit events:** `auth.signed_in` (staff sign-ins), `mfa.verified`, `mfa.failed` (app), `mfa.registered` and `mfa.removed` (trigger on `staff_factors`, whoever makes the change, Supabase Auth included), `mfa.reset` (CLI), role changes (existing trigger). e2e checks the sequence; pgTAP and integration check the trigger.
  - **Recovery:** `pnpm roles reset-mfa <email>` after an identity check that is never email alone, then a new set-up code by the same channel (docs/ROLES.md); integration-tested.
  - **Fixture TOTP secret:** U-ADMIN's registered factor in `supabase/seed.sql`, codes from `tests/support/totp.ts` (RFC 6238 vectors in `tests/unit/totp.test.ts`).
  - **ADR-0006:** shadcn Button, Input and Label, `AlertBanner` for errors; no new shadcn component; brand tokens; the QR code on the fixed light ground (D-041); axe clean and no overflow at 360/390/768/1280/1440 in light and dark (width sweep, including the error state); the set-up code is submitted by keyboard (Enter) in the scenario test; noindex meta and `X-Robots-Tag` on staff answers.
  - **Migrations / inputs:** `20261031230000_staff_factors.sql` (reversible, rollback in its header; RLS on both tables). Inputs: the set-up code (12 letters and digits) and the 6-digit code, validated on the server; the factor id is checked as a UUID and by Supabase Auth against the user; the set-up code is checked again by the database.
- **Decisions:** D-043 (access model, set-up codes, status codes, audit), ADR-0007 amendment (admin area), security-review addendum. Hosted steps for ticket 66: docs/AUTH.md "Production configuration still needed".
- **Review:** two two-axis `/code-review` passes. The first led to set-up codes, the 404 rule, the origin-pinned refusal fetch, dropping self-service removal and staff-only sign-in audit; the second to the one-factor cap and the unregistered-factor block, identical 404 headers, audited set-up codes, linked field errors and `SystemPage` (LANE-LOG). The owner should confirm the set-up-code step (D-043).
- **FR states:** FR-053.3–7 done locally (hosted configuration pending, ticket 66); FR-053.1–2 unchanged (ticket 10).
