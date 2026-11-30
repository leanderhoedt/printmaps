# Protected staging: the configuration to apply

> **2026-11-29 (D-083): there is no staging environment any more.** The owner chose one production environment, private
> until launch: Vercel **Production** on `printmaps.vercel.app` (Vercel Authentication on all deployments; the
> production `vercel.app` address is not covered by Standard Protection), Neon **`main`**, R2 `printshopmap-tiles`,
> `printshopmap-media` and `printshopmap-evidence`, Turnstile `printshopmap`, the tile Worker `printshopmap-tiles` on
> `printshopmap.workers.dev`. Where this file says staging, Preview or the `staging` branch, read production, Production
> and `main`. The operator's copy of the values is still `.env.staging.local` (Next.js never loads that name; a
> `.env.production.local` would leak into local production builds). Its values are single-quoted: read it with
> `node --env-file`, which removes the quotes.

Written 2026-11-22 for the owner's "Final staging preparation"; sections 2–6 rewritten on 2026-11-28 for the owner's
$0 set-up (D-082: Vercel Hobby, Cloudflare free plans, DNS at Porkbun, Resend Free). The decisions behind it:
`docs/review/STAGING-DECISIONS-2026-11-20.md` (S-1 to S-13; D-082 replaces S-1's plan and S-5's Workers Paid). The
owner's steps: `docs/review/STAGING-OWNER-CHECKLIST-2026-11-22.md`. The checks after a deployment:
`LAUNCH-CHECKLIST.md` A–J.

**Nothing here is deployed, bought or pointed at DNS.** Only the Neon `staging` branch exists (free plan, below). Never
Ella's Cloudflare account, organisation or projects; never PREPTA's application database or other infrastructure.
Synthetic data only. Secrets are never committed, printed or pasted: the operator's copy is `.env.staging.local`
(gitignored, mode 600, on the owner's machine), and the app's values go only into Vercel's Preview environment.

## 1. Neon: done on 2026-11-22

| Setting | Value |
|---|---|
| Project | `print-maps`, `orange-unit-66879651`, organisation Prepta (`org-weathered-leaf-88167306`), AWS Frankfurt (`aws-eu-central-1`), Postgres 18 |
| Plan | Free (`free_v3`): 10 branches, 6 hours of history, branches up to 1 GB; no cost for the branch |
| Branch | `staging`, `br-young-forest-b9vl2c7g`, from `main` (empty), no expiry (`neon.ts`: a branch made with `neon branches create` keeps the defaults) |
| Compute | `ep-misty-frog-b931ed8w`, 0.25 CU, scales to zero (project default) |
| Schema | All 47 migrations (`pnpm db:migrate`); no fixtures, no demo data (`pnpm data:guard`: "No demo data", 2026-11-22). With the staging test data loaded (section 7), the check is `pnpm data:guard --staging-test-on <host>` |
| Logins | `atlas_public`, `atlas_app`, `atlas_auth`, `atlas_operator`: each a new random password set on `staging` only (`pnpm db:passwords`), so none is development's |
| Hosts | App roles through the pooler (`ep-misty-frog-b931ed8w-pooler.c-7.eu-central-1.aws.neon.tech`), the owner and operator direct; `sslmode=verify-full`; TLS 1.3 with a verified certificate (checked from the client) |
| Taxonomy | **Not synced.** `pnpm content:sync` refuses outside demo mode: the five active terms' definitions are not approved (D-035, D-074). Until the owner approves them, staging has no capabilities and no capability pages |
| Still to do | `neondb_owner` still has `main`'s password (the CLI cannot reset it). Reset it on `staging` in the Neon console (Branches → staging → Roles → neondb_owner → Reset password), or with a Neon key for this project, then update `DATABASE_URL_ADMIN` in `.env.staging.local`. Operator-only: it never goes into Vercel |

Checks run on `staging` (`docs/review/evidence/staging-2026-11-22/pgtap.txt`): pgTAP, the 38 tests that run without
fixtures: all pass, except discovery test 6, which checks that the fixtures exist. The other 36 need the labelled
fixtures, which staging never gets; they pass locally (74 of 74). This includes row-level security everywhere, the role
attributes, and each role's exact columns, tables and functions. The run found a test defect, not a grant defect:
`public_access.test.sql` listed rows in the local collation's order (en_US; Neon's is C.UTF-8). It now compares them
as bags.

