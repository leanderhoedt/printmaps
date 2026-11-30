# Print Shop Atlas: Claude Code Starter Pack

A **spec-first, brand-first** project kit for building a high-quality print shop directory as a transparent industry resource by PREPTA.

This repository started as a starter pack of **planning documents and Claude prompts**. The specification now covers 54 functional requirements (spec v1.3), and the application is being built ticket by ticket (`.scratch/atlas-v1/`, `docs/STATUS.md`).

## Local development (the application)

Needs Node 26 (`.nvmrc`; 24 still works), pnpm 11 (`packageManager`), Docker (the local Postgres + PostGIS + pgTAP and Mailpit stack, `compose.yaml`) and Google Chrome (the e2e tests use the installed Chrome). From a fresh clone:

```bash
pnpm install --frozen-lockfile
pnpm exec playwright install webkit firefox   # browsers for the WebKit and Firefox journey projects
pnpm bootstrap          # local stack: start (first run builds the database image), .env.local, migrations + demo seed + taxonomy sync
pnpm check              # format, typecheck, lint, unit tests, contrast
pnpm test:integration   # database seams against the local stack (each login role, real Better Auth sessions)
pnpm test:db            # pgTAP: grants, RLS, the per-role allowlists and security properties (db/tests)
pnpm auth:verify        # probes a running site: no auth or database endpoint served, links not spent by a GET
pnpm build              # needs no network: the fonts are bundled (app/fonts)
pnpm budget             # first-load JavaScript of every page route against docs/review/js-budget.json (after a build)
pnpm test:e2e           # production build on :3100: Chrome at 1440/390/360 (light and dark) and 1280/768 (light), journeys on WebKit and Firefox, axe
pnpm audit:deps         # dependency audit; fails on high or critical
pnpm secrets:scan       # gitleaks over the git history (Docker)
pnpm dev                # http://localhost:3000/shops/demo-print-house-01
```

The stack runs Postgres 18, the major the Neon project runs. A checkout started before 2026-11-06 (Postgres 17) moves with `pnpm db:stop && pnpm bootstrap`; the database holds fixtures only. Supabase's local containers are no longer used (ticket 87); a hosted development branch is set up with docs/review/NEON-CUTOVER.md.

`pnpm install` needs the npm registry, or a filled pnpm store with `--offline`, and `playwright install` downloads the browsers once. After that only `pnpm audit:deps` and the first Docker image pulls need the network; on macOS, `sandbox-exec -f scripts/no-network.sb pnpm build` checks the offline build. Also: `pnpm db:migrate` (apply new migrations, keep the data), `pnpm db:reset` (empty database → migrations → demo seed → `pnpm content:sync`), `pnpm content:sync` (taxonomy from `content/taxonomy` into the database; a second run changes nothing), `tests/integration/db-types.test.ts` (fails when a migration changes an enum that `lib/db/types.ts` lists), `PROFILE_EVIDENCE=1 pnpm test:e2e`, `PROFILE09_EVIDENCE=1 pnpm test:e2e` and `CHROME_EVIDENCE=1 pnpm test:e2e` (refresh the ticket 01, 09 and 04 screenshots), `pnpm db:stop`. CI runs the same scripts (`.github/workflows/ci.yml`). The last fresh-clone run, with exit codes, is in `docs/STATUS.md`.

