# Operations runbook

Ticket 66 (FR-047, FR-050; docs/06 "Monitoring and incident response"; docs/05 go-live sign-offs 3 and 4). Written
2026-11-15, **before any deployment**. Nothing here has run on hosted infrastructure. No deployment is authorised:
landing a lane never authorises one (CLAUDE.md).

Values marked **[owner]** are open owner decisions. Nothing here invents them. The launch checks that go with this
runbook are in `LAUNCH-CHECKLIST.md`.

## Contacts (placeholders)

| Role | Name | How to reach | Backup |
|---|---|---|---|
| Owner (decides severity changes, rollbacks, public messages) | [owner] | [owner] | [owner] |
| First responder (on call) | [owner] | [owner] | [owner] |
| Operator (holds `atlas_operator` and `DATABASE_URL_ADMIN`; NEON-CUTOVER "Owner inputs" 3) | [owner] | [owner] | [owner] |
| Editor on duty (listings, reports, privacy requests) | [owner] | [owner] | [owner] |
| Data controller and privacy counsel (D-010, not identified yet) | [owner] | [owner] | - |
| Vercel support (hosting) | [owner: account and plan] | [owner] | - |
| Neon support (`print-maps`, Prepta organisation, D-048) | [owner] | [owner] | - |
| Cloudflare support (Turnstile, R2, tile Worker) | [owner: authorised account] | [owner] | - |
| Mail provider (DP-29, not chosen) | [owner] | [owner] | - |
| Malware scanner host (not chosen) | [owner] | [owner] | - |
| Monitoring service (not chosen) | [owner] | [owner] | - |

## Severities and who decides

*Claude's proposal. The owner sets the final levels and response times.*

| Level | Examples | Act |
|---|---|---|
| S1 Critical | Personal data, private coordinates, claim evidence or drafts exposed. A suppressed or removed listing still served. A secret or database credential leaked. A staff account taken over. The whole site down. | At once, any hour. Tell the owner at once. |
| S2 High | Sign-in or mail failing for everyone. `/admin` answering 503. Sustained database timeouts. The retention job not running. R2 or the scanner failing (uploads refused). | The same day. Tell the owner. |
| S3 Medium | Street tiles down (the sheet and the list still work). One feature broken. Single mails failing. | The next working day. |
| S4 Low | Cosmetic faults. A single user report with a workaround. | Normal ticket queue (`.scratch/`). |

- The first responder sets the first level. The owner may change it.
- Any incident that involves personal data is at least S2 until triage shows otherwise.
- Production changes (a rollback, a promoted deployment, an environment change) need the owner, or a person the owner
  named in advance **[owner]**.

## Incident response

### 1. Detect

- Alerts from monitoring (section "Monitoring and alerting").
- Reports from people: `/contact` and `CONTACT_EMAIL`, the correction and removal forms, editors.
- Provider status pages and mails (Vercel, Neon, Cloudflare, the mail provider).

### 2. Triage

1. Write down what is wrong, since when (UTC) and who is affected.
2. Ask: is personal data involved? Is anything private now public?
3. Set the level. Open the incident record (step 5) at once.

### 3. Contain

**Suppress a listing.** Sign in as a stepped-up editor. Open `/admin/listings/<id>`. Change the status to suppressed
and give a reason. The database checks the role and the session again (`change_listing_status`). The listing's cache
tags expire at once. Proxy checks the status live on every profile request, so the profile answers 404. Search, the
map and `/api/shops` read the database on every request. Audit event: `listing.suppressed`. Check: `/shops/<slug>`
answers 404, and the listing is gone from `/explore` and `/api/shops`.

**Hide a listing for a removal or privacy request.** Open `/admin/reports/<id>` and hide the listing. The hide and its
record are written together (`hide_for_removal`, audit event `report.listing_hidden`). The decision later restores
the listing only if this request hid it.

**Remove one personal detail.** Decide the privacy request at `/admin/reports/<id>` (ticket 92, D-052, D-059). The
value leaves the profile, search, the API, share images, the sitemap and cached pages. A keyed hash stops it
returning.

