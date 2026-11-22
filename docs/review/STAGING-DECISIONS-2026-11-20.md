# Staging: the protected deployment, corrected (2026-11-20)

Replaces `STAGING-DECISIONS-2026-11-19.md` (kept for the record). The owner's corrections of 2026-11-19 (section 10)
applied: the existing Neon project, a staging branch rather than a new project; Vercel protection on every plan, with
the plan chosen on its terms. **Nothing is provisioned, deployed or bought; no DNS is changed.** Never Ella's
Cloudflare account, never PREPTA's application database or other infrastructure. Vendor facts checked on the vendors'
pages on 2026-11-19 (sources at the end). The step-by-step checks stay `docs/operations/LAUNCH-CHECKLIST.md` A–J.

**2026-11-22:** S-3 is done: the Neon branch `staging` exists, migrated, with its own login passwords (free plan, no
cost). The configuration to apply is `docs/operations/STAGING-CONFIG.md`, and the owner's remaining steps are in
`STAGING-OWNER-CHECKLIST-2026-11-22.md`. Superseded there: deployments are CLI uploads to the `staging` environment
(the repository has no Git remote), not a Git `staging` branch (S-1, step 2); one R2 token for the two app buckets
(the app reads one key pair), not one per bucket (S-4); the uptime check goes to the Worker's health URL, and to the
site only with the bypass header (S-8); Neon is on the Free plan, so $0, and the total is $25–41 ($30–50 with VAT); with Resend Free (the owner's choice, later on 2026-11-22) about $25, or $30 with VAT, Vercel Pro and Workers Paid both new charges.

## Decisions and accounts

| # | Dependency | Proposal | Who |
|---|---|---|---|
| S-1 | Hosting | **Vercel Pro**, functions in Frankfurt (`fra1`), one project, staging as the custom environment `staging` (Pro: "Custom environments are available on Enterprise and Pro plans") deploying a `staging` branch. Not Hobby: its terms allow "personal or non-commercial use" only, it has one external user per account and no custom environments. | Owner (DP-28, with counsel for the processor agreement) |
| S-1a | Protection | **Vercel Authentication** with **Standard Protection** ("protects all domains except production domains"; on every plan), which covers every staging URL: only signed-in Vercel users the team grants access see it; testers as free Viewer seats (that a Viewer passes the
  protection: to confirm) or Shareable Links. Password Protection ($20 a month a project) is not needed. Protection Bypass for Automation (every plan) for the smoke tests. | Owner approves who has access |
| S-1b | Scheduled jobs | Vercel Cron Jobs "run only on production deployments", so none run on staging. For staging, the smoke tests call the one job route, `/api/cron/retention` (the only Cron Job in `vercel.json`), with `CRON_SECRET` by hand (LAUNCH-CHECKLIST I, item 3); Vercel Schedules (beta; runs in custom environments once enabled) only if a longer staging period needs them. | Claude |
| S-2 | Cloudflare | A **new account held by the owner** (two-factor), for R2, the tile Worker and Turnstile; Claude gets one API token scoped to that account | Owner |
| S-3 | Database | **The existing Neon project** `print-maps` (`orange-unit-66879651`, organisation Prepta, AWS Frankfurt): a **`staging` branch** from the root branch, migrated with `pnpm db:migrate`, no development data. A new branch "will have the same Postgres roles and passwords as the parent branch" and "resets are branch-scoped": every login role's password is reset on `staging` (`pnpm db:passwords`), so staging's credentials differ from development's, and its connection strings exist only in Vercel's `staging` environment. A separate project only if access, billing or residency must differ from development (not the case for staging; to decide again for production). Never PREPTA's application database. | Owner grants Claude a Neon key or connection scoped to that project; Claude creates the branch once authorised |
| S-3a | Staging data | No demo seed: the app refuses demo mode off a local database (FR-050). A few test listings entered through the staff flows, named so ("Staging test …"), deleted before production. | Owner approves |
| S-4 | R2 | Buckets `print-shop-atlas-media-staging` and `print-shop-atlas-evidence-staging`, private, one token per bucket; PDF evidence off (ticket 100) | Claude, after S-2 |
| S-5 | Tiles | The tile Worker and bucket of MAP-TILES.md on `workers.dev` (Workers Paid), no DNS | Claude, after S-2 |
| S-6 | Turnstile | One widget for the staging hostname | Claude, after S-2 |
| S-7 | Mail | Both shortlisted providers need a **domain the owner controls** to send to anyone but the account owner (Postmark: a sender address on "a private domain that you have access to"; Resend: "To send emails to other recipients, please verify a domain"). So sign-in for more than one tester needs D-001 or another owner-held domain with SPF, DKIM and DMARC. Without one: Resend's test sender to the owner's own address only (one tester). | Owner (DP-29, D-001) |
| S-8 | Monitoring | Vercel's runtime logs (the app writes redacted JSON lines), a free uptime check of `/` and the TileJSON, ticket 104's tile-failure counts and log lines; an error tracker decided before launch | Owner |
| S-9 | Domain | None needed for staging (the Vercel URL behind protection, the Worker on `workers.dev`), except for mail (S-7) | Owner |
| S-10 | Secrets | Set only in Vercel's `staging` environment, never in the repository, separate from development and production: the database URLs, `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ABUSE_HMAC_SECRET`, `CRON_SECRET`, `TURNSTILE_SECRET_KEY`, `SMTP_PASSWORD`, `R2_*`. Rotation as RUNBOOK "Secret management" | Owner holds; Claude sets them |
| S-11 | Backups | Neon point-in-time restore (Free 6 hours; Launch 1 day by default, up to 7; the window is project-wide); the logical dump and restore drill once on staging (G) | Claude |
| S-12 | Rate limits | Vercel Firewall rules on `/api/activity`, the image routes, `/api/shops`, `/api/search/suggest` and the sign-in and report forms (LAUNCH-CHECKLIST J); the app's own limits stay, and the image routes' per-process bound (O-6). Which Firewall rule types the Pro plan includes: to verify on the dashboard before relying on them. `x-forwarded-for` trusted only once A step 14 shows its provenance (N-8) | Owner approves; Claude sets |
| S-13 | Smoke tests | A, G, B (mail), C (tiles), D (R2), I (monitoring, and the retention job by hand), J (rate rules), then ticket 102's freshness checks against two function instances | Claude |

## Monthly cost, staging (USD, excluding VAT)

| Item | Estimate | Basis |
|---|---|---|
| Vercel Pro | $20 base | "$20/month Pro platform fee": one deploying seat and $20 of usage credit; a small pilot's functions and traffic are expected inside the credit; beyond it, on demand (for example $0.60 a million invocations, Active CPU from $0.128 an hour) |
| Neon, `staging` branch | $0–6 | Inside the project's 10 included branches no branch fee. Free plan: its compute shares the project's 100 CU-hours. Launch: $0.106 a CU-hour (a 0.25 CU compute that scales to zero after 5 minutes, about 20–50 hours a month: $1–5), storage $0.35 a GB-month (well under 1 GB), history $0.20 a GB-month. Which plan the project is on: the owner's account shows it |
| Cloudflare Workers Paid | $5 | $5 a month minimum, 10 million requests included (the tile Worker) |
| R2, Turnstile | $0 | R2 free tier (10 GB-month, 1 million Class A, 10 million Class B operations, no egress fee); Turnstile free |
| Mail | $0–15 | Resend free (3,000 a month, 100 a day) or Postmark Basic ($15, 10,000) |
| Domain (for mail) | about $1 | If D-001 is bought for it |
| **Total** | **about $25–47 a month** | Before VAT |

**VAT:** Vercel's prices "exclude value-added tax" and it charges VAT on invoices since 1 April 2026; with a valid
EU VAT ID the reverse charge applies. At Belgium's 21% without a VAT ID, about $30–57 a month. Whether Neon's,
Cloudflare's, Postmark's and Resend's list prices include VAT was not shown on their pages: assume they do not.

**Controls, set at provisioning:** Vercel spend management at a budget of about $50 with notifications at 50, 75 and
100%. "Pause production deployments" pauses production only and takes minutes, so for staging the budget is an alarm,
not a cap. Neon: the staging compute capped at 0.25–0.5 CU with scale to zero. Cloudflare billing notifications. The mail
plan's own cap. The tile Worker's cost check (LAUNCH-CHECKLIST C).

## Deployment and rollback (once authorised)

1. Create the `staging` branch in Neon; migrate; reset the login roles' passwords; record the connection strings only
   in Vercel's `staging` environment.
2. Create the Vercel project (Pro, `fra1`) and its `staging` environment with Standard Protection; set the secrets;
   connect the repository's `staging` branch.
3. Deploy; run LAUNCH-CHECKLIST A–J in the S-13 order; record each result in STATUS.
4. **Rollback:** deploy the previous good commit to `staging` (a revert through GitButler), or redeploy the previous
   staging deployment from the dashboard where Vercel offers it for custom environments (to confirm; its Instant
   Rollback is documented for production); a migration that must be undone gets a new forward migration (the repository's rule), or the branch is restored to a point before it (Neon
   point-in-time, inside the history window); a leaked secret is rotated at once (RUNBOOK).
5. To end staging: delete the Vercel environment and the Neon branch; revoke the tokens.

## The owner's actions for a protected staging deployment

1. Authorise the staging deployment explicitly (O-7 is met: tickets 103 and 104 are on main and the final regression passed, STATUS 2026-11-20).
2. Vercel: a Pro team with Claude's access to one project (DP-28); accept the processor agreement with counsel.
3. Neon: confirm the project's plan, and give Claude a key or connection limited to `print-maps`.
4. Cloudflare: create the new account with two-factor sign-in, and a token scoped to R2, Workers and Turnstile.
5. Mail: choose the provider (DP-29) and a domain for it (D-001), or accept one tester for now.
6. Monitoring: choose the uptime check, and later the error tracker.
7. Approve the Firewall rules (J) and the list of testers.
8. Decide the CSP risk (O-4, `CSP-RISK-2026-11-20.md`) before public launch; it does not block a protected staging.

## Sources (checked 2026-11-19)

Vercel: deployment protection, its pricing table, Vercel Authentication, protection bypass, environments, the Pro plan,
spend management, cron jobs and Schedules, function regions, taxes, Terms of Service section 4 (vercel.com/docs,
vercel.com/legal/terms). Neon: pricing, plans, branches, roles, history window (neon.com). Cloudflare: Workers, R2 and
Turnstile pricing (developers.cloudflare.com). Postmark and Resend pricing and sender rules. The quotes above are from
those pages; full notes with page dates are in the session's research file and can be repeated on request.
