# 07: Passwordless sign-in with a mail adapter

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 04 (Site chrome)
**Sources:** FR-024, FR-047 (SMTP failure) · TEST-SEAMS S11 · COPY §8 (sign in, link sent, send failed) · docs/03 authentication · docs/05 (no account enumeration) · COPY §9 (transactional email footer), §11 (subjects)

**What to build:** Shop owners sign in with a one-time email link; discovery keeps working signed out, and email failures are reported truthfully.

**Demo:** Open /login, request a link, open it from the local inbox (Mailpit) and see the signed-in state; try the failing transport.

## Boundaries
- **In:** `/login` and `/auth/callback` with Supabase Auth magic links; server-verified sessions; sign-out; a `MailTransport` contract with `LocalInbox` (Supabase local mail catcher) and `FakeTransport` (failure modes); "Check your inbox" and the truthful "We couldn't send the email" state (never "sent" before the provider acknowledges); identical responses whether or not an account exists; the "For shop owners" header entry. Transactional email templates with the COPY §11 subjects and the COPY §9 footer, reused by every later email.
- **Out:** Roles (10), MFA (16), claims (33).

## Owner blockers
- Production only: SMTP provider and DNS for real delivery (DP-29); staging only. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [ ] A magic link from the local inbox signs the user in; protected server code reads the verified session, never client-supplied claims.
- [ ] The failing transport shows the COPY "send failed" state and records nothing as sent.
- [ ] Known and unknown emails get identical responses (test).
- [ ] Signed-out visitors use /explore and profiles unchanged (e2e).
- [ ] Sign-in requests are rate-limited; limits documented.
- [ ] Every transactional email uses its COPY §11 subject and ends with the COPY §9 footer ("Print Shop Atlas is a free resource, a project by PREPTA. …").
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S11 contract tests for both transports; e2e sign-in through the local inbox; enumeration test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