LAUNCH-CHECKLIST G, run on `staging` (its boxes stay for the production branch): step 2 no changes; steps 3, 4 and 6
pass; step 5 as above; step 7 refused (unapproved definitions); step 8 at the Vercel step; step 9 needs the
deployment. H (the restore drill) is still open.

**Verified again on 2026-11-22 (second pass, read-only unless stated):**

- Project `orange-unit-66879651` in organisation `org-weathered-leaf-88167306` (Prepta), Free plan; branch `staging`
  `br-young-forest-b9vl2c7g`.
- 47 migrations applied, each with the same SHA-256 as main's file (0 mismatches, 0 missing). No shops, places,
  users or taxonomy terms.
- Neon's operation log: `dev` has had nothing since it was archived on 2026-11-20. `main` had one storage
  `timeline_unarchive` at 21:15 UTC (branching from it needs that) and no compute start, so no SQL ran on it.
  Everything else is on `staging`.
- `.env.staging.local`: gitignored (`.env.*.local`), never in any commit, mode 600. Every database URL points at
  the staging endpoint `ep-misty-frog-b931ed8w` (direct or pooler); no other environment's credentials. It holds the
  operator's `DATABASE_URL_ADMIN` and `DATABASE_URL_OPERATOR`, which the deployment guard refuses in an app
  environment (now pinned by `tests/unit/deployment-env.test.ts`); no runtime code reads the operator URL.
- **Restore drill** (the rollback path of section 6): `neon branches restore staging ^self@2026-11-22T21:20:00Z
  --preserve-under-name staging-pre-drill`. The request took about a second and the branch was ready within
  seconds; afterwards 47 migrations, the four logins work with their staging passwords, and pgTAP gives the same
  result as before. Neon keeps the preserved state as `staging`'s parent, so `staging-pre-drill`
  (`br-quiet-leaf-b9ls5x3l`) can only be deleted together with `staging`: 4 of the 10 free branches. The erasure
  replay of LAUNCH-CHECKLIST H needs data, so it waits (section 7).

To start again: `neon branches reset staging --parent --project-id orange-unit-66879651`, then migrate and set the
passwords again. To end staging: `neon branches delete staging --project-id orange-unit-66879651`.

## 2. Vercel: Hobby, private testing only (owner 2026-11-28, D-082)

- **Project:** `printmaps` (`prj_4lD2eIpBf2hCLQMBo5vF0fG2fp8E`), imported by the owner from GitHub
  `leanderhoedt/printmaps` into the Hobby team "Leander Hoedt's projects". That team also holds PREPTA's and Ella's
  projects; nothing here touches them.
- **Terms first:** Hobby's terms allow "personal or non-commercial use" only. Technical compatibility (this section)
  is not permission. **No deployment until the owner has clarified the terms for this project** with Vercel. Private
  testing of a PREPTA project, or a free public directory, is not assumed to be allowed.
- **Git never deploys:** `vercel.json` `git.deploymentEnabled: false` (landed in `b8544392`). Neither of the first two
  pushes to `origin/main` created a deployment (checked on the project). Whether the import linked the repository
  at all is not shown; the setting stops Git deployments either way. Optional, for certainty: the owner disconnects
  the repository (project Settings → Git → Disconnect); CLI deployments still work.
- **Node.js:** 26.x in the project's settings (owner 2026-11-28); `engines` `^24 || ^26` allows it (ADR-0006
  amendment). Node 26 ships without Corepack: `ENABLE_EXPERIMENTAL_COREPACK=1` (Preview) asks Vercel to use the pinned
  pnpm 11.21.0. Check in the first build's log that pnpm 11.21.0 and Node 26 ran.
