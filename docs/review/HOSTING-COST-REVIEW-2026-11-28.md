# Hosting at the lowest recurring cost: review (2026-11-28)

**Owner's decision, later on 2026-11-28 (D-082):** the existing Hobby project for private testing, with no deployment
until Vercel's Hobby terms are clarified; Cloudflare Workers Free, R2 and Turnstile free; no Pro trial and no paid plan.
The facts below stand; the plan recommendation is superseded. The Hobby set-up: STAGING-CONFIG.

The owner asked for $0 a month at first, for an experimental PREPTA marketing channel, without weakening essential
security and without a large architecture change. Nothing was provisioned, deployed, bought or migrated. The
provider facts come from official pages read on 2026-11-28 (sources at the end). "Unconfirmed" means no official page
states it.

## Recommendation

| Part | Choice | Cost | Code change |
|---|---|---|---|
| Tiles and media | **Cloudflare Workers Free + R2 free tier** instead of Workers Paid | $0 (was $5) | None |
| Protected staging | **Vercel Pro trial** on a new team for the atlas only, for the hosted checks (LAUNCH-CHECKLIST A–J) | $0 for 14 days | None |
| Public pilot | **Vercel Pro**, only when the pilot goes public | $20 a month (VAT extra) | None |
| Neon, Turnstile, Resend | Free plans, unchanged | $0 | None |

So staging costs $0, and the pilot costs $20 a month instead of the $25 planned (STAGING-OWNER-CHECKLIST). **$0 a month
for a public pilot is not possible without breaking Vercel's Hobby terms or doing a substantial migration.** Netlify
Free permits commercial use, but it would move the functions to Ohio, give no protected staging, and probably break
`proxy.ts`. Saving $20 a month is not worth that.

## Vercel Hobby: works technically, not allowed

- **Terms:** "You shall only use the Services under a Hobby plan for your personal or non-commercial use." Vercel may
  "shut down and terminate projects or deployments using the Hobby plan without notice". The current pages do not
  define "commercial". A site that PREPTA builds as its own marketing channel is very probably commercial use. Only
  Vercel support could say otherwise.
- **Shared risk:** the Hobby team also holds `prepta-web`, `prepta-marketing` and `ella-ui`. Over a Hobby limit,
  features stop until 30 days have passed. To unpause the team after moving out the project that went over, the owner
  must contact support. A traffic spike on the atlas could therefore stop PREPTA's and Ella's sites.
- **Cron:** Hobby runs a cron at most once a day, so the hourly retention job in `vercel.json` makes the deployment
  fail. Vercel Schedules (beta) allow hourly runs on Hobby, but that means changing `vercel.json`.
- **What would work:**
  - Vercel Authentication on all deployments (it is already on for the imported `printmaps` project).
  - Protection Bypass for Automation.
  - One region (`fra1`).
  - 1 WAF rate-limit rule (Pro has 40).