**Take down an image.** Open the listing at `/admin/listings/<id>` and take the image down. The record and its files
are deleted (`media_take_down`, audit event `media.taken_down`). `/media/…` asks the database on every request and
answers `private, no-store`, so delivery stops at once. Copies people saved, or other sites keep, are beyond the
atlas's control (ADR-0011).

**Stop PDF claim evidence.** Until ticket 100 no deployment takes PDFs (the deployment check refuses `CLAIM_PDF_EVIDENCE=on`, D-076). After it: set `CLAIM_PDF_EVIDENCE` off (or `CLAMD_URL` empty) and redeploy. Images are still taken.
Editors open only documents that were made safe (migration 0045).

**Stop all uploads.** Empty `MEDIA_STORE` and the `R2_*` values, then redeploy: the forms say uploads aren't
available. On a leaked R2 token, revoke it in Cloudflare first (R2-STORAGE.md).

**Revoke a staff member's access.** From the operator's shell (docs/ROLES.md):

```sh
DATABASE_URL_OPERATOR='…' ROLES_ACTOR='your name' pnpm roles revoke someone@example.com editor
DATABASE_URL_OPERATOR='…' ROLES_ACTOR='your name' pnpm roles reset-mfa someone@example.com
```

- `revoke` removes the role. Roles are read on every staff check, so `/admin` closes at the next request.
- `reset-mfa` removes the account's second factors and ends **all** its sessions in one transaction.
- There is no command that only ends sessions. `reset-mfa` is the way.

**Sign everyone out.** Rotate `BETTER_AUTH_SECRET` and redeploy (section "Secret management").

**A leaked secret or credential.** Rotate it at once (section "Secret management"). Then check the audit log for what
the credential could reach (ADR-0008 "Blast radius").

**Bot traffic on `/login`.** Check the Turnstile widget and the host's rate rule for `/login` posts. The per-address
and per-IP limits hold on their own (docs/AUTH.md).

**The database is down or slow.** Public profiles answer 503 with `no-store`. `/admin` answers 503 to a signed-in
account whose roles cannot be read; without a session it stays 404 (D-046). Nothing serves cached owner or private data. Check Neon's status and the project's monitoring.

**Street tiles are down.** Nothing to contain: the sheet and the list keep working. Check the tile Worker's
`/<archive>/health` and its metrics (MAP-TILES.md).

**Do not** stop the retention job to contain an incident unless it is the cause. It deletes expired personal data.
To pause it, remove `CRON_SECRET` and redeploy; record why and for how long.

### 4. Communicate

- Internal channel: **[owner]**.
- Messages to users or the public: the owner decides.
- A personal-data breach: the controller (D-010, not identified yet) and counsel decide whether to notify the
  supervisory authority and the people affected (GDPR Art. 33 and 34). Art. 33 asks for notice without undue delay
  and, where feasible, within 72 hours of becoming aware. Record when the breach became known.
- Never put personal data, secrets or tokens in incident messages.

### 5. Post-incident record

Write `docs/operations/incidents/<YYYY-MM-DD>-<slug>.md` and link it from STATUS. It holds:

- the timeline in UTC: detected, contained, resolved;
- the level and who set it;
- the impact, and the personal data involved as categories and counts, never values;
- the containment steps, with audit event names;
- the root cause;
- follow-up tickets in `.scratch/atlas-v1/issues/`;
- who signed it off.

## Privacy requests

Handled under docs/05 and FR-052. The triage and escalation rules are in `FRESHNESS.md`.

- **Intake.** `/removal` and the report form create a report of kind `removal_privacy`. A trigger sets its due date
  (`reports.due_on`) one month after receipt. No caller chooses it.
- **Triage.** An editor reads each request in `/admin/reports`, confirms what it concerns, hides the listing while
  deciding when that is warranted, and asks for anything missing. Past 7 days untriaged, the request shows under
  "Waiting too long".
- **Deadlines are tracked, not promised.** `/admin/report` shows requests past the 7-day target, requests past their
  due date and the next due date. Read it at each editors' review. Nothing escalates by mail yet.
- **Escalation.** A request still open two weeks before its due date goes to an admin. *(Claude's proposal in
  FRESHNESS.md; the owner may change it.)*
