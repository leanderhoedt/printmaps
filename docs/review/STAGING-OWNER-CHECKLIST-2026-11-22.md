# Protected staging: the owner's checklist (2026-11-22)

What staging still needs from the owner. The configuration itself: `docs/operations/STAGING-CONFIG.md`. The decisions:
`STAGING-DECISIONS-2026-11-20.md`. Nothing is deployed, bought or pointed at DNS. Never Ella's accounts, and never
PREPTA's application infrastructure (the Neon project is the atlas's own, in the Prepta organisation: D-048).

## Access

| Service | What Claude needs |
|---|---|
| Vercel | A **new Pro team the owner holds**, for the atlas only, and a token for that team. The account's only team today is the Hobby personal team, which also holds PREPTA's and an Ella project: not usable (STAGING-CONFIG §2) |
| Cloudflare | A **new account the owner holds**, with two-factor sign-in. One API token for that account only (permissions: STAGING-CONFIG §3). R2 S3 credentials for the tiles bucket upload (the archive is about 1.3 GB) |
| Neon | Nothing more: this machine's Neon CLI already reaches project `print-maps` (Prepta). The claude.ai Neon connector now reaches only another organisation; it is not needed |
| Mail | A Resend Free account (the owner's choice) and its SMTP credentials |

## Plans and costs (USD a month, before VAT)

| Item | Plan | Cost |
|---|---|---|
| Vercel | Pro, one deploying seat, functions in `fra1`; testers as free Viewers or Shareable Links | $20 (includes $20 of usage; each extra member seat $20) |
| Neon | Free (`free_v3`, confirmed 2026-11-22), branch `staging` | $0 |
| Cloudflare | Workers Paid (tile Worker); R2 and Turnstile within their free allowances | $5 |
| Mail | Resend Free (3,000 a month, 100 a day) | $0 |
| Domain for mail | Only if bought for it (D-001) | about $1 |
| **Total** | | **about $25**, or $26 with a domain bought for mail; about **$30–32** with Belgian VAT at 21% and no VAT ID. Vercel Pro and Workers Paid are both new charges |

## The owner's actions

1. **Authorise** the protected staging deployment. (Done 2026-11-22, once access and the paid plans are approved.)
2. **Vercel:** approve the charge of a new Pro team for the atlas ($20 a month; the existing team is Hobby and holds
   PREPTA's and Ella's projects), create it, accept the data processing terms (with counsel, DP-28), set spend management to
   $50 with notifications, and create the token.
3. **Cloudflare:** approve the Workers Paid charge ($5 a month), create the account (not Ella's), subscribe, set
   billing notifications, and create the token and the R2 credentials.
4. **Mail:** create the Resend Free account and its SMTP credentials. For more than one tester, add a domain with SPF,
   DKIM and DMARC records (a DNS change, yours). Without one, sign-in works only for one tester.
5. **Give** `CONTACT_EMAIL` (a monitored address; the build needs it) and the list of testers.
6. **Monitoring:** choose the uptime checker and the alert time (proposal: STAGING-CONFIG §5; alerts by email).
7. **Firewall:** approve the rate rules (STAGING-CONFIG §2, check J).
8. **Taxonomy:** answer the compact pack `TAXONOMY-FIVE-APPROVAL-2026-11-22.md` (Digital, Offset (sheetfed), Foil,
   Die cutting, Binding; D-035, D-074). Otherwise staging runs without capabilities. No approval is assumed.
9. **Neon:** reset `neondb_owner`'s password on `staging` (console: Branches → staging → Roles), because it is still
   `main`'s. This is operator-only and does not block a deployment.
10. **Staging data:** decide whether to allow the bounded staging-only test seed (STAGING-CONFIG §7). Without it
    staging cannot hold a shop, so the hosted data tests (publishing, profiles, privacy removal, map markers, the
    erasure replay) cannot run.

## What Claude does once access exists

- Vercel: the project, the `staging` environment, its `vercel.app` name, Vercel Authentication with Standard
  Protection, the automation bypass, the variables (STAGING-CONFIG §2), the Firewall rules once approved, the
  deployment and the smoke checks.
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
  mail (B), tiles (C), monitoring (I), the restore drill (H), and G's steps 5, 7, 8 and 9: open until verified on
  staging.
- O-4 (`'unsafe-inline'` scripts): for protected staging the policy stays as it is, under the owner's 2026-11-22
  ruling (synthetic data, deployment authentication). It remains a residual risk, and accepting it for public launch
  is still pending.
- Real devices (ticket 67), legal approvals, the domain (D-001).