Environment variables: `.env.example` documents each one with a comment, and a unit test keeps it, docs/03 and this list in step: `NEXT_PUBLIC_SITE_URL`, `DATABASE_URL_PUBLIC`, `DATABASE_URL_APP`, `DATABASE_URL_AUTH`, `DATABASE_URL_ADMIN` (operator and CI only), `NEXT_PUBLIC_MAP_TILES_URL`, `NEXT_PUBLIC_MAP_STYLE_URL`, `LOCAL_INBOX_URL` (local and test mail only), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `ABUSE_HMAC_SECRET`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `DATABASE_URL_OPERATOR` and `ROLES_ACTOR` (operator only), `DATABASE_URL_LOADER` (the gazetteer loader, `pnpm gazetteer`; operator and CI only), `BETTER_AUTH_SECRET`, `MFA_ENCRYPTION_KEY`, `AUTH_VERIFY_URL` and `VERCEL_AUTOMATION_BYPASS_SECRET` (operator only, `pnpm auth:verify`; the bypass for a protected staging), `CONTACT_EMAIL`, `CRON_SECRET` (the retention job), `NEXT_PUBLIC_PREPTA_URL`, `NEXT_PUBLIC_PREPTA_DISPLAY_NAME`, `OWNER_AUTOPUBLISH_FIELDS`, `GEOCODER_API_KEY`, `NEXT_PUBLIC_ANALYTICS_KEY`, `DEMO_MODE`, `MEDIA_DIR` (the local media store; empty, uploads are unavailable), `CLAMD_URL` (the malware scanner for PDF claim evidence; empty, no PDF is taken), `CLAIM_PDF_EVIDENCE` (`on` to take PDFs, with a scanner, in local builds only until ticket 100; off by default), `CLIENT_IP_HEADER` (the platform's client-address header, behind more than one proxy), `MEDIA_STORE` (empty: the disk store; `r2`: Cloudflare R2), `R2_ENDPOINT`, `R2_REGION`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_MEDIA_BUCKET`, `R2_EVIDENCE_BUCKET`, `TILES_R2_ENDPOINT`, `TILES_R2_BUCKET`, `TILES_R2_ACCESS_KEY_ID`, `TILES_R2_SECRET_ACCESS_KEY` (docs/operations/R2-STORAGE.md).

Demo data is synthetic and labelled (`Demo …`, `.example` domains). Data access and caching rules: `docs/adr/0007-data-access-and-caching.md`.

## Begin from scratch

```bash
mkdir print-shop-atlas && cd print-shop-atlas
# Extract the contents of this starter ZIP here (not in a nested directory)
git init
# Check current Claude Code/plugin docs if commands have changed.
claude plugin install mattpocock-skills@claude-plugins-official
claude
```

Inside Claude Code:

1. Run **`/setup-matt-pocock-skills`** once. Configure **local Markdown issue tracking** and docs path (`docs/` preferred). If the skill generates its own tracker in `.scratch/` or another location, **use it**; don't duplicate tickets. Do not install Matt's skills with `npx skills` as well as the plugin.
2. Paste **the full contents of `prompts/01-SPEC-REVIEW.md`**. Claude reads the entire spec and produces two distinctly rendered design proposals, a test-seam audit and unresolved decisions. It stops for your design signoff.
3. Review the proposed brand comps and mark your chosen visual direction as **approved** in `docs/brand/BRAND-DECISION.md`. Confirm important changes to `docs/DECISIONS.md` if needed. This is essential, branding is not left to an unreviewed code generator.
4. Run **`/to-tickets`** (in Claude Code): tell it to break down `docs/01-PRODUCT-SPEC.md` and companion docs into testable vertical Markdown tickets with blocking edges; cover `FR-001`–`FR-050`. Review the graph for omissions and overly broad tickets.
5. Paste **the full contents of `prompts/02-IMPLEMENT.md`**, then invoke **`/implement-spec`** to orchestrate the ticket graph. If multi-agent parallelism is not viable, use **`/implement`** in ticket-sized chunks. The installed skills use TDD/review discipline as documented by their author.
6. Run checks and inspect real browser screenshots. The app can be functionally complete locally with obviously fictional fixtures, but public launch requires source/licensing, legal, privacy, real shops, email, map tile and brand approvals.

**Important distinction:** Matt Pocock's slash skills include user-invoked commands; pasting ordinary text does not necessarily execute them. Run `/setup-matt-pocock-skills`, `/to-tickets` and `/implement-spec` explicitly in the Claude Code interface. The current reference is [Matt Pocock's skills repository](https://github.com/mattpocock/skills).

### Alternate installation
If you want to **edit the skill files in your repository** rather than get the managed Claude plugin, use `npx skills@latest add mattpocock/skills` **instead** of the plugin, select `setup-matt-pocock-skills`, and follow the prompts. Don't install both routes for one agent.

## Files you received

```text
CLAUDE.md                        Claude agent operating contract
GLOSSARY.md                      Shared print-industry domain language
prompts/
  01-SPEC-REVIEW.md              First prompt: audit + brand concepts, no app implementation
  02-IMPLEMENT.md                Second prompt: build all MUST requirements

docs/
  01-PRODUCT-SPEC.md             Canonical comprehensive PRD/spec; FR-001..FR-050
  02-BRAND-SYSTEM.md             Premium identity, 2 concepts, design tokens and pages
  03-ARCHITECTURE.md             Stack, domain model, API, auth and security
  04-GROWTH.md                   Reddit/Instagram, sharing, SEO and PREPTA boundaries
  05-TRUST-AND-PRIVACY.md        Rights, GDPR, OSM, provenance and neutrality
  06-QUALITY-AND-OPERATIONS.md  Tests, deploy gates, incident operations
  DECISIONS.md                  Choices and approvals
  STATUS.md                     Single current state/handoff
  adr/0001-project-baseline.md  Initial ADR
```

## Why this approach
- Brand is part of the product architecture, not an afterthought.
- Every requirement has an ID and high-level acceptance behavior.
- Free utility for print buyers/shops precedes PREPTA marketing.
- Site ownership is transparent, and organic listing order is never tied to PREPTA.
- Markdown files, local Markdown tickets and ADRs survive context resets.
- Gated public launch prevents synthetic data, unknown rights or missing compliance from being mistaken for finished production readiness.

## Important unverified inputs
- The **Print Shop Atlas** name, domain, typography and palette are proposals, not trademark-cleared or approved.
- PREPTA's official logo and design system are not included. The official PREPTA link must be verified and configured; no hardcoded guess.
- No real print-shop database or licensed shop media is bundled. Only local synthetic dev fixtures are authorized until a real data source is approved.
- Legal/data-controller and map/email/hosting contracts require human confirmation.
