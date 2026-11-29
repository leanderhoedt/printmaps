# 66: Production readiness without deploying

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-human
**Blocked by:** 02 (Offline setup, CI and quality gates), 64 (Security verification)
**Sources:** FR-050, FR-047 · docs/06 (CI matrix, monitoring and incident response, launch sequence steps 3–5) · docs/03 config and environment · docs/05 go-live sign-offs 3–4 · IMPLEMENTATION-PATH §3 (provider blockers)

**What to build:** Everything needed to deploy safely is prepared and verified locally, and nothing is deployed until the owner approves.

**Demo:** Run a production build with a missing variable; read the runbook and the restore-drill record.

## Boundaries
- **In:** Environment validation at build and start (required variables, `DEMO_MODE` false, service key server-only, `CONTACT_EMAIL`, `NEXT_PUBLIC_MAP_STYLE_URL`); documented hosted Supabase and Vercel setup (EU region pending); a monitoring and error-reporting adapter with PII redaction (route errors, auth errors, database latency, tile errors, failed emails); `docs/operations/RUNBOOK.md` (severity levels, first responder, rollback, backup restore drill, data deletion); configured rate limits; a staging plan with synthetic data only; the deployment checklist.
- **Out:** Production deployment and purchasing services (owner approval).

## Owner blockers
- Production only: hosting region (DP-28), SMTP provider (DP-29), tile provider (DP-16), Supabase and Vercel projects, domain (D-001), git remote. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] A production build fails for each missing or invalid required variable (tests).
- [x] Runbook and checklist exist; a backup restore drill is rehearsed locally and recorded.
- [x] The monitoring adapter redacts personal data (test).
- [x] No deployment happens.

