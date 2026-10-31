# Owner sign-in: design, safeguards and production configuration

Ticket 07 and D-037, final design (2026-10-31). FR-024, FR-047, FR-051.1, docs/03 "Authentication", docs/05. Visitors never need an account. Shop owners register and sign in with a one-time email link. Claims (ticket 33), roles (ticket 10) and MFA (ticket 16) build on this.

## Requirements and how they are met

| Owner requirement (2026-10-31) | Design |
|---|---|
| Public shop-owner onboarding works end to end, with no manual provisioning | Anyone enters an address on `/login`. The server creates the account automatically on the first link request, and the link signs the owner in |
| Verified email, passwordless | The account's address is confirmed only when its link is used (`email_confirmed_at`). There are no passwords: password sign-up and sign-in are off |
| New users get no ownership, editor or admin privileges | A new account has only Supabase's default `app_metadata` (`provider: email`), no role and no membership, and with its own session it cannot change any listing (integration tests). Roles and memberships live in tables no API role can write, and user metadata confers nothing (ticket 10, docs/ROLES.md) |
| A claim is reviewed and approved before management rights | **Planned, release-blocking:** a signed-in user starts a claim, which stays `pending` and grants nothing; only an editor's decision grants a membership (tickets 33 and 39; the tests the owner asked for are handed to them). No claim exists yet, so nothing can grant management rights today |
| Generic responses | Known and unknown addresses get the same answers, limits and failures (below) |
| Abuse protection, rate limits, safeguards | Turnstile on our form; Supabase Auth's own public endpoints closed (always-fail CAPTCHA secret); Supabase Auth's own mail discarded; per-address and per-IP limits; single-use links spent by POST |
| Public auth endpoints protected, not only the Next.js interface | Supabase Auth's public endpoints require a Turnstile token (`[auth.captcha]`). Public sign-up and the email provider are off as well |
| No claim that CAPTCHA removes enumeration | See "Account enumeration" |
| Server-side authorisation; low-privilege database | Server code reads `getUser`-verified users; RLS and the projection owner are unchanged (D-034) |
| No privileged credentials in client components | The service-role key, the Turnstile secret and `ABUSE_HMAC_SECRET` are read only in server-only modules. The e2e bundle scan checks the service-role key |

**Review of the earlier configuration.**
- Public sign-up off and the email provider off do not conflict with public onboarding. Supabase only stops creating accounts through its own public API.
- Our server creates them through the admin API after the checks below. That is not manual provisioning: it runs for every visitor, automatically.
- The configuration stays, because it is the smallest surface. The change is Turnstile on both layers. It narrows the gap D-037 named, the `/otp` existence check, and does not by itself remove it ("Account enumeration").

## Flow

1. `/login` posts the address and the Turnstile token to the Server Action `requestLink` (`app/login/actions.ts`). Next.js checks the request's origin.
2. The address is trimmed, lower-cased and checked (at most 254 characters, `name@domain.tld`).
3. The Turnstile token is checked with Cloudflare (`lib/auth/captcha.ts`) before anything is counted, created or sent. A failed check says "The security check didn't go through. Nothing was sent. Please try again."
4. The rate limit is taken (below).
5. Supabase Auth's admin API makes a one-time link (`generateLink`, type `magiclink`). An unknown address gets an unconfirmed account through the same call. If the mail then cannot be sent, that account is deleted again, provided this request created it.
6. The link, `NEXT_PUBLIC_SITE_URL/auth/callback?token_hash=…&type=…&email=…`, goes out through our `MailTransport` (`lib/mail/transport.ts`). Supabase Auth sends no mail.
7. The page says "Check your inbox." only after the transport accepts the mail. Every other outcome shows "We couldn't send the email. Nothing was sent." (FR-047). The server log names the failed step, never the address.
8. Opening the link shows "Finish signing in … as {email}" and changes nothing, because mail scanners open links too.
   - The Sign in button posts to `confirmSignIn` (origin-checked), which spends the token (`verifyOtp`).
   - The verified user must have the address shown. Otherwise the visitor is signed out again.
   - The visitor then continues to a same-site path (`lib/auth/redirect.ts`).
   - A missing, bad, expired or used token leads to `/login?link=invalid`.
   - The page loads nothing from other sites and sends no referrer.
   - The address is in the link, so platform access logs and browser history hold it. Ticket 61 sets log retention, and ticket 66 checks it.
9. Signing out ends the session in Supabase Auth and clears the cookies.

