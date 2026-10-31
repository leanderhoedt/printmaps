# Owner sign-in: flow, limits and mail

Ticket 07, FR-024, FR-047, FR-051.1, docs/03 "Authentication", docs/05, D-037. Visitors never need an account. Shop owners sign in with a one-time email link. Claims (ticket 33), roles (ticket 10) and MFA (ticket 16) build on this.

## Flow

1. `/login` posts the address to the Server Action `requestLink` (`app/login/actions.ts`). The address is trimmed, lower-cased and checked: at most 254 characters, `name@domain.tld`. Supabase Auth checks it again.
2. The rate limit is taken (below).
3. Supabase Auth's admin API makes a one-time link (`generateLink`, type `magiclink`). An unknown address gets an unconfirmed account through the same call. If the mail then cannot be sent, that new account is deleted again, so an address nobody used leaves no account.
4. The link, `NEXT_PUBLIC_SITE_URL/auth/callback?token_hash=…&type=…&email=…`, goes out through the configured `MailTransport` (`lib/mail/transport.ts`). Supabase Auth sends no mail of its own: its email provider is off (below).
5. The page says "Check your inbox." only after the transport accepts the mail. Any other outcome (transport, Auth API, rate-limit store, missing configuration) shows "We couldn't send the email. Nothing was sent." (COPY §8, FR-047). The server log names the failed step, never the address.
6. Opening the link shows "Finish signing in … as {email}" and changes nothing, because mail scanners open links too.
   - Its Sign in button posts to the Server Action `confirmSignIn`, which checks the origin and spends the token (`verifyOtp`).
   - The verified user must have the address the page showed. If not, the visitor is signed out again, so a link made for someone else's account cannot sign anyone in silently.
   - It then continues to a same-site path (`lib/auth/redirect.ts`).
   - A missing, bad, expired or used token goes to `/login?link=invalid`.
   - The page loads nothing from other sites and sends no referrer. The link carries the address so the page can show it. Platform access logs and browser history therefore hold it; ticket 61 sets their retention, and ticket 66 checks it.
7. Signing out ends the session in Supabase Auth and clears the cookies.

The link expires after 60 minutes (`otp_expiry = 3600`, COPY §8) and works once. A newer link for the same address replaces the older one, so a failed "Send again" leaves the earlier link dead too. "Nothing was sent" stays true.

## Supabase Auth settings (`supabase/config.toml`; the hosted project must match)

| Setting | Value | Why |
|---|---|---|
| `[auth] enable_signup` | `false` | The public API cannot create accounts. Only the server does, through the admin API |
| `[auth.email] enable_signup` | `false` | The email provider is off: no password sign-up or sign-in, and no Supabase-sent mail |
| `[auth.email] otp_expiry` | `3600` | "It expires in 60 minutes" |
| `[auth.email] enable_confirmations` | `false` | Not used: no public sign-up remains |

Without these settings, anyone could `POST /auth/v1/signup` an address they do not own and get an auto-confirmed session. Tested in `tests/integration/sign-in.test.ts`: no session, no account and no mail through the public API. The launch checklist (ticket 66) compares the hosted settings with this table.

**Residual, owner decision (D-037):** GoTrue's `POST /auth/v1/otp` with `create_user: false` still answers known and unknown addresses differently ("Email logins are disabled" or "Signups not allowed for otp"). It sends nothing and creates nothing, but it lets someone test whether an address has an account. Supabase Auth's built-in CAPTCHA protection (Turnstile or hCaptcha) closes it: our flow uses the admin API, which needs no CAPTCHA. This needs a provider choice. Until then, GoTrue's per-IP limit on sign-in endpoints (`[auth.rate_limit] sign_in_sign_ups`) slows such probing.

## No account enumeration in our flow

Known and unknown addresses get the same answer ("Check your inbox. We sent a sign-in link to {email}."), the same rate limits and the same failure message. Tests: `tests/integration/sign-in.test.ts`. The remaining difference is timing: creating an account takes a few milliseconds longer. The mail itself goes only to the address's owner.

## Rate limits

Counted in Postgres (`take_sign_in_slot`, migration `20261031170000_sign_in_rate_limit.sql`), so the limits hold across server instances. In any rolling hour:

| Key | Limit |
|---|---|
| Email address | 5 links |
| Client IP (`x-forwarded-for`, first entry) | 20 links |

- Over a limit, nothing is sent and the page says when to try again: "Too many sign-in requests. Nothing was sent. Try again in 42 minutes." (COMPONENT-STATES §6).
- Keys are HMAC-SHA-256 fingerprints of `email:<address>` and `ip:<address>`, keyed with the server secret `ABUSE_HMAC_SECRET` (FR-051.1), never the values themselves. Rows older than an hour are deleted on every call; the scheduled purge is ticket 61.
- Only the service role can read the table or call the function (D-037).
- The IP is the first `x-forwarded-for` entry. Vercel overwrites that header, so clients cannot choose it there. Behind any other host the per-IP limit can be bypassed, which ticket 66 checks.
- Trade-off: anyone can use up an address's 5 links for an hour, which locks that owner out for the hour and replaces their pending link. A per-address limit always allows this; it is the price of not mailing an address without limit.
- "Send again" waits 60 seconds and shows the countdown (COMPONENT-STATES §5).
- Supabase Auth limits token checks per IP (`token_verifications`, 30 per 5 minutes). Our server makes those checks, so at scale this limit applies to the server's IP. Raise it in the hosted project before launch traffic (ticket 66).

## Sessions

- `@supabase/ssr` keeps the session in cookies: httpOnly, `SameSite=Lax`, and `Secure` whenever `NEXT_PUBLIC_SITE_URL` is https (`lib/auth/server.ts`).
- Server code reads the user with `verifiedUser()`, which asks Supabase Auth to verify the token (`getUser`). It never trusts client-supplied claims. Tested: a forged cookie signs nobody in (e2e), and a forged or revoked token is rejected (integration).
- Proxy refreshes the session on `/login` (and later on owner routes), because a Server Component cannot write cookies.
  - A response that sets session cookies carries `Cache-Control: private, no-store`, so no shared cache keeps it (tested).
  - Proxy is not an authorisation boundary: pages and actions verify the user themselves (D-034).
- Public pages never read the session, so visitors get no cookie (e2e).
- Auth, database and mail calls give up after 5 seconds (ADR-0007 F8).

## Mail

- `MailTransport` has one method, `send(mail)`, which resolves to `{ ok: true }` or `{ ok: false, reason }` and never throws.
  - `LocalInbox` delivers to the local stack's Mailpit through its HTTP API (`LOCAL_INBOX_URL`, set by `pnpm db:env`; local and tests only). It has a 5-second timeout.
  - `FakeTransport` accepts, rejects or times out, for tests.
  - Without a configured transport every send fails truthfully.
  - Production needs the approved provider (DP-29). Its transport implements the same contract and passes the same contract tests (`tests/integration/sign-in.test.ts`).
- Every transactional mail is built with `transactional()` (`lib/mail/templates.ts`). It has its COPY §11 subject and ends with the COPY §9 footer.
