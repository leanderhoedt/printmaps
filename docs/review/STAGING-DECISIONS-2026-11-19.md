# Staging: what must exist before a controlled hosted deployment (2026-11-19)

Owner's request of 2026-11-19, section 8. Nothing here is provisioned, deployed or bought; no DNS is changed. Never
Ella's Cloudflare account, never PREPTA's Neon project or other infrastructure. The step-by-step checks are
`docs/operations/LAUNCH-CHECKLIST.md` sections A–J; this page lists the decisions and accounts they wait for.

## Decisions and accounts

| # | Dependency | Proposal (cheapest that meets the docs) | Who | Blocks |
|---|---|---|---|---|
| S-1 | Hosting provider and region | **Vercel Pro** (the hourly crons need it; LAUNCH-CHECKLIST I), one project `print-shop-atlas`, functions in **Frankfurt (`fra1`)** beside the database; staging as its own environment behind Vercel's deployment protection, so it is not public | Owner (DP-28, with counsel for the processor agreement) | Everything |
| S-2 | Cloudflare account | A **new account for Print Shop Atlas**, owner-held, with two-factor sign-in; Claude gets one API token scoped to R2, Workers and Turnstile of that account only | Owner | R2, tiles, Turnstile |
| S-3 | Database | A **new Neon project** in AWS Frankfurt (`aws-eu-central-1`); a `staging` branch; the database roles of `docs/ROLES.md` created by the migrations (`pnpm db:migrate`) with their passwords from `pnpm db:passwords`, pooled URLs for the app and the unpooled one for migrations; the first staff account through `pnpm roles` | Owner creates the project and hands over the owner role's URL | A, G |
| S-4 | R2: media and claim evidence | Buckets `print-shop-atlas-media-staging` and `print-shop-atlas-evidence-staging`, private, one token per bucket (R2-STORAGE.md); PDF claim evidence stays off until ticket 100's scanner is hosted | Claude, once S-2 exists | D |
| S-5 | Tiles | The tile Worker and bucket of MAP-TILES.md "Provisioning" (Workers Paid, $5/month); on `workers.dev` for staging, so no DNS is needed | Claude, once S-2 exists | C |
| S-6 | Turnstile | One widget for the staging hostname; site key public, secret key server-only; the server already verifies every token (`lib/auth/captcha.ts`) | Claude, once S-2 exists | B (sign-in forms) |
| S-7 | Mail | DP-29: a transactional provider over SMTP with TLS (`lib/mail/transport.ts`). Shortlist: Postmark (Basic $15/month, 10,000 mails) or Resend (free 3,000/month, 100/day). A sending domain needs D-001 and DNS (SPF, DKIM, DMARC); until then staging can send only from a single verified address, if the provider allows it | Owner | B, sign-in, claims |
| S-8 | Monitoring | The app writes redacted JSON lines to the platform's log stream (RUNBOOK); for staging, Vercel's logs plus a free uptime check; an error tracker (for example Sentry's free plan, 5,000 errors/month) decided before launch, called from `lib/monitoring.ts` after redaction | Owner | I |
| S-9 | Domain | D-001 open. Staging needs none: the Vercel URL behind protection and the Worker on `workers.dev`. Production later: `<domain>`, `tiles.<domain>`, the mail domain | Owner | Launch only |
| S-10 | Secrets | Set in the hosting environment only, never in the repository: the database URLs, `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ABUSE_HMAC_SECRET`, `CRON_SECRET`, `TURNSTILE_SECRET_KEY`, `SMTP_PASSWORD`, `R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY` (and `GEOCODER_API_KEY` if a geocoder is chosen). Separate values for staging and production. Rotation: RUNBOOK "Secret management" says how and with what effect for each; at once after any exposure | Owner holds; Claude sets with the owner's token | A |
| S-11 | Backups | Neon point-in-time restore (Launch: up to 7 days, $0.20/GB-month), plus the logical dump and restore drill of the RUNBOOK, run once on staging (G) | Claude | G |
| S-12 | Rate limits | Platform rules (Vercel Firewall) on `/api/activity`, the image routes, `/api/shops`, `/api/search/suggest` and the sign-in and report forms, as LAUNCH-CHECKLIST J; the app's own limits stay (sign-in, two-factor, reports). The client address: Vercel documents that its proxy sets `x-forwarded-for` and overwrites one a client sends, so `CLIENT_IP_HEADER` would stay empty there; the header is used as a security boundary only once A step 14 has shown that on staging (N-8); until then the per-address limits are not relied on | Owner approves the rules; Claude sets them | J |
| S-13 | Hosted smoke tests | In order: A (environment and deployment checks), G (database, timing, restore), B (mail), C (tiles), D (R2), I (monitoring), J (rate rules), then the profile freshness checks of ticket 102 against two function instances | Claude, after S-1 to S-8 | Staging sign-off |

## Estimated monthly cost (staging; production starts at the same base)

Prices checked 2026-11-19 against the vendors' pages where they could be read; the rest are third-party figures, to be
checked on the vendors' pages before buying.

| Item | Estimate | Basis |
|---|---|---|
| Vercel Pro | $20 | One deploying seat, $20 of usage included |
| Neon Launch | about $2–5 | $0.106 per compute-hour (no monthly minimum), $0.35/GB-month storage; a small staging compute that scales to zero; the free plan (100 compute-hours, 1 GB) may suffice for staging |
| Cloudflare Workers Paid | $5 | For the tile Worker (MAP-TILES.md) |
| R2 | $0 | Under the free 10 GB-month, 1 M writes and 10 M reads (the tiles archive is about 1.3 GB) |
| Turnstile | $0 | |
| Mail | $0–15 | Resend free, or Postmark Basic |
| Monitoring | $0 | Free tiers |
| **Total** | **about $27–45 a month** | Before a domain (about $1 a month) |

Cost controls to set at provisioning: Vercel spend management with a hard limit that pauses the project; Neon
autoscaling capped at a small compute, with scale to zero; Cloudflare billing notifications; the mail plan's own
monthly cap; the tile Worker's cost check in LAUNCH-CHECKLIST C ("stays within $10/month").

## Not decided here

Taxonomy, copy, legal (L-1, L-2), ticket 03 and ticket 62 are unchanged and not asked again. Ticket 67 (real devices)
and launch gate 68 stay open. Ticket 103 (P0, landscape layout shift) is open: whether staging may start before it is
fixed is O-7 (`OWNER-DECISIONS-2026-11-19.md`). A staging deployment itself needs the owner's explicit authorisation.