- **What the requester is told.** That the request was received and an editor reviews it. No completion time is
  promised (D-073). Whether to state the legal limit is counsel's (COPY-REVIEW-2026-11-15 L-1).
- **Access requests.** `/admin/privacy` exports everything linked to one address as JSON (ticket 59). The export is
  audited without the address.
- **Outside the database.** Erased data stays in Neon's restore history and in branches copied from production until
  the window passes or the branch is deleted (RETENTION.md "Backups and branches"). Hosting access logs hold sign-in
  link URLs until their retention ends **[owner: retention setting]**. Mail provider logs follow the provider's terms
  (DP-29).

## Backups and restore

### Neon (hosted)

- The project is `print-maps`, AWS Frankfurt (D-048). Neon keeps restorable history for the project's restore window.
  The window's length depends on the plan **[owner]**.
- Ways to restore: a point-in-time restore of a branch, a new branch from a past point, or a snapshot (NEON-CUTOVER
  §5 and §6).
- **A restore never goes straight to the live site.** Follow RETENTION.md "Backups and branches", steps 1–5: restore
  into a new branch, replay the privacy decisions made since the restore point, check them, and only then make the
  branch live.
- Before each production migration, make a restore point (a snapshot or a branch `pre-<change>-<date>`).
- Branches copied from production carry personal data. Make them only when needed; delete them after use.
- `BETTER_AUTH_SECRET` and `MFA_ENCRYPTION_KEY` are not in the database. Back both up before cutover (NEON-CUTOVER §6).
  Where: **[owner]**.
- The erasure key lives in the table `public.erasure_key` (migration 0026). Every backup and dump holds it. Treat
  dumps as secret.

### Local restore drill (pg_dump and pg_restore)

**Rehearsed locally on 2026-11-15 (Claude):** `pg_dump -Fc` of the local `atlas` database (1.6 MB, inside the
container), `pg_restore --exit-on-error` into a new database `atlas_restore_drill_20261115`: exit 0, about one second.
Compared: shops 22, claims 0, reports 0, media 0, claim documents 0, audit events 28 472, accounts 6, migrations 46,
erased details 0, privacy removals 7; 214 row-level-security policies; 138 functions in `public`; 17 rows in the public
projection: all equal. The dump file was deleted after; the drill database was left for the owner to drop
(`dropdb atlas_restore_drill_20261115`). pgTAP against the restored copy (step 5): PASS, 68 tests. Not done: the privacy replay
(step 6), which needs a real erasure to replay. The hosted drill on Neon is not done (LAUNCH-CHECKLIST H). The
local stack holds only labelled fixtures, no real person's data (RETENTION.md).

Run from the repository root. Keep the dump outside the repository (for example a temporary directory with mode 700).

```sh
pnpm bootstrap                                       # Docker stack, migrations, demo seed
D=<a temporary directory outside the repository>

# 1. Baseline of the source database
docker compose exec -T db psql -U postgres -d atlas -At \
  -c "select name, checksum from public.schema_migrations order by name" > "$D/migrations-before.txt"
docker compose exec -T db psql -U postgres -d atlas -At \
  -c "select listing_status, count(*) from public.shops group by 1 order by 1" > "$D/counts-before.txt"

# 2. Dump (custom format) and time it
time docker compose exec -T db pg_dump -U postgres -d atlas --format=custom > "$D/atlas.dump"

# 3. Restore into a new database in the same cluster (the login roles are cluster-wide and already exist)
docker compose exec -T db createdb -U postgres atlas_drill
time docker compose exec -T db pg_restore -U postgres -d atlas_drill --exit-on-error < "$D/atlas.dump"

# 4. Compare (repeat step 1's queries with -d atlas_drill into *-after.txt, then)
diff "$D/migrations-before.txt" "$D/migrations-after.txt"
diff "$D/counts-before.txt" "$D/counts-after.txt"

# 5. The security model on the copy
docker compose exec -T db sh -c 'pg_prove -U postgres -d atlas_drill /tests/*.sql'
```

