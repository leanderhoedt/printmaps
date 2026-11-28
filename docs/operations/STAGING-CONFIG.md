# Protected staging: the configuration to apply

Written 2026-11-22 for the owner's "Final staging preparation". The decisions behind it:
`docs/review/STAGING-DECISIONS-2026-11-20.md` (S-1 to S-13). The owner's steps:
`docs/review/STAGING-OWNER-CHECKLIST-2026-11-22.md`. The checks after a deployment: `LAUNCH-CHECKLIST.md` A–J.

**Nothing here is deployed, bought or pointed at DNS.** Only the Neon `staging` branch exists (free plan, below). Never
Ella's Cloudflare account, organisation or projects; never PREPTA's application database or other infrastructure.
Synthetic data only. Secrets are never committed, printed or pasted: the operator's copy is `.env.staging.local`
(gitignored, mode 600, on the owner's machine), and the app's values go only into Vercel's `staging` environment.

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

## 2. Vercel (needs the owner's team)

- **The account today (read 2026-11-22):** one team, "Leander Hoedt's projects", on **Hobby**. It also holds PREPTA's
  `prepta-web` and `prepta-marketing`, an Ella project (`ella-ui`) and personal projects. Hobby is for personal,
  non-commercial use and has no custom environments, so it cannot host this staging, and upgrading it would change
  the plan of every project in it. Vercel's spend management is per team, so a dedicated team also gives the atlas
  its own budget and pause.
- **Plan and project:** a new Pro team for the atlas only ($20 a month, the owner's purchase), one project
  `print-shop-atlas`, framework Next.js, Node.js 24.
  Functions in Frankfurt: `vercel.json` `"regions": ["fra1"]` (in the repository). It applies to every deployment of
  the project, a later production one included; for production, DP-28 (EU region, owner and counsel) still confirms
  it.
- **Environment:** the custom environment `staging` (Pro). The repository has no Git remote, so deployments come from
  the CLI. Each one uploads an export of one main commit, so local files never travel (`.env.local`, test output):
  `git archive <commit> | tar -x -C <dir>`, then `vercel deploy --target=staging` in `<dir>` (the installed CLI,
  59.11.7, takes `--target`; newer releases also take `--environment`). Nothing is ever deployed with `--prod`, so the
  production environment stays empty, and Vercel Cron Jobs (production only) never run. This replaces S-1's Git
  `staging` branch: the repository has no Git remote.
- **Protection:** Vercel Authentication, Standard Protection (every domain except production's). Testers: a free
  Viewer seat if a Viewer passes the protection (to confirm on the team, S-1a), otherwise a Shareable Link; a paid
  member seat ($20 a month) only if the owner chooses one. Create Protection Bypass for Automation for the smoke
  checks.
- **Firewall (LAUNCH-CHECKLIST J), proposed for the owner's approval:** custom rules with a per-IP rate limit and a
  429 above it: `/api/shops` 60 a minute; `/api/search/suggest` 120 a minute (the box asks once per 250 ms pause);
  `/api/activity` 60 a minute; the image routes (`/**/opengraph-image`, `/shops/*/share-image`) 30 a minute; `/login`
  posts 10 a minute (the app's own limits stay: 5 links per address and 20 per IP an hour). Whether Pro includes
  rate-limit rules, and at what cost, is checked on the dashboard before relying on them (S-12). Then the 429 is
  tested from outside, and ordinary browsing must never meet it (J).
- **Spend:** spend management at $50 a month, notifications at 50, 75 and 100%.
- **Environment variables, `staging` only** (names as `.env.example`; the build's guard `lib/deployment-env.ts`
  refuses a wrong combination):

| Variable | Staging value | From |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://print-shop-atlas-staging.vercel.app` (or the free `vercel.app` name Vercel accepts), added to the project and assigned to the `staging` environment: CLI deployments have no branch URL, and the build needs one fixed origin. A `vercel.app` name needs no DNS | Claude, once the team exists |
| `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP`, `DATABASE_URL_AUTH` | From `.env.staging.local` (pooler host, `verify-full`) | Done |
| `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `ABUSE_HMAC_SECRET`, `CRON_SECRET` | From `.env.staging.local` (new random values, staging only) | Done |
| `DEMO_MODE` | `false` | Fixed |
| `CONTACT_EMAIL` | A monitored address the owner gives (the build fails without one) | Owner |
| `NEXT_PUBLIC_MAP_TILES_URL` | `https://print-shop-atlas-tiles-staging.<account subdomain>.workers.dev/belgium-<YYYYMMDD>.json` | Section 3 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | The staging widget's pair | Section 3 |
| `SMTP_HOST`, `SMTP_PORT` (587 or 465), `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | The provider's values | Section 4 |
| `MEDIA_STORE`, `R2_*` | Empty at first (uploads unavailable). After LAUNCH-CHECKLIST D: `r2`, `auto`, the two staging buckets and their token | Section 3 |
| `NEXT_PUBLIC_MAP_STYLE_URL`, `NEXT_PUBLIC_PREPTA_URL`, `NEXT_PUBLIC_PREPTA_DISPLAY_NAME`, `OWNER_AUTOPUBLISH_FIELDS`, `GEOCODER_API_KEY`, `NEXT_PUBLIC_ANALYTICS_KEY`, `CLAMD_URL`, `CLAIM_PDF_EVIDENCE`, `CLIENT_IP_HEADER`, `MEDIA_DIR` | Empty or unset | Fixed |
| `DATABASE_URL_ADMIN`, `DATABASE_URL_OPERATOR`, `ROLES_ACTOR`, `LOCAL_INBOX_URL`, `AUTH_VERIFY_URL` | **Never** (the build refuses the first four) | — |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Never set by hand: Vercel gives it to deployments itself once the bypass exists. The operator's copy lives only in the shell, for `pnpm auth:verify` | Vercel |

## 3. Cloudflare (needs the owner's new account)

A new account the owner holds, with two-factor sign-in. Not Ella's account. Workers Paid ($5 a month) for the tile
Worker. Resources, all with the suffix `-staging`:

- **R2:** `print-shop-atlas-tiles-staging` (the basemap archive, `belgium-<YYYYMMDD>.pmtiles`, about 1.3 GB, uploaded
  in parts through R2's S3 API with its own token), `print-shop-atlas-media-staging` and
  `print-shop-atlas-evidence-staging` (private). The app reads one key pair (`R2_ACCESS_KEY_ID`), so one R2 API token,
  Object Read & Write, scoped to those two buckets only. This replaces S-4's "one token per bucket", which the app
  cannot use. The owner creates the R2 tokens in the dashboard. PDF evidence stays off (ticket 100).
- **Tile Worker:** `workers/tiles/index.ts` (tests: `tests/unit/tile-worker.test.ts`), on `workers.dev`, with no route
  and no DNS. The `cf` CLI's configuration, added to `workers/tiles/` with `cf` as a pinned dev dependency once the
  account exists (MAP-TILES.md step 4). Validate it with `cf deploy --dry-run` before the real deploy. The format is
  Cloudflare's documented `cloudflare.config.ts` (a release candidate, so check it again then):

  ```ts
  import { bindings, defineConfig } from "cf/config"

  export default defineConfig({
    worker: {
      name: "print-shop-atlas-tiles-staging",
      entrypoint: "./index.ts",
      compatibilityDate: "2026-10-26",
      workersDev: true,
      observability: { enabled: false, logs: { enabled: false } }, // nothing about a visitor is logged
      env: {
        TILES: bindings.r2({ name: "print-shop-atlas-tiles-staging" }),
        ALLOWED_ORIGINS: bindings.text("https://<the staging domain>"),
      },
    },
  })
  ```

  Then check: the TileJSON and a tile from the staging origin, `x-tile-cache: hit` on a repeat, 403 from another
  origin, `/<archive>/health` (MAP-TILES.md steps 6 and 7, LAUNCH-CHECKLIST C). MAP-TILES step 5's per-client rate
  rule needs the tiles domain, so staging's Worker on `workers.dev` runs without one: its traffic is the testers', and
  the billing notifications and the cost check (C) watch it. The site's content policy allows the
  tile origin by itself: `next.config.ts` adds the origin of `NEXT_PUBLIC_MAP_TILES_URL` to `connect-src`.
- **Turnstile:** one widget, "Managed", hostname the staging domain only; its site key and secret go to Vercel
  (LAUNCH-CHECKLIST F). The content policy already allows `challenges.cloudflare.com`.
- **Token for Claude:** one custom API token scoped to this account only, with account settings read, R2 storage
  edit, Workers scripts edit, Turnstile sites edit and account analytics read (the exact names as Cloudflare's token
  editor shows them; MAP-TILES.md's table). No zone or DNS rights; billing stays the owner's.

## 4. Mail (needs the owner's Resend account and, for more than one tester, a domain)

SMTP with TLS: `SMTP_HOST`, `SMTP_PORT` 587 (STARTTLS) or 465, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`. The owner
chose Resend Free (2026-11-22) with the app's existing SMTP transport. Both send to other people only from a domain the owner has verified with SPF, DKIM and DMARC
(STAGING-DECISIONS S-7). Without one, sign-in links reach only the provider account's own address, so staging has one
tester. LAUNCH-CHECKLIST B.

## 5. Monitoring (staging)

- The app writes redacted JSON lines (`instrumentation.ts`) to Vercel's runtime logs. Read them with `vercel logs` or
  the dashboard.
- **Uptime and alerts, proposed for the owner's choice (LAUNCH-CHECKLIST I is blocked on it):** an uptime checker
  that can send a request header, every 5 minutes, on two URLs: the Worker's `/<archive>/health` once the Worker
  exists (public; a live read from the bucket), and the site's `/` with the `x-vercel-protection-bypass` header
  (the site sits behind the protection). Alerts by email to `CONTACT_EMAIL`. The owner picks the service and the
  alert time ("[owner: time]" in I).
- Ticket 104: tile-failure counts on `/admin/activity` and the `map_tiles_failed` log lines.
- Neon's monitoring page for the branch, and the Cloudflare Worker's metrics (5xx, CPU) and R2 operations.
- No paid error tracker (the owner, 2026-11-22: only if shown to be necessary).
- **Indexing:** every page carries `noindex, nofollow` until the release gate (`lib/seo.ts` `SITE_ROBOTS`), and
  `robots.txt` disallows the private routes; behind Vercel Authentication no crawler reaches a page anyway. The smoke
  run reads the robots meta on a staging page.

## 6. Deploy, check, roll back

1. **Deploy** (once authorised and section 2 is set): export the main commit, then `vercel deploy
   --target=staging`. Record the deployment URL and the commit in STATUS.
2. **Protection first:** `curl -sI <staging URL>` without the header gets no page (401, or a redirect to Vercel's
   sign-in), and with `x-vercel-protection-bypass` 200. Stop if the page answers without the header, on the
   `vercel.app` name and on the deployment's own URL.
3. **Smoke:** `AUTH_VERIFY_URL=<staging URL> VERCEL_AUTOMATION_BYPASS_SECRET=… pnpm auth:verify` (13 checks; the
   script sends the bypass as a header). Then LAUNCH-CHECKLIST A–J in the S-13 order, the retention job by hand
   (`curl` with `Authorization: Bearer $CRON_SECRET`), and ticket 102's freshness checks.
4. **Roll back:**
   - The app: `vercel redeploy <the last good staging deployment URL> --target=staging`, or deploy the previous good
     commit's export. `vercel rollback` and Instant Rollback act on production only.
   - A bad environment variable: correct it, then redeploy.
   - The database: a new forward migration (the repository's rule). Or restore `staging` to a time within the free
     plan's 6-hour history (`neon branches restore`). Or, as staging holds only synthetic data, reset the branch
     from `main` and migrate again.
   - A leaked secret: rotate it at once (RUNBOOK "Secret management"), then redeploy.
5. **End:** remove the staging environment and its variables, delete the Neon branch, the R2 buckets and the Worker,
   and revoke the tokens.

## 7. Staging data

Migrated alone, staging has no places and no taxonomy terms. A shop needs a place (`shops.place_id` is required), so
no shop, not even a synthetic one entered through the staff flows, could exist there. The data paths of the hosted
plan (publishing, profiles, quick successive edits, privacy removal, markers on the map, the restore drill's erasure
replay) need them: hence the staging test data below.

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
  test)", defined as "Synthetic staging term, not a real capability"). No accounts and no shops: the shops for the
  hosted data tests are entered through the staff flows. Each insert is idempotent. It never touches
  `content/taxonomy/` or a real term's approval; `pnpm content:sync` leaves the `staging_test_` ids alone and refuses
  them in `content/taxonomy`. `pnpm data:guard` lists all of it as a problem, except with `--staging-test-on <host>`
  for that host, so a production check fails if any of it ever got there. Production is a separate branch made from
  `main`, so nothing flows there. Remove it by resetting the branch. Tests: `tests/unit/staging-test-seed.test.ts`,
  `tests/integration/staging-test-seed.test.ts`.
