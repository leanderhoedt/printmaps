# Owner sign-in: design, safeguards and production configuration

Ticket 07 and D-037, final design (2026-10-31). FR-024, FR-047, FR-051.1, docs/03 "Authentication", docs/05. Visitors never need an account. Shop owners register and sign in with a one-time email link. Claims (ticket 33), roles (ticket 10) and MFA (ticket 16) build on this.

## Requirements and how they are met

| Owner requirement (2026-10-31) | Design |
|---|---|
| Public shop-owner onboarding works end to end, with no manual provisioning | Anyone enters an address on `/login`. The server creates the account automatically on the first link request, and the link signs the owner in |
| Verified email, passwordless | The account's address is confirmed only when its link is used (`email_confirmed_at`). There are no passwords: password sign-up and sign-in are off |
| New users get no ownership, editor or admin privileges | A new account has only Supabase's default `app_metadata` (`provider: email`), and with its own session it cannot change any listing (integration test). **Planned, release-blocking:** roles and shop memberships in tables that no application role can write, with user metadata conferring nothing (ticket 10) |
| A claim is reviewed and approved before management rights | **Planned, release-blocking:** a signed-in user starts a claim, which stays `pending` and grants nothing; only an editor's decision grants a membership (tickets 33 and 39; the tests the owner asked for are handed to them). No claim exists yet, so nothing can grant management rights today |
| Generic responses | Known and unknown addresses get the same answers, limits and failures (below) |
| Abuse protection, rate limits, safeguards | Turnstile on our form and on Supabase Auth's own endpoints; per-address and per-IP limits; single-use links spent by POST; Supabase's per-IP limits |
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

## Bot protection: Cloudflare Turnstile on two layers

| Layer | Where | Without configuration |
|---|---|---|
| Our `/login` form | The widget (`components/auth/turnstile-field.tsx`, invisible unless Cloudflare needs an interaction) adds `cf-turnstile-response`. A fresh widget is rendered after every answer, because a token can be checked once. The Server Action checks the token with Cloudflare's siteverify (`TurnstileVerifier`: secret, token and client IP; the answer must be `success` for our own hostname; 5-second timeout; fails closed) | Without `TURNSTILE_SECRET_KEY` every request fails closed. The only exception is the labelled local demo: `DEMO_MODE=true` with a local site and a local database, read at request time. It skips the check so local work and tests run offline. Ticket 06 also makes builds refuse demo mode for anything but a local site and database |
| Supabase Auth's own endpoints (`/signup`, `/otp`, `/magiclink`, `/token` with a password, `/recover`, `/resend`) | `[auth.captcha]` with provider `turnstile` in `supabase/config.toml`, with a **dedicated widget** whose site key is never deployed. The app never calls these endpoints, so nobody needs a token for them, and a token solved on `/login` belongs to the other widget and is refused here | Locally, `pnpm db:start` uses Cloudflare's documented always-pass test secret, and requests without a token still fail. The hosted project needs the dedicated widget's secret |

Our server's admin calls (`generateLink`), link verification and session refresh need no CAPTCHA. Turnstile processes the visitor's IP and browser signals at Cloudflare, so the privacy notice must say so (ticket 60).

**Not covered by tests:** the browser widget cannot run offline, so the e2e suite uses the local demo exception. Before launch, ticket 66 checks the real widgets by hand: a sign-in, a retry after a refused request, and "Send again".

**Failed checks are not counted by our limits:** the CAPTCHA is checked before the rate limit, so requests without a valid token cost us one Cloudflare call each and nothing else. A rate rule at the host (ticket 66) bounds that.

## Account enumeration: what holds, and what does not

- **Our form:** known and unknown addresses get the same answer, the same rate limits and the same failure messages (integration tests). The remaining difference is timing: creating an account takes a few milliseconds longer. The mail itself goes only to the address's owner.
- **Supabase Auth's public API:** every call without a valid Turnstile token fails with the same `captcha_failed` before any address is looked up (integration test). Only past that check does `/otp` with `create_user: false` answer known and unknown addresses differently: "Email logins are disabled" or "Signups not allowed for otp". That is GoTrue's behaviour, not ours.
- **With a dedicated, undeployed widget for Supabase Auth** (production configuration below), no page of ours mints tokens for those endpoints. Cloudflare's hostname rules keep the site key from working anywhere else. This removes the practical way to reach that `/otp` check, but it rests on Cloudflare's controls and on keeping that widget undeployed. It is not a property of GoTrue.
- **Stated plainly:** a CAPTCHA slows automated probing; it does not make enumeration impossible. If the Supabase Auth widget were the one `/login` uses, every solved `/login` token could be spent on `/otp` instead. Supabase's per-IP limit on sign-in endpoints (`[auth.rate_limit] sign_in_sign_ups`, 30 per 5 minutes) bounds what remains. **Owner decision (D-037):** accept this residual with the dedicated widget (recommended), or remove it fully by making Supabase Auth reachable only through our server, which is a larger architecture change.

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

## Mail

- `MailTransport` has one method, `send(mail)`, which resolves to `{ ok: true }` or `{ ok: false, reason }` and never throws.
  - `LocalInbox` delivers to the local stack's Mailpit (`LOCAL_INBOX_URL`; local and tests only).
  - `FakeTransport` is for tests.
  - Without a configured transport every send fails truthfully. Production email stays off until the SMTP provider is chosen (DP-29); its transport implements the same contract and passes the same contract tests.
- Templates (`lib/mail/templates.ts`, COPY §11) have one plain-text template per purpose: sign-in, nomination received, claim received, claim approved, claim not approved, correction received, and profile live.
  - Each has its own subject and body, and ends with the footer "Print Shop Atlas is a free print-industry resource by the team behind PREPTA."
  - PREPTA appears only in that footer, and no template contains marketing.
  - A shop name can never add a line to a subject.

## Production configuration still needed

| Item | Where |
|---|---|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`: widget 1, allowed hostname the production domain only (no preview or development hostnames). The server accepts a token only when Cloudflare names exactly the host of `NEXT_PUBLIC_SITE_URL`, so `www` versus the bare domain must match | App environment |
| `SUPABASE_AUTH_CAPTCHA_SECRET`: widget 2, dedicated to Supabase Auth, its site key never deployed, with `[auth.captcha]` enabled | Hosted Supabase Auth |
| Public sign-up off, email provider off, anonymous sign-ins off, phone and OAuth providers off, `otp_expiry` 3600, `token_verifications` sized for launch; `enable_confirmations` may stay at the hosted default, because no public sign-up remains | Hosted Supabase Auth (`supabase config push` or the dashboard) |
| A rate rule for `/login` posts at the host; if a Content Security Policy is added later, it allows `challenges.cloudflare.com` | Host, ticket 66 |
| `ABUSE_HMAC_SECRET` (long random value) | App environment |
| SMTP provider, DNS (SPF, DKIM, DMARC), `MAIL_FROM` and the production transport (DP-29) | Owner choice, then a small transport ticket |
| `NEXT_PUBLIC_SITE_URL` on the approved domain (D-001) | App environment |
| Host overwrites `x-forwarded-for`; access-log retention; the privacy notice names Cloudflare Turnstile | Tickets 66, 61 and 60 |