The link expires after 60 minutes (`otp_expiry = 3600`) and works once. A newer link for the same address replaces the older one, so a failed "Send again" leaves the earlier link dead too. "Nothing was sent" stays true.

## Bot protection: Turnstile on our form, Supabase Auth's public endpoints closed

| Layer | Where | Without configuration |
|---|---|---|
| Our `/login` form | The widget (`components/auth/turnstile-field.tsx`, invisible unless Cloudflare needs an interaction) adds `cf-turnstile-response`. A fresh widget is rendered after every answer, because a token can be checked once. The Server Action checks the token with Cloudflare's siteverify (`TurnstileVerifier`: secret, token and client IP; the answer must be `success` for our own hostname; 5-second timeout; fails closed) | Without `TURNSTILE_SECRET_KEY` every request fails closed. The only exception is the labelled local demo: `DEMO_MODE=true` with a local site and a local database, read at request time. It skips the check so local work and tests run offline. Ticket 06 also makes builds refuse demo mode for anything but a local site and database |
| Supabase Auth's own endpoints (`/signup`, `/otp`, `/magiclink`, `/token` with a password, `/recover`, `/resend`) | `[auth.captcha]` with provider `turnstile` and **Cloudflare's documented always-fail test secret** (`2x0000000000000000000000000000000AA`), locally (`pnpm db:start`) and on the hosted project (D-037, 2026-10-31). The app never calls these endpoints, so they are closed to everyone: every token, solved or not, is refused | Without `[auth.captcha]`, the endpoints would answer; the hosted checklist below verifies it is on |

Our server's admin calls (`generateLink`), link verification and session refresh need no CAPTCHA. Turnstile processes the visitor's IP and browser signals at Cloudflare, so the privacy notice must say so (ticket 60).

**Not covered by tests:** the browser widget cannot run offline, so the e2e suite uses the local demo exception. Before launch, ticket 66 checks the real widgets by hand: a sign-in, a retry after a refused request, and "Send again".

**Failed checks are not counted by our limits:** the CAPTCHA is checked before the rate limit, so requests without a valid token cost us one Cloudflare call each and nothing else. A rate rule at the host (ticket 66) bounds that.

## Account enumeration: what holds, and what does not

- **Our form:** known and unknown addresses get the same answer, the same rate limits and the same failure messages (integration tests). The remaining difference is timing: creating an account takes a few milliseconds longer. The mail itself goes only to the address's owner.
- **Supabase Auth's public API:** every call fails with the same `captcha_failed` before any address is looked up, with no token or with any token (integration test, `pnpm auth:verify`), because the Auth CAPTCHA secret always fails. Behind that check GoTrue would tell addresses apart: `/otp` with `create_user: false` answers "Email logins are disabled" for an existing account and "Signups not allowed for otp" for an unknown one (observed on GoTrue v2.197.0 with Cloudflare's always-pass key, 2026-10-31). With the always-fail secret nobody reaches that check, whatever challenges they can solve.
- **Stated plainly:** a CAPTCHA on its own slows automated probing; it does not make enumeration impossible, because people and solving services pass challenges. That is why the Supabase Auth endpoints are not protected by a solvable challenge at all, but closed. The remaining difference is the timing of our own form. **Owner decision (D-037, 2026-10-31):** conditional acceptance of a documented low-severity residual once the safeguards are verified on the hosted project ("Hosted verification" below).

## Rate limits

Our form's limits are counted in Postgres (`take_sign_in_slot`, migration `20261031170000_sign_in_rate_limit.sql`), so they hold across server instances. In any rolling hour:

| Key | Limit |
|---|---|
| Email address | 5 links |
| Client IP (`x-forwarded-for`, first entry) | 20 links |

- Over a limit, nothing is sent, and the page says when to try again ("Try again in 42 minutes.").
- Keys are HMAC-SHA-256 fingerprints keyed with `ABUSE_HMAC_SECRET` (FR-051.1), never the values themselves. Rows older than an hour are deleted on every call, and ticket 61 adds the scheduled purge.
- Only the service role can read the table or call the function (D-037).
- Vercel overwrites `x-forwarded-for`, so clients cannot choose their IP there. Behind any other host the per-IP limit can be bypassed (ticket 66 checks the host).
- **Trade-off:** anyone can use up an address's 5 links for an hour. That locks the owner out for that hour and replaces their pending link. Every per-address limit allows this.
- "Send again" waits 60 seconds and shows a countdown.
- Supabase Auth also limits token checks per IP (`token_verifications`, 30 per 5 minutes). Our server makes those checks, so at scale the limit applies to the server's IP. Raise it in the hosted project before launch traffic (ticket 66).

