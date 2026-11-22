# Protected staging: the owner's checklist (2026-11-22)

What staging still needs from the owner. The configuration itself: `docs/operations/STAGING-CONFIG.md`. The decisions:
`STAGING-DECISIONS-2026-11-20.md`. Nothing is deployed, bought or pointed at DNS. Never Ella's or PREPTA's accounts.

## Access

| Service | What Claude needs |
|---|---|
| Vercel | A **Pro team the owner holds** (not PREPTA's), and a token for that team only |
| Cloudflare | A **new account the owner holds**, with two-factor sign-in. One API token for that account only (permissions: STAGING-CONFIG §3). R2 S3 credentials for the tiles bucket upload (the archive is about 1.3 GB) |
| Neon | Nothing more: this machine's Neon CLI already reaches project `print-maps` (Prepta). The claude.ai Neon connector now reaches only another organisation; it is not needed |
| Mail | SMTP credentials from Resend or Postmark (DP-29) |

## Plans and costs (USD a month, before VAT)

| Item | Plan | Cost |
|---|---|---|
| Vercel | Pro, one deploying seat, functions in `fra1` | $20 (includes $20 of usage) |
| Neon | Free (`free_v3`, confirmed 2026-11-22), branch `staging` | $0 |
| Cloudflare | Workers Paid (tile Worker); R2 and Turnstile within their free allowances | $5 |
| Mail | Resend free (3,000 a month, 100 a day) or Postmark Basic | $0 or $15 |
| Domain for mail | Only if bought for it (D-001) | about $1 |
| **Total** | | **$25–41**; about **$30–50** with Belgian VAT at 21% and no VAT ID |

## The owner's actions

1. **Authorise** the protected staging deployment.
2. **Vercel:** create the Pro team, accept the data processing terms (with counsel, DP-28), set spend management to
   $50 with notifications, and create the token.
3. **Cloudflare:** create the account, subscribe to Workers Paid, set billing notifications, and create the token and
   the R2 credentials.
4. **Mail:** choose the provider and create the SMTP credentials. For more than one tester, add a domain with SPF,
   DKIM and DMARC records (a DNS change, yours). Without one, sign-in works only for one tester.
5. **Give** `CONTACT_EMAIL` (a monitored address; the build needs it) and the list of testers.
6. **Taxonomy:** approve the five active definitions (Digital, Offset (sheetfed), Foil, Die cutting, Binding;
   D-035, D-074). Otherwise staging runs without capabilities. No approval is assumed.
7. **Neon:** reset `neondb_owner`'s password on `staging` (console: Branches → staging → Roles), because it is still
   `main`'s. This is operator-only and does not block a deployment.

## What Claude does once access exists

- Vercel: the project, the `staging` environment, its `vercel.app` name, Vercel Authentication with Standard
  Protection, the automation bypass, the variables (STAGING-CONFIG §2), the deployment and the smoke checks.
- Cloudflare: the three buckets, the basemap extract and its upload, the tile Worker (its config, a dry run, then the
  deploy), the Turnstile widget.
- Neon: already done (the branch, 47 migrations, new role passwords, the demo-data guard, pgTAP). Can be reset and
  redone at any time.
- LAUNCH-CHECKLIST A–J on staging, each result recorded in STATUS with its evidence.

## Protection and rollback (STAGING-CONFIG §6)

- **Protection:** Vercel Authentication on every non-production domain. Only team members and Shareable Links get in;
  the smoke checks use the automation bypass header. Before anything else, the first check confirms a request
  without it gets no page.
- **No production deployment:** deployments are CLI uploads to the `staging` environment only; nothing uses `--prod`,
  so Cron Jobs never run.
- **Rollback:** redeploy the last good staging deployment, or the previous commit. The database moves forward by
  migration, by a restore within the 6-hour history, or by a reset of the branch (synthetic data only). A leaked
  secret is rotated at once.

## Still open, not claimed

- Hosted rate rules (LAUNCH-CHECKLIST J), the R2 storage gate (D), staff MFA and sign-in in the browser (A, F),
  mail (B), tiles (C), monitoring (I): open until verified on staging.
- O-4 (`'unsafe-inline'` scripts): for protected staging the policy stays as it is, under the owner's 2026-11-22
  ruling (synthetic data, deployment authentication). It remains a residual risk, and accepting it for public launch
  is still pending.
- Real devices (ticket 67), legal approvals, the domain (D-001).
