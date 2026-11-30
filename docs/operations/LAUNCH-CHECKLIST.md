# Launch checklist

> **No deployment is authorised.** This checklist prepares a launch. It does not approve one. Only the owner approves a
> production deployment, DNS changes and the public launch (CLAUDE.md, docs/06 "Launch sequence", ticket 68).

Ticket 66 (FR-047, FR-050), written 2026-11-15. **Every box is unchecked. Nothing below has been checked on hosted
infrastructure.** Tick a box only with evidence: the command, its exit status, the date, who ran it and a link. Record
results in STATUS (and docs/AUTH.md for sign-in). Operating procedures: `RUNBOOK.md`.

Order: a preview deployment on its own Neon branch with **synthetic data only** first, then production once the owner
approves it (docs/06 steps 3–5).

**Supabase lines superseded.** Ticket 66's comments still name Supabase Auth settings (`otp_expiry`, sign-up off,
`max_enrolled_factors`, `supabase/seed.sql`, `supabase_auth_admin`). ADR-0008 replaced Supabase with Neon and
self-hosted Better Auth. Their equivalents: no auth endpoint is served (`pnpm auth:verify`); links expire after 60
minutes; our own limits are 5 links per address and 20 per IP an hour; one staff factor per account
(`staff_factors`); fixtures reach a database only through `pnpm db:seed --fixtures-on <host>`, the staging test data
only through `pnpm db:seed --staging-test-on <host>`, and `pnpm data:guard` must pass (on staging:
`pnpm data:guard --staging-test-on <host>`; on production without the flag).

## 1. Environment variables

Every variable in `.env.example` (2026-11-15). "Never" means it must not be in the production app's environment.

**Build guards today:** a build refuses demo mode with a non-local site or database (`lib/demo-mode.ts`); a
deployment's build needs `CONTACT_EMAIL` (`lib/contact.ts`) and an https tile source (`lib/map/basemap-config.ts`).
**Since ticket 66 (`lib/deployment-env.ts`, tested):** a deployment's build or server also refuses a non-https site,
databases without TLS or not three different roles, short secrets (Better Auth, abuse HMAC, cron), an MFA key that is not
32 bytes, a missing Turnstile pair, operator-only settings, a disk media store, PDF claim evidence (until ticket 100),
mail without a provider (`SMTP_HOST` missing or local, `MAIL_FROM` invalid, `SMTP_USER` without `SMTP_PASSWORD`), and
any secret-looking `NEXT_PUBLIC_` variable. A local site URL skips these checks (development, CI and e2e builds).

