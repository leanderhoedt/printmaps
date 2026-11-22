# Sign-in: design, safeguards and production configuration

Tickets 07, 16, 83 and 84; D-037, D-043, D-044, D-046; ADR-0008. FR-024, FR-047, FR-051.1, FR-053, docs/03 "Authentication", docs/05. Visitors never need an account. Shop owners register and sign in with a one-time email link; editors and admins add an authenticator code. Claims (tickets 33, 39) build on this.

Since 2026-10-31 sign-in runs on **self-hosted Better Auth 1.7.10** on the project's own Postgres (Neon), replacing Supabase Auth (D-044, ADR-0008). Neon's Managed Better Auth was checked first and cannot meet the requirements yet: no MFA, no CAPTCHA, and link-minting endpoints that are public.

## Requirements and how they are met

| Requirement | Design |
|---|---|
| Public owner onboarding, end to end, no manual provisioning | Anyone enters an address on `/login`; the confirmed link creates the account, verified, and signs the owner in |
| Verified email, passwordless | An account exists only once its link is confirmed (`emailVerified`). Password sign-up and sign-in are off |
| New users get no ownership, editor or admin privileges | A new account has no role and no membership; roles and memberships live in tables only the operator role can write (FR-053.1, docs/ROLES.md). Profile fields confer nothing (integration tests) |
| A claim is reviewed before management rights | **Planned, release-blocking:** tickets 33 and 39. No claim exists yet, so nothing grants management rights |
| Generic responses | Known and unknown addresses get the same answers, limits and failures |
| Abuse protection | Turnstile on our form; per-address and per-IP limits; single-use links spent by POST; **no Better Auth endpoint served at all** |
| Public auth endpoints protected, not only the interface | There are none: Better Auth runs inside the server, with no HTTP handler mounted (tested over HTTP: `/api/auth/*`, `/rest/v1`, `/auth/v1/otp` answer 404 and create nothing) |
| Server-side authorisation; least-privileged database | Sessions are read from the database on every check; the server queries as `atlas_app` and Better Auth as `atlas_auth`, which reaches only its own tables (ADR-0008 "Blast radius"); RLS and the projection owner stay (D-034) |
| No privileged credentials in client code | Database URLs, `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, the Turnstile secret and `ABUSE_HMAC_SECRET` are read only in server-only modules; the e2e bundle scan checks every one |

## Flow

1. `/login` posts the address and the Turnstile token to the Server Action `requestLink` (`app/login/actions.ts`). Next.js checks the request's origin.
2. The address is trimmed, lower-cased and checked (at most 254 characters).
3. The Turnstile token is checked with Cloudflare (`lib/auth/captcha.ts`) before anything is counted or sent.
4. The rate limit is taken (below).
5. Better Auth mints a one-time token (`issueLinkToken`, `lib/auth/auth.ts`). It is stored hashed, expires in 60 minutes and works once. No account is made yet.
6. Our server builds `NEXT_PUBLIC_SITE_URL/auth/callback?token=…&email=…` and sends it through our `MailTransport`. *(Ticket 33: `/login?next=…` adds `&next=…` when the value is a same-site path (`safeNext`, `lib/auth/redirect.ts`), so a claim continues at its evidence step; the confirm action checks it again before redirecting, and a signed-in visitor on `/login?next=…` goes straight there.)* "Check your inbox." appears only after the transport accepts the mail; otherwise "We couldn't send the email. Nothing was sent." (FR-047). An unsent token simply expires.
7. Opening the link shows "Finish signing in … as {email}" and changes nothing (mail scanners open links). The Sign in button posts to `confirmSignIn`, which spends the token (`magicLinkVerify`), creates the account on first use and starts the session. The verified address must be the one shown, otherwise the new session is ended. A wrong, used or expired token leads to `/login?link=invalid`. The page loads nothing from other sites and sends no referrer.
8. Signing out deletes the session and clears its cookie.

## Bot protection

The widget on `/login` (`components/auth/turnstile-field.tsx`) adds `cf-turnstile-response`; the Server Action checks it with Cloudflare's siteverify (secret, token, client IP; the answer must be `success` for our own hostname; 5-second timeout; fails closed). Without `TURNSTILE_SECRET_KEY` every request fails, except in the labelled local demo (`DEMO_MODE=true` with a local site and local databases), which skips the check offline. There is no second layer to protect: no auth endpoint exists outside our Server Actions.

**Not covered by tests:** the real widget cannot run offline; ticket 66 checks it by hand (a sign-in, a retry after a refusal, "Send again"). Turnstile processes the visitor's IP and browser signals at Cloudflare, so the privacy notice says so (ticket 60).

## Account enumeration

- Known and unknown addresses get the same answer, limits and failures (integration tests). A request creates no account for either, so the request path does the same work for both; only the mail's recipient differs, and only that recipient sees it.
- There is no public auth API to probe (tested over HTTP).
- **Owner decision (D-037):** a documented low-severity residual is acceptable once the safeguards are verified on the hosted deployment ("Verification" below).

## Rate limits

Counted in Postgres (`take_sign_in_slot`), so they hold across server instances. In any rolling hour: 5 links per address, 20 per client IP (the platform's own header when `CLIENT_IP_HEADER` names one, otherwise the last `x-forwarded-for` entry: the nearest proxy's, which a client cannot forge behind a proxy that appends or overwrites; `next start` exposed directly is not supported; ticket 64 F2). Over a limit nothing is sent and the page says when to try again. Keys are HMAC-SHA-256 fingerprints keyed with `ABUSE_HMAC_SECRET` (FR-051.1). Only `atlas_app` may call the function. Vercel overwrites `x-forwarded-for`, so the last entry is the client; behind more than one proxy set `CLIENT_IP_HEADER` to the platform's own header, or every client shares one limit (LAUNCH-CHECKLIST A step 14 checks it on staging). Anyone can use up an address's 5 links for an hour; every per-address limit allows that. Staff authenticator codes use the same counter with their own keys: 5 tries an hour per account, 20 per address.

## Sessions

- Better Auth database sessions (`auth.session`) in an httpOnly, `SameSite=Lax` cookie `atlas.session_token`, `Secure` (and `__Secure-` prefixed) on https; 7 days, refreshed daily. Every check reads the session row, so sign-out and the operator's reset take effect at once.
- `verifiedUser()` (`lib/auth/server.ts`) and the staff check read the session through Better Auth; nothing from the browser is trusted. Tested: a forged cookie and a signed-out session sign nobody in.
- Public pages never read the session, so visitors get no cookie (e2e, `pnpm auth:verify`).
- **Editors and admins (D-043):** every `/admin` page, Server Action and Proxy decision reads `lib/auth/staff.ts`: the session, roles from `role_assignments`, a TOTP factor registered with an operator's one-time set-up code, and a step-up recorded for *this* session; 12 hours from sign-in, then Proxy ends the session. TOTP is ours (`lib/auth/totp.ts`; secrets sealed with AES-256-GCM, `lib/auth/secret-box.ts`; a code works once). Non-staff get the ordinary 404; staff without a factor get 403; when the staff check cannot read the database, 503 (D-046). Recovery: docs/ROLES.md.

## Mail

`MailTransport.send(mail)` resolves to `{ ok: true }` or `{ ok: false, reason }` and never throws. `SmtpTransport` (nodemailer) sends through `SMTP_HOST`: locally the stack's Mailpit (no TLS), in production the provider (DP-29) with TLS 1.2+ required: implicit on 465, STARTTLS on any other port, never plain text. A failure resolves with the error's code only, and every failure is reported to monitoring (`mail_failed`, no address). `FakeTransport` is for tests. Without `SMTP_HOST` and `MAIL_FROM` every send fails truthfully, and a deployment build refuses to start (ticket 66). Templates (`lib/mail/templates.ts`, COPY §11): one plain-text template per purpose, each ending with the PREPTA footer and nothing else of PREPTA's. Better Auth sends no mail of its own: its only mail hook hands the token to our code.

## Verification (D-037 conditional acceptance)

The owner accepts "a documented low-severity residual account-enumeration risk when the safeguards are working, but not an unverified protection mechanism". The answers, on the Better Auth design:

1. **Accounts are created** only by confirming a link (`confirmSignIn` → `magicLinkVerify`); no endpoint creates them. Verified locally (integration, e2e).
2. **Links are delivered** by our server through our `MailTransport`; Better Auth only mints the token. Verified locally (Mailpit). Production delivery: PENDING (DP-29).
3. **One Turnstile widget**, on `/login`; no second CAPTCHA, because there is no second set of endpoints.
4. **Direct requests to auth endpoints** answer 404 and create nothing: `pnpm auth:verify` (13 checks) and the e2e test. Local result 2026-10-31: 13/13 ok against a production build.
5. **A Turnstile token cannot be reused:** Cloudflare answers `timeout-or-duplicate` for a replayed or expired token and our verifier refuses any `success: false` (integration test with a stand-in siteverify); the limits are counted after the check and hold on their own.
6. **Link tokens cannot be replayed:** Better Auth consumes a token atomically on first use; a second use fails (integration test); tokens are stored hashed.
7. **New and existing users** get identical answers.
8. **Privileged functions stay on the server:** Better Auth's API is callable only from server code; the operator's functions need `atlas_operator`, a connection the app never has.

**Hosted: PENDING** (ticket 88, needs the Neon project and a deployment). Before the production authentication release gate, on the deployment:
- [ ] `AUTH_VERIFY_URL=<deployment origin> pnpm auth:verify` exits 0 with 0 failed (behind deployment protection, with `VERCEL_AUTOMATION_BYPASS_SECRET` in the shell).
- [ ] One new owner and one existing owner sign in end to end through `/login`, with the production SMTP transport and the real Turnstile widget.
- [ ] Submit one `/login` request twice with the same Turnstile token (devtools replay): the second says "The security check didn't go through."
- [ ] An editor enrols with a set-up code, signs out, signs in again and enters a code; a reset with `pnpm roles reset-mfa` ends the session at once.
- [ ] Results, the Better Auth version and the date recorded here and in STATUS.

## Production configuration still needed

| Item | Where |
|---|---|
| `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP`, `DATABASE_URL_AUTH` (pooled Neon connection strings for `atlas_public`, `atlas_app` and `atlas_auth`), `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ABUSE_HMAC_SECRET` | App environment (ticket 88) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`; allowed hostname the production domain only | App environment |
| `NEXT_PUBLIC_SITE_URL` on the approved domain (D-001); each preview deployment's set to its own origin (the admin refusal page is fetched from it) | App environment |
| SMTP provider, DNS (SPF, DKIM, DMARC), `MAIL_FROM` and the production transport (DP-29) | Owner choice, then a small transport ticket |
| A rate rule for `/login` posts at the host; the Content Security Policy (next.config.ts) allows `challenges.cloudflare.com` for scripts and frames, verified with the real widget on staging | Host, ticket 66 |
| Host overwrites `x-forwarded-for`; access-log retention; the privacy notice names Cloudflare Turnstile | Tickets 66, 61 and 60 |