6. **Privacy replay (RETENTION.md steps 2–4).** After the dump, decide one removal or privacy request in the local app
   (`pnpm dev`, a fixture admin, `/admin/reports`), so the source holds a decision the dump lacks. Export that
   request, its `erased_details` rows, any `shops.location_withheld_at` mark and the scrubbed listing text from
   `atlas` with `psql \copy`. Write them into `atlas_drill`. Check the listing's fields with `public.is_erased`. No
   export script exists yet: write down every query used, so the hosted drill can reuse them.
7. Clean up: `docker compose exec -T db dropdb -U postgres atlas_drill`, then delete the dump.

**Pass:** `pg_restore` exits 0. Both `diff`s are empty. pgTAP reports `Result: PASS`. Every replayed value reads as
erased, and a withheld listing has no point. **Record in STATUS:** date, who ran it, each command with its exit
status, the counts, the dump and restore times, and anything that failed.

The hosted drill on Neon is in `LAUNCH-CHECKLIST.md` (H).

## Database migrations in production

- **Files.** `db/migrations/NNNN_<name>.sql`, applied in name order. Each runs in its own transaction and is recorded
  with its checksum in `public.schema_migrations`. The runner refuses an applied file that changed: add a new
  migration instead.
- **Runner.** `pnpm db:migrate` (`scripts/db.ts migrate`) with `DATABASE_URL_ADMIN`: the migration owner
  (`neondb_owner`) on the direct host, from the operator's shell only. Never from the app. CI never touches a hosted
  database.
- **Order.**
  1. The migration has landed on `main` with its integration and pgTAP tests.
  2. Apply it to a preview branch first. Run pgTAP and `pnpm test:integration` against that branch (NEON-CUTOVER §3).
  3. Make a restore point of the production branch.
  4. Run `pnpm db:migrate` against production.
  5. If the migration adds a login role, run `pnpm db:passwords` (each role gets the password its `DATABASE_URL_*`
     carries).
  6. Run `pnpm data:guard` with `DEMO_MODE=false` (never `--staging-test-on` or `--test-on` against production). It
     must pass.
  7. If the taxonomy changed, run `pnpm content:sync` (no `--demo-on`; it fails on an active draft).
  8. Deploy the build that needs the change. The running build must keep working against the migrated schema until
     then.
- **Irreversible migrations need the owner.** A migration that drops or destroys data, or cannot be undone by a new
  migration, waits for the owner's approval (CLAUDE.md).
- **Rollback notes.** Every migration's header says how to undo it, as "Rollback, in a new migration: …" (every
  files, checked 2026-11-15). Undo means a new forward migration. Restoring the branch to the restore point is the
  last resort: rows written since are lost unless exported first (NEON-CUTOVER §6), and the privacy replay applies.