## Sessions

- `@supabase/ssr` keeps the session in cookies: httpOnly, `SameSite=Lax`, and `Secure` whenever `NEXT_PUBLIC_SITE_URL` is https (`lib/auth/server.ts`).
- `verifiedUser()` asks Supabase Auth to verify the token (`getUser`) and never trusts client-supplied claims. Tested: a forged cookie signs nobody in (e2e), and forged and revoked tokens are rejected (integration).
- Proxy refreshes the session on `/login` (and later on owner routes) and sends no-store cache headers with session cookies (tested). It is not an authorisation boundary (D-034).
- Public pages never read the session, so visitors get no cookie (e2e).
- Auth, database, CAPTCHA and mail calls give up after 5 seconds (ADR-0007 F8).
- **Editors and admins (ticket 16, FR-053.3–5, D-043):** every `/admin` page, Server Action and Proxy decision reads `lib/auth/staff.ts`: the user verified by the Auth server, the access token's signature checked (`getClaims`), roles from `role_assignments`, a TOTP factor registered with an operator's one-time set-up code (`staff_factors`) and `aal2`. The admin session lasts 12 hours from sign-in (the earliest `amr` time), then Proxy signs the person out. Supabase Auth refuses to add or remove a factor at AAL1 (`insufficient_aal`), and a factor added without the set-up code never counts, so a stolen mailbox cannot open `/admin`. Non-staff get the ordinary 404 there. Recovery: docs/ROLES.md.

## Mail

- `MailTransport` has one method, `send(mail)`, which resolves to `{ ok: true }` or `{ ok: false, reason }` and never throws.
  - `LocalInbox` delivers to the local stack's Mailpit (`LOCAL_INBOX_URL`; local and tests only).
  - `FakeTransport` is for tests.
  - Without a configured transport every send fails truthfully. Production email stays off until the SMTP provider is chosen (DP-29); its transport implements the same contract and passes the same contract tests.
- Templates (`lib/mail/templates.ts`, COPY §11) have one plain-text template per purpose: sign-in, nomination received, claim received, claim approved, claim not approved, correction received, and profile live.
  - Each has its own subject and body, and ends with the footer "Print Shop Atlas is a free print-industry resource by the team behind PREPTA."
  - PREPTA appears only in that footer, and no template contains marketing.
  - A shop name can never add a line to a subject.

## Hosted verification (D-037 conditional acceptance, 2026-10-31)

The owner accepts "a documented low-severity residual account-enumeration risk when the safeguards are working, but not an unverified protection mechanism". This section answers each question. It separates what was verified on a real GoTrue (the local stack, GoTrue v2.197.0) from what still needs the hosted project. **Hosted results are PENDING until they are run; nothing below claims they passed.**

**1. How accounts are created with public sign-up off.** `enable_signup = false` stops Supabase Auth's public `/signup` and `/otp` from creating accounts. Our Server Action calls the admin API, `auth.admin.generateLink` with type `magiclink`, using the service-role key on the server. For an unknown address, GoTrue creates the unconfirmed account in that same call. The admin API is not bound by `enable_signup`. Verified locally (integration tests "answers known and unknown addresses the same way, and both links sign in" and "registers a new owner with a verified address and no privileges"). Hosted: PENDING, one real sign-up through `/login` on the hosted project.

**2. How links are made and delivered with the email provider off.** The email provider setting governs GoTrue's own email sign-in: password sign-in, `/otp`, `/recover`. `generateLink` returns the token hash and sends nothing. Our server builds the `/auth/callback` link and sends it through our `MailTransport` (Mailpit locally; SMTP in production). GoTrue could still send mail for a signed-in account: an email-change confirmation to any address (`PUT /auth/v1/user`) or a reauthentication code (observed locally, 2026-10-31). A send-email hook (`[auth.hook.send_email]`, migration `20261031200000_discard_auth_email.sql`) therefore accepts and discards all of GoTrue's own mail: the email change stays pending forever and nothing is sent (integration test). Production delivery of our mail: PENDING (no SMTP provider yet, DP-29; production email stays off until then).

