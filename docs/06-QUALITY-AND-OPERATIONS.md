# QUALITY, RELEASE GATES & OPERATIONS

## Standard Claude Code workflow
1. Read `CLAUDE.md` and canonical spec + linked docs.
2. Configure Matt Pocock skills **once**, choosing a local Markdown issue tracker; skills may control its issue directory. Record setup details in `docs/STATUS.md` and link its ticket files.
3. Use `/to-tickets` on the prepared spec (the spec already exists; don't replace it with a vague PRD), then `/implement` per ticket, each in a new GitButler lane (no worktrees, so not `/implement-spec`; ADR-0002). When the owner asks for autonomous implementation, Claude implements each ticket with the model-invoked `tdd` skill and `/code-review` instead (D-033).
4. For each ticket: scope/test seam → failing behavior-focused test → minimal implementation → browser verification → quality checks → document evidence → update Markdown status.
5. `/code-review` is invoked by implement skills where supported; otherwise use the installed review skill explicitly. Address findings and record in Markdown.
6. Before each deploy: run security, accessibility, privacy and brand gates; report blockers truthfully.

## Demo-mode policy
- Only synthetic company names like `DEMO PRINT HOUSE 01` with `DEMO DATA` status and documentation may be seeded to local/test databases.
- `DEMO_MODE` must never be enabled in production. The launch cannot be advertised as a real directory based on synthetic data.
- Screenshots in brand prototypes must say `illustrative concept` until real shop assets are approved.

## Definition of done, per ticket
- Ticket has FR IDs, blocking edges, a demo action and evidence. No hidden scope changes.
- Relevant runtime behavior implemented at service boundaries, no placeholders that falsely appear production-ready.
- Typed and tested; lint/typecheck/build and targeted test pass; migration includes rollback/migration checks.
- Accessible and responsive; mobile manually or browser-tool tested with screenshot link/file.
- No unauthorized or private data exposure. Error and empty states exist.
- Documentation in Markdown updated (spec if behavior changed, ADR if decision changed, STATUS and ticket status).
- Git changes are reviewable and atomic; avoid large unrecoverable branch changes.

## CI acceptance matrix

| Check | Command/example | Required when |
|---|---|---|
| Format | `pnpm format:check` | Every PR |
| ESLint | `pnpm lint` | Every PR |
| Types | `pnpm typecheck` | Every PR |
| Unit | `pnpm test` | Every PR |
| DB/integration | `pnpm test:integration` | DB changes + nightly |
| DB grants and RLS | `pnpm test:db` (pgTAP) and `pnpm db:advisors` (security advisor) | DB changes + nightly |
| Browser e2e | `pnpm test:e2e` (Chrome at 1440, 390 and 360 in light and dark, and at 1280 and 768 in light; tests tagged `@journey` also on WebKit as an iPhone and on Firefox) | Main and release |
| Build | `pnpm build`, with no network except loopback (the fonts are bundled; Turbopack needs loopback) | Main and release |
| JS budget | `pnpm budget` after a build: first-load JavaScript of every route in the build, within the tolerance of its baseline in `docs/review/js-budget.json`; a new route fails until its baseline is recorded. Record a baseline with `pnpm budget --update` only when a ticket adds a route or first-load JavaScript on purpose, and say why in the lane log | Main and release |
| Accessibility | Playwright + axe + manual keyboard | Every main UX surface |
| Dependency/security | `pnpm audit:deps` (fails on high or critical) and `pnpm secrets:scan` (gitleaks over the git history) | Release |
| Image export | PNG header/dimensions/text/approved data | Release |
| Licensing/privacy | human checklist | Public release |

The workflow `.github/workflows/ci.yml` runs every automated row on each push to `main`, each pull request and nightly, which is stricter than the column above, against the disposable local Docker stack (Postgres + PostGIS + pgTAP, Mailpit; ADR-0008). Its jobs run side by side (static checks, six groups of end-to-end projects, publishing), each with its own database, about 15 minutes in all; `checks` fails unless they all pass. Image export joins with its ticket; the licensing and privacy row is a human checklist. It cannot run until the repository has a forge remote (owner input). Every step runs locally through the same `pnpm` script; only the network-less build needs an OS sandbox: a Linux network namespace in CI, and on macOS `sandbox-exec -f scripts/no-network.sb pnpm build`. Implement the actual scripts, not just document them. If an external provider cannot be tested locally, use an adapter contract and mark staging verification pending.

## Core launch smoke test
- Homepage loads under realistic network + mobile emulation; maker disclosure visible.
- Search city with known genuine published listing; map and list agree; search URL is shareable.
- Filter process and `in house` correctly; no unsupported process badge on shop.
- Shop profile SSR metadata/OG renders, external link works, missing data is explicit.
- Nomination and correction enter moderation; owner claim is not automatically approved.
- Non-admin denied from moderation; other owner denied from editing a shop.
- Editor approves a nomination; listing becomes public and sitemap/search cache update.
- Suppress listing; it disappears from all public endpoints including OG.
- Social export downloads at all three dimensions, with correct provenance and brand.
- No unlicensed images, synthetic businesses or unsupported metrics in production.

## Monitoring and incident response
- Collect route errors, auth errors, DB latency, tile provider errors and failed transactional emails; minimize personal data and redact sensitive payloads.
- Define severity levels, first responder, rollback procedure, backup restoration and data deletion process in `docs/operations/RUNBOOK.md` during implementation.
- If maps fail, keep listings usable. If DB fails, show truthful degraded state; never serve cross-user cached owner/private data.
- Staleness job flags records overdue for review; reports, not automatically removes businesses without policy.
- Privacy complaints and shop correction requests get explicit queue priority; log outcomes.

## Launch sequence, with human signoffs
1. Local end-to-end implementation and green tests.
2. Gate A visual/brand approval record exists; implement selected design.
3. Stage using synthetic data only, then limited licensed pilot real data after sourcing approval.
4. Human reviews sample listings, source provenance, copyright, ranking/claim language and all brand assets.
5. Verify production env, SMTP, RLS, backups, cookies and tile provider. Verify zero demo records.
6. Publish a real launch note with accurate coverage, maker disclosure, methodology and correct links.
7. Only a human or explicitly authorized operator posts Reddit/Instagram assets and follows subreddit policies.

## Markdown source-of-truth contract
- `docs/01-PRODUCT-SPEC.md`: what and why + acceptance. Changes require decision trace.
- `docs/02-BRAND-SYSTEM.md`: intent and design requirements. `docs/brand/` captures decisions/evidence.
- `docs/03-ARCHITECTURE.md`: expected seams and stack. ADRs record divergence.
- `docs/04-GROWTH.md`: content, distribution, analytics definitions.
- `docs/05-TRUST-AND-PRIVACY.md`: privacy and source/verification model.
- `docs/06-QUALITY-AND-OPERATIONS.md`: deployment and quality gates.
- `docs/STATUS.md`: where work stands, blockers and next ticket pointers, updated after each implementation chunk.
- `docs/DECISIONS.md` + `docs/adr/*.md`: decisions and alternatives.
- `GLOSSARY.md`: domain language for agent context.
- **Skill-managed local Markdown ticket files**: issue statuses/dependencies, **only one copy per ticket**; `docs/STATUS.md` links to them. Do not maintain a competing TODO list in code comments or multiple planning tools.

## Handoff rule
Before ending any Claude Code session, write in `docs/STATUS.md`: current branch, latest completed ticket IDs + test commands and results, next unblocked tickets, open questions, relevant files, migration state, production-release blockers. Never say complete when provider keys, licensing, legal approval or real business data are missing.