- **Never against production:** `pnpm db:reset` and `pnpm db:env` (both refuse non-local hosts), and `pnpm db:seed`
  (it needs `--fixtures-on <host>` and is for development branches only, or `--staging-test-on <host>` for the
  staging branch's synthetic test data, STAGING-CONFIG §7). `pnpm data:guard` fails on either anywhere else.

## Country publication

Geo-expansion ticket 01 (ADR-0012 §2, D-084 §2, migration 0049). Each database authorizes publication per country in
`countries.publication`. Geographic readiness (rules, polygon, places) and directory coverage (published listings) are
derived; neither is stored and neither publishes anything.

| Value | Where | What publishes |
|---|---|---|
| `closed` | Every database; every new country row (no migration sets another value, Belgium included) | Nothing |
| `test` | Only a local database, CI, or a non-production database named with `--test-on <host>` | Only labelled synthetic listings: demo, or on a fixture-gazetteer or staging-test place |
| `public` | Production after the owner's go for that country | Only genuine listings; never a synthetic one |

```sh
DATABASE_URL_OPERATOR='postgresql://atlas_operator:…' pnpm countries list
DATABASE_URL_OPERATOR='postgresql://atlas_operator:…' ROLES_ACTOR='your name' pnpm countries publication BE public
```

- **Production (Neon `main`):** `closed` or `public` only. Set `public` per country only after the owner's written go,
  which follows D-009 (a licensed gazetteer), D-010 (controller and legal), the launch gates, counsel for that
  jurisdiction and the moderation capacity of ADR-0012 §10: every cell of the country's row in
  [REVIEW-CAPACITY.md](REVIEW-CAPACITY.md) filled with a real reviewer and their languages (an empty cell means not
  ready). Record the go and the command's output in docs/review/LANE-LOG.md. Until real, rights-compliant listings are published in a `public` country, the hosted site
  shows no listings, and that is correct.
- **Never synthetic shops in production** (owner §2): no demo shop and no shop, draft or published, on a staging-test or
  fixture place. Hosted checks use the staging-test places and terms only (STAGING-CONFIG §7); publishing paths are
  tested locally and in CI, where `pnpm db:reset` sets BE, NL and LU to `test`.
- **`test` elsewhere:** the command refuses it unless the target is local or `--test-on <host>` names the URL's own host
  (as `pnpm db:seed --fixtures-on`, which sets the fixtures' countries to `test` on the host it names); it refuses
  `--test-on` with any other host or value. `pnpm data:guard` fails for a `test` country and for every shop on
  synthetic data, draft or published, anywhere but a local database and the host named with its own
  `--test-on <host>`. Never pass `--test-on` against production, so there both always fail.
- **What a change does:** one transaction, with the audit event `country.publication_changed` (actor, from, to) and
  `publication_set_on`. It publishes no draft and restores nothing. Lowering it (or any change) is refused while a
  published listing there would not be allowed under the new value ("BE has 3 published listings that closed would not
  allow"): editors suppress them first, each with its reason, then the operator sets it again.
- **Editors** see a refused publication or restore as "Publishing in this listing's country is not authorized for it"
  (`listing.publication_held` in the audit log). The refusal comes only when the change would publish: a stale or
  impossible change, a privacy gate or a closed listing's restore answers as before. A refused publication takes no
  catalogue number.

## Deployment checks

Before any deployment is promoted (ticket 66), each of these must pass. None runs against production without the
owner.

- **The build refuses a wrong environment** (`next.config.ts`, `lib/deployment-env.ts`, tested): a non-https site URL,
  databases without TLS or sharing a role, short secrets, operator-only settings (`DATABASE_URL_ADMIN`,
  `DATABASE_URL_OPERATOR`, `ROLES_ACTOR`, `LOCAL_INBOX_URL`), a disk media store, `CLAIM_PDF_EVIDENCE=on` (until
  ticket 100), missing Turnstile keys, mail without a provider (`SMTP_HOST`, `MAIL_FROM`, a local host), demo mode,
  missing street tiles or contact address.
- **`pnpm data:guard`** against the target database with `DEMO_MODE=false`: no demo shop, fixture place or fixture
  account, no staging test data, and no position from an OpenStreetMap source while its credit is not shown (ticket
  42). On the staging branch, with its test data: `pnpm data:guard --staging-test-on <staging host>`.
- **`pnpm auth:verify`** against the deployment (LAUNCH-CHECKLIST A).
- **The hosted plans** in LAUNCH-CHECKLIST section 2 that the change touches, and the staging once-only checks
  (section 3).

## Deployment rollback

- Hosting is Vercel (`vercel.json`, docs/03 "Deployment"). Vercel keeps earlier deployments. Roll back with Instant
  Rollback, or by promoting the previous production deployment. This is a production change: the owner approves it.
- Environment changes apply only to new deployments. A fixed variable needs a redeploy.
- Migrations are forward-only. Before rolling the app back across a migration, check that the older build works on the
  current schema. If it does not, apply the forward migration from the header first. Restore the database only as
  the last resort (section above).
- Public pages: Proxy checks each profile's status live, so a rollback cannot bring back a suppressed listing.
- Tiles: archives are dated. To roll the map back, rebuild with the previous TileJSON URL. Keep an old archive until no
  deployed site names it (MAP-TILES.md "Refresh").
- Record the rollback in the incident record and in STATUS.

## Monitoring and alerting

**State:** no monitoring service and no alert channel are chosen **[owner]**. The adapter is built and wired (ticket
66, `lib/monitoring.ts`): every server error Next.js captures (`instrumentation.ts` `onRequestError`) and every
operational event of the server (sign-in, mail, staff checks, audit, store, scanner, retention, searches, Proxy's
checks, the database pools) goes out as one redacted JSON line on stderr with a stable `event` name (e-mail, phone,
IP, tokens, credentials, database URLs, query strings removed; names and postal addresses are not detected, so code
must not put them in messages; a caught error is reported by its name, code and kind only, never its message). A
provider's client is added in `report()` once chosen; until then the host's log stream carries the lines. Next.js also
prints a captured error itself in production; the provider's log drain must apply the same rule. The retention job's
counts are an info line on stdout. In the browser only `app/error.tsx` and the map's first street-tile failure log, to
the browser console.

Rule for every log line and alert: no email address, IP address, token, session id, sign-in link or file content.

| Signal | Event (`event` field) | Alert when | Level |
|---|---|---|---|
| Route errors | `request_error` (instrumentation.ts); 5xx in the host's logs | 5xx rate above normal **[owner: threshold]** | S2 |
| Database unreachable or slow | `proxy_check_failed` (Proxy's 503), `db_client_error` (a pool's idle connection failed), `db_slow` (warning: a statement on any pooled connection over 500 ms from send to answer, with its role, duration and how full its pool was: `open`, `idle`, `waiting`), and on every database timeout `timeoutStage` (`pool`: no free connection in the pool within 2 s, the pool full; `connect`: a new connection not opened in 2 s, the database or the network slow; `statement`: cut off at 2 s, a slow database or query), `search_failed`; the pools give up after 2 s (`lib/db/pool.ts`); Neon's monitoring | Any burst of 503s or `db_client_error`; `db_slow` above normal; Neon latency or connection limits | S2 |
| Auth errors | `sign_in_link_not_sent`, `staff_check_failed` (and `/admin` 503, D-046), `audit_not_written`, `owner_check_failed` | Any staff check failure; sign-in failures above normal | S2 |
| Failed mails | `mail_failed` (every failed send, with nodemailer's code and the SMTP reply code: 4xx temporary, 5xx permanent), `sign_in_link_not_sent`, `nomination_receipt_not_sent`, `report_receipt_not_sent`; the provider's bounces and complaints (DP-29) | Any run of failures; bounce rate above normal | S2 |
| Tiles | Several signals, none trusted alone (owner 2026-11-19, N-5): the tile Worker's requests, status codes and CPU time (Cloudflare's analytics); an uptime check of the TileJSON and `/<archive>/health` (MAP-TILES.md step 7); latency, p50 and p95 measured from the hosting region (LAUNCH-CHECKLIST C); the fallback a visitor gets, tested (`phone-shell.spec.ts`: an outage leaves the sheet and the list working); and the browser's own tile failures (ticket 104): counted once per visit by kind (`http`, `network`, `other`) on the staff activity page, and logged as `map_tiles_failed` with counts by kind at most once a minute per process (an alert can watch that line); aborted tiles are not counted, and a browser can send these at will, so they show a trend, not an exact count. To verify on the hosted tile Worker: that a real outage shows in both, and the thresholds. Which provider and thresholds apply follows the tile host's configuration (D-057) | Health check failing; Worker 5xx; p95 over the recorded value | S3 |
| Retention job | the info line `retention_purge` with its counts (stdout), `retention_purge_failed` (with the part) | A failure; no `retention_purge` line for more than 2 hours | S2 |
| Malware scanner | `claim_document_scan_failed`, `claim_document_infected` (warning; review it) | Any scan failure; any refusal | S2 |
| Media store | `media_upload_failed`, `store_unavailable`, `store_misconfigured`, `media_deletion_deferred` (warning; the sweep retries) | Any run of failures; any `store_misconfigured` | S2 |
| Other writes | `report_not_saved`, `nomination_not_saved`, `owner_proposal_not_saved`, `import_check_failed`, `claim_document_upload_failed`, `activity_not_recorded` (warning) | Any run of failures | S3 |
| Cost | Cloudflare billing notifications (tiles limit $10/month, MAP-TILES.md); Vercel usage; Neon consumption | Above the owner's limits | S3 |

The checks that prove each alert fires are in `LAUNCH-CHECKLIST.md` (I).

## Secret management

- **Where secrets live.** The hosting provider's secret store (Vercel environment variables), with production and
  preview apart. Server-only values never get a `NEXT_PUBLIC_` prefix. The e2e bundle scan checks the database URLs
  and server keys.
- **Operator-only values** (`DATABASE_URL_ADMIN`, `DATABASE_URL_OPERATOR`, `ROLES_ACTOR`, `AUTH_VERIFY_URL`) live
  only in the operator's shell for one command. Never in the app's environment, CI secrets or the repository. So does
  the operator's copy of `VERCEL_AUTOMATION_BYPASS_SECRET` (`pnpm auth:verify` on a protected staging); Vercel gives
  deployments that variable itself, and it is never set by hand.
- **Local** values live in `.env.local`, which is never committed. `pnpm secrets:scan` checks the git history.
- **Backups** of `BETTER_AUTH_SECRET` and `MFA_ENCRYPTION_KEY`: **[owner: location]**.

| Secret | Rotate | Effect |
|---|---|---|
| `BETTER_AUTH_SECRET` | Generate a long random value. Set it. Redeploy. | Everyone is signed out. |
| `MFA_ENCRYPTION_KEY` | No re-seal tool exists. Set a new key (32 random bytes, base64), redeploy, then run `pnpm roles reset-mfa` for every editor and admin. Each enrols again with a set-up code handed over out of band (docs/ROLES.md). | Every staff factor must be reset. Losing the key has the same effect. |
| `ABUSE_HMAC_SECRET` | Set a new long random value. Redeploy. | The rate-limit counts start again. |
| Login-role passwords (`atlas_public`, `atlas_app`, `atlas_auth`, `atlas_operator`) | Put new passwords (letters, digits, `-` and `_` only) into the operator's copies of the `DATABASE_URL_*` values. Run `pnpm db:passwords` with `DATABASE_URL_ADMIN`. Set the new app URLs. Redeploy. | Between the password change and the redeploy the app's old password fails: a short outage. For a leak, do it at once. |
| `neondb_owner` (`DATABASE_URL_ADMIN`) | Reset the password in Neon. Update the operator's copy. | Only the operator's tools are affected. |
| `SMTP_PASSWORD` | Issue a new credential at the provider (DP-29). Set it. Redeploy. Revoke the old one. | None if done in that order. |
| `TURNSTILE_SECRET_KEY` | Rotate it in Cloudflare's Turnstile settings. Set it. Redeploy. | Sign-in can fail until the new secret is deployed. |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Issue a new token scoped to the two buckets. Set it. Redeploy. Revoke the old one. On a leak, revoke first. | Uploads are off while no valid token is set. |
| `CRON_SECRET` | Set a new long random value. Redeploy. | Vercel Cron sends the new value. |
| The tile pipeline's R2 token | Issue a new token scoped to the tile bucket. Revoke the old one. | None for visitors. |
| `public.erasure_key` (in the database) | Do not rotate without a reviewed migration. | A new key would no longer match the stored hashes that stop erased values returning (D-052). |

## Dependencies

| Service | Used for | State (2026-11-15) |
|---|---|---|
| Vercel | Hosting, the retention Schedule | Project `printmaps` on the owner's Hobby team (owner 2026-11-28, D-082), no deployment yet; Git deployments off (`vercel.json`). The retention job is a Vercel Schedule every 30 minutes (RETENTION.md), which Hobby and Pro both run. Function region **[owner + counsel, DP-28]**. |
| Neon | Postgres + PostGIS | Project `print-maps`, AWS Frankfurt; the `dev` branch verified 2026-11-06. No production branch. |
| Cloudflare | Turnstile, R2 media and evidence, the tile Worker | No authorised Print Shop Atlas account **[owner]**. |
| Mail provider | Sign-in links and notices | Not chosen (DP-29). The SMTP transport is not built yet: no code reads `SMTP_*`. |
| ClamAV scanner | PDF claim evidence | Hosting not chosen **[owner]**. How the app reaches a private scanner from Vercel is undecided. |
| Monitoring service | Errors and alerts | Not chosen **[owner]**. |
| Domain and DNS | The site, tiles, mail records | Not decided (D-001). |
| Git forge | CI | No remote; CI does not run (IMPLEMENTATION-PATH §3). |
