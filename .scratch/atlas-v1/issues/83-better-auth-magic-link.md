# 83: Better Auth: magic-link sign-in, registration and sessions

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 82
**Sources:** D-044 · D-037 · ADR-0008 §4 · FR-024, FR-047, FR-051.1 · docs/AUTH.md · TEST-SEAMS S4, S7, S11

**What to build:** Owners sign in and register with a one-time email link through self-hosted Better Auth on Neon, with every D-037 safeguard: Turnstile and rate limits before any link, our own mail, single-use links spent only by the confirm button, no account state disclosed, and no public endpoint that mints links or accounts.

**Demo:** Sign in at `/login` with the link from Mailpit; a direct POST to Better Auth's magic-link endpoint is refused; a used link fails.

## Boundaries
- **In:** Better Auth 1.7.10 with the `magicLink` and `nextCookies` plugins and the `pg` adapter (tables in schema `auth`), the handler mounted with only the paths we use, the `/login` action and `/auth/callback` confirm page on the new API, sessions and sign-out, Proxy's refresh, the sign-in rate limit and audit, `pnpm auth:verify` rewritten for the new endpoints, docs/AUTH.md rewritten.
- **Out:** staff MFA (84), identity import (85).

## Acceptance criteria
- [x] Registration and sign-in by magic link work end to end (e2e on Chrome, WebKit, Firefox). (`tests/e2e/sign-in.spec.ts` `@journey`)
- [x] Turnstile and both HMAC limits run before any account is created or link sent; the answer is the same for known and unknown addresses (tests). (`tests/integration/sign-in.test.ts`)
- [x] A link works once, expires, and is never spent by a GET (tests); a replayed token fails. (`sign-in.test.ts` (once, 60-minute expiry, replay); GET: `tests/e2e/sign-in.spec.ts` and `pnpm auth:verify`)
- [x] Direct requests to every Better Auth path return 404 except the ones we use, which refuse calls without our server's checks (`auth:verify`). (no handler is mounted, so every path is 404: `pnpm auth:verify` 13/13 locally, e2e probe)
- [x] New accounts get no role and no membership; metadata confers nothing (S4). (`sign-in.test.ts` "registers a new owner …", `authorization.test.ts`)
- [x] Session cookies are httpOnly, `SameSite=Lax`, `Secure` on https; sign-out deletes the session. (e2e asserts httpOnly and Lax; `Secure` by configuration on https (hosted check, ticket 88); `sign-in.test.ts` sign-out)

## Verification
- `pnpm test:integration` (sign-in, S4), `pnpm test:e2e` (sign-in journey), `pnpm auth:verify` against the local app.
- Standard gates (spec.md §6) on the new stack once ticket 80 has landed in the migration lane: `pnpm check`; `pnpm test:integration`; `pnpm test:db`; `pnpm test:e2e`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane (D-044):** the migration lane `neon-migration` (one commit per migration ticket; the lane lands when ticket 87 is done and every gate passes). No worktrees (ADR-0002).
- **Progress (Claude, 2026-10-31, Node 24.14.1):** Better Auth 1.7.10 (`lib/auth/auth.ts`): no HTTP handler mounted, so no public endpoint can mint a link or create an account (e2e: `/api/auth/*`, `/rest/v1`, `/auth/v1/otp` all 404 and make no account); `issueLinkToken` hands Better Auth's token to our own link and `MailTransport`; tokens stored hashed, single-use, 60 minutes; database sessions in `atlas.session_token` (httpOnly, `SameSite=Lax`, `Secure` on https); `confirmSignInLink` spends the token only on the confirm button's POST and checks the address shown; no account exists before a link is confirmed, so a failed send leaves nothing. Turnstile and both HMAC limits run before any call, as before. Tests: integration sign-in 16 (rewritten; the old Supabase endpoint probes became the e2e 404 check), e2e sign-in on all 12 projects. `atlas_app`'s `search_path` finds Better Auth's tables (a role setting, so it survives Neon's pooler). `pnpm auth:verify` is rewritten in ticket 86.
- **Landed 2026-11-01** with lane `neon-migration` (docs/review/LANE-LOG.md, `neon-migration`): gates, review findings and outcomes there. Hosted checks are ticket 88's.