**3. The Turnstile widget, and the closed Auth endpoints.** There is one widget: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`, rendered on `/login`. Our server checks its token with Cloudflare's siteverify, and Cloudflare must name our own hostname, before anything is counted, created or sent. Supabase Auth's CAPTCHA secret (`SUPABASE_AUTH_CAPTCHA_SECRET`) is Cloudflare's documented always-fail test key. That closes Supabase Auth's public endpoints (`/signup`, `/otp`, `/token?grant_type=password`, `/recover`, `/resend`, `/magiclink`) to direct clients. Our app never calls them.

**4. How the Auth CAPTCHA produces tokens.** It does not need to. An earlier draft of this design used a second widget whose site key would never be deployed. A review found that hostname rules depend on the browser's origin, so an automated browser or a solving service could still obtain tokens for a known site key, and GoTrue checks only `success`, not the hostname. The always-fail secret removes that question: no token passes, whoever made it. Our app uses only the admin API, `/verify` (spending the link) and token refresh, which GoTrue does not CAPTCHA-protect (checked in GoTrue v2.197.0's `isIgnoreCaptchaRoute`, and by the sign-in tests).

**5. Direct requests to the public endpoints.** `pnpm auth:verify` (`scripts/auth-verify.ts`) probes all seven endpoints over plain HTTP for a known and an unknown address, then probes the admin API. It refuses to probe a project whose public settings allow sign-up or any provider, so it cannot create accounts or send mail there. Cloudflare's test secrets stand for real answers: the always-fail key `2x…` refuses every token (an invalid token), and the "token already spent" key `3x…` answers `timeout-or-duplicate`, Cloudflare's answer for a replayed or expired token.

| Run (2026-10-31, local GoTrue v2.197.0) | Command | Result |
|---|---|---|
| Auth secret = always-pass test key (the earlier local default) | `pnpm auth:verify` (an earlier version of the same probes; to reproduce, start with `SUPABASE_AUTH_CAPTCHA_SECRET=1x0000000000000000000000000000000AA pnpm db:start`, then run `pnpm auth:verify`, which now fails on purpose) | exit 0; missing token: 14/14 refused for both addresses; a malformed or dummy token got through to GoTrue, which showed the `/otp` difference above |
| Auth secret = always-fail test key | `pnpm db:stop && SUPABASE_AUTH_CAPTCHA_SECRET=2x0000000000000000000000000000000AA pnpm db:start`, then `pnpm auth:verify` (an earlier version of the same probes; the current script reproduces it) | exit 0; missing, malformed and dummy token: 21/21 refused; admin API: 403 ×3 |
| Auth secret = "token already spent" test key | the same with `3x0000000000000000000000000000000AA` | exit 0; 21/21 refused; admin API: 403 ×3 |
| Final configuration: always-fail key is the local default; send-email hook on | `pnpm auth:verify` | exit 0; 28 checks, 0 failed (settings 2, refusals 21, admin API 3, two hosted-only checks skipped) |
| **Hosted** | the checklist below | **PENDING** |

The always-fail and already-spent runs show that GoTrue asks Cloudflare and refuses on Cloudflare's answer. They are real siteverify calls with Cloudflare's published test keys. With a signed-in user's token, the admin API also answers 403 (integration test).

**6. A valid token cannot be reused to bypass the limits.**
- Turnstile tokens are single-use and expire after 300 seconds; for a replayed or expired token siteverify answers `success: false` with `timeout-or-duplicate`, and our verifier refuses any `success: false` (integration test). The hosted checklist replays a real `/login` token once.
- Our limits are counted after the CAPTCHA and do not depend on it: 5 links per address and 20 per IP an hour, keyed by HMAC. The rate-limit test runs with a CAPTCHA that always passes, and the limits hold.

**7. New and existing users, with no account state exposed.** `/login` answers known and unknown addresses the same way, with the same limits and the same failures (integration tests). Direct requests to Supabase Auth are refused the same way for both, with any token.

**8. Privileged Auth functions stay on the server.**
- The admin API needs the service-role key. Only server-only modules read it (`import "server-only"`), it is never a `NEXT_PUBLIC_` variable, and the e2e bundle scan checks that it never reaches client code.
- The admin API refuses the anon key and a signed-in user's token (integration test, `pnpm auth:verify`).
- A signed-in account can still call GoTrue's own user endpoints. `PUT /auth/v1/user` can set a password, which nothing accepts (password sign-in is off and closed), or request an email change, whose mail is discarded. `/reauthenticate` sends nothing, because its mail is discarded too. Roles and memberships live in tables no API role can write (ticket 10).
- Our Server Actions are `requestLink` (an address and a CAPTCHA token, checked and limited), `confirmSignIn` (spends a link the visitor received; the verified address must match) and `signOut`. None takes a user id, a role or an off-site redirect.

**Residual risk, for the owner's acceptance (low severity).** With the always-fail Auth secret, the `/otp` difference is unreachable for everyone. What remains is the timing of our own form (creating an account takes a few milliseconds longer), bounded by the per-address and per-IP limits. It stays low as long as the hosted settings below hold. `pnpm auth:verify` checks the refusals and the published settings; it cannot read which CAPTCHA secret is set or whether the send-email hook is on, so those two are checked by hand in the dashboard.

**Before the production authentication release gate (ticket 66), on the hosted project:**
- [ ] Supabase Auth, in the dashboard: `[auth.captcha]` on, provider Turnstile, secret exactly Cloudflare's always-fail test key `2x0000000000000000000000000000000AA` (a real secret for some other widget would also pass the probes, so check the value); the send-email hook on (`pg-functions://postgres/public/discard_auth_email`); public sign-up, the email provider and every other provider off. Side effect: Studio's "Invite user", "Send magic link" and password-recovery buttons send nothing.
- [ ] `AUTH_VERIFY_TARGET=hosted AUTH_VERIFY_URL=… AUTH_VERIFY_ANON_KEY=… AUTH_VERIFY_KNOWN_EMAIL=<an existing account> AUTH_VERIFY_FOREIGN_TOKEN=<a fresh, unsubmitted token from /login: let the widget solve, then copy `document.querySelector('[name=cf-turnstile-response]').value` in the browser console without submitting, and run within 300 seconds> AUTH_VERIFY_USER_TOKEN=<a signed-in user's access token> pnpm auth:verify` exits 0 with 0 failed and nothing skipped. Use a short-lived test account's token, and do not paste it into shared logs.
- [ ] As that test account, request an email change to an inbox you control: nothing arrives.
- [ ] Submit one `/login` token twice (browser devtools, replay the request): the second answer is "The security check didn't go through."
- [ ] One new owner and one existing owner sign in end to end through `/login`, with the production SMTP transport.
- [ ] The results, the GoTrue version and the date are recorded here and in STATUS.