- **Configured on 2026-11-28 (by Claude, with the owner's go-ahead):** the Preview variables marked "Set" below (the
  seven secrets as Sensitive; production has none) and Protection Bypass for Automation (note "Staging smoke checks
  and uptime"; its secret was never printed: read it in Settings → Deployment Protection, or let `vercel curl` use it).
- **Staging is Preview:** Hobby has no custom environments. Each deployment is a CLI upload of an export of one main
  commit: `git archive <commit> | tar -x -C <dir>`, then `vercel deploy` in `<dir>` (a Preview deployment; never
  `--prod`). Use Vercel CLI 65.11 or later (`pnpm dlx vercel@68.0.0`), which knows `vercel.json` `schedules`; the
  installed 59.11.7 is older. The variables go into the **Preview** environment. Production's stay empty, so a
  production build fails at the deployment guard.
- **One fixed address:** the build needs one origin (Better Auth, sign-in links, Turnstile). After each deployment:
  `vercel alias set <deployment URL> printmaps-staging.vercel.app`, and `NEXT_PUBLIC_SITE_URL` is that address.
  Whether Hobby accepts the name is checked at the first deployment; any free `*.vercel.app` name works the same.
  Testers use only that address: Turnstile knows no other hostname.
- **Protection:** Vercel Authentication, Standard Protection, is on (`all_except_custom_domains`: every deployment
  URL and the `vercel.app` alias). Hobby has one member, the owner. Other testers get a Shareable Link (to confirm on
  Hobby at the first deployment). Password Protection is not on Hobby. Protection Bypass for Automation, available on
  all plans, serves the smoke checks and the uptime check.
- **Retention:** the `retention` Schedule (RETENTION.md). In Preview it starts inactive; for CLI deployments:
  `vercel schedules enable retention --user <owner's user id>`. Check that its runs pass the protection:
  `vercel schedules executions list retention --user <id>` and the run's count line in the logs. If they do not, run it
  by hand while testing (synthetic data): `curl` with the bypass header and `Authorization: Bearer $CRON_SECRET`.
- **Hobby limits, a month** (HOSTING-COST-REVIEW): 1 million function invocations, 4 hours of Active CPU, 360 GB-hours
  of memory, 100 GB of transfer, 10 GB of origin transfer, 1 million CDN requests, 5,000 image transformations;
  300 s per function; 4.5 MB per request body. Over a limit, Hobby pauses instead of billing. A pause can reach the
  whole team, PREPTA's and Ella's projects included, so watch the Usage page. Private testing uses a small part.
  - Images: `next/image` serves only the press kit's logo downloads. Uploads go through `sharp` in Server Actions
    (4 MiB at most, under the 4.5 MB limit). OG images are rendered by functions (`next/og`, fonts from `app/fonts`).
    Both count as invocations and CPU, not as image transformations.
  - The proxy: on Hobby, Routing Middleware runs in fewer regions. `proxy.ts` queries Neon (Frankfurt) on profile,
    place, capability, report and admin requests. At the first deployment, read `x-vercel-id` and the latency of a
    profile; a distant region costs latency, not correctness.
- **Firewall (LAUNCH-CHECKLIST J):** Hobby allows 3 custom rules, 1 of them a rate limit. Behind the protection no
  rule is needed; the app's own limits stay (5 sign-in links per address and 20 per IP an hour, the abuse limits).
  The five rules proposed on 2026-11-22 need Pro (40 rules), or the owner picks one.
- **Spend:** Hobby cannot be billed: $0.
- **Upgrading to Pro later:** no code change. Move the project to a Pro team or upgrade the team. Then: a custom
  environment `staging` (optional), Schedule jitter down to 1 minute, the five rate rules, seats.
- **Environment variables, Preview only** (names as `.env.example`; the build's guard `lib/deployment-env.ts`
  refuses a wrong combination):

| Variable | Value | From |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://printmaps-staging.vercel.app` (the alias above) | Set 2026-11-28 |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` (pnpm from `packageManager`) | Set 2026-11-28 |
| `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP`, `DATABASE_URL_AUTH` | From `.env.staging.local` (pooler host, `verify-full`) | Set 2026-11-28 (Sensitive) |
| `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ABUSE_HMAC_SECRET`, `CRON_SECRET` | From `.env.staging.local` (new random values, staging only) | Set 2026-11-28 (Sensitive) |
| `DEMO_MODE` | `false` | Set 2026-11-28 |
| `CONTACT_EMAIL` | A monitored address the owner gives (the build fails without one) | Set 2026-11-29 (the owner's address, for now) |
| `NEXT_PUBLIC_MAP_TILES_URL` | `https://printshopmap-tiles.<account subdomain>.workers.dev/belgium-<YYYYMMDD>.json` | Section 3 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | The staging widget's pair | Section 3 |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | `smtp.resend.com`, `465`, `resend`, a Resend API key, `hello@mail.printshopmap.com` | Set 2026-11-29 (the key Sensitive, from `.env.staging.local`, never printed) |
| `MEDIA_STORE`, `R2_*` | Empty at first (uploads unavailable). After LAUNCH-CHECKLIST D: `r2`, `auto`, the two staging buckets and their token | Section 3 |
| `NEXT_PUBLIC_MAP_STYLE_URL`, `NEXT_PUBLIC_PREPTA_URL`, `NEXT_PUBLIC_PREPTA_DISPLAY_NAME`, `OWNER_AUTOPUBLISH_FIELDS`, `GEOCODER_API_KEY`, `NEXT_PUBLIC_ANALYTICS_KEY`, `CLAMD_URL`, `CLAIM_PDF_EVIDENCE`, `CLIENT_IP_HEADER`, `MEDIA_DIR` | Empty or unset | Fixed |
| `DATABASE_URL_ADMIN`, `DATABASE_URL_OPERATOR`, `ROLES_ACTOR`, `LOCAL_INBOX_URL`, `AUTH_VERIFY_URL` | **Never** (the build refuses the first four) | — |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Never set by hand: Vercel gives it to deployments itself once the bypass exists. The operator's copy lives only in the shell, for `pnpm auth:verify` | Vercel |

## 3. Cloudflare: free plans (needs the owner's new account)

A new account the owner holds, with two-factor sign-in. Not Ella's account. **Workers Free, the R2 free tier and
Turnstile Free** (owner 2026-11-28, D-082). Workers Paid only if MAP-TILES step 6's CPU gate shows it is needed and
the owner approves. R2 bills usage above its free tier without a cap: a budget alert at $1. DNS stays at Porkbun, so
nothing here has a zone: the tile Worker stays on `workers.dev`, and R2 has no custom domain. Resources: one production set, no `-staging`
copies (owner 2026-11-29), named from the domain (BRAND-RENAME-INVENTORY), created 2026-11-29: the buckets
`printshopmap-tiles` (Western Europe), `printshopmap-media` and `printshopmap-evidence` (EU jurisdiction, the owner's
choice: endpoint `https://<account id>.eu.r2.cloudflarestorage.com`), all without public access; the Turnstile widget
`printshopmap`; the Worker `printshopmap-tiles` (not deployed yet):

- **R2:** the tile bucket (the basemap archive, `belgium-<YYYYMMDD>.pmtiles`, about 1.3 GB, uploaded in parts through
  R2's S3 API with its own token), the media bucket and the evidence bucket (private). The app reads one key pair
  (`R2_ACCESS_KEY_ID`), so one R2 API token, Object Read & Write, scoped to those two buckets only. The owner creates
  the R2 tokens in the dashboard. PDF evidence stays off (ticket 100).
- **Tile Worker:** `workers/tiles/index.ts` (tests: `tests/unit/tile-worker.test.ts`), on `workers.dev`, with no route
  and no DNS. The `cf` CLI's configuration, added to `workers/tiles/` with `cf` as a pinned dev dependency once the
  account exists (MAP-TILES.md step 4). Validate it with `cf deploy --dry-run` before the real deploy. The format is
  Cloudflare's documented `cloudflare.config.ts` (a release candidate, so check it again then):

  ```ts
  import { bindings, defineConfig } from "cf/config"

  export default defineConfig({
    worker: {
      name: "printshopmap-tiles",
      entrypoint: "./index.ts",
      compatibilityDate: "2026-10-26",
      workersDev: true,
      observability: { enabled: false, logs: { enabled: false } }, // nothing about a visitor is logged
      env: {
        TILES: bindings.r2({ name: "printshopmap-tiles" }),
        ALLOWED_ORIGINS: bindings.text("https://printmaps-staging.vercel.app"),
      },
    },
  })
  ```

  Then check: the TileJSON and a tile from the staging origin, 403 from another origin, `/<archive>/health`
  (MAP-TILES.md steps 6 and 7, LAUNCH-CHECKLIST C), and **the CPU gate** (step 6: p99 and the maximum under 10 ms).
  The edge cache does nothing on `workers.dev`, so `x-tile-cache` always says `miss` there. Workers Free's 100,000
  requests a day cap the traffic; beyond them the map loses its tiles and the list keeps working. The site's content
  policy allows the tile origin by itself: `next.config.ts` adds the origin of `NEXT_PUBLIC_MAP_TILES_URL` to
  `connect-src`.
- **Turnstile:** one widget, `printshopmap`, "Managed", hostnames `printshopmap.com` and `printmaps-staging.vercel.app`; its site key and secret go to
  Vercel (LAUNCH-CHECKLIST F). The content policy already allows `challenges.cloudflare.com`.
- **Token for Claude:** one custom API token scoped to this account only, with account settings read, R2 storage
  edit, Workers scripts edit, Turnstile sites edit and account analytics read (the exact names as Cloudflare's token
  editor shows them; MAP-TILES.md's table). No zone or DNS rights; billing stays the owner's.

## 4. Mail: Resend Free, `mail.printshopmap.com` (owner 2026-11-28, D-082)

Resend Free: 3,000 mails a month, 100 a day, up to 3 domains; once the domain is verified, transactional mail goes to
any address. The app's SMTP transport, with TLS:

- **Resend:** add the domain `mail.printshopmap.com`, region **Ireland (eu-west-1)** (the region is chosen when the
  domain is added; changing it means adding the domain again). Resend keeps account data in the United States
  (privacy notice, counsel: DP-28). Create an API key with "Sending access" restricted to that domain.
- **Porkbun DNS** (the Host field is relative to `printshopmap.com`; copy each value exactly from Resend's dashboard).
  Added by the owner; in public DNS on 2026-11-29 (Resend's dashboard shows whether it counts them as verified):

| Type | Host | Value |
|---|---|---|
| CNAME | `send.mail` | `send.forge.rmta.net` (Resend's: it carries the bounce MX and the SPF record) |
| TXT | `resend._domainkey.mail` | The DKIM key Resend shows (`p=…`) |
| TXT | `_dmarc` | `v=DMARC1; p=none;` (covers the subdomain; add `rua=` and tighten later) |

- **Variables:** `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=465` (implicit TLS; 587 for STARTTLS), `SMTP_USER=resend`,
  `SMTP_PASSWORD=<the API key>`, `MAIL_FROM=<name>@mail.printshopmap.com` (a bare address: the guard refuses a
  display name).
- `CONTACT_EMAIL` needs an inbox somebody reads. `mail.printshopmap.com` only sends. Porkbun's mail forwarding on
  the main domain can provide one: the owner's choice.
- Then LAUNCH-CHECKLIST B: a sign-in link to two testers' addresses, and SPF, DKIM and DMARC "pass" in the received
  headers.

## 5. Monitoring (staging, $0)

- The app writes redacted JSON lines (`instrumentation.ts`) to Vercel's runtime logs. Read them with `vercel logs` or
  the dashboard.
- **Uptime and alerts, for the owner's choice (LAUNCH-CHECKLIST I is blocked on it):** a free uptime checker that can
  send a request header, every 5 minutes, on two URLs: the Worker's `/<archive>/health` (public; a live read from the
  bucket), and the site's `/` with the `x-vercel-protection-bypass` header (the site sits behind the protection).
  Alerts by email to `CONTACT_EMAIL`. The owner picks the service and the alert time ("[owner: time]" in I).
- Ticket 104: tile-failure counts on `/admin/activity` and the `map_tiles_failed` log lines.
- Neon's monitoring page for the branch; the Worker's metrics (5xx, CPU, the daily request count) and R2 operations;
  Vercel's Usage page against the Hobby limits.
- No paid error tracker (the owner, 2026-11-22: only if shown to be necessary).
- **Indexing:** every page carries `noindex, nofollow` until the release gate (`lib/seo.ts` `SITE_ROBOTS`), and
  `robots.txt` disallows the private routes; behind Vercel Authentication no crawler reaches a page anyway. The smoke
  run reads the robots meta on a staging page.

## 6. Deploy, check, roll back

1. **Deploy** (once the owner has clarified Hobby's terms and section 2 is set): export the main commit, `vercel
   deploy` (Preview), then `vercel alias set <deployment URL> printmaps-staging.vercel.app`. Record the deployment URL
   and the commit in STATUS.
2. **Protection first:** `curl -sI <alias>` without the header gets no page (401, or a redirect to Vercel's sign-in),
   and with `x-vercel-protection-bypass` 200. Stop if the page answers without the header, on the alias and on the
   deployment's own URL.
3. **Smoke:** `AUTH_VERIFY_URL=<alias> VERCEL_AUTOMATION_BYPASS_SECRET=… pnpm auth:verify` (13 checks; the script
   sends the bypass as a header). Then LAUNCH-CHECKLIST A–J in the S-13 order, the retention Schedule (section 2), and
   ticket 102's freshness checks. The staging test data: `pnpm db:seed --staging-test-on <staging host>`, and
   `pnpm data:guard --staging-test-on <staging host>` (section 7).
4. **Roll back:**
   - The app: point the alias back at the last good deployment (`vercel alias set <that URL>
     printmaps-staging.vercel.app`), or deploy the previous good commit's export. `vercel rollback` acts on production
     only.
   - A bad environment variable: correct it, then redeploy.
   - The database: a new forward migration (the repository's rule). Or restore `staging` to a time within the free
     plan's 6-hour history (`neon branches restore`). Or, as staging holds only synthetic data, reset the branch
     from its parent and migrate again.
   - A leaked secret: rotate it at once (RUNBOOK "Secret management"), then redeploy.
5. **End:** remove the alias and the Preview variables, delete the Neon branch, the R2 buckets and the Worker, and
   revoke the tokens.

## 7. Staging data

Migrated alone, staging has no places and no taxonomy terms. A shop needs a place (`shops.place_id` is required), so
no shop, not even a synthetic one entered through the staff flows, could exist there. The data paths of the hosted
plan (publishing, profiles, quick successive edits, privacy removal, markers on the map, the restore drill's erasure
replay) need them: hence the staging test data below. *(Since D-084 §2, 2026-11-29: the hosted database holds no
shop at all until real, rights-compliant listings are published in a `public` country; those data paths with shops are
verified locally and in CI, and on the hosted database only what the places and terms alone allow.)*

- **Places:** the only gazetteer in the repository is the labelled local fixture set (five municipalities, "local
  only"); the real one is D-009 (a licensed gazetteer).
- **Taxonomy (the owner's §7):** the real terms stay out until approved. Draft terms go live only in demo mode, which
  writes only to a local database, and a deployment refuses demo mode (D-035, `lib/deployment-env.ts`). The fixture
  seed (`pnpm db:seed --fixtures-on <host>`, used on `dev`) brings terms with real labels and fixture staff accounts,
  so it is not for staging. The staging test terms below are synthetic and say so.
- **The staging test data (built 2026-11-28, owner D-082):** `pnpm db:seed --staging-test-on <host>` loads
  `db/staging-test.sql` into the named host and refuses any other. It adds a source "Staging test data", three test
  places in Belgium (`staging-test-town-a` to `-c`, every name marked "(staging test)", approximate points) and three
  active test terms (`staging_test_capability_a`, `_b`, `staging_test_finishing_c`: "Test capability A (staging
  test)", defined as "Synthetic staging term, not a real capability"). No accounts and no shops. *(Owner 2026-11-29,
  D-084 §2, ADR-0012 §2: synthetic shops never exist in the production database, so no test shop is entered through
  the staff flows on a hosted database any more. Hosted checks use these places and terms, with no shops; publishing
  paths are tested locally and in CI. Every country is `closed` there until the owner's go makes it `public`, and
  `pnpm data:guard` fails for any shop, draft or published, on these places, and for a `test` country: RUNBOOK
  "Country publication".)* Each insert is idempotent. It never touches
  `content/taxonomy/` or a real term's approval; `pnpm content:sync` leaves the `staging_test_` ids alone and refuses
  them in `content/taxonomy`. `pnpm data:guard` lists all of it as a problem, except with `--staging-test-on <host>`
  for that host, so a production check fails if any of it ever got there. Production is a separate branch made from
  `main`, so nothing flows there. Remove it by resetting the branch. Tests: `tests/unit/staging-test-seed.test.ts`,
  `tests/integration/staging-test-seed.test.ts`.
