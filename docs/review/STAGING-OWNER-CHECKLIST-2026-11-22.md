# Protected staging: the owner's checklist (2026-11-22, updated 2026-11-28)

What staging still needs from the owner, for the $0 set-up of D-082 (2026-11-28). The configuration itself:
`docs/operations/STAGING-CONFIG.md`. Nothing is deployed, bought or pointed at DNS. Never Ella's accounts, and never
PREPTA's application infrastructure (the Neon project is the atlas's own, in the Prepta organisation: D-048).

## Cost: $0 a month

| Item | Plan | Cost |
|---|---|---|
| Vercel | Hobby, the existing team, project `printmaps` | $0 (cannot be billed; over a limit it pauses) |
| Neon | Free (`free_v3`), branch `staging` | $0 |
| Cloudflare | Workers Free, R2 free tier, Turnstile Free | $0 (R2 bills above its free tier: the $1 alert) |
| Mail | Resend Free (3,000 a month, 100 a day) | $0 |
| Domain | `printshopsmap.com` at Porkbun (already registered) | the registration only |

## The owner's actions, in order

1. **Vercel's terms (blocks the first deployment):** ask Vercel whether this project may run on Hobby. A question that
   states the facts: "A free public directory of print shops, built and published by a company (PREPTA) as a
   marketing channel, currently tested privately behind Vercel Authentication with synthetic data. Is this permitted
   on a Hobby team, for private testing and for a later public pilot?" Record the answer (and its date) in STATUS.
2. **Vercel project `printmaps`:** set Node.js 24.x (Settings → General). Optional: disconnect the Git repository
   (Settings → Git); `vercel.json` already stops Git deployments. Create Protection Bypass for Automation (Settings →
   Deployment Protection). Give Claude a Vercel token scoped to this team (or run the deploy commands yourself).
3. **Cloudflare:** create a new account (two-factor sign-in; not Ella's) on the free plan. Enable R2 (it may ask for a
   payment method), and set a budget alert at $1 (Billing → Budget alerts). Create the API token of STAGING-CONFIG §3
   and the R2 credentials (one token for the tile bucket's upload, one for the two app buckets). Do not subscribe to
   Workers Paid.
4. **Resend:** create the account (Free), add `mail.printshopsmap.com` with region Ireland (eu-west-1), and create an
   API key with sending access to that domain only.
5. **Porkbun DNS:** add the four records Resend shows (STAGING-CONFIG §4: MX and TXT on `send.mail`, the DKIM TXT on
   `resend._domainkey.mail`, DMARC on `_dmarc`). No nameserver change.
6. **Give** `CONTACT_EMAIL` (an inbox somebody reads; Porkbun's mail forwarding can provide one) and the testers'
   addresses (more than one tester needs Shareable Links on Hobby).
7. **Brand:** decide the rename's scope from `BRAND-RENAME-INVENTORY-2026-11-28.md`, at least the names of the
   Cloudflare resources before they are created.
8. **Monitoring:** choose a free uptime checker that can send a request header, and the alert time (STAGING-CONFIG §5).
9. **Taxonomy:** answer `TAXONOMY-FIVE-APPROVAL-2026-11-22.md`. Staging no longer waits for it: the staging test
   terms stand in (STAGING-CONFIG §7).
10. **Neon:** reset `neondb_owner`'s password on `staging` (console: Branches → staging → Roles). Operator-only; does
    not block a deployment.

## What Claude does once access exists (and step 1 allows it)

- Vercel: the Preview variables (STAGING-CONFIG §2), the export and `vercel deploy`, the alias
  `printmaps-staging.vercel.app`, the protection check, the retention Schedule, the smoke checks.
- Cloudflare: the three buckets, the basemap extract and its upload, the tile Worker (its config, a dry run, the
  deploy on `workers.dev`), the Turnstile widget, and **the tile Worker's CPU measurement** against Workers Free's 10 ms
  (MAP-TILES step 6). If it fails, the numbers go to the owner; Workers Paid only with the owner's approval.
- Neon: the staging test data (`pnpm db:seed --staging-test-on <host>`), then `pnpm data:guard --staging-test-on
  <host>`.
- LAUNCH-CHECKLIST A–J on staging, each result recorded in STATUS with its evidence.

## Protection and rollback (STAGING-CONFIG §6)

- **Protection:** Vercel Authentication on every deployment URL and the alias. Only the owner and Shareable Links get
  in; the smoke checks use the automation bypass header. Before anything else, the first check confirms a request
  without it gets no page.
- **No production deployment:** Git pushes never deploy (`vercel.json`), deployments are CLI Preview uploads, and
  nothing uses `--prod`.
- **Rollback:** point the alias back at the last good deployment. The database moves forward by migration, by a
  restore within the 6-hour history, or by a reset of the branch (synthetic data only). A leaked secret is rotated at
  once.

## Still open, not claimed

- Vercel's answer on Hobby's terms (step 1). Until then, nothing is deployed.
- On Hobby, at the first deployment: Shareable Links, a Schedule's runs through the protection, the alias name, the
  proxy's region (STAGING-CONFIG §2).
- Hosted rate rules (LAUNCH-CHECKLIST J; Hobby has one rate rule), the R2 storage gate (D), staff MFA and sign-in in
  the browser (A, F), mail (B), tiles and the CPU gate (C), monitoring (I), the restore drill (H), and G's steps 5, 7,
  8 and 9: open until verified on staging.
- O-4 (`'unsafe-inline'` scripts): for protected staging the policy stays as it is, under the owner's 2026-11-22
  ruling (synthetic data, deployment authentication). It remains a residual risk, and accepting it for public launch
  is still pending.
- Real devices (ticket 67), legal approvals, the public name and its clearance (PRODUCT-SPEC §0.1).