## Production configuration still needed

| Item | Where |
|---|---|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`: the `/login` widget, allowed hostname the production domain only (no preview or development hostnames). The server accepts a token only when Cloudflare names exactly the host of `NEXT_PUBLIC_SITE_URL`, so `www` versus the bare domain must match | App environment |
| `SUPABASE_AUTH_CAPTCHA_SECRET`: Cloudflare's always-fail test key `2x0000000000000000000000000000000AA`, with `[auth.captcha]` enabled (it closes the public Auth endpoints); the send-email hook `public.discard_auth_email` enabled | Hosted Supabase Auth |
| Public sign-up off, email provider off, anonymous sign-ins off, phone and OAuth providers off, `otp_expiry` 3600, `token_verifications` sized for launch; `enable_confirmations` may stay at the hosted default, because no public sign-up remains | Hosted Supabase Auth (`supabase config push` or the dashboard) |
| A rate rule for `/login` posts at the host; if a Content Security Policy is added later, it allows `challenges.cloudflare.com` | Host, ticket 66 |
| `ABUSE_HMAC_SECRET` (long random value) | App environment |
| SMTP provider, DNS (SPF, DKIM, DMARC), `MAIL_FROM` and the production transport (DP-29) | Owner choice, then a small transport ticket |
| `NEXT_PUBLIC_SITE_URL` on the approved domain (D-001) | App environment |
| MFA TOTP enrolment and verification on (`[auth.mfa.totp]`), `max_enrolled_factors = 1`, phone and WebAuthn factors off; each preview deployment's `NEXT_PUBLIC_SITE_URL` set to its own origin (the admin refusal page is fetched from it); migration `20261031230000_staff_factors.sql` applied (its foreign key to `auth.mfa_factors` and the grant to `supabase_auth_admin` are verified locally only); then `tests/integration/staff-mfa.test.ts`'s refusals (`insufficient_aal` at AAL1, an unregistered factor refused) checked once against the hosted project, and `pnpm roles setup-code` and `reset-mfa` tried once on a test account over the hosted `postgres` connection | Hosted Supabase Auth, ticket 66 |
| Host overwrites `x-forwarded-for`; access-log retention; the privacy notice names Cloudflare Turnstile | Tickets 66, 61 and 60 |