| ✓ | Variable | Production app | Secret | Provided by | Check |
|---|---|---|---|---|---|
| [ ] | `NEXT_PUBLIC_SITE_URL` | Required | No (public) | Owner: the domain (D-001) | https on the approved domain. Each preview: its own origin (D-043). |
| [ ] | `DATABASE_URL_PUBLIC` | Required | Yes | Operator (Neon) | User `atlas_public`, pooled host (`-pooler`), `sslmode=verify-full` (the build check accepts `require` too; prefer `verify-full`). |
| [ ] | `DATABASE_URL_APP` | Required | Yes | Operator (Neon) | User `atlas_app`, pooled host, `sslmode=verify-full` (the build check accepts `require` too; prefer `verify-full`). |
| [ ] | `DATABASE_URL_AUTH` | Required | Yes | Operator (Neon) | User `atlas_auth`, pooled host, `sslmode=verify-full` (the build check accepts `require` too; prefer `verify-full`). |
| [ ] | `DATABASE_URL_ADMIN` | **Never** (operator and CI only) | Yes | Operator (Neon `neondb_owner`) | Direct host. Not in the app's or a preview's environment. |
| [ ] | `NEXT_PUBLIC_MAP_TILES_URL` | Required (or the style URL) | No (public) | Owner: tile host (D-057) | `https://tiles.<domain>/<archive>.json`. Setting it in production needs the owner's approval. |
| [ ] | `NEXT_PUBLIC_MAP_STYLE_URL` | Empty | No (public) | Owner (DP-16) | Empty: D-057 chose the tiles URL. |
| [ ] | `LOCAL_INBOX_URL` | **Never** | No | - | Unset. |
| [ ] | `SMTP_HOST` | Required | No | Owner: provider (DP-29) | The provider's SMTP host; the build refuses none or a local one (ticket 66). |
| [ ] | `SMTP_PORT` | Optional (587) | No | Owner (DP-29) | 587 (STARTTLS) or 465 (TLS); TLS is required either way. |
| [ ] | `SMTP_USER` | With `SMTP_PASSWORD`, if the provider needs a login | Yes | Owner (DP-29) | The build refuses one without the other. |
| [ ] | `SMTP_PASSWORD` | With `SMTP_USER` | Yes | Owner (DP-29) | As above. |
| [ ] | `MAIL_FROM` | Required | No | Owner (DP-29, D-001) | An address on a domain with SPF, DKIM and DMARC (B4). |
| [ ] | `ABUSE_HMAC_SECRET` | Required | Yes | Operator generates | A long random value, its own per environment. |
| [ ] | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Required | No (public) | Owner: Cloudflare account | The widget allows the production hostname only. |
| [ ] | `TURNSTILE_SECRET_KEY` | Required | Yes | Owner: Cloudflare account | The secret of that widget. |
| [ ] | `DATABASE_URL_OPERATOR` | **Never** (operator's shell) | Yes | Operator | `atlas_operator`, direct host. Who holds it: open (NEON-CUTOVER). |
| [ ] | `ROLES_ACTOR` | **Never** (operator's shell) | No | Operator | The operator's name for the audit trail. |
| [ ] | `BETTER_AUTH_SECRET` | Required | Yes | Operator generates | A long random value per environment; backed up (RUNBOOK). |
| [ ] | `MFA_ENCRYPTION_KEY` | Required | Yes | Operator generates | 32 random bytes, base64; backed up (RUNBOOK). |
| [ ] | `AUTH_VERIFY_URL` | **Never** (operator's shell) | No | Operator | The deployment's origin, for `pnpm auth:verify`. |
| [ ] | `VERCEL_AUTOMATION_BYPASS_SECRET` | Vercel's own (never set by hand) | Yes | Vercel (Protection Bypass for Automation) | The operator's copy only in the shell, for `pnpm auth:verify` behind deployment protection. |
| [ ] | `CONTACT_EMAIL` | Required (the build fails without it) | No (public) | Owner (D-010) | A real, monitored address. |
| [ ] | `CRON_SECRET` | Required | Yes | Operator generates | A long random value. |
| [ ] | `NEXT_PUBLIC_PREPTA_URL` | Optional | No (public) | Owner (D-008) | Only the URL the owner supplies, https. Never invented. |
| [ ] | `NEXT_PUBLIC_PREPTA_DISPLAY_NAME` | Optional | No (public) | Owner (D-008) | For the owner panel (ticket 56). |
| [ ] | `OWNER_AUTOPUBLISH_FIELDS` | Empty | No | - | Empty until an ADR allows a field (FR-026). |
| [ ] | `GEOCODER_API_KEY` | Empty | Yes | - | No ticket uses a geocoder. |
| [ ] | `NEXT_PUBLIC_ANALYTICS_KEY` | Empty | No (public) | - | Needs DP-13, consent and legal review first. |
| [ ] | `DEMO_MODE` | `false` | No | - | `false`; `pnpm data:guard` passes (G6). |
| [ ] | `MEDIA_DIR` | Empty | No | - | The local disk store only. |
| [ ] | `CLAMD_URL` | Empty until E passes | No | Owner: scanner host | `tcp://host:port` on a private network. |
| [ ] | `CLAIM_PDF_EVIDENCE` | Off | No | Owner turns it on | Off until ticket 100 (a PDF normaliser in the scanner) is done and the owner turns it on. |
| [ ] | `CLIENT_IP_HEADER` | Behind more than one proxy | No | Owner, with the hosting choice | The platform's own client-address header for the rate limits (ticket 64 F2); empty behind one proxy. A step 14. |
| [ ] | `MEDIA_STORE` | Empty until D passes | No | Owner switches it | `r2` only after the R2 gate passes and the owner approves. |
| [ ] | `R2_ENDPOINT` | With `MEDIA_STORE=r2` | No | Owner: Cloudflare account | `https://<account id>.r2.cloudflarestorage.com`. |
| [ ] | `R2_REGION` | With `MEDIA_STORE=r2` | No | - | `auto`. |
| [ ] | `R2_ACCESS_KEY_ID` | With `MEDIA_STORE=r2` | Yes | Owner: Cloudflare account | A token scoped to the two buckets only. |
| [ ] | `R2_SECRET_ACCESS_KEY` | With `MEDIA_STORE=r2` | Yes | Owner: Cloudflare account | As above. |
| [ ] | `R2_MEDIA_BUCKET` | With `MEDIA_STORE=r2` | No | Owner: Cloudflare account | Private. Not the evidence bucket. |
| [ ] | `R2_EVIDENCE_BUCKET` | With `MEDIA_STORE=r2` | No | Owner: Cloudflare account | Private. Not the media bucket. |

- [ ] Production and preview values are set apart in the host's secret store. No server-only value has a
  `NEXT_PUBLIC_` prefix.

## 2. Hosted verification plans

### A. Authentication (docs/AUTH.md "Verification", D-037, D-043)

Steps, on a preview deployment with its own Neon branch:

1. Set the variables of section 1, with a Turnstile widget that allows the deployment's own hostname.
2. Run `AUTH_VERIFY_URL=<deployment origin> pnpm auth:verify` (behind deployment protection, with
   `VERCEL_AUTOMATION_BYPASS_SECRET` set: the script sends it as a header).
3. Sign in as a new owner address through `/login`, over the production SMTP transport and the real widget. Open the
   link. Press Sign in.
4. Repeat with an existing owner address.
5. Open a used link again, and an expired one.
6. Replay one `/login` request with the same Turnstile token (devtools).
7. Check the widget by hand: a sign-in, a retry after a refused request, and "Send again".
8. Ask for a sixth link for one address within an hour.
9. Inspect the session cookie in devtools.
10. Grant a test account editor with `pnpm roles grant` (operator shell). Hand the set-up code over out of band. Enrol
    at `/admin/mfa`. Sign out. Sign in. Enter a code.
11. Open `/admin` as a signed-in account without a role, and as an editor before entering a code.
12. Return to `/admin` more than 12 hours after the editor's sign-in.
13. Run `pnpm roles reset-mfa` on the test account while it is signed in.
14. Check how the host sets `x-forwarded-for`. Behind one proxy that overwrites (Vercel) or appends, the last entry is
    the client's address; behind more than one, set `CLIENT_IP_HEADER` to the platform's own client header first
    (ticket 64 F2). Then ask for links from two networks, and once with a forged `x-forwarded-for: 1.2.3.4` header. Add
    a host rate rule for `/login` posts.
15. Check Neon's logging: no statement parameters logged for `atlas_app` (ADR-0008 amendment of 2026-11-07).
16. As the enrolled editor, enter six wrong codes at `/admin/mfa` within an hour, then the right one.

Pass:

- [ ] Step 2 exits 0: 13 checks, 0 failed, none skipped.
- [ ] Steps 3–4: the mail arrives. Opening the link spends nothing ("Finish signing in … as {email}"). Sign in starts
  a session.
- [ ] Step 5: both lead to `/login?link=invalid`.
- [ ] Step 6: the second request says "The security check didn't go through."
- [ ] Step 7: all three work as designed.
- [ ] Step 8: refused, with when to try again. Nothing sent.
- [ ] Step 9: `__Secure-atlas.session_token`, HttpOnly, Secure, SameSite=Lax, about 7 days. Public pages set no cookie.
- [ ] Step 10: enrolment works; each admin sign-in asks for a code.
- [ ] Step 11: 404 without a role; 403 and `/admin/mfa` for the editor.
- [ ] Step 12: signed out and sent to `/login`.
- [ ] Step 13: the session ends at once.
- [ ] Steps 14–15: confirmed and recorded. The two networks have separate limits; the forged header changes nothing.
- [ ] Step 16: the sixth attempt and the right code after it are refused, with when to try again (G9).
- [ ] Results, the Better Auth version and the date recorded in docs/AUTH.md and STATUS.

### B. Mail (DP-29)

Blocked: no provider chosen. The SMTP transport is built and tested against the local sink (ticket 66,
`tests/integration/sign-in.test.ts` "MailTransport contract"); it has never sent through a real provider.

1. The owner chooses the provider and creates SMTP credentials for the atlas only. On the preview, set `SMTP_HOST`,
   `SMTP_PORT` (587 or 465), `SMTP_USER` and `SMTP_PASSWORD` (if the provider needs a login) and `MAIL_FROM` (a
   deployment build refuses a missing or local host and an invalid sender).
2. Publish SPF, DKIM and DMARC records for the `MAIL_FROM` domain.
3. Send a sign-in link to test mailboxes at two different mail providers **[owner: which]**.
4. Read the received headers.
5. Send to an address that does not exist.
6. Set a wrong `SMTP_PASSWORD` on the preview and request a link.

Pass:

- [ ] Step 4: SPF, DKIM and DMARC pass. The mail lands in the inbox, not spam. The `Received:` header for the hop
  from the atlas to the provider says ESMTPS (TLS); the transport refuses plain text, tested locally.
- [ ] Step 5: the bounce shows in the provider's dashboard. Who reads bounces and complaints is recorded **[owner]**.
- [ ] Step 6: the page says "We couldn't send the email. Nothing was sent." The failure appears in monitoring (I).
- [ ] The provider's log retention is recorded in RETENTION.md (D-010).

### C. Cloudflare tiles (ticket 22, D-057, MAP-TILES.md)

Blocked: no authorised Cloudflare account; the tiles domain needs D-001.

1. Follow MAP-TILES.md "Provisioning", steps 1–7.

Pass:

- [ ] The account is the Print Shop Atlas account (`cf auth whoami`), and no existing bucket or Worker was reused.
- [ ] The TileJSON answers 200. A tile answers 200 (or 204 where empty). A repeat answers `x-tile-cache: hit`.
- [ ] Another site's origin gets 403. `/<archive>/health` answers 200.
- [ ] The map draws at zoom 12–16 in both themes, with the OpenStreetMap credit.
- [ ] A tile outage leaves the sheet and the list working.
- [ ] No Content Security Policy violation on Explore or a profile (browser console). `connect-src` allows only the TileJSON's or style's origin: if the TileJSON lists tiles, glyphs or sprites on another host, add that origin in next.config.ts first.
- [ ] Workers Logs are off. No cookie on the tiles hostname. The rate-limiting rule is set.
- [ ] p50 and p95 recorded in TILE-OPTIONS.md. The cost stays within $10/month.
- [ ] The owner approves setting `NEXT_PUBLIC_MAP_TILES_URL` in production.

### D. R2 media and evidence (ADR-0011, R2-STORAGE.md)

Blocked: no authorised Cloudflare account.

1. Follow R2-STORAGE.md "Hosted verification gate", steps 1–5, in a **preview** environment.

Pass:

- [ ] Three private buckets exist. The media and evidence buckets differ. No public access, no `r2.dev` URL.
- [ ] The app's token is scoped to the media and evidence buckets only.
- [ ] `tests/integration/r2-store.test.ts` passes against the preview buckets.
- [ ] Upload, approve, view and take down work. The old URL then answers 404 and the objects are gone.
- [ ] An unauthenticated request to the bucket's S3 URL is refused.
- [ ] Results recorded in STATUS. Only then may the owner switch production's `MEDIA_STORE`.

### E. ClamAV scanner for PDF claim evidence (ticket 98, CLAIM-EVIDENCE-THREAT-MODEL.md)

Blocked: no scanner host chosen. How a Vercel function reaches a private scanner is not decided. Until this passes,
production takes images only: `CLAMD_URL` empty and `CLAIM_PDF_EVIDENCE` off.

1. Provision a private ClamAV daemon that only the app can reach.
2. Set `CLAMD_URL` and `CLAIM_PDF_EVIDENCE=on` on the preview only. Until ticket 100 lifts it, a deployment build
   refuses `CLAIM_PDF_EVIDENCE=on` (`lib/deployment-env.ts`, D-076), so this section runs with ticket 100.
3. Run `tests/integration/claim-documents.test.ts` with that `CLAMD_URL`.
4. Upload a clean PDF, then the EICAR test file inside a PDF.
5. Stop the scanner and upload a PDF.
6. Try to reach the scanner's port from the public internet.

Pass:

- [ ] Step 3 passes.
- [ ] Step 4: the clean PDF is kept with the scanner's version in `checked_by`. The EICAR PDF is refused and nothing
  is stored.
- [ ] Step 5: refused, nothing stored (fail closed). The failure appears in monitoring (I).
- [ ] Step 6: refused.
- [ ] Signature updates run, and how is recorded.
- [ ] Ticket 100 is done. The owner turns `CLAIM_PDF_EVIDENCE` on in production.

### F. Turnstile (D-037)

Blocked: no authorised Cloudflare account.

1. Create one widget per environment. Production allows the production hostname only.
2. Load `/login` from another hostname with the production site key.

Pass:

- [ ] The production widget allows only the production hostname.
- [ ] Step 2 fails the check.
- [ ] The widget renders and passes under the Content Security Policy (next.config.ts allows `challenges.cloudflare.com` for scripts and frames, and refuses inline event handlers with `script-src-attr 'none'`, N-1 of 2026-11-19): no violation in the browser console, on `/login`, `/add-shop` and a report form. The e2e suite cannot check this (no site key, no network).
- [ ] The privacy notice names Cloudflare Turnstile (ticket 60).
- [ ] A's Turnstile steps passed.

### G. Neon (ADR-0008, NEON-CUTOVER.md)

1. The owner names the production branch. NEON-CUTOVER §1 keeps `main` free of fixtures.
2. Check the policy: `neon config plan --project-id orange-unit-66879651 --branch <production branch>`.
3. From the operator's shell: `pnpm db:migrate`, then `pnpm db:passwords`.
4. Connect with each app URL and run `select current_user`.
5. Run pgTAP against the branch (NEON-CUTOVER §3 command, `PGSSLMODE=verify-full`).
6. Run `pnpm data:guard` with `DEMO_MODE=false`.
7. Run `pnpm content:sync` without `--demo-on`.
8. Check the app environment holds no `DATABASE_URL_ADMIN` or `DATABASE_URL_OPERATOR`.
9. From the hosting region, time a first search (`/explore?place=<a city>`) on fresh connections, including after the
   compute has suspended. The app's pool allows 2 s to connect and 2 s per statement (`lib/db/pool.ts`); locally, under
   heavy host load, a fresh connection's first search once took longer (E2E of 2026-11-15, LANE-LOG).

Pass:

- [ ] Step 2 reports no changes (Neon Managed Auth off).
- [ ] Step 3: migrations applied; `db:passwords` sets all four login roles and exits 0.
- [ ] Step 4: each URL logs in as its own role.
- [ ] Step 5: `Result: PASS`.
- [ ] Step 6 exits 0: no demo shop, fixture place or fixture account.
- [ ] Step 7 succeeds only with approved terms (section 4).
- [ ] Step 8 confirmed. The operator credential's holder is named **[owner]**.
- [ ] Step 9: the times are recorded, and each first search answers within the pool's limits.

### H. Backups and restore drill on Neon (RETENTION.md, RUNBOOK.md)

1. Run the local drill first (RUNBOOK "Local restore drill") and record it in STATUS.
2. Record the production restore window and any snapshot schedule **[owner: plan]**.
3. Restore the production branch to a chosen past point into a **new** drill branch. It serves nothing.
4. Run RETENTION.md "Backups and branches" steps 2–4 against it, with the queries from the local drill.
5. Run pgTAP against the drill branch.
6. Delete the drill branch.

Pass:

- [ ] Step 1 passed and is recorded.
- [ ] Step 3: the branch holds the data of the chosen point.
- [ ] Step 4: every replayed value reads as erased (`public.is_erased`); withheld listings have no point.
- [ ] Step 5: `Result: PASS`.
- [ ] Step 6 done. The time taken is recorded.
- [ ] The privacy page states the backup retention (COPY-REVIEW-2026-11-15 L-2).

### I. Monitoring alerts (RUNBOOK "Monitoring and alerting")

The adapter is built (`lib/monitoring.ts`, redacting); blocked: no service or alert channel is chosen.

On a preview, trigger each signal:

1. A wrong `DATABASE_URL_PUBLIC` password: profiles answer 503.
2. A wrong `SMTP_PASSWORD`: a sign-in mail fails (`mail_failed`, `SMTP EAUTH 535`).
3. A wrong `CRON_SECRET`: the retention job does not run.
4. Wrong R2 credentials: an upload fails.
5. An unreachable `CLAMD_URL` (with PDFs on): a scan fails.
6. An uptime check on a missing tile archive.
7. A thrown route error.
8. Suspend the database endpoint while the app is idle, then load a profile: `db_client_error` or
   `proxy_check_failed`, and the 503.
9. Load Explore while the preview's database endpoint is at its smallest compute size, cold: any statement over
   500 ms appears as a `db_slow` warning with its role and duration only.

Pass:

- [ ] Each alert arrives in the chosen channel within the agreed time **[owner: time]**.
- [ ] No alert or log line holds an email address, IP address, token, session id or sign-in link (the adapter's
  redaction test passes).
- [ ] The missed-run alert for the retention job fires.
- [ ] The `retention` Schedule (every 30 minutes, RETENTION.md) is enabled where the site runs and has run: one run's counts are checked in the logs and in `vercel schedules executions list retention`.
- [ ] Access-log retention is set at the host (sign-in links carry an address until spent).

### J. Platform rate rules (ticket 64 hand-offs H2, H3, H5)

The app caps each public query's cost but has no per-client rate limit on its public APIs; the host's firewall must.
- [ ] `/api/shops`: a per-IP rate rule (for example 60 requests a minute), 429 above it.
- [ ] `/api/search/suggest`: a per-IP rule sized for typing (the box asks once per 250 ms pause).
- [ ] `/api/activity` (the analytics beacon): a per-IP rule; the beacon's header check is not authentication.
- [ ] The image routes (`/**/opengraph-image`, `/shops/*/share-image`): a per-IP rule (for example 30 a minute; the app already bounds them per process, O-6). A
  repeated link preview is kept per process (N-3), a first drawing costs about 65 ms of CPU, and share images are drawn
  every time.
- [ ] `/login` posts: as in A.
- [ ] The rules tested from outside on the preview: the 429 appears, and normal browsing never meets it.

## 3. Staging once-only checks

On the production build on the hosted stack, with synthetic data only (docs/review/E2E-SKIPS.md):

- [ ] S6: 404 identity, `no-store`, RSC and HEAD variants.
- [ ] The bundle scan for database URLs and server keys.
- [ ] Favicon and chrome-link wiring.
- [ ] Press downloads.
- [ ] docs/06 "Core launch smoke test", every line.
- [ ] Every feature `/about` and `/methodology` describe exists (ticket 17 hand-off).
- [ ] Zero demo records: `pnpm data:guard` passes against production.

## 4. Legal and content gates

**Legal (counsel first, then the owner; D-010).** Two lists share the numbers L-1 and L-2:

- [ ] D-010: the data controller, its address and its privacy contact named.
- COPY-OWNER-APPROVAL-2026-11-10 L-1 to L-14 (the privacy and terms drafts), each approved:
  - [ ] L-1 the notice's status and the controller
  - [ ] L-2 cookies and the consent banner (D-019)
  - [ ] L-3 retention promises
  - [ ] L-4 account data and deletion timelines
  - [ ] L-5 erasure, the keyed hash and backups
  - [ ] L-6 the map provider
  - [ ] L-7 processors (DP-28, DP-29)
  - [ ] L-8 rights and the GDPR Art. 14 approach
  - [ ] L-9 the terms' status and disclaimer
  - [ ] L-10 reuse of the listings
  - [ ] L-11 stepping back, and how decisions are explained
  - [ ] L-12 date, legal entity, governing law, liability
  - [ ] L-13 imprint and cookie page (absent)
  - [ ] L-14 map credits
- [ ] COPY-REVIEW-2026-11-15 L-1: whether to state the GDPR Art. 12(3) response limit, and how.
- [ ] COPY-REVIEW-2026-11-15 L-2: the backup statement, once hosting is chosen.
- [ ] D-064: the lawful basis, privacy notice and review date before any imported contact is stored.
- [ ] RETENTION.md periods reviewed (D-010).
- [ ] MAP-LICENSES.md "Before launch" items 1–4, including Cloudflare's data processing addendum.
- [ ] Processor agreements with Vercel, Neon, Cloudflare and the mail provider.
- [ ] "Pending legal review" removed from `content/pages/privacy.md` and `content/pages/terms.md` only after approval.

**Taxonomy.**

- [ ] The owner approves `docs/review/TAXONOMY-OWNER-APPROVAL-2026-11-15.md`, rows 1–12 (tickets 03 and 62).
- [ ] `pnpm content:sync` succeeds outside demo mode (it fails on an active draft, D-035).

**Copy.**

- [ ] COPY-REVIEW-2026-11-15 C-1 to C-8 decided.
- [ ] The open rows of `docs/review/COPY-DECISIONS-2026-11-14.md` decided.
- [ ] About and Methodology: the two "no licensed data has been imported yet" sentences removed once the first batch
  is approved (COPY-OWNER-APPROVAL-2026-11-10 "Update 2026-11-13").

**Data rights and sources.**

- [ ] D-009: the licensed starter dataset, its provenance and the gazetteer licence approved.
- [ ] Imported through tickets 52 and 57 on staging; 20+ profiles checked by a person (ticket 68).
- [ ] Every published image has its rights recorded (FR-016).
- [ ] D-008: the PREPTA URL and assets supplied by the owner, or the credit stays plain text.

## 5. Open owner decisions

| Decision | Record | Blocks |
|---|---|---|
| Name, domain, trademark clearance | D-001, Gate C | Site URL, tiles domain, mail domain, launch |
| Hosting: Vercel project, plan (Hobby for private testing, owner 2026-11-28, D-082: Hobby's terms still to be clarified; the retention Schedule runs on both plans), function region | DP-28 (with counsel) | Deployment, retention schedule |
| Hosting access-log retention | ticket 61, docs/AUTH.md | Launch |
| Mail provider and DNS | DP-29 | Sign-in, notices (B) |
| An authorised Cloudflare account | D-057, D-067 | Tiles (C), R2 (D), Turnstile (F) |
| R2 jurisdiction (EU or not) | R2-STORAGE.md | D |
| Scanner hosting and how the app reaches it | ticket 98 | PDF evidence (E) |
| Monitoring service, alert channel, thresholds | ticket 66 | I |
| The production Neon branch, plan and restore window | NEON-CUTOVER | G, H |
| Who holds the operator credentials | NEON-CUTOVER "Owner inputs" 3 | G, staff grants |
| Where `BETTER_AUTH_SECRET` and `MFA_ENCRYPTION_KEY` are backed up | NEON-CUTOVER §6 | Cutover |
| Incident contacts, first responder, who may roll back | RUNBOOK | Launch |
| Severity levels and the two-week escalation | RUNBOOK, FRESHNESS.md (Claude's proposals) | - |
| Data controller and counsel | D-010 | Section 4 |
| Licensed data | D-009 | Launch |
| PREPTA URL and assets | D-008 | Optional link |
| Git remote | IMPLEMENTATION-PATH §3 | CI |
| The script policy's residual risk (`script-src 'unsafe-inline'` under Partial Prerendering), accept or narrow | O-4, `docs/review/CSP-RISK-2026-11-20.md`; the owner allowed it for protected staging only (2026-11-22) | Public launch |
| ~~Ticket 103's one case above 0.1 (a List view kept only in the session)~~ Resolved 2026-11-22: the owner ruled, now 0 | R-103, D-081 | - |
| Staging: the existing Neon project's `staging` branch, Vercel Pro and its protection, the testers | `docs/review/STAGING-DECISIONS-2026-11-20.md` | Staging |

## 6. Launch sign-off

Each area needs the owner's sign-off, a date and an evidence link. docs/05 "Go-live signoffs" 1–6 map to the rows
marked (05-n).

| Area | Evidence | Owner sign-off | Date |
|---|---|---|---|
| Environment variables (section 1) | | | |
| Authentication (A; 05-4) | | | |
| Mail (B) | | | |
| Map tiles (C) | | | |
| Media and evidence store (D; 05-3 private media) | | | |
| PDF scanner (E) | | | |
| Turnstile (F) | | | |
| Database, roles and RLS (G; 05-3 admin access) | | | |
| Backups and restore (H; 05-3) | | | |
| Monitoring and alerts (I) | | | |
| Staging checks (section 3; 05-3 abuse testing, 05-4 claims and duplicates) | | | |
| Security verification (ticket 64) | | | |
| Accessibility, privacy, performance (ticket 65; 05-6) | | | |
| Real devices (ticket 67) | | | |
| Legal and privacy (section 4; 05-2) | | | |
| Data rights and sources (section 4; 05-1) | | | |
| Taxonomy and copy (section 4) | | | |
| PREPTA relationship visible (05-5) | | | |
| Brand and name (Gate C) | | | |
| Launch approval (ticket 68) | | | |