## Verification
- Build-guard tests; drill record in STATUS.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from the e2e skip inventory (Claude, 2026-10-31, `docs/review/E2E-SKIPS.md`):** on staging, run the once-only e2e checks against the production build: S6 (404 identity, `no-store`, RSC and HEAD), the service-role bundle scan, favicon and chrome-link wiring, and the press downloads.
- **Hand-off from ticket 17 (Claude, 2026-10-31):** the checklist confirms that every feature `/about` and `/methodology` describe exists before launch: suggesting a shop, claims, search and ranking, the evidence labels, and the correction, report and removal forms. Otherwise the pages are edited first. Only the forms are marked "being built" today.
- **Copy accuracy (Claude, 2026-11-13):** the "being built" note is gone (the forms are live). About and Methodology now say no licensed data has been imported yet: fixed text, so the launch check removes those two sentences once the first batch is approved (`docs/review/COPY-OWNER-APPROVAL-2026-11-10.md`, "Update 2026-11-13").
- **Hand-off from ticket 07 (Claude, 2026-10-31):** the checklist compares the hosted Supabase Auth settings with docs/AUTH.md: sign-up off, email provider off, `otp_expiry` 3600, and `token_verifications` raised for launch traffic. It also confirms that the host overwrites `x-forwarded-for` (or the per-IP limit moves to a header the host sets), and that `ABUSE_HMAC_SECRET` and the mail transport are configured.
- **Launch blocker from ticket 07 (D-037):** the hosted D-037 verification (owner's conditional acceptance, 2026-10-31). *Revised 2026-10-31:* Supabase Auth's public endpoints are closed with Cloudflare's always-fail test secret, which removes the `/otp` existence check for every client; there is no second widget (docs/AUTH.md "Hosted verification"). Also: the platform's access-log retention covers the sign-in link URL, which carries the address (docs/AUTH.md).
- **Hand-off from D-037 (Claude, 2026-10-31):** the production configuration table in docs/AUTH.md: the Turnstile keys for `/login`, Supabase Auth's `[auth.captcha]` with the always-fail test secret, the send-email hook, the Auth settings, `ABUSE_HMAC_SECRET`, the SMTP transport (DP-29) and `NEXT_PUBLIC_SITE_URL`.
- **Hand-off from D-037 review (Claude, 2026-10-31):**
  - Check the real `/login` Turnstile widget by hand: a sign-in, a retry after a refused request, and "Send again". The widget cannot run in the offline tests.
  - Add a host rate rule for `/login` posts.
  - Confirm the `/login` widget allows only the production hostname, and that Supabase Auth's CAPTCHA secret is exactly `2x0000000000000000000000000000000AA` (`pnpm auth:verify` cannot read the secret: a real secret for another widget would pass its probes too).
- **Hand-off from D-037 (Claude, 2026-10-31):** the production authentication release gate includes the hosted checklist in docs/AUTH.md "Hosted verification": the always-fail Auth CAPTCHA secret and the send-email hook confirmed in the dashboard, `pnpm auth:verify` against the hosted project with 0 failed and nothing skipped, a replayed `/login` token refused, and one new and one existing owner signed in end to end over production SMTP.
- **Hand-off from ticket 16 (Claude, 2026-10-31):** on the hosted project, turn on MFA TOTP, apply `20261031230000_staff_factors.sql` (check the foreign key to `auth.mfa_factors` and the grant and policy for `supabase_auth_admin` are accepted), run `staff-mfa.test.ts`'s refusals once against it, and try `pnpm roles setup-code` and `reset-mfa` on a test account (docs/AUTH.md).
- **Hand-off from ticket 16, review pass 2:** also set `max_enrolled_factors = 1` on the hosted project and each preview's `NEXT_PUBLIC_SITE_URL` to its own origin; and make sure `supabase/seed.sql` (fixture accounts, U-ADMIN's factor with a public TOTP secret) can never run against production, Supabase Branching or `db reset --linked` included (extend ticket 06's data guard to auth fixtures).
- **Hand-off from ticket 88 (Claude, 2026-11-06):** the Neon `dev` branch is verified (docs/review/NEON-CUTOVER.md). Left for production readiness: browser sign-in and staff MFA with real Turnstile keys and the SMTP provider on a deployment (docs/AUTH.md hosted checklist, `AUTH_VERIFY_URL=<deployment> pnpm auth:verify`), the production branch and its role passwords, the holder of the operator credentials, and NEON-CUTOVER §§4–5.
- **Hand-off from ticket 61 (Claude, 2026-11-09):** activate the retention job on the hosting: `vercel.json` schedules `GET /api/cron/retention` hourly (`17 * * * *`; Vercel's Hobby plan allows crons at most once a day and refuses a more frequent schedule, so use a plan with hourly crons or another scheduler; a daily run would let a fingerprint live up to 25 hours instead of about 2); set `CRON_SECRET` (a long random value) in the deployment; check one run's counts in the logs; set access-log retention (sign-in links carry an address until spent).
- **Hand-off from ticket 92 / D-059 (Claude, 2026-11-09):** the restore drill runs the privacy steps in docs/operations/RETENTION.md "Backups and branches": restore into a new branch; export the decisions, hashes, town-only marks and scrubbed text made since the restore point; write them into the branch and check the listings; only then make it live.
- **Built (Claude, 2026-11-15), main `41b5646e`, `a6633a4e`:** `lib/deployment-env.ts` (a deployment build or server refuses each missing or invalid required variable; tested), `lib/monitoring.ts` and `instrumentation.ts` (every server error Next.js captures as one redacted JSON line; tested; the app's other log lines move to it when a provider is chosen), `docs/operations/RUNBOOK.md`, `docs/operations/LAUNCH-CHECKLIST.md` (no hosted check ticked). **Restore drill rehearsed locally (2026-11-15):** `pg_dump -Fc` then `pg_restore` into `atlas_restore_drill_20261115`: row counts, 214 policies, 138 functions, 17 published rows and pgTAP (68) equal; recorded in RUNBOOK and STATUS. No deployment. Review: no critical or high; 4 mediums fixed (redaction gaps, docs that said the adapter was not built, the lane's order after 98/99, the wiring stated honestly).
  - **Done (Claude, 2026-11-15)** for what can be done without production; the hosted plans A–J in LAUNCH-CHECKLIST stay the owner's (Gate C, ticket 68).
- **Not built from the In list (Claude, 2026-11-15, records review):** monitoring of auth errors, database latency, tile errors and failed mails: the adapter exists, but 29 `console.error` sites in `lib`, `app` and `components` are not routed through it yet, and that wiring waits for a provider; rate limits are platform rules (LAUNCH-CHECKLIST J). The ticket was started before its blocker 64 was done. The acceptance criteria are met; these stay launch items in STATUS.
- **Status back to ready-for-agent (Claude, 2026-11-15, records review):** the acceptance criteria are met, but the In list's monitoring of auth errors, database latency, tile errors and failed mails is not built (above), and blocker 64 is not done. Left for Claude: route those through `lib/monitoring.ts`. Left for the owner: the monitoring provider and the platform rate rules (LAUNCH-CHECKLIST I, J), or a scope cut that moves them to the launch checklist.
- **SMTP, monitoring and hosted steps (Claude, 2026-11-18), lanes `deps-next-16-4-5` and `t66-smtp-monitoring`, main `3f22ee93`:** the SMTP transport (nodemailer 10.3.1, TLS required to any provider, tested against Mailpit's SMTP: delivery, refusal without STARTTLS, a hanging server, a list recipient); every failed send and every server operational event go through the redacting monitoring adapter (errors by name, code and kind, never the message); the database pools report idle-connection errors and statements over 500 ms; a deployment build refuses mail without a provider; RUNBOOK (monitoring by event, deployment checks, migrations, restore, rollback) and LAUNCH-CHECKLIST (A with the client address and the MFA attempt limit, B for SMTP, C, D, F, G, I) with exact steps, every hosted box unticked. **For the owner:** N-5 (tile errors observed at the tile host, not collected from browsers) closes the In list's last item. **Hosted, still open:** every check in LAUNCH-CHECKLIST section 2.
- **2026-11-19 (Claude):** N-5 as the owner directed: the RUNBOOK's Tiles row lists every signal (the Worker's
  requests and status codes, an uptime check, latency, the tested fallback, the browser's failures), the last to be
  counted per day by ticket 104. The staging dependencies, costs and cost controls: `docs/review/STAGING-DECISIONS-2026-11-19.md`.
  Builds now start without Turbopack's cache (a cached build had served stale CSS twice).
- **2026-11-20 (Claude):** ticket 104 counts the browser's tile failures (the RUNBOOK's Tiles row says what to verify
  on the hosted Worker); database timeouts now say which kind they were and how full the pool was (owner's section
  12); the staging pack corrected to the existing Neon project's branch and Vercel's plan terms:
  `docs/review/STAGING-DECISIONS-2026-11-20.md` (nothing provisioned). Hosted checks A–J still pending.
