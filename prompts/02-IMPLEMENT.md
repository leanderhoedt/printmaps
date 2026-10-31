# PROMPT 02 — Claude Code / IMPLEMENT FULL SPEC (paste after brand approval + tickets)

You are the principal engineer and design engineer implementing **Print Shop Atlas** end-to-end. This is a real product build, not a static prototype. Use the existing spec pack as your contract and deliver every `MUST` capability with credible local tests and working screens.

## Preconditions
- Read `CLAUDE.md`, all canonical `docs/01-*` through `docs/06-*`, `GLOSSARY.md`, `docs/STATUS.md`, `docs/DECISIONS.md`, relevant ADRs, brand review and decision docs.
- Check that Matt Pocock skills have been installed **by only one method** and `/setup-matt-pocock-skills` configured the local Markdown issue tracker. The spec is already written, so do not create a competing PRD or task system.
- Check that the **human has selected a brand direction** in `docs/brand/BRAND-DECISION.md`. If not, stop only the broad visual identity rollout and request approval; non-visual groundwork may continue if useful.
- `/to-tickets` must have produced local Markdown tickets with `Blocked by` dependencies and traceability for **FR-001 through FR-050**. If missing, explain that I must invoke `/to-tickets` in Claude Code. Do not pretend plain prose invoked a user-only skill.

## Implementation mandate
Implement the entire accepted MVP spec in testable vertical slices. The local project should run from an empty developer environment with documented dependencies, database setup, fixtures and a clear `pnpm dev` flow.

1. Bootstrap Next.js + TypeScript strict + branded Tailwind components, Postgres/PostGIS on Neon with self-hosted Better Auth (ADR-0008), auth, storage, MapLibre and environment adapters per `docs/03-ARCHITECTURE.md`. Use current stable library versions, confirm API details against official docs rather than guessing. Keep database migrations and explicit seed scripts in version control.
2. Implement real public directory APIs / bounded search / geospatial and text query, canonical taxonomy/provenance, deterministic neutral sorting, clustering, readable mobile and desktop map/list and full URL state. The list must function with unavailable map tiles.
3. Implement high-quality published shop profiles and real city/capability pages, disclosure/methodology/privacy routes, sitemap/indexing rules and dynamic branded OG/social exports (real image bytes at specified dimensions).
4. Implement local email auth adapter + real provider integration, role-based owner claim and proposed edits, moderator queues, secure upload/copyright review, duplicate checks and documented audit trail. Do not bypass admin approval or RLS.
5. Implement compliant CSV import *with preview*, attribution, validation, deduplication, review and undo/compensation. **Do not scrape external businesses or silently populate the public map from Google/OSM.** Use obviously synthetic development fixtures locally only.
6. Implement the optional clearly labeled PREPTA maker credit/tool link using `NEXT_PUBLIC_PREPTA_URL` only if supplied. Never fabricate a logo, copy product claims not in approved content, or make owners use PREPTA to be listed.
7. Implement social assets for the claimed owner and editor, including readable Instagram 4:5, story and OG formats, approved imagery and rights metadata. Provide a modest press kit and Reddit/Instagram copy templates in Markdown, with truthful attribution and no fake stats.
8. Build UI to a high editorial standard: use approved visual concept **consistently**, not generic generated SaaS styling. Test actual browser screenshots at mobile/tablet/desktop sizes; fix layout glitches and contrast/focus problems.
9. Implement privacy and authorization constraints, publishing/suppression cache invalidation, slow-provider fallback, error recovery, loading and empty states, rate limits and secure secrets. The production app must never accidentally show demo fixture data.
10. Provide automated tests at the deep service seams, Playwright flows for cross-stack user journeys, accessibility checks, migrations, CI, scripts, local setup, staging/deploy checklist and operations docs. Don't mark tests green without executing them.

## Workflow and skills
- Your implementation orchestration should follow the **installed** Matt Pocock skill contract. `/implement-spec` is a **human-invoked** skill and handles the dependency graph, worktrees, TDD and code review; do not assert a normal prompt can call it on my behalf. If I run `/implement-spec`, follow its instructions. If resources make concurrent implementers unsafe, use `/implement` per ticket or serial execution with explicit documented rationale.
- Treat tickets as narrow **vertical tracer bullets** through UI/service/DB/tests. Respect blocking edges and persist one canonical Markdown ticket per task in the configured local tracker. Do not create a parallel Trello/GitHub to-do list without permission.
- At the end of each slice, update ticket state + `docs/STATUS.md` with FR IDs, test command/results, paths and screenshot evidence. Store architecture changes in ADRs; never quietly change source-of-truth docs to reflect a shortcut.
- Use tests of observable behavior, preferably at API/service and browser boundaries. Use real test DB in integration, and mock only true external providers. Include regression coverage for claim hijacking, invisible/suppressed records, OSM/provenance semantics, image export, consent and URL-search semantics.
- Favor small stable deep modules; avoid blindly creating a new service for every CRUD route. If useful, call installed model-invoked research/design skills after checking their actual names and usage.

## What completion must mean
1. From a clean clone: install, initialize local test DB, apply migrations, seed **labeled synthetic** development shops, start app and exercise all primary roles/flows.
2. Home, discover, real map/list, shareable URLs, shop profiles, corrections, nominations, owner claim, editor moderation, importer, share exports and mobile experiences are actually functional.
3. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, `pnpm build` pass as documented (or report precise failures and conditions).
4. There are no unverified badges, fabricated public stats, stealth PREPTA sales CTAs or unpaid disclosure omissions.
5. `docs/STATUS.md` contains an explicit `FR-001 ... FR-050` pass/fail/blocked matrix with links to tests/tickets, current branch, runnable commands, screenshots and production blockers.
6. `docs/operations/RUNBOOK.md`, `.env.example`, `README.md` and deployment checklist document real provider requirements and exactly what a human must do.
7. Do not publish publicly, post to communities, import real external businesses, pay for services, buy a domain, or claim GDPR/legal signoff unless I explicitly authorize the action.

## Execution stance
Do not stop at a beautiful landing page or a set of mocked routes. Keep following the verified ticket graph to full local MVP completion. If real-world credentials or rights are missing, finish the local functional adapter/demo, honestly mark the corresponding production check as blocked, and continue unblocked work. Surface significant risks/architectural deviations in Markdown instead of concealing them.

## Output on completion
Give me a concise executable setup, branch/repo state, features implemented, test outcomes, screenshot evidence, and a short explicit list of what still requires human approval before launch. Link back to updated Markdown documents rather than dumping implementation narration.