- **What would not:** custom environments (no `staging` target, only a Preview branch) and password protection.
- **The imported project** (`printmaps`, Hobby team) has no deployment. A push to `main` builds it, and that build
  fails: the deployment guard refuses a build without `NEXT_PUBLIC_SITE_URL`, `CONTACT_EMAIL` and the tile URL, and
  Hobby refuses the hourly cron. No variable should be set on it. Once the trial team exists, the owner can disconnect
  or delete it (the owner's action).
- The project's Node setting is 26.x. Vercel follows `engines` (`^22.12 || ^24`). Set it to 24.x to match `.nvmrc`.

## Vercel Pro trial: right for staging, not for a pilot

- 14 days, or until usage passes the trial's allowance, whichever comes first. The allowance is a $20 credit, 16 CPU
  hours and 1 million invocations. **One trial per user account.**
- It starts on a new team: "Create Team", then "Pro Trial". An atlas-only team, as STAGING-CONFIG §2 asked.
- Without a payment method the team reverts to Hobby at the end, members are removed and Hobby limits apply.
  Whether a card is needed to start: unconfirmed.
- **Use:** start it only when everything else is ready: the Cloudflare account, the Resend account, `CONTACT_EMAIL`
  and the testers. The 14 days then cover the hosted checks. At the end, choose Pro for the public pilot or let it
  lapse; staging then stays off.
- Whether the trial includes custom environments: unconfirmed. Without them, staging is the Preview branch `staging`,
  which Vercel documents for all plans; only the deploy command changes (`--target=preview`).

## Netlify Free: allowed, but a poor fit

| Point | Netlify Free | Effect on the atlas |
|---|---|---|
| Commercial use | Allowed | No problem |
| Function region | Ohio (`cmh`); choosing a region needs Pro | Neon is in Frankfurt: about 90–100 ms per query, and a page makes several. EU data residency (DP-28) is lost. A US Neon project means a new project and a data migration |
| `proxy.ts` | Runs in Edge Functions on Deno's Node layer, not real Node.js | `proxy.ts` queries Postgres through `pg` over TCP. No official page says that works (third-party reports say it does not). If it fails, every profile, place, capability, report and admin page answers 503 (fail closed). The fix is a new database path for the proxy: days of work and new tests |
| Protected staging | No password protection, no basic auth (Pro). A private project is visible to the team owner only | No testers. An app-level password gate would be new security code |
| Credits | 300 a month, hard stop: **all of the team's sites pause** until the next cycle. A production deploy costs 15 credits, a GB of transfer 20 | Estimate for 5,000 sessions with 8 deploys: about 120 credits for deploys, 150 for transfer and about 25 for requests and compute. That is the whole allowance |
| Upload size | 6 MB payload, about 4.5 MB for binary data after Base64 | Tight for the 4 MiB image limit |
| Cron | Scheduled Functions, 30-second limit, published deploys only | A small new function file |
| Next.js 16.4.5 | Supported through the OpenNext adapter; Cache Components marked "full support"; `partialPrefetching`, `sharp` in functions, `next/og` and `onRequestError` not stated | To test |
| Rate limits | 2 code-based rules | Comparable to Hobby |

Migration effort: a new database path for the proxy, or a US database; a hosting ADR (docs/03 names Vercel);
reworking STAGING-CONFIG, RUNBOOK and LAUNCH-CHECKLIST; and a staging password gate. Netlify Pro, which lifts the
region and protection limits, costs about the same as Vercel Pro (price not checked again), so it saves nothing.

Cloudflare Workers is not an alternative host for the app: 10 ms of CPU per request on Free does not fit server
rendering with Better Auth.

## Cloudflare Free: enough for the pilot's tiles and media

- **Workers Free:**
  - 100,000 requests a day, 10 ms of CPU per request, 64 MiB uncompressed size, 50 subrequests.
  - Over the daily limit the Worker answers error 1027. The map's tiles then stop, and the list and the rest of the
    site keep working (ticket 22's outage path).
- **On `workers.dev` the Worker's edge cache does nothing** (Protomaps: "the worker must be assigned a zone on your own
  domain"). Every tile is therefore a Worker request and an R2 read. Browsers still keep each tile for a year
  (immutable).
- **Sizing** (an estimate, no measured traffic yet): about 50 tiles per map session gives roughly 2,000 map sessions a
  day before the limit. A pilot of a few thousand sessions a month uses about 2–8% of it. R2 reads stay far under
  the 10 million Class B operations a month, and the archive (about 1.3 GB) and the media fit in the 10 GB.
- **Protomaps never says Free fails.** "Workers Paid is needed" (MAP-TILES.md) was a cost assumption.
  - On a cache miss the Worker makes a ranged read, gzip decompression (native) and a directory lookup (cached per
    isolate). 10 ms of CPU is plausible but **not measured**.
  - Measure it at MAP-TILES step 6, from the Worker's CPU metrics and any 1027 errors. Switch to Workers Paid
    ($5) only if those show a problem. That is a billing toggle, not code.
- **R2:** usage above the free tier is billed automatically, and there is no hard spending cap, only budget alerts.
  Whether R2 needs a card at $0 is not stated officially (community reports say it does). Set a budget alert at $1.
- Turnstile is free: 20 widgets, unlimited challenges.

## Expected pilot traffic

The spec gives no traffic figures (04-GROWTH: targets are hypotheses). This review assumes 1,000–5,000 sessions a
month and a spike of 1,000–2,000 sessions on a day a post takes off. Vercel Pro covers that within its included
usage: 1 million invocations, 1 TB of transfer, $20 of credit.

## What changes if the owner agrees

- Workers Paid is dropped from STAGING-CONFIG §3, MAP-TILES "Provisioning" step 2 and the owner checklist. The CPU
  measurement becomes a gate at MAP-TILES step 6.
- The owner checklist's Vercel step becomes: create the atlas team with the Pro trial when the other accounts are
  ready; decide on Pro ($20) at the trial's end.
- Nothing in the code changes.

## Sources (read 2026-11-28)

- Vercel:
  - terms, https://vercel.com/legal/terms §4
  - Hobby plan, https://vercel.com/docs/plans/hobby
  - limits, https://vercel.com/docs/limits
  - cron, https://vercel.com/docs/cron-jobs/usage-and-pricing
  - Schedules limits, https://vercel.com/docs/schedules/limits
  - regions, https://vercel.com/docs/functions/configuring-functions/region
  - Deployment Protection, https://vercel.com/docs/deployment-protection
  - environments, https://vercel.com/docs/deployments/environments
  - Pro trial, https://vercel.com/docs/plans/pro-plan/trials
  - Pro plan, https://vercel.com/docs/plans/pro-plan
  - rate limiting, https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting
- Netlify:
  - commercial use, https://www.netlify.com/solutions/web-applications/
  - credits, https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
  - paused projects, https://docs.netlify.com/manage/accounts-and-billing/billing/resume-paused-projects/
  - Next.js, https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/
  - middleware in Edge Functions, https://github.com/opennextjs/opennextjs-netlify/pull/3018
  - functions and regions, https://docs.netlify.com/build/functions/configuration/
  - password protection, https://docs.netlify.com/manage/security/secure-access-to-sites/password-protection/
  - rate limiting, https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/
  - scheduled functions, https://docs.netlify.com/build/functions/scheduled-functions/
- Cloudflare:
  - Workers limits, https://developers.cloudflare.com/workers/platform/limits/
  - Cache API, https://developers.cloudflare.com/workers/cache/limitations/
  - R2 pricing, https://developers.cloudflare.com/r2/pricing/
  - public buckets, https://developers.cloudflare.com/r2/buckets/public-buckets/
  - spend management, https://developers.cloudflare.com/workers/platform/spend-management/
  - Turnstile, https://developers.cloudflare.com/turnstile/plans/
- Protomaps:
  - Cloudflare deployment, https://docs.protomaps.com/deploy/cloudflare
  - cost, https://docs.protomaps.com/deploy/cost
