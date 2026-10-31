# 07: Passwordless sign-in with a mail adapter

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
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
- [x] A magic link from the local inbox signs the user in; protected server code reads the verified session, never client-supplied claims.
- [x] The failing transport shows the COPY "send failed" state and records nothing as sent.
- [x] Known and unknown emails get identical responses (test).
- [x] Signed-out visitors use /explore and profiles unchanged (e2e).
- [x] Sign-in requests are rate-limited; limits documented.
- [x] Every transactional email uses its COPY §11 subject and ends with the COPY §9 footer ("Print Shop Atlas is a free resource, a project by PREPTA. …").
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S11 contract tests for both transports; e2e sign-in through the local inbox; enumeration test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

- **Lane `t07-magic-link-sign-in` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion** (design, settings and limits: `docs/AUTH.md`; D-037):
  - **Link signs in; verified session:**
    - `/login` → Server Action → Supabase Auth admin `generateLink` → our MailTransport.
    - The mailed link opens a confirm page ("Finish signing in … as {email}"). Opening it changes nothing; its button posts `confirmSignIn` (origin-checked), which spends the token, checks that the verified user has the address shown, and sets httpOnly `SameSite=Lax` cookies.
    - Server code reads the user through `verifiedUser()` (Supabase `getUser`), never client claims.
    - Proxy refreshes the session on `/login` with no-store cache headers (tested). It is not an authorisation boundary (D-034).
    - Continuation is same-site only (`lib/auth/redirect.ts`, unit-tested against `//`, `/\`, tab and newline tricks).
    - e2e "an owner signs in with the link from the inbox …" runs on all 12 projects. It covers the sent panel, the confirm page, the signed-in state, cookie flags, single use and sign-out. Its last run passed 216/216 over 3 repeats; one earlier repeat showed a truthful "couldn't send" on WebKit under 36 parallel journeys, so failures are now logged by step.
  - **Failing transport:**
    - The fake, an unconfigured and an unreachable or hanging transport all fail truthfully. Nothing is recorded as sent, and a new account made by that request is deleted (integration).
    - The error banner is unit-rendered. In the browser, the same banner is exercised through the rate-limit state (e2e, axe at every width).
  - **Identical responses:**
    - Known and unknown addresses get the same answer, and both links sign in (integration).
    - The public Supabase Auth API is closed: sign-up and the email provider are off, so it creates no account, starts no session and sends no mail (integration).
    - Residual: `/auth/v1/otp` with `create_user: false` still tells known from unknown. Closing it needs Auth CAPTCHA (owner decision, D-037).
  - **Signed-out visitors:** home, a profile and `/about` set no cookie (e2e). `/explore` follows in ticket 08 (hand-off).
  - **Rate limits:**
    - 5 links per address and 20 per IP in any rolling hour. They are counted in Postgres with HMAC fingerprints (`ABUSE_HMAC_SECRET`, FR-051.1) and called by the service role only.
    - The page says when to try again ("Try again in 42 minutes.").
    - Documented in `docs/AUTH.md`; integration-tested at both limits and in the browser.
  - **Mail:** the per-purpose templates in `lib/mail/templates.ts` (D-037) gives every mail its COPY §11 subject and the COPY §9 footer (unit and integration). The MailTransport contract (S11) is tested for `LocalInbox` (Mailpit; unreachable; hanging with a timeout) and `FakeTransport` (accept, reject, timeout).
  - **Boundaries:** a forged cookie signs nobody in (e2e); forged and revoked tokens are rejected (integration); pgTAP keeps the new table and function closed to the public roles.
  - **ADR-0006:**
    - existing shadcn Input, Label and Button, Lucide icons, and the S6 contour field ported from the approved `signatures.js` (parity unit test);
    - the COMPONENT-STATES §5 states as in the approved claim.html: sent panel with countdown and "Use a different email";
    - brand tokens only;
    - Server Components with one client leaf;
    - axe clean on `/login` and the confirm page at every width and theme.
  - **Inputs:** the address is validated on the server, rate-limited and escaped by React; the token, its type and the address are checked before `verifyOtp`; Server Actions check the origin.
- **Header:** "For shop owners" links to `/login`.
- **Copy:** the new strings are Claude's drafts, recorded in COPY §8. The mail footer and the sign-in wording follow the owner's D-037 direction (2026-10-31).
- **Not done (owner input):** a production mail provider (DP-29); Auth CAPTCHA for the residual `/otp` check (D-037).
- **FR states:** FR-024 sign-in done (claims: ticket 33). FR-047 done for sign-in mail. FR-051.1 HMAC fingerprints in place for the sign-in limit.
