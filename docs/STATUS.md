# Project Status: Print Shop Atlas

**Updated:** 2026-11-20
**Current phase:** P0 implementation, 79 of 90 done (2026-11-20): left are tickets 64 and 66 (ready-for-human: the owner's O-4 decision and the hosted checks), 65 (its work done; blocked by 62's trade filter), the hosted R2 check (99), the owner's approvals (taxonomy for 03 and 62, copy rows, counsel's drafts, the human parts of 40, 41, 67, 68) and the hosted services (hosting, Cloudflare account, the Neon staging branch, mail provider, monitoring, domain). No deployment is authorised; a protected staging deployment needs its own authorisation.
**Branch:** GitButler workspace (`gitbutler/workspace`), target `gb-local/main` (local only, no forge remote). Landed: `2bb1410`, `a1d6950`, `ba9539e`, `bda1bd6`, `d6e260f`, `9e2510c`, `9bc1b2c`, `75a98f3`, `614dcb7`, then the D-025 stack `ee7a584`, `c47667e`, `8e0af01`, `662597b`, `6ab046d`, `4025503`, `43d769c`, `3da8826`, `297fc75`, `9e110a2`, then `arch-stack-nextjs-shadcn` `84aa31e` … `0d89a35`. then `tickets-atlas-v1` `68ab49d`, then `t01-walking-skeleton` `0cb4e02` (ticket 01), then `adr-0007-security-review` `f3cf412`, then `t02-offline-setup-ci` `d6dfc52` (ticket 02), then `t03-taxonomy-content-sync` `fdc9c8e` (ticket 03, status `blocked` on the owner's approval of definitions), then `t04-site-chrome` `74d3465` (ticket 04), then `owner-rulings-git-index` `545ff4f` (owner rulings, git index note, taxonomy decision pack), then `t17-about-methodology` `0fecb54` (ticket 17), then `t05-place-gazetteer` `e7f3ca8` (ticket 05), then `t07-magic-link-sign-in` `0a465d7` (ticket 07), then `owner-wave-3-records` `137268b` (About wording D-038, taxonomy summary), then `d037-auth-turnstile-mail` `67a6dbf` (D-037), then `t06-demo-fixtures-guard` `e250974` (ticket 06), then `t10-roles-rls` `e265eba` (ticket 10), then `t26-nominate-a-shop` `4df8953` (ticket 26), then `t46-press-kit` `987e457` (ticket 46), then `wave-3-close` `89bc4de`, then wave 4: `gitbutler-guard` `0f6dd26`, `e2e-skips-lint` `5fb034d`, `owner-wave-4-rulings` `8e5cddf`, `d037-hosted-verification` `467b988`, `t08-explore-list` `32b8fe7` (ticket 08), `t09-shop-profile` `bf91ac5` (ticket 09), `t16-editor-mfa-admin` `12fdd84` (ticket 16), `t24-share-profile` `36be40b` (ticket 24), then `wave-4-close` (these records).
**Issue tracker:** local Markdown (`docs/agents/issue-tracker.md`): `.scratch/atlas-v1/spec.md` (milestones, dependency graph, rules) and `.scratch/atlas-v1/issues/01-…78-…`. Consistency check: `python3 docs/review/tools/check-tickets.py`.
**Brand gate:** Direction A + Mark 1 **approved with conditions** (ADR-0003). Small-size mark approved (D-029). Validation designs **approved** (D-025, 2026-10-30).
**Production launch:** Not authorized. Landing a lane never authorises deployment.

## Owner decisions (2026-10-29)
| Decision | Record |
|---|---|
| Direction A "Printed Atlas" with `#C2381F`, conditions | ADR-0003, D-002, D-020 |
| Mark 1 "Sheet Point", subject to visual validation | ADR-0003, D-015 |
| Attribution "A project by PREPTA" | ADR-0003, D-003, `docs/brand/COPY.md` |
| DP-AM approved → spec v1.1 (AM-01…AM-15, FR-051…FR-054) | D-014, `docs/01-PRODUCT-SPEC.md` v1.1 |
| Land after green checks + review (brand/architecture/irreversible/production still need the owner) | ADR-0002 amendment, D-021, CLAUDE.md |

## Completed
- [x] Starter docs; GitButler repo; Matt Pocock skills (`.scratch/`); lane rule (ADR-0002).
- [x] Gate A review outputs (`docs/review/*`, `docs/brand/*`), two-axis code review, all findings resolved (`docs/review/LANE-LOG.md`).
- [x] Spec v1.1 and the final consistency audit (`docs/review/CONSISTENCY-AUDIT.md`):
  - 0 behaviour contradictions needing the owner;
  - 4 interpretations the owner may veto (K-01…K-04);
  - 10 doc-sync fixes (K-05…K-14);
  - independently testable acceptance criteria for FR-051…054;
  - full FR → slice → seam → scenario matrix.
- [x] `docs/brand/DESIGN-TOKENS.md`, `docs/brand/COPY.md`, `docs/brand/COMPONENT-STATES.md` (final for Direction A).

## Commands run (real results)
| Command | Result |
|---|---|
| `node docs/brand/tools/contrast.mjs` | exit 0 |
| `node docs/brand/tools/axe-check.mjs` (both Gate A prototypes, 32 views) | exit 0 |
| `node docs/brand/tools/axe-check.mjs docs/brand/marks/index.html` | exit 0 |
| `python3 docs/review/tools/check-fr-coverage.py` | 54/54, exit 0 |
| `but land starter-pack-import --yes`, `but land gate-a-review --yes` | landed `2bb1410`, then `a1d6950` + `ba9539e` |
| `but land visual-review-d025 / d025-p1-revision / d025-approval-records / d031-landscape-validation --yes` | landed, main at `9e110a2` |
| Next.js baseline, Node 24.14.1 (lane `arch-stack-nextjs-shadcn`, after the rebase): `pnpm install --frozen-lockfile`, `pnpm check`, `pnpm build`, `pnpm test:e2e` | all exit 0; 35 unit tests, 88 e2e (11 tests × 8 projects) |
| Ticket 01 (Node 24.14.1, local Supabase), after the review fixes: `pnpm check`, `pnpm test:integration`, `pnpm test:e2e` | exit 0 (40 unit), exit 0 (4 passed), exit 0 (123 passed) |
| ADR-0007 security review (Node 24.14.1, local Supabase), after the review fixes: `pnpm check`, `pnpm test:integration`, `pnpm test:db`, `pnpm db:advisors`, `pnpm test:e2e` | exit 0 (40 unit), exit 0 (15), PASS (13 pgTAP), exit 0 (only the two evaluated lint-0010 exceptions), exit 0 (126 passed, 42 skipped server-only duplicates) |
| Ticket 02, the README commands in a fresh clone of the lane branch (Node 24.14.1, after the review fixes): `pnpm install --frozen-lockfile`, `pnpm exec playwright install webkit firefox`, `pnpm bootstrap`, `pnpm check`, `pnpm test:integration`, `pnpm test:db`, `pnpm db:advisors`, `pnpm build` in a sandbox with no network but loopback, `pnpm budget`, `pnpm test:e2e`, `pnpm audit:deps`, `pnpm secrets:scan` | all exit 0: 43 unit, 15 integration, 13 pgTAP, advisor clean, offline build, budget within tolerance for all 5 routes, 134 e2e passed (42 skipped server-only duplicates), audit 1 low + 1 moderate (development tooling only), no leaks |
| Application tests | Stack baseline plus ticket 01: label and link units, the anon read boundary (S4 part), the profile over HTTP (S6 part) and in the browser with axe (S7). |

## Validation set (approved, D-025, 2026-10-30)
- Brand validation set (ADR-0003 §6):
  - desktop landing with an interactive map, and mobile landing;
  - shop detail page;
  - Instagram 4:5 feature and 9:16 story/Reel cover;
  - Open Graph card plus a Reddit preview check;
  - claim-your-shop flow;
  - logo validation (16/32/64, colourways, misread check, nav/social tests);
  - shared design system (`docs/brand/system/`).

## Next actions
- [x] Claude: validation set built and checked; evaluation in `docs/brand/BRAND-VALIDATION.md`. Lane `brand-system-validation` lands after its review.
- [x] **You:** decided D-023, D-024, D-026, D-027, D-028 (2026-10-30, spec v1.2, ADR-0005).
- [x] Claude: the six P1 visual fixes (owner, 2026-10-30), an independent re-review with a fix pass, the re-rendered board and the before/after assessment (`docs/brand/VISUAL-REVIEW.md` round 2; lane `d025-p1-revision`).
- [x] **You:** approved D-025, confirmed D-028 with clarifications, chose the landscape side panel (D-031), 2026-10-30.
- [x] Claude: two-axis `/code-review` on the D-025 lanes and the D-031 landscape lane, findings fixed, all four lanes landed (D-021, LANE-LOG).
- [x] Claude: recorded the frontend stack clarification (D-032, ADR-0006, docs/03, docs/02, CLAUDE.md) with a rendered branded validation screen (`/design-system`, `docs/review/stack-validation/`); lane `arch-stack-nextjs-shadcn` reviewed and re-checked after the rebase.
- [ ] **You (optional):** open `docs/brand/logo/favicon-test.html` in your browsers for the real-tab favicon check.
- [x] **You:** ran `/to-tickets`; approved the breakdown with revisions (2026-10-30). Claude published `.scratch/atlas-v1/` (78 tickets after the two-axis review; every MUST FR in P0; milestones A–E; dependency graph and waves in `spec.md`).
- [ ] Claude: implement the tickets in dependency order, one new lane each, starting with 01 (D-033: "You have my approval to publish the revised tickets and proceed with Ticket 01 once the revised plan passes consistency checks."). `/implement` is owner-only, so Claude uses the model-invoked `tdd` skill and `/code-review` (D-033); lanes land under D-021; no deployment without the owner.
- [ ] **You:** supply the owner inputs listed in `.scratch/atlas-v1/spec.md` §8 when available (name/domain, tiles, PREPTA URL, licensed data, legal, hosting, SMTP, git remote).

## Human input required before public deployment
Approved name/domain (D-001), the owner's confirmation of D-043's set-up-code step for editors and admins (and D-042, which the owner may veto), the hosted MFA configuration and checks (docs/AUTH.md, ticket 66), the D-037 hosted verification (the owner conditionally accepted the low-severity residual on 2026-10-31, once the safeguards are verified on the hosted project: docs/AUTH.md "Hosted verification"), the two Turnstile widgets and Supabase Auth settings (docs/AUTH.md), approved taxonomy definitions (D-035: five concepts approved for development and demo only; production sync needs the owner's review of `docs/review/TAXONOMY-DECISION-PACK.md`), PREPTA URL and brand assets (D-008), licensed starter dataset and gazetteer source licence (D-009), data controller + contact email + privacy/terms review incl. GDPR Art. 14 approach (D-010), tile provider (DP-16), SMTP provider (DP-29), EU hosting region (DP-28), trademark clearance of name and mark (Gate C).

## Visual QA artifacts
- Gate A concepts: `docs/brand/screenshots/concept-a/`, `docs/brand/screenshots/concept-b/` (each with `REVIEW.md`), `docs/brand/screenshots/marks-board-1440.png`.
- Validation set (lane `brand-system-validation`): `docs/brand/screenshots/{system,logo,social,landing,profile,claim}/`, each with `REVIEW.md`. Evaluation: `docs/brand/BRAND-VALIDATION.md`.
- D-025 review board: `docs/brand/review/index.html` (renders in `review/shots/`, including the D-031 landscape renders at 844×390, 667×375 and 740×360; round-1 renders in `review/before/`). Critique: `docs/brand/VISUAL-REVIEW.md`. `screenshots/landing/` is superseded by the board.
- Stack validation (D-032): `/design-system` renders, 44 PNGs in `docs/review/stack-validation/` (README there).
- Milestone B discovery review: `docs/review/evidence/milestone-b-discovery/` (40 screens, `REVIEW.md`). Ticket 20: `docs/review/evidence/20-map-results/` (8 screens at 1440 light and 390 dark, the plans as the definer). Ticket 28: `docs/review/evidence/28-phone-shell/` (12 phone screens).

## Handoff log (append after each development session)

### 2026-10-29: Starter docs created
- Repository implementation: not started.
- Tests executed: none; no app code exists yet.
- Ticket graph: to be generated by installed Matt Pocock skill.
- Risks: brand and data licensing remain deliberately provisional.

### 2026-10-29: Setup + Gate A review
- Setup: GitButler repo, Matt Pocock skills (local Markdown, `.scratch/`), lane rule (ADR-0002).
- Gate A outputs produced (see Completed). Lane `gate-a-review` holds the starter-pack import commit, then the Gate A commit.
- Tests executed: contrast script (exit 0), screenshot dimension checks, overflow checks, axe parity audit. No application tests (no app code).
- Migration state: none (no DB yet).
- Blockers: brand approval (Gate A), amendment approval, and every production item listed above.

### 2026-10-29: Gate A decisions
- Owner approved Direction A + Mark 1 (conditions), DP-AM and the landing policy. Spec v1.1 applied, consistency audit done, design-system docs written (lane `gate-a-decisions`).
- Two-axis review of `gate-a-decisions`: all high findings fixed (see `docs/review/LANE-LOG.md`).
- Commands: `python3 docs/review/tools/check-fr-coverage.py` exit 0 (54/54). `node docs/brand/tools/contrast.mjs` exit 0. Stale-term scan: `grep -rn "claim_source\|Sponsor link\|Owner confirmed\|Editorially checked\|Business claimed" docs/0*.md GLOSSARY.md` hits only intentional history notes.
- Migration state: none (no DB yet). Blockers: D-023…D-027 owner decisions, plus the production items above.

### 2026-10-30: Brand validation set
- Built the shared design system, logo validation, social/story/OG, landing with the live MapLibre map (Natural Earth, public domain), phone `/explore` options board, profile pages and claim flow.
- Checks run by Claude: `landing-interaction-check.mjs` exit 0 (17/17); `axe-check.mjs` profile + claim 192/192 exit 0; `contrast.mjs` exit 0. Builder-run: landing axe 48/48, components light/dark, logo PNG export.
- Fixes: demo claim dates no longer in the future (13 re-shots); page-local notice patches replaced by `atlas.css` fixes (35 re-shots).
- Review: two-axis `/code-review` found 13 issue groups (6 high), all fixed. Final checks by Claude: interaction 24/24; axe 126/126 + 6/6; contrast, coverage and PNG checks exit 0.
- Blockers: owner decisions D-023…D-028 (in BRAND-VALIDATION §8), then `/to-tickets`.

### 2026-10-30: Owner decisions recorded (lane `spec-v1-2-decisions`)
- Approved: D-026 map-first (UX requirements quoted in COMPONENT-STATES §3a), AM-16, AM-17, D-027, and the D-028 principle. Claude's D-028 formula (expected distance R·f(d/R), ADR-0005, revised after review from an RMS draft) awaits owner confirmation.
- Two-axis review of this lane: all findings fixed (LANE-LOG). Checks: `check-fr-coverage.py` exit 0; `expected-distance.py` self-check ok; `contrast.mjs` exit 0.

### 2026-10-30: D-025 P1 round (lane `d025-p1-revision`)
- Owner decisions recorded: D-025 Option 1 (fix six P1 issues, then re-review), D-029 small-size mark direction, D-030 OSM basemap for the Ghent prototype only.
- Built:
  - map-first phone shell for the landing and `/explore`;
  - OSM-derived Ghent extract and plate (`validation/landing/data/osm-ghent/README.md`);
  - sheet snaps, gestures and containment; padding and the "in this view" count;
  - D-028 distances in the prototype, plus a proposed street-zoom rule (ADR-0005 §5);
  - atlas signatures and ink clusters; district labels;
  - shop-owned share templates; tickless 16/24 mark and a consistent favicon set;
  - before/after board.
- Review: an independent reviewer drove the live pages (320–1440, light/dark, touch) and rated the round "partly" there. A fix pass followed: controls vs markers, small and short screens, labels, street-zoom rule, favicons, social numbering and disclosure sizes. The reviewer re-checked the fixes, and a final small pass fixed what it found. Details: VISUAL-REVIEW round 2 and LANE-LOG.
- Checks by Claude: interaction 54/54 exit 0; axe 125/125 + board 3/3 exit 0; 392 PNGs valid; contrast exit 0; FR coverage 54/54; `expected-distance.py` ok; `export-png.mjs` exit 0; `favicon-compare.mjs` exit 0; board re-captured.
- Not built: landscape (owner decision pending), selected-card actions, street names, camera in the URL. No application code yet. Migration state: none.
- Blockers: the owner's D-025 re-review, D-028 confirmation and the landscape pattern; then `/to-tickets`.

### 2026-10-30: D-025 approved; decisions recorded (lane `d025-approval-records`)
- **Owner decisions:**
  - D-025: the validation set is approved as implementation baselines.
  - D-028: formula and 25% viewport rule confirmed, with six clarifications.
  - D-031: landscape side panel, with ten refinements.
- **Recorded in:** DECISIONS, ADR-0003, ADR-0005, spec v1.3 (FR-005 landscape and real devices, FR-009 selected-shop journey and map quality, FR-011 viewport inclusion), TEST-SEAMS S1 and J10, COMPONENT-STATES §3a, IMPLEMENTATION-PATH (follow-ups, release classification), BRAND-VALIDATION §9 (baselines, validated vs prototype-only).
- **Next:** the owner also asked to lock the frontend stack (Next.js/shadcn) before tickets; that work runs in its own lane.
- **Commands:** `python3 docs/review/tools/check-fr-coverage.py` exit 0 (54/54) after the spec v1.3 edits.

### 2026-10-30: D-031 validated, D-025 stack landed, stack locked (D-032)
- **D-031 landscape side panel** (lane `d031-landscape-validation`): built in the landing and `/explore` prototypes and rendered at 844×390, 667×375 and 740×360 (map 66 / 63 / 66% of the width). A two-axis review found no critical or high issues; its 20 findings were fixed in pass 3:
  - shell from CSS;
  - safe-area hook (`?insets=`);
  - full map/list views at browser-chrome heights;
  - compact cards;
  - focus halo;
  - live count in Map view.
  - Claude also restored the evidence labels and city-level notes in the compact cards (P11).
- **Checks by Claude:** interaction 73/73 exit 0; axe 125/125 + board 3/3; `capture.mjs` exit 0 (128 PNGs); 397 PNGs valid.
- **Landed:** `visual-review-d025`, `d025-p1-revision`, `d025-approval-records`, `d031-landscape-validation` (main at `9e110a2`).
- **Stack (D-032):** the owner's architecture clarification is recorded in ADR-0006, docs/03, docs/02, CLAUDE.md and DECISIONS. Lane `arch-stack-nextjs-shadcn` holds the Next.js 16 + shadcn/ui baseline (built by a Sonnet subagent). The review's two highs are resolved: the hidden dependency by landing the D-025 stack first, the focus ring by an outside ring with a halo. After the rebase, Node 24.14.1: install, `pnpm check` (35 unit), build and e2e (88) all exit 0.
- **Migration state:** none (no DB yet).
- **Blockers:** none for `/to-tickets`. The production items above still need the owner. No deployment is authorised.


### 2026-10-30: Ticket backlog published (lane `tickets-atlas-v1`)
- `/to-tickets` run by the owner; breakdown approved with revisions. Published `.scratch/atlas-v1/` with 78 tickets (P0 68 · P1 2 · P2 8) in milestones A–E after the two-axis review; every MUST FR is covered by P0 and the launch gate depends on every P0 ticket.
- **Checks:** `check-tickets.py` exit 0; `check-fr-coverage.py` exit 0.
- **First executable tickets:** 01 (no blockers); then 02, 03 and 04 in parallel.
- **Migration state:** none yet (ticket 01 adds the first migrations).
- **Blockers:** owner inputs for production only (`.scratch/atlas-v1/spec.md` §8). No deployment is authorised.

### 2026-10-30: Ticket 01 walking skeleton (lane `t01-walking-skeleton`)
- **Built:**
  - local Supabase (CLI 2.122.0 pinned) with the first migration (places, sources, taxonomy, shops, capabilities; RLS and column grants);
  - the labelled demo seed (D01 published, D17 draft);
  - typed server-only data access;
  - `/shops/[slug]` with provision and dated evidence labels, COPY §7 gaps and a safe website link;
  - `proxy.ts` for real 404s;
  - ADR-0007 (data access, caching, HTTP status).
- **FR states:**
  - FR-013 render part done;
  - FR-014 SSR core done for name, place and capabilities; trust and source status, last checked, map, claim and share parts follow in tickets 09, 21, 33 and 24;
  - FR-015 profile part done.
- **Commands (after the review fixes):** `pnpm check` exit 0 (40 unit); `pnpm test:integration` exit 0 (4 passed); `pnpm test:e2e` exit 0 (123 passed). Two-axis review: 2 high, 8 medium, all fixed and re-checked (LANE-LOG).
- **Migration state:** `20261030120000_walking_skeleton` applied to the local stack only; no hosted database exists.
- **Next unblocked tickets:** 02, 03, 04.
- **Blockers:** none locally. Production inputs are listed in `.scratch/atlas-v1/spec.md` §8.

### 2026-10-31: ADR-0007 security review (lane `adr-0007-security-review`)
- **Asked by the owner** before ADR-0007 becomes the pattern for later database-backed features. Report: `docs/review/ADR-0007-SECURITY-REVIEW.md`; decision D-034; ADR-0007 has a dated amendment.
- **Result:** no exploitable issue in ticket 01; nine latent weaknesses fixed or closed by a rule (F1–F9), the worst Medium.
  - Write privileges on the views and grant-all default privileges are revoked; new objects start closed.
  - The projections run as the least-privilege role `projection_reader` instead of `postgres` (which bypasses RLS).
  - Public reads time out after 2 s without retries; Proxy covers sub-paths and its 503 is `no-store`.
- **Security-invoker views** were tried and rejected: in `public` they make the listing tables readable over REST.
- **New gates:** `pnpm test:db` (pgTAP, 13), `pnpm db:advisors` (fails outside the two evaluated lint-0010 exceptions), the e2e request matrix, and client prefetch and navigation.
- **GitButler:** the stale `tests/unit/labels.test.ts` entry was removed with two `but discard` calls. `but status` is clean. The raw git index still differs from HEAD; GitButler does not use it, and fixing it would need a git write.
- **Unresolved high-severity findings:** none.

### 2026-10-31: Ticket 02 offline setup, CI and quality gates (lane `t02-offline-setup-ci`)
- **Built:**
  - fonts bundled through `next/font/local` (offline build);
  - `.env.example` with a completeness test;
  - the README fresh-clone path and `pnpm bootstrap`;
  - `.github/workflows/ci.yml`, actions pinned to SHAs and validated with actionlint;
  - WebKit (iPhone 13) and Firefox journey projects;
  - `pnpm budget`, `pnpm audit:deps` and `pnpm secrets:scan`.
- **FR states:** FR-050 partly done; the demo guards are ticket 06 and the deployment checklist ticket 66. FR-045 budget gate in place. FR-004 checks now also run on WebKit and Firefox.
- **Commands:** the fresh-clone run above, all exit 0. Two-axis review: see LANE-LOG.
- **Blockers:** CI cannot run until the owner adds a forge remote (spec.md §8). The audit's low and moderate findings are in development tooling only (shadcn CLI, ESLint).

### 2026-10-31: Ticket 03 taxonomy from `content/` (lane `t03-taxonomy-content-sync`)
- **Built:**
  - `content/taxonomy/*.yaml` with every spec §3 term, drafted definitions, NL and FR aliases, and the Offset group;
  - `pnpm content:sync`: idempotent, stable ids, strict validation, and nothing written on failure;
  - the `taxonomy_groups` table and the new term columns, with RLS and the pgTAP allowlist;
  - `pnpm db:reset` and `pnpm bootstrap` run the sync.
- **Decision D-035 (the owner may veto it):** a term is public only when active and approved. Demo mode activates drafts for the labelled demo, and only against a local database; the production sync fails on them.
- **Ticket status:** `blocked` on the owner's approval of the definitions; everything else is done, and tickets that build on the taxonomy may proceed.
- **FR states:** FR-037 taxonomy part done.
- **Commands (after the review fixes):** `pnpm check` 0 (43) · `pnpm test:integration` 0 (31) · `pnpm test:db` PASS (13) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (134) · `pnpm budget` 0. Two-axis review: see LANE-LOG.
- **Owner input:** approve the taxonomy definitions (spec.md §8).

### 2026-10-31: Ticket 04 site chrome and message catalogue (lane `t04-site-chrome`)
- **Built:**
  - the header with the primary navigation and a phone menu (shadcn sheet), the footer with the long maker credit, the skip link and the demo ribbon;
  - the message catalogue `messages/en.json` with `lib/messages.ts`;
  - the PREPTA link builder with static referral parameters (COPY §4);
  - a chrome preview on `/design-system`.
- **Navigation:** only routes that exist are linked (none yet), so each route ticket adds its link.
- **FR states:** FR-002 chrome part, FR-004 chrome part, FR-030 footer.
- **Commands (after the review fixes):** `pnpm check` 0 (59) · `CHROME_EVIDENCE=1 pnpm test:e2e` 0 (211; 10 Chrome width/theme projects plus WebKit and Firefox) · `pnpm budget` 0 (baseline re-recorded: +7.7 kB for the client navigation). Two-axis review: see LANE-LOG.
- **Decision D-036 (the owner may veto it):** the PREPTA link carries only `utm_source=print-shop-atlas`, `utm_medium=referral` and `utm_campaign=maker-credit`, opens in a new tab and shows ↗.
- **Evidence:** `docs/review/evidence/04-site-chrome/`.

### 2026-10-31: Owner rulings and git index (lane `owner-rulings-git-index`)
- **Ticket 04 landed** as `74d3465` on `main`.
- **Owner rulings recorded in DECISIONS:**
  - D-034 accepted, with conditions for every later migration and API feature. One condition: a new public view gets negative-access tests.
  - D-035: five concepts approved for development and demo use (Digital printing, Offset (sheetfed), Foil, Die cutting, Binding); the definitions are not approved. Before a production sync, the owner reviews the decision pack of all 34 definitions (`docs/review/TAXONOMY-DECISION-PACK.md`).
  - D-036 approved, with the owner's link requirements.
- **Git index:**
  - `git status` lists "staged" entries. They are a stale raw index left by GitButler's workspace checkout, not staged work.
  - Worktree = `HEAD` tree = `74d3465`, and `but status` is clean.
  - No reset was done (`docs/review/GIT-INDEX.md`).
- **Taxonomy decision pack:** `docs/review/TAXONOMY-DECISION-PACK.md`, for the owner. Of the 34 terms, 19 are ready to approve, 10 need a decision and 5 should be deactivated or merged. It lists 12 owner decisions. No YAML changed.
- **Commands:** `pnpm format:check` 0 · `python3 docs/review/tools/check-tickets.py` 0. Two-axis review: see LANE-LOG.
### 2026-10-31: Ticket 17 About and methodology (lane `t17-about-methodology`)
- **Built:**
  - `/about` and `/methodology`, rendered from `content/pages/*.md` through a Markdown renderer that injects no HTML and fails the build on Markdown it does not support;
  - a content lint for the COPY §12 phrases;
  - About in the header, Methodology and Corrections in the footer.
- **Content:**
  - how shops get in, and that coverage is not complete;
  - the complete ranking inputs and the inputs that never count;
  - every evidence label with its tooltip, the spotlight rules and D-028 distance with its limits;
  - corrections and removal, marked as being built;
  - "Who builds Print Shop Atlas", marked pending PREPTA and legal confirmation.
- **FR states:** FR-043 About and Methodology done (Press: ticket 46; legal pages: ticket 60). FR-030 About part done. FR-032 public explanation done.
- **Commands (after the review fixes):** `pnpm check` 0 (69 unit) · `pnpm test:e2e` 0 (265) · `pnpm budget` 0 (both routes 187.5 kB). Two-axis review: see LANE-LOG.
- **Environment:** Docker Desktop had stopped during the session, and an e2e run failed with 503s. The run was discarded, Docker and the local Supabase stack were restarted, and the full run then passed.
- **Before launch:** ticket 66 confirms that every feature the pages describe exists.
### 2026-10-31: Ticket 05 place gazetteer (lane `t05-place-gazetteer`)
- **Built:**
  - the FR-054 place fields, with five labelled fixture places (Ghent, Antwerp, Brussels, Liège; Rotterdam for NL);
  - `lib/places.ts` place resolution: names, exonyms and postal codes, with suggestions only for ambiguous input;
  - the shop write trigger: postal code of the place, point inside the coverage country, a separate message for swapped coordinates;
  - the BE coverage boundary from Natural Earth 1:10m (public domain);
  - the taxonomy/place collision check in `pnpm content:sync`;
  - the update procedure in `docs/GAZETTEER.md`.
- **FR states:** FR-054 done except the production gazetteer data (D-009). FR-037 collision part done.
- **Commands:** `pnpm check` 0 (73 unit) · `pnpm test:integration` 0 (43) · `pnpm test:db` PASS (13) · `pnpm db:advisors` 0 (one INFO: `coverage_areas` has RLS without policies, on purpose) · `pnpm test:e2e` 0 (265) · `pnpm budget` 0. The migration rollback was dry-run in a rolled-back transaction. Two-axis review: see LANE-LOG.
- **Owner input:** a licensed gazetteer source (D-009) before production.

### 2026-10-31: Ticket 07 magic-link sign-in (lane `t07-magic-link-sign-in`)
- **Built** (design and limits: `docs/AUTH.md`):
  - `/login` and `/auth/callback` with Supabase Auth one-time links, sent through our own `MailTransport` (`LocalInbox` to Mailpit, `FakeTransport` for tests);
  - "sent" only after the transport accepts the mail, and a truthful failure;
  - the same answer for known and unknown addresses;
  - rate limits of 5 per address and 20 per IP per hour, in Postgres with hashed keys;
  - verified sessions in httpOnly cookies, sign-out, and same-site redirects only;
  - "For shop owners" in the header;
  - transactional mail with the COPY §11 subject and the §9 footer.
- **After review:**
  - Public sign-up and the Supabase email provider are off, so the public Auth API creates no account, starts no session and sends no mail.
  - Links are spent on a confirm page's POST, not by opening them.
  - Proxy sends no-store headers with session cookies.
  - Rate-limit keys are HMAC fingerprints (`ABUSE_HMAC_SECRET`), and the page says when to try again.
  - The approved "sent" panel has the contour field, a countdown and "Use a different email".
  - Decision D-037.
- **New dependency:** `@supabase/ssr` 0.12.7 (Supabase Auth cookies for Next.js; part of the locked stack's Supabase Auth).
- **FR states:** FR-024 sign-in done (claims: ticket 33). FR-047 done for sign-in mail.
- **Commands (after the review fixes):** `pnpm check` 0 (81 unit) · `pnpm test:integration` 0 (62) · `pnpm test:db` PASS (17) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0 (baselines added for `/login` and `/auth/callback`). Two-axis review: see LANE-LOG.
- **Follow-up:** one e2e repeat showed a truthful "couldn't send" on WebKit under 36 parallel journeys, and it was not reproduced. The server now logs the failed step, so watch the next runs.
- **Owner input:**
  - a production mail provider and DNS (DP-29); until then production sends nothing and says so;
  - Supabase Auth CAPTCHA to close the residual `/otp` existence check (D-037);
  - the §9 footer wording for sign-in mail (D-037).

### 2026-10-31: About wording and taxonomy summary (lane `owner-wave-3-records`)
- **Ticket 07 landed** as `0a465d7`.
- **About (D-038):**
  - The owner's PREPTA description, checked against prepta.app ("Prepress automation for print shops", "Checks each file against your production profile").
  - "Are independent of" became "do not depend on", under the COPY §9 and §12 wording rule.
  - The pending marker is gone, and the e2e asserts the new text.
- **Taxonomy:** `docs/review/TAXONOMY-DECISIONS-SUMMARY.md` groups the 12 open decisions by importance, with recommendations and their effect on search. Production approval stays pending (D-035); nothing synced.
- **Commands:** `pnpm exec playwright test tests/e2e/editorial.spec.ts` 0 (54) · content lint 0 · `pnpm format:check` 0 · `check-tickets` 0. One reviewer checked both axes; see LANE-LOG.

### 2026-10-31: D-037 sign-in safeguards and mail templates (lane `d037-auth-turnstile-mail`)
- **Review of the earlier configuration:** public sign-up and the email provider being off do not block public onboarding. `/login` creates accounts automatically through the admin API, verifies the address when its link is used, and grants no privilege. That configuration stays.
- **Built:**
  - Cloudflare Turnstile on two layers:
    - our `/login` form: a widget, and a server check with Cloudflare before anything is counted, created or sent; fails closed without a key, except in the labelled local demo;
    - Supabase Auth's own public endpoints (`[auth.captcha]`): every call without a token fails the same way before any address is looked up.
  - Purpose-specific plain-text mail templates (sign-in in the owner's words, nomination, claim received, claim approved, claim not approved, correction, profile live), with the footer "Print Shop Atlas is a free print-industry resource by the team behind PREPTA."
- **Honest limit:** past a solved challenge, GoTrue's `/otp` still distinguishes addresses. With a dedicated, undeployed widget for Supabase Auth, no page of ours mints tokens for it. CAPTCHA slows probing; it does not remove enumeration. Owner decision in D-037 (docs/AUTH.md). *(Superseded 2026-10-31, wave 4: the endpoints are closed with an always-fail secret and there is no second widget; docs/AUTH.md "Hosted verification".)*
- **Tests:**
  - new-user registration (verified address, no privileges), existing-user sign-in, failed verification;
  - a new owner's session cannot change any listing;
  - the CAPTCHA gate and its local-demo exception;
  - the Turnstile verifier against a local siteverify stand-in;
  - the public Auth API and the templates.
  - Claim initiation and "a pending claim grants nothing" need the claims tables: handed to tickets 33 and 39. The full role matrix is ticket 10.
- **Commands (final, on this lane's tree alone, the ticket 06 lane unapplied and the database reset to it):** `pnpm check` 0 (89 unit) · `pnpm test:integration` 0 (68) · `pnpm test:db` PASS (17) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0. Two-axis review and re-check: see LANE-LOG.
- **Production configuration:** docs/AUTH.md "Production configuration still needed": Turnstile keys for the app and Supabase Auth, the Auth settings, `ABUSE_HMAC_SECRET`, SMTP (DP-29). Production email stays off.

### 2026-10-31: Ticket 06 demo fixtures and publication guards (lane `t06-demo-fixtures-guard`)
- **Built:**
  - the labelled fixture set D01–D22 (TEST-SEAMS §2) with fixed ids and points, loaded by `pnpm db:seed:demo`;
  - `next.config.ts` refuses to build or start in demo mode unless the site and the database are local;
  - `pnpm data:guard` fails outside demo mode on any published demo shop or fixture place;
  - a seed lint against real-looking names, domains and emails;
  - the 404 identity for every unpublished status, with identical body and headers.
- **Tests adjusted to the full fixture set:** the public read boundary now compares with all published shops, and the taxonomy rename test with every offset capability.
- **FR states:** FR-050 demo guards done (the deployment checklist is ticket 66). FR-049 fixture part done. FR-015 and FR-019 404 identity done.
- **Commands:** `pnpm check` 0 (92 unit) · `pnpm test:integration` 0 (75) · `pnpm test:db` PASS · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0; `next build` and `next start` refuse demo mode for a public site (exit 1). Two-axis review: see LANE-LOG. D-039 records how the guards read "production".

### 2026-10-31: Ticket 10 roles, memberships and the authorisation boundary (lane `t10-roles-rls`)
- **Built** (`docs/ROLES.md`):
  - `role_assignments` (editor, admin): no API role can write it, including the request-handling service role (FR-053.1);
  - `shop_memberships` and an append-only `audit_events`; a trigger audits every role change;
  - `pnpm roles grant|revoke|list` over a separate privileged connection (`ROLES_DATABASE_URL`, operator only; `postgres` 3.4.9 as a dev dependency for this CLI);
  - fixture accounts U-ADMIN, U-EDITOR, U-OWNER1, U-OWNER2 and U-STRANGER with their roles and memberships;
  - the S4 matrix with real sessions.
- **Owner's D-037 requirements here:** new accounts get no privilege; metadata confers nothing; unauthorised listing changes are refused for every account (tested). Claim initiation and review: tickets 33 and 39.
- **FR states:** FR-053.1 and FR-053.2 done (MFA: ticket 16). FR-024 role data done.
- **Commands:** `pnpm check` 0 (93 unit) · `pnpm test:integration` 0 (88) · `pnpm test:db` PASS (22) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0 · `pnpm secrets:scan` 0 (after recording 3 false positives from t07's tests in `.gitleaksignore`; the scan had not been run since t07). Two-axis review: see LANE-LOG.

### 2026-10-31: Ticket 26 nominate a shop (lane `t26-nominate-a-shop`)
- **Built:**
  - `/add-shop`: name, city or postcode through the gazetteer, the optional website, identifying details required without one, optional context, an optional email, and the consent box unchecked by default; the COPY §5a notice and the thank-you screen;
  - the server action: zod validation (a named public website host, no IP literals), an HMAC IP rate limit with a cooldown, a per-address limit on the acknowledgement mail, the honeypot, duplicates (a hint for a published listing with the same name in the place or the same website host; an identical pending suggestion linked, never merged), and an audit event;
  - private `submissions` and `consents`, written by the server only (D-040);
  - the shadcn Textarea and Checkbox in the brand style (also on `/design-system`), the shared `AlertBanner`, and "Add a shop" in the header.
- **FR states:** FR-020 and FR-023 partial: the public nomination, confirmation and consent are done; moderation is ticket 32 (until then a nomination is visible only in the database). FR-022 partial: validation, rate limits and exact duplicates for nominations; canonical URL, proximity and country signals are ticket 37.
- **Commands:** see LANE-LOG.

### 2026-10-31: Ticket 46 press kit (lane `t46-press-kit`)
- **Built:**
  - `/press` from `content/pages/press.md`: a one-sentence description, the long attribution and the D-038 PREPTA paragraph, facts that keep coverage and evidence honest (no shop count, "not complete", labels are not verification), credit guidance (name, credit line, short credit, map credits, shop photos belong to the shop), logo rules from LOGO-SPEC §6, and the methodology link;
  - logo downloads: 8 cards, 14 files, every one a byte-identical copy of an approved file in `docs/brand/logo` (tested), each shown on the ground it is drawn for in either theme (two fixed logo-ground tokens with the existing paper and ink values, DESIGN-TOKENS §6);
  - 4× PNG exports of the three approved lockups (`export-png.mjs 4x`, same geometry, verified sizes and transparency), because the 1× lockups are 497 px wide;
  - "Press" in the footer (COPY §4, Claude's addition).
- **FR states:** FR-044 partial: share images for the social kit are ticket 45. No screenshots or shop images in the kit: none are approved for press use yet.
- **Commands:** see LANE-LOG.

### 2026-10-31: Wave 3 close (lane `wave-3-close`)
- **Landed this wave:** `137268b` (owner records, D-038, taxonomy summary), `67a6dbf` (D-037), `e250974` (ticket 06), `e265eba` (ticket 10), `4df8953` (ticket 26), `987e457` (ticket 46). Checks, reviews and findings per lane: LANE-LOG.
- **FR states this wave:** FR-020, FR-022 and FR-023 partial (moderation 32, duplicate signals 37); FR-044 partial (share images 45); D-037's auth requirements implemented except claims (33, 39).
- **Next (dependency-unblocked):** 08, 09, 16 (P0); 73 (P2, needs triage).
- **Blockers:** the owner decisions in "Human input required" above (D-037 residual, D-035 definitions, D-041, production inputs). No deployment is authorised.

### 2026-10-31: Ticket 16 editor and admin MFA with the admin shell (lane `t16-editor-mfa-admin`)
- **Built** (`docs/ROLES.md`, D-043):
  - Supabase MFA (TOTP) on; one server check for every `/admin` page, Server Action and Proxy decision: role, a TOTP factor registered with a one-time set-up code, `aal2`, a sign-in under 12 hours old;
  - set-up codes from `pnpm roles grant`, `setup-code` and `reset-mfa`, handed over outside email: a factor added by whoever holds the mailbox never opens `/admin`;
  - Proxy: the ordinary 404 for anyone without a role, 403 with the branded refusal page for staff without a factor, sign-out after 12 hours;
  - `/admin` shell (noindex, empty queue list), `/admin/mfa` (set-up code, QR code, first code; finishing a factor added without a code; the sign-in challenge);
  - audit events for staff sign-ins, codes, registrations, removals (also those Supabase Auth makes), resets and role changes;
  - fixture TOTP secret for U-ADMIN; lost-factor reset procedure, never email alone.
- **FR states:** FR-053.3–7 done locally; hosted configuration pending (ticket 66, docs/AUTH.md).
- **Commands:** see LANE-LOG.

### 2026-10-31: Ticket 24 share a profile (lane `t24-share-profile`)
- **Built:** "Share this profile" on the profile: Copy link (canonical URL, announced through `lib/toast`), Share… only where the browser has a share sheet (quiet on cancel), and a text-only card of real fields (name, place, confirmed in-house and outsourced work, link); a masthead "Share" link to the panel.
- **FR states:** FR-018 partial (share images: ticket 45); FR-027 partial (owner asset download: ticket 55).
- **Commands:** see LANE-LOG.

### 2026-10-31: Wave 4 (owner message of 2026-10-31): guard, records, D-037 harness, tickets 08 and 09
- **GitButler guard** (`0f6dd26`): raw git is read-only, enforced by a PreToolUse hook (`scripts/hooks/guard-git.mjs`, 93 tests); root cause of the earlier index writes recorded in the ADR-0002 amendment.
- **E2E skips** (`5fb034d`): every skip inventoried in `docs/review/E2E-SKIPS.md` (none disabled; what must run against staging before launch); the lint warning fixed.
- **Owner rulings** (`8e5cddf`): D-038 to D-041 approved; D-037 conditional; the taxonomy cutting model (die cutting, digital contour cutting and kiss cutting kept apart, new terms inactive drafts), "UV inkjet" and "Rotogravure".
- **D-037 hosted verification** (`467b988`): `pnpm auth:verify` and integration tests; Supabase Auth's public endpoints closed with the always-fail CAPTCHA secret and its mail discarded by a hook. Local: verified. **Hosted: pending** (needs the hosted project; checklist in docs/AUTH.md).
- **Ticket 08 explore list** (`32b8fe7`): server-side place search with ADR-0005 ranking (`ranking_reader`, `search_shops`, at most 50 rows), branded cards, empty, loading and error states, URL state, works without JavaScript.
- **Ticket 09 shop profile** (`bf91ac5`): masthead with catalogue number, two signals, capability sheet with §6 label notes (popover, works on touch), Products & clients, Sources & freshness, contact only with recorded permission and source (D-042), absolute canonical and Open Graph URLs, honest JSON-LD. Its checks ran on Node 25.9.0 (the shell's default; pnpm warned) before the later lanes switched to Node 24.14.1 (`.nvmrc`); the full suite passed again on 24.14.1 with ticket 16.
- **Commands:** see LANE-LOG for each lane.

### 2026-10-31: Wave 4 close (lane `wave-4-close`)
- **Landed this wave:** `0f6dd26`, `5fb034d`, `8e5cddf`, `467b988`, `32b8fe7` (08), `bf91ac5` (09), `12fdd84` (16), `36be40b` (24). Checks, reviews and findings per lane: LANE-LOG.
- **Journey:** discovery (`/explore`, place search, ranked cards) → profile (`/shops/[slug]`) → share (Copy link, Share…) works end to end on demo data, with axe, every width and both themes, and WebKit and Firefox for the journeys. Missing for the full journey: the map (11, 18, 21), text and capability search (12, 13, 19) and share images (45).
- **FR states this wave:** FR-010, FR-011 (place ranking), FR-013 (cards) and FR-032 done; FR-006 and FR-008 partial (text search 12, filters 13); FR-045 and FR-046 partial; FR-015, FR-029 and FR-042 done; FR-014 partial (mini-map 21); FR-018 and FR-027 partial (45, 55); FR-053.3–7 done locally (hosted pending, 66).
- **Next (dependency-unblocked):** 11, 12, 13, 14, 15, 25, 33 (P0); 73 (P2, needs triage).
- **Blockers:** the owner decisions in "Human input required" above. No deployment is authorised.

### 2026-10-31: Neon migration started (lane `neon-migration`, ticket 79)
- **Owner decision (D-044):** move from Supabase to Neon, replacing Supabase Auth; high priority, authorised in development. Owner rulings recorded: D-042 approved, D-043 approved with conditions, D-045 (place search gets a geographic scope, ticket 89), D-046 (admin 503 for verified staff during outages), `ranking_reader` approved in principle.
- **Audit:** no Neon or Better Auth work existed; main at `e36d6af`; no active lanes. Inventory and file ownership: docs/review/NEON-MIGRATION.md.
- **Architecture (ADR-0008):** Neon Postgres 17 + PostGIS; server-only access through `pg` with least-privileged login roles; self-hosted Better Auth 1.7.10 (Neon's Managed Better Auth has no MFA and no CAPTCHA and exposes link-minting endpoints publicly); app-owned staff MFA keeping every D-043 rule.
- **Tickets:** 79 (plan), 80 (local Postgres stack), 81 (baseline schema and roles), 82 (data access), 83 (Better Auth magic links), 84 (staff MFA), 85 (identity and data migration), 86 (tests and CI), 87 (remove Supabase), 88 (Neon project, cutover, rollback; needs the owner's organisation choice), 89 (place search scope). 14 and 25 now wait for 82/84; 11 is split.
- **Owner inputs:** the Neon organisation for the dedicated project; whether a hosted Supabase project with data exists.

### 2026-11-01: Neon migration lane landed (tickets 79–84, 86, 87)
- **Built:** Docker Compose stack (Postgres 17 + PostGIS 3.7 + pgTAP, Mailpit) and checksummed migration runner (80); baseline schema with explicit login roles `atlas_public`, `atlas_app`, `atlas_operator` and RLS on every table (81); server data access on `pg` (82); Better Auth 1.7.10 magic links with no HTTP handler mounted (83); app-owned TOTP staff MFA with set-up codes, per-session step-up, replay guard, 12-hour limit and D-046's 503 (84); CI and `pnpm auth:verify` (86); Supabase removed (87). Runbook: docs/review/NEON-CUTOVER.md.
- **Checks (Node 24.14.1):** `pnpm test:db` PASS (51) · `pnpm typecheck` and `prettier --check` clean except the owner's uncommitted `neon.ts` · `pnpm lint` 0 · `pnpm test` 0 (253) · `pnpm contrast` 0 · `pnpm test:integration` 0 (108) · `pnpm test:e2e` 0 (564 passed, 136 skipped) · `pnpm budget` 0 · fresh-copy run of every gate 0 · `pnpm auth:verify` 13/13 against a local production build · `pnpm secrets:scan` 0. Details and review findings: LANE-LOG `neon-migration`.
- **Review:** two-axis `/code-review`; one high (the app role could delete or re-address accounts), fixed; mediums fixed or documented (D-046 residual: a signed-in non-staff account also gets 503 on `/admin` during an outage; `DATABASE_URL_APP` is as sensitive as `BETTER_AUTH_SECRET`, ADR-0008).
- **Hosted: PENDING.** Neon project, migrations and pgTAP on a Neon branch, `auth:verify` on a deployment, production SMTP and Turnstile. Nothing deployed; no live credential switched; no Supabase resource deleted; no PREPTA resource read or changed (only organisation and project names of the connected Neon account were listed).
- **Owner inputs:** (1) the Neon organisation, confirmed not PREPTA's; (2) whether a hosted Supabase project with data exists (else ticket 85 closes as `wontfix`); (3) whether the D-046 residual stands; (4) `@neon/config` and `@neon/env` in package.json came with the owner's uncommitted `neon.ts` (`neon init`); keep or remove; while `neon.ts` sits unformatted and untyped in the workspace, `pnpm check` fails on it. *(All four resolved 2026-11-06: D-048, ticket 85 `wontfix`, D-046 accepted, `@neon/env` removed and `neon.ts` kept and formatted; see below.)*

### 2026-11-06: Neon dev branch verified; privilege review; Supabase containers stopped (lanes `neon-tooling`, `auth-db-role`, `t88-neon-dev`)
- **Owner rulings recorded:** D-048 (Neon project `print-maps` in the Prepta organisation, isolated per project; the Ella organisation never used), D-046's outage limitation accepted (ADR-0008), D-047 (Better Auth's own database role, from the owner's privilege review).
- **Neon:** verified with the Neon CLI (signed in to Prepta, `org-weathered-leaf-88167306`; the Neon MCP belongs to another account and was not used). Project `orange-unit-66879651`, AWS Frankfurt, Postgres 18.6, PostGIS 3.6.4; the organisation holds no other project. Branch `dev` (`br-weathered-haze-b9u9fe8s`) created from `main`, which stays empty; migrations 0001–0005, fixtures and the demo taxonomy on `dev` only. Results: pgTAP 58/58 · integration 111/111 · e2e 515 passed with 49 configuration-blocked runs (Turnstile and the local-only demo mode) · `auth:verify` 13/13 against a production build on `dev`. Runbook, results and the local-vs-Neon differences: docs/review/NEON-CUTOVER.md.
- **Privilege review (owner §5):** the app credential can no longer create, read or change accounts, sessions or sign-in tokens (`atlas_auth` owns that), cannot register, clear or replace a staff factor or read set-up code hashes (`staff_registrar`), and cannot lock staff out through the replay guard. Remaining blast radius and controls: ADR-0008 "Blast radius".
- **Supabase:** no hosted project or real data ever existed (ticket 85 evidence). The five local containers `supabase_{db,rest,inbucket,auth,kong}_print-shop-atlas` were stopped (`docker stop`; not removed, volume kept, no prune); nothing else was touched. Local development needs only the Postgres 18 + Mailpit stack (README).
- **Neon tooling:** `@neon/env` removed; `@neon/config` kept as a dev dependency for `neon.ts` (Managed Auth off, preview-branch TTL); CI needs no Neon session.
- **Final local checks (Node 24.14.1, Postgres 18.6):** `pnpm db:reset` 0 · `pnpm check` 0 (format, typecheck, lint, 254 unit, contrast) · `pnpm test:db` PASS (58) · `pnpm test:integration` 111/111 · `pnpm test:e2e` 0 (564 passed, 136 skipped as E2E-SKIPS; two earlier full runs each had one load-related timeout, fixed without changing an assertion) · `pnpm budget` 0 · `pnpm auth:verify` 13/13 against a local production build · `pnpm secrets:scan` 0 (71 commits) · `pnpm audit:deps` 0 (1 low, 1 moderate advisory; the gate fails on high)
- **Blockers to production launch:** owner approval for a production deployment; the production domain (D-001); SMTP provider and DNS (DP-29); Turnstile keys; the production Neon branch and who holds the operator credentials; browser sign-in and MFA on that deployment (docs/AUTH.md hosted checklist, ticket 66); the remaining P0 tickets and Gate C (ticket 68), including map tiles and data rights.
- **Next:** ticket 89 (place-search scope), then 14 and 25 (graph: 14 waits for the map of ticket 11, which may proceed; 25 is unblocked by 82 and 84).

### 2026-11-06: Ticket 89: place search with a geographic scope (lane `t89-place-search-scope`, D-045)
- A city search lists that city and its surroundings (15 km by ranking distance), not every shop in the country; links widen to 30 and 60 km, then everywhere, skipping a step that adds no shop. Works without JavaScript; the link is the state. Private points never decide inclusion; the order inside a scope is unchanged.
- Checks: `pnpm db:reset` 0 · `pnpm check` 0 (format, typecheck, lint, 256 unit, contrast) · `pnpm test:db` PASS (58) · `pnpm test:integration` 117/117 · `pnpm test:e2e` 0 (586 passed, 136 skipped as E2E-SKIPS) · `pnpm budget` 0 · `pnpm secrets:scan` 0
- Docs: ADR-0005 §5 and FR-011 amended for D-045; methodology "Which shops a place search includes"; COPY §5 (Claude's draft, the owner may change the wording).
- **Ticket 14 (lane `t14-stored-point-scan`):** done without the markers: Explore payloads are scanned for city-level stored points; the profile scan now matches numbers as they print. Markers (city-level at the reference point, none for hidden listings) moved to ticket 11, the map. FR states: FR-011 and FR-014 implemented for search, list, profile and share; their map parts wait for ticket 11 (markers) and 20 (viewport inclusion). Checks: `pnpm check` 0 (256 unit) · targeted `explore.spec.ts` + `profile.spec.ts` 155 passed · full `pnpm test:e2e --workers=4` 0 (587 passed, 145 skipped as E2E-SKIPS; 2026-11-07 at load ~20, after an earlier run under load averages near 300 timed out 96 tests and was discarded) · `pnpm secrets:scan` 0. No database or application code changed, so pgTAP and integration were not rerun for this lane (last run on main: 58 and 117)

### 2026-11-07: Wave 5: ticket 14 landed; ticket 11, the live map
- **Ticket 14** landed after a clean full run at normal load (587 passed, 145 skipped, 4 workers), discarding the earlier run made under load averages near 300. One orphaned production server of this project (:3200, from the Neon `auth:verify` run) was stopped; nothing of Ella or other projects was touched.
- **Ticket 11:** the MapLibre map on `/explore` (lane `t11-live-map`): Printed Atlas base map from Natural Earth (public domain) until production tiles (ticket 22), markers decided by the database (ADR-0005), clusters, popover, card ↔ marker selection, list fallback, keyboard paths. Checks: `pnpm db:reset` 0; `pnpm check` 0 (267 unit); `pnpm test:db` 0 (58 pgTAP); `pnpm test:integration` 0 (119); `pnpm exec playwright test --workers=4|3` (rebuilds, :3100): 643 passed, 171 skipped (classified in E2E-SKIPS), 0 failed; `pnpm budget` 0 (/explore 199.2 kB gzip, limit 211.5 kB); `pnpm secrets:scan` no leaks. Two earlier full runs were discarded, not counted: one with 1 failure (axe colour contrast on the scale bar at 390, read mid fade-in; fixed: only the canvas fades now), one with 26 failures that were all server-side DB timeouts (2 s pool limit) while the machine's load average passed 30 from other projects' containers; the e2e rerun after both had no DB timeout in the server log
- **Ticket 11 landed** (main `aaba99d`).
- **Ticket 15:** cursor pagination, sort and `/api/shops` (lane `t15-pagination-api`): keyset pages on the ranking's own keys (migration 0008), stable when listings are suppressed between pages and consistent with the ticket 89 scope; Sort select (relevance, distance, name) in the link; `/api/shops` with zod-validated limits (page size 50, box 25 square degrees, place 80 characters, radius 60 km), 400s naming the parameter, public fields only, no stored point (scanned); scale evidence at 5,000 and 20,000 shops. Checks on `61370f4`: `pnpm db:reset` 0; `pnpm check` 0 (276 unit); `pnpm test:db` 0 (58 pgTAP); `pnpm test:integration` 0 (126); e2e 667 passed, 261 skipped (classified), 0 failed; `pnpm budget` 0 (/explore 200.9 kB gzip); `pnpm secrets:scan` no leaks; after the last low fixes `pnpm check` 0 and `pages.spec.ts` on all 12 projects 19 passed. Two-axis review and re-review: no critical, high or medium left. Owner drafts: page links rather than an appending "Show more"; sort and page copy (COPY §5).
- **Ticket 15 landed** (main `265ce58`).
- **Ticket 25:** publish, suppress, restore and location precision (lane `t25-publishing`): `security definer` functions owned by the NOLOGIN `listing_publisher` (migration 0009), checking the role and the caller's live session token (12 hours, step-up with a registered factor) in the database, with optimistic concurrency and same-transaction audit events; `/admin/listings` with the suppressed queue (FR-034), a confirmation before suppressing, shadcn `Badge` and `AlertDialog`; `updateTag` on the listing's and the collection's tags; search, map and API stay uncached by design (ADR-0007 amendment). Checks on `4184ba6`: `pnpm db:reset` 0; `pnpm check` 0 (281 unit); `pnpm test:db` 0 (65 pgTAP); `pnpm test:integration` 0 (133); e2e 668 passed, 261 skipped (classified), 0 failed; `pnpm budget` 0 (two new admin routes recorded); `pnpm secrets:scan` no leaks. Review, re-review and confirmation pass: no critical, high or medium left. Owner drafts: COPY §14 (admin listings).
- **Ticket 25 landed** (main `e3eaa7c`).
- **Milestone B review** (tickets 11, 14, 15 and 25 on main): the geographic discovery journey at 1440×900 and 390×844 in light and dark, 40 screenshots and a critical UX review in `docs/review/evidence/milestone-b-discovery/` (`REVIEW.md`). Verdict: correct, private and accessible; not yet polished. High: the development map is blank at street zoom (owner tile decision, ticket 22), and results start about 1.3 screens down on phones (ticket 28). Mediums are copy decisions for the owner and layout fixes handed to tickets 18 and 28 and to new ticket 90 (needs triage). Owner decisions listed there.
- **Ticket 13:** capability and region filters (lane `t13-filters`): OR within a facet, AND across, AM-01 in-house only, active terms only, counts equal to the cards at every scope step; a GET form that works without JavaScript, shadcn `toggle` chips and `switch` once the page runs, a phone sheet with a live count; `/api/shops` with the same filters. Checks on `c508d7f`: `pnpm db:reset` 0; `pnpm check` 0 (288 unit); `pnpm test:db` 0 (67 pgTAP); `pnpm test:integration` 0 (140); e2e 706 passed, 311 skipped (classified), 0 failed; `pnpm budget` 0 (`/explore` 207.4 kB of 211.5 kB: little headroom left); `pnpm secrets:scan` no leaks; after the last lows, `pnpm check` 0 and `filters.spec.ts` on all 12 projects 37 passed. Review, re-review and confirmation pass: no critical, high or medium left. Not built (recorded): chip counts and the disabled chip.
- **Dependency advisories:** two below the audit gate, both development tooling and not bundled (docs/review/DEPENDENCY-ADVISORIES.md); no upgrade forced.
- **Owner rulings recorded:** D-045 scope baseline (subject to UX validation, copy provisional), D-046 retained, D-047 residual accepted, D-048 confirmed.
- **Ticket 13 landed** (main `372c13a`).
- **Ticket 20:** results follow the map (lane `t20-map-results`).
  - **What it does.** A visitor's move puts the view in the link as a history entry: "Update results when the map moves", always on for phones. Back and Forward restore the view with its filters and sort. In a view the view is the scope, and without a place, distances run from its centre.
  - **The 25% rule (ADR-0005 §5, D-028)** holds in the database and on the map. City-level shops a view leaves out are named with a "Zoom out to include them" link, and `/api/shops` returns them as `cityLevelOutside`. A cluster zooms no closer than the rule allows and lists its shops beyond that.
  - **Edge views.** An empty view keeps the map. A view wider than 25 square degrees leaves the link.
  - **Performance.** The box search goes through indexes as its definer (migration 0011, D-049). The first EXPLAIN had run as `postgres` and hid a full read; review caught it.
  - **Checks on `ca03c62`:**
    - `pnpm db:reset` 0;
    - `pnpm check` 0 (293 unit);
    - `pnpm test:db` PASS (67);
    - `pnpm test:integration` 0 (146);
    - full e2e (`--workers=3`): 762 passed, 417 skipped (classified in E2E-SKIPS), 0 failed;
    - `pnpm budget` 0 (`/explore` 209.0 kB of 211.5 kB: 2.5 kB of headroom left);
    - `pnpm secrets:scan` no leaks;
    - `pnpm audit:deps` 0.
  - **Review.** Two axes, a re-review and a confirmation pass, with no critical or high left (LANE-LOG).
  - **Evidence:** `docs/review/evidence/20-map-results/`.
  - **FR states:**
    - FR-005: implemented (results follow the map on the list, map and API).
    - FR-008: implemented for the view, filters and sort in the link. Selection waits on 18's `select=`.
    - FR-011: implemented, including D-028's viewport inclusion. Its map parts are now complete except production tiles (22).
- **Follow-up (not scheduled):**
  - **Search speed.** On ticket 15's fixture of 20,000 shops, every search is 2–4 times slower than ticket 15 measured. This is the case with and without migration 0011 (`box-plan.md`). The likely cause is ticket 13's `listing_matches`, which runs once per row even without filters; that is not measured yet. It matters past about 5,000 shops.
  - **Explore's bundle** has 2.5 kB of budget left.
- **Ticket 20 landed** (main `2426ced`).
- **Ticket 28:** the phone map-first shell (lane `t28-phone-shell`).
  - **What it does.** Phones open `/explore` on the live map with the results sheet at half: peek, half and near-full by drag, flick or the "Resize results" handle.
  - **Map | List.** The switch keeps the same map, and `view=list` goes in the link and the session.
  - **Around the sheet.** The controls ride the sheet's edge. A tapped marker raises the sheet to its card, and the list scrolls without moving the map or the page.
  - **Other states.** When the map fails, the list stands near-full under the note. Without JavaScript, phones get the plain list. md and lg are unchanged.
  - **Checks on `45d83f7`:**
    - `pnpm check` 0 (298 unit);
    - `pnpm test:db` PASS (67);
    - `pnpm test:integration` 0 (146);
    - full e2e 814 passed, 501 skipped (classified), 0 failed;
    - `pnpm budget` 0, with `/explore` re-baselined on purpose (LANE-LOG says why);
    - `pnpm secrets:scan` no leaks.
  - **Review.** Two axes and a confirmation pass, with no critical or high left.
  - **Evidence:** `docs/review/evidence/28-phone-shell/`.
  - **FR states:** FR-005 (D-026) is implemented for portrait phones; landscape is 34.
  - **Limits:**
    - safe areas need `viewport-fit=cover` (34);
    - Playwright has no WebKit touch moves (real devices before launch);
    - on very short screens with the demo ribbon, the band wins over the first card at half.
- **Ticket 28 landed** (main `138c886`).
- **Ticket 18:** map completeness and accessible selection (lane `t18-map-select`).
  - **Links.** `select=` links reopen their shop selected, with their filters. Back brings each entry's selection back. An unknown or a suppressed id makes the same page, on the wire too (K-11).
  - **Keyboard.** It reaches markers, popovers and cluster lists, and Esc or × gives focus back. Selections are announced.
  - **States.** The map is unavailable when its data is cut off (J3), and attribution shows in every state.
  - **Checks on `f252027`:**
    - `pnpm check` 0 (299 unit);
    - `pnpm test:db` PASS (67);
    - `pnpm test:integration` 0 (146);
    - full e2e 873 passed, 536 skipped (classified), 0 failed;
    - `pnpm budget` 0;
    - `pnpm secrets:scan` no leaks.
  - **FR states:** FR-008 (selection in the link) and FR-009 / FR-010 / FR-047 (the map parts) are implemented with the development base map. Production tiles are 22.
  - **Open for the owner:** when a `select=` names a city-level shop that the link's view leaves out under the 25% rule, which wins, the view or the selection?
- **Ticket 18 landed** (main `4e3a7c6`).
- **Ticket 29:** link-preview images (lane `t29-og-images`).
  - **What it does.** The home page and every shop profile get a 1200×630 PNG preview, drawn by Next.js `ImageResponse` (ADR-0009, no new dependency).
  - **Content.** Published data only. A suppressed or unknown shop gets the same 404, and suppression reaches the image.
  - **Page tags.** The Open Graph titles follow COPY §10, and the twitter card is `summary_large_image`.
  - **Checks on `b74dbeb`:**
    - `pnpm check` 0 (301 unit);
    - `pnpm test:integration` 0 (148);
    - full e2e 876 passed, 563 skipped, 0 failed (a single-worker run, after a 3-worker run under load timed out 3 tests this lane did not touch);
    - `pnpm budget` 0;
    - `pnpm secrets:scan` no leaks.
  - **Review.** No critical or high left.
  - **Evidence:** `docs/review/evidence/29-og-images/`.
  - **FR states:** FR-017, FR-040 (home and shop previews) and FR-049 (public data only) are implemented. City and capability previews are 42.
  - **Owner sign-off asked:** the previews leave out the approved design's OpenStreetMap street map, marker and credit until the map data and tiles decision (22).
  - **Recorded:**
    - previews already fetched by Facebook, X, Slack and messaging apps stay in their caches after a suppression (the runbook, 64);
    - the images are drawn per request until a rate limit (64).
- **Ticket 29 landed** (main `7bc67b4`).
- **Ticket 30:** sitemap, robots and index eligibility (lane `t30-sitemap-robots`).
  - **Sitemap.** `/sitemap.xml` holds the public pages and exactly the published profiles, read at every request, so a suppression leaves it at once on every instance.
  - **robots.txt.** It keeps crawlers out of the admin, the owner dashboard, the API, reports and the sign-in flow, but not out of the previews.
  - **Explore.** Variants are noindex.
  - **Site rule.** It sits in one place (`lib/seo.ts`) and stays noindex, nofollow until the release gate.
  - **Checks on `f398714`:**
    - `pnpm check` 0 (303 unit);
    - `pnpm test:integration` 0 (148);
    - full e2e 879 passed, 590 skipped, 0 failed;
    - `pnpm budget` 0;
    - `pnpm secrets:scan` no leaks.
  - **FR states:** FR-042 is implemented for the profiles and the public pages; place and capability pages are 40 and 41.
- **Ticket 30 landed** (main `ff39985`).
- **Ticket 40:** city pages (lane `t40-place-pages`).
  - **What it does.** `/places/be/ghent` lists the place's own published shops under its intro. Other names redirect with a 308, and an empty or unknown place is a 404 (decided in the Proxy). A page is indexable and in the sitemap only with an approved intro and at least 3 shops.
  - **Checks on `af7c723`:**
    - `pnpm check` 0 (308 unit);
    - `pnpm test:integration` 0 (150);
    - full e2e 902 passed, 617 skipped, 0 failed;
    - `pnpm budget` 0 (a new route's baseline recorded);
    - `pnpm secrets:scan` no leaks.
  - **Owner action needed:** approve the draft Ghent intro (`content/places/be/ghent.md`: fill in `approved_by` and `approved_on`). That makes Ghent indexable and puts it in the sitemap; the ticket stays `ready-for-human` until then.
  - **FR states:** FR-039 (places) is implemented and waits on approved intros. FR-054's slugs and aliases are implemented.
- **Ticket 40 landed** (main `203696b`).
- **Ticket 41:** capability pages (lane `t41-capability-pages`).
  - **What it does.** `/capabilities/digital` explains the process and lists the published shops that list it, by name, each card leading with that capability and its provision. Inactive and unknown terms are a 404. A page is indexable and in the sitemap only with an approved definition and at least 3 shops of known provision. Profiles link to their capabilities' pages.
  - **Checks on `d77ca97`:**
    - `pnpm check` 0 (312 unit);
    - `pnpm test:integration` 0 (153);
    - full e2e 916 passed, 653 skipped, 0 failed;
    - `pnpm budget` 0 (a new route's baseline recorded);
    - `pnpm secrets:scan` no leaks.
  - **Owner action needed:** approve taxonomy definitions (`approved: { by, date }` in `content/taxonomy/*.yaml`, D-035). That makes a capability with 3 known shops indexable; the ticket stays `ready-for-human` until then.
  - **FR states:** FR-039 (capabilities) is implemented and waits on approved definitions; FR-037's definitions show in demo mode only, labelled.
- **Ticket 41 landed** (main `b7a5e84`).
- **Ticket 32:** editors review nominations (lane `t32-nomination-review`).
  - **What it does.** `/admin/nominations` lists suggestions; an editor approves one into a private draft listing or rejects it, with a reason and an optional internal note. A submitter who asked gets the rejection's reason, or, once the draft is published, "Your print shop profile is live". Migration 0012 adds the NOLOGIN `nomination_reviewer`.
  - **Checks on `e12191b`:**
    - `pnpm check` 0 (313 unit);
    - `pnpm test:integration` 0 (160);
    - `pnpm test:db` PASS;
    - e2e: a full run under heavy load from other projects (4.6 h) had 52 timeouts in untouched areas; all 52 and the `publishing` project then passed on the same commit (LANE-LOG). The full run on `f6eb95f`, before the review fixes, was 917 passed, 0 failed;
    - `pnpm budget` 0 (two new routes' baselines recorded);
    - `pnpm secrets:scan` no leaks.
  - **Owner decisions open:** the drafts in COPY §11 ("About your suggestion") and §14; whether an approval should mail the submitter before publishing.
  - **FR states:** FR-034 (the nominations queue), FR-035 (approve or reject with notes, time and audit) and FR-023 (notices without internal notes) are implemented for nominations; corrections, claims and media queues are 38, 39 and later.
- **Ticket 32 landed** (main `ffa5aac`).
- **Ticket 33:** request a claim (lane `t33-request-a-claim`).
  - **What it does.** An unclaimed profile links to a claim: entry, sign-in (the link returns to the claim), evidence (role, signals the database checks, notes, the required updates consent) and a status page with the competing-claim notice. A claim stays pending; nothing public changes. Migration 0013 adds the NOLOGIN `claim_requester`.
  - **Checks on `3dd6f70`:** `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (168); `pnpm test:db` PASS; e2e 915 passed with 3 timing failures under load, all passing on rerun (LANE-LOG); `pnpm budget` 0 (four new routes' baselines); `pnpm secrets:scan` no leaks.
  - **Owner decisions open:** Claude's drafts in COPY §8 "Built pages".
  - **FR states:** FR-025 (claim request), FR-014 (the claim action on profiles) and FR-031 (the neutrality line on the claim) are implemented for requests; the decision is 39, document evidence 53.
- **Ticket 33 landed** (main `27f62c2`); a test fix for the filters keyboard path landed (main `3918ec6`).
- **Ticket 39:** editors decide claims (lane `t39-claim-decisions`).
  - **What it does.** `/admin/claims`: approve a claim (the claimant becomes the listing's one owner; the profile says "Owner claimed") or reject it with a reason; approving over an owner needs an override reason and ends that ownership, with a mail to the replaced owner. Migration 0014 adds the NOLOGIN `claim_reviewer`.
  - **Checks on `fbc2e3e`:** `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (175); `pnpm test:db` PASS; full e2e 921 passed, 680 skipped, 0 failed; `pnpm budget` 0 (two new routes' baselines); `pnpm secrets:scan` no leaks.
  - **Owner decisions open:** Claude's drafts in COPY §11 ("About {shop} on Print Shop Atlas" for a replaced owner) and §14 (claims); the rejection mail's "You can reply with more evidence" has no reply path until 53.
  - **FR states:** FR-025 (decisions, conflicts, hijack prevention), FR-029 ("Owner claimed" label) and FR-024 (decision mails) are implemented; owner editing is 48, document evidence 53.
- **Claims and moderation priority:** 32, 33 and 39 are done; next in the owner's order are the Instagram templates.
- **Ticket 39 landed** (main `1a58f92`).
- **Ticket 43:** Instagram templates, the editor social generator (lane `t43-social-generator`).
  - **What it does.** `/admin/social`: The Print Map (post, story, link card), Finishing Finder and Shop spotlight from live data, previewed and downloaded as PNGs at exact sizes; numbers are the database's counts; capabilities carry their evidence labels; spotlights need the shop's permission.
  - **Checks on `0be1dd0`:** `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (179); full e2e 921 passed, 680 skipped, 0 failed; `pnpm budget` 0 (new route baseline); `pnpm secrets:scan` no leaks. Visual evidence: `docs/review/evidence/43-social/`.
  - **Owner decisions open:** the stylised plate stands in for the designs' OpenStreetMap plate until the tiles decision (ticket 22); the drafts in COPY §10 ("report … in-house", Finishing Finder's label line); JPEG export not built (PNG only).
  - **FR states:** FR-041 (editor social assets) and FR-040's 1080×1350, 1080×1920 and 1200×630 templates are implemented for the editor; city and capability link previews are 42, public share images 45.
- **Ticket 43 landed** (main `ff4c6f4`).
- **Ticket 44:** privacy-safe aggregate analytics (lane `t44-activity`).
  - **What it does.** Searches, filters, profile opens (from a search or not), website clicks (card, map, list, profile) and nominations are counted per day, with no cookie and nothing personal; `/admin/activity` shows the counts and the north-star proxy. Migration 0015 adds the NOLOGIN `activity_recorder`.
  - **Checks:** on `00f2afc` `pnpm check` 0 (313 unit), full e2e 923 passed, 698 skipped, 0 failed, `pnpm budget` 0; on `d64e2b6` `pnpm test:integration` 0 (183), `pnpm test:db` PASS; `pnpm secrets:scan` no leaks. The profile's JS is at its budget limit.
  - **Owner decisions open:** the measurement definitions and north-star proxy (docs/04, Claude's definitions); the privacy page (60) should state the aggregate counting.
  - **FR states:** FR-033 (aggregate analytics) is implemented for discovery and nominations; the owner-side events arrive with 45, 48, 55 and 56.
- **Ticket 44 landed** (main `2d855eb`).
- **Ticket 45:** shop share images (lane `t45-share-images`).
  - **What it does.** Every published profile offers its share image as a post, a story and its link preview, drawn from public data as the approved designs; a city-level listing shows only its place; a suppressed listing has none.
  - **Checks on `73c8dde`:** `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (186); e2e 912 passed with 10 load timeouts in untouched areas, all passing on rerun (LANE-LOG), and the build commit's full run green; `pnpm budget` 0 after re-baselining `/shops/[slug]` (the message catalogue; follow-up: split it by namespace); `pnpm secrets:scan` no leaks.
  - **Owner decisions open:** whether to offer images only with a confirmed capability (default: every listing, truthful labels); "Find us on Print Shop Atlas" on unclaimed shops' images; the street plate (ticket 22).
  - **FR states:** FR-018 (shareable artwork), FR-040 (4:5, 9:16, 1200×630) and FR-041 (image bytes with tests) are implemented for shops; the owner share kit is 55.
- **Ticket 45 landed** (main `fd3f8cc`).
- **Ticket 38:** suggest a correction and report a problem (lane `t38-corrections`).
  - **What it does.** "Suggest a correction" on every profile opens `/report/[shopId]`: a correction (name, website, postal code, description, a capability or something else) or a problem report, without an account, with a receipt on request. Nothing public changes until an editor decides at `/admin/reports`. An approved name, website, postal code or description applies at once as a revision with the value before and after; everything else is acknowledged. Migration 0016 adds the NOLOGIN `report_reviewer`.
  - **Checks on `e814c51`:** `pnpm check` gates 0 (313 unit); `pnpm test:integration` 0 (202); `pnpm test:db` PASS; full e2e 962 passed with one gesture-timing failure under load in an untouched area, passing 9 of 9 on rerun, and the `publishing` project 4 of 4 (LANE-LOG); `pnpm budget` 0 (three new routes; `/design-system` re-baselined, the message catalogue); `pnpm secrets:scan` no leaks.
  - **Owner decisions open:** Claude's drafts in COPY §7 (the form) and §14 (the queue); the "correction" wording of the 07 receipt for a problem report.
  - **FR states:** FR-021 (corrections and problem reports; removal and privacy are 47), FR-035 (corrections published as reviewed revisions with history, audited) and FR-013 (validated external destinations) are implemented; capability corrections are applied through owner edits (48, 51).
- **Ticket 38 landed** (main `054d021`).
- **Message catalogue split** (lane `messages-split`): `messages/en/` has one file per namespace, and the modules a client bundle reaches import only their own (a compiler-based guard test). About 11 kB gzip less first-load JavaScript on every route; the budget baselines follow, never rising. Checks: unit 367, integration 202, pgTAP PASS, full e2e 951 passed with 12 load timeouts, all 16 passing on rerun with `publishing` (LANE-LOG). Ticket 74 has the client-side locale hand-off.
- **Catalogue split landed** (main `77758cb`).
- **Ticket 48:** owner dashboard and reviewed profile edits (lane `t48-owner-dashboard`).
  - **What it does.** `/dashboard` lists an owner's listings and claims; a listing's owner page proposes a description, website, public email or phone (each reviewed by an editor in the corrections queue, published as a revision), confirms the details are current (the profile's last owner update) and copies the profile link. Proxy answers 403 for an account that does not manage the listing. Contact details follow D-042: shown only with the owner's permission, applied together when one on file is not theirs. Migrations 0017 and 0018 add the NOLOGIN `owner_editor`.
  - **Checks on `4b8241b`:** unit 369, integration 214, pgTAP PASS, budget 0, secrets clean; full e2e on `0d52a4e` 1000 passed, 0 failed; after the review fixes the affected specs 152 passed and `publishing` 5 of 5 (LANE-LOG).
  - **Owner decisions open:** Claude's drafts in COPY §8 (owner tools) and §14 (owner proposals); whether an approved owner proposal should also date the last owner update (it does); withdrawing a contact detail (not yet possible, with 49).
  - **FR states:** FR-026 (owner dashboard, reviewed proposals for contact fields, description and website) and FR-027 (copy profile URL without PREPTA) are implemented; capability edits are 51, media 50, the share kit 55, the PREPTA panel 56.
- **Ticket 48 landed** (main `7a97040`).
- **Ticket 55:** owner share kit (lane `t55-share-kit`): the owner's page links a share kit that previews and downloads the three share images of the published listing, with the profile link, and no PREPTA or marketing opt-in. Checks: unit 369, the share specs 87 passed on every project, full e2e on the build commit 1022 passed and 0 failed (LANE-LOG). FR-027 is complete for owners (share assets and the profile link without any opt-in).
- **Ticket 55 landed** (main `37bdf85`).
- **Ticket 56:** PREPTA resource panel for owners (lane `t56-prepta-panel`): "Provided by PREPTA" on an owner's own listing page, only with the verified URL and the owner's approved claim (absent as shipped); static parameters only, no referrer, `prepta_resource_opened` counted. Checks: unit 374; full e2e 1027 passed with one load timeout, passing on rerun with `publishing` 5 of 5 (LANE-LOG). **Owner calls open (D-050):** approve the claim text, supply the URL (D-008), decide on a separate preflight URL.
- **Ticket 56 landed** (main `ef51228`).
- **Ticket 49:** unclaim, removal requests and ownership disputes (lane `t49-unclaim-disputes`): an owner steps back (the label goes with the last owner) or asks for removal as the owner; an editor ends or transfers an ownership with a reason, which the former owner receives. Checks on `09e78ad`: unit 374, integration 222, pgTAP PASS, full e2e 1034 passed and 0 failed, budget 0 (LANE-LOG). **Owner decisions open:** Claude's drafts in COPY §8, §11 (two mails) and §14 (owners). FR-028 is implemented (unclaim, delete and correction requests, dispute resolution); account deletion and pseudonymised actors are 61.
- **Ticket 49 landed** (main `068beee`).
- **Ticket 47:** removal and privacy requests (lane `t47-removal-privacy`): two interactions from every profile (and the footer's `/removal`), a due date one month out, a priority queue, one-action temporary suppression and a decision notice with the reason only; hide and restore happen atomically in the database. Checks on `3811905`: unit 374, integration 230, pgTAP PASS, budget 0; full e2e 1045 passed with 5 load timeouts in untouched areas, all passing on rerun with `publishing` (LANE-LOG). **Owner decisions open:** erasing a single detail on request; `/removal` versus `/contact`; Claude's drafts in COPY §4, §7, §11 and §14. FR-052 (1–5) is implemented; the address purge is 61.
- **Ticket 47 landed** (main `0ef3624`).
- **Ticket 60:** contact, privacy and terms pages (lane `t60-legal-pages`): `/contact` (a deployment's build fails without `CONTACT_EMAIL`), `/privacy` and `/terms` as drafts pending legal review, true to the code, and the complete footer. Checks: unit 381, budget 0, full e2e 1089 passed with one load timeout, passing on rerun with `publishing` 7 of 7 (LANE-LOG). **Blocked on the owner (D-010):** the controller, the final texts, the production contact address and the mail provider.
- **Follow-ups recorded:** the message catalogue split is done (`messages-split`); a per-listing revision history (from 38); withdrawing a contact detail (from 48); a per-listing revision history on `/admin/listings/[id]` (from 38); the phone's sticky Website/Share bar and the catalogue-number component (from 24); press-kit share images (from 46).
- **Next, by the owner's priorities of 2026-11-07** ("filters; responsive map; social images; SEO pages; claims and moderation; Instagram templates; PREPTA owner tools and analytics; final readiness"):
  - responsive map: 20, 28 and 18 done; 34 (landscape phones, safe areas) next in that line; 22 (production tiles) waits on the owner's tile decision;
  - social images: 29 done; SEO pages: 30 done, 40 and 41 built (Ghent's intro and the definitions await approval); claims and moderation: 32, 33, 38 and 39 done (47, removal and privacy, next in that line); owner tools: 48, 55 and 56 done (56 waits on the owner's URL and claim approval); claims and moderation: 49 and 47 done; launch pages: 60 done; next 59 (data export) and 61 (retention), then final readiness (64–66 after their blockers); text search 12 (blocks 19 and 23);
  - owner decisions open: production map tiles; page links or an appending "Show more"; ticket 90's priority; the copy drafts in COPY §5 and §14; ADR-free note in docs/02 rule 9 (native fallback for the filters) for awareness.
- **External launch requirements, unchanged:** hosted sign-in, Turnstile, SMTP and staff MFA on the hosted stack; production map tiles; domain and legal; production deployment and credentials (owner approval).

### 2026-11-09: Owner direction of 2026-11-09: search, retention, tiles, decisions (lanes `t12-text-search`, `owner-decisions-1109`, `t61-retention-purge`, `e2e-reliability-1`/`-2`, `t93-owner-update-date`, `prepta-checker-link`, `t22-basemap`)

- **Landed:** 12 (`e0d638f`), owner decisions D-051–D-056 and the taxonomy decision table (`013e36b`), 61 (`1d6a176`), E2E reliability (`3961bb4`, `43e41c1`), 93, PREPTA checker link (D-055), 22 (`d26df0f`). Every lane: two-axis review (or one reviewer for small or records-only lanes), highs fixed before landing, `but pull --check` (LANE-LOG).
- **Ticket 12, text search:** one box for places and shop names; exact > prefix > word start (D-056, for veto) > trigram ≥ 0.3, accent-folded; aliases; the tier in the cursor; `q` on `/api/shops` with the S1 limits; `?q=Ghent` is the Ghent search on the page and the API; 129–250 ms at 20,000 shops.
- **Ticket 61, retention:** `retention_purge` and `lib/retention.ts` over every personal-data class that exists (FR-051), hourly cron route behind `CRON_SECRET` (activation: 66), inactive owner accounts noticed after 23 months and forgotten 30 days later unless active (a refreshed session counts), audit trail pseudonymised, `pnpm roles forget-actor` for departed operators; `docs/operations/RETENTION.md`; stored files are tickets 50 and 53's acceptance criteria.
- **Ticket 22, street map:** Protomaps tiles (OpenStreetMap) over the Natural Earth sheet from zoom 11, Printed Atlas tokens in both themes, self-hosted Noto Sans, the OSM credit; outage keeps the sheet and the list; a deployment build needs a tile source. Recommendation with measurements: self-host on Cloudflare R2 + Worker, about $0–5/month vs MapTiler $30–705 (D-057, awaiting the owner; nothing provisioned).
- **Owner decisions recorded:** D-051 Show more (ticket 91), D-052 one personal detail (ticket 92, FR-052.7), D-053 privacy routes (spec §5 amended), D-054 owner-update date (ticket 93, done), D-055 PREPTA's free checker (panel still hidden until you approve its text), D-057 tiles (open).
- **Local data:** 5 e2e accounts and 6 "Demo Widths" nominations from timed-out runs on 11-07/08 removed after a CSV backup (`~/Developer/print-maps-backups/2026-11-09-e2e-leftovers/`, with SHA256SUMS); 14 audit events kept.
- **E2E reliability:** J3 was an application race (fixed); the cluster-focus and phone-menu failures were test synchronisation under load (fixed without weakening assertions); evidence in LANE-LOG `e2e-reliability-1`.
- **Checks on main `d26df0f` (2026-11-09):** unit 394, integration 250 (26 files), pgTAP 67 PASS, secrets scan clean, `pnpm audit:deps` passes its gate (minimatch moderate and deepmerge low, both shadcn CLI tooling, unchanged). **Full e2e: 1142 passed, 0 failed, 743 skipped, exit 0** (load rose from under 15 to about 65 during the run; skips are per-project rules, `docs/review/E2E-SKIPS.md`). Map suites also ran against the real Belgium tiles: 242 passed, 0 failed.
- **P0:** 51 of 82 done (three new P0 tickets from your decisions: 91, 92, 93); 25 ready for Claude, 4 for a human, 03 blocked on the taxonomy table (`docs/review/TAXONOMY-DECISION-TABLE.md`), 85 won't fix.
- **Next unblocked:** 19 (unified specialty search, now unblocked by 12), 59 (data export), 92 (one personal detail), 91 (Show more), 37 and 31 (data quality), 51, then 21, 23, 27, 34–36, 42, 50, 53, 54, 52/57, 58, 62, 63, and the readiness tickets 64–66.
- **Owner decisions open:** D-057 tiles (host, cost, Noto for street labels, English town names, the privacy notice naming the tiles host); the taxonomy table (six questions, 38 rows); D-056 (veto or keep); the PREPTA panel text (COPY §9); "Confirm details" also dating the profile (ticket 93); the copy drafts in COPY §5, §11 and §14; ticket 90's priority.

### 2026-11-09: Owner rulings and the next P0 wave (lanes `t94-owner-confirmed-date`, `prepta-panel-approved`, `t59-data-export`, `t92-personal-detail`, `fix-boundary-owner-confirmed`, `d057-tiles`, `t91-show-more`, `copy-accuracy`, `records-wave3`)

- **Landed (main `39c4ed7` before this record):** 94 (owner-confirmed date, D-058), the approved PREPTA panel wording (D-050/D-055), 59 (personal-data export), 92 (one personal detail, D-052), the public-boundary test fix (a stale assertion since 94), D-057 (tile Worker, town names, licences, privacy notice draft), 91 (Show more, D-051), the copy review drafts, the records (D-056 approved, taxonomy question table, ticket 90 P0), the D-056 regression test and a secret-scan false positive. Every lane: two-axis review, no open critical or high (LANE-LOG).
- **Ticket 59:** an admin downloads, for one address, everything linked to it (account, sessions, roles, claims, requests, nominations, listings showing it, erased-on-request entries), never secrets, tokens or other people's data; audited without the address.
- **Ticket 92:** a removal or privacy request may name one detail (public email, phone, personal data in the description, other); approval erases it from the listing and every stored copy (revisions, requests, proposals, reasons, notes, audit reasons), keeps an HMAC of its words so it is refused in any field later (phone numbers in every BE/NL/LU form), rejects waiting proposals carrying it, and keeps the listing public. "Other personal data" is the editor's change with the listing tools and is not hashed (owner decision open).
- **Ticket 91:** Show more appends the next page in place with focus and an announcement, the map shows every shown card, the link and history follow, reload shows the cursor page; without JavaScript it is the cursor link; later pages `noindex` with the canonical of their search.
- **D-057:** the tile Worker (`workers/tiles`: ranged R2 reads with ETag, edge cache by path, CORS allowlist, dated archives, live health check, no per-request logs) tested against an ODbL fixture; **not provisioned**: the only Cloudflare login on this machine is another organisation's (MAP-TILES.md "Provisioning" lists the steps for the Print Shop Atlas account). Cost about $5/month (Workers Paid) up to roughly 200k map sessions. Town names follow the page's language with their own names beneath (tiles and the low-zoom sheet). Licences, requests, caching and logging: `docs/operations/MAP-LICENSES.md` (legal review). Referrer-Policy `strict-origin-when-cross-origin`.
- **Checks (2026-11-09, Node 24.14.1):** unit 404, integration 263 (28 files), pgTAP 67 PASS, secrets scan clean, dependency audit within its gate (one low, one moderate, unchanged), typecheck, lint and format clean; e2e on the affected specs (pages, phone shell, map, map results, map select, explore, places, capabilities, basemap, the removal, owner and report publishing journeys, admin, privacy export) passed after the last fixes. **No full e2e run this wave:** the 1,142-passed run at `d26df0f` does not cover these commits.
- **P0:** 55 of 84 done; 23 ready for Claude, 4 for a human, 1 blocked (03, on the taxonomy table), 1 won't fix.
- **Next:** 19 (unified search; its NL/FR aliases wait on taxonomy question Q6), 90 (results first, now P0), 37, 31, 51, media (50), CSV (52, 57; must call `is_erased`), then the readiness tickets.
- **Owner decisions open:** the six taxonomy questions (`docs/review/TAXONOMY-OPEN-QUESTIONS.md`); ticket 92's "other personal data" ceiling; the copy drafts (COPY-REVIEW-2026-11-09.md, A10 is yours); Cloudflare: sign the CLI in to the Print Shop Atlas account or provide a scoped token; the domain (tiles subdomain); legal review of the privacy notice's map and erasure sentences and MAP-LICENSES.

### 2026-11-10: Owner direction "Continue P0 implementation, close privacy gap and complete discovery" (lanes `t92-other-data`, `t37-duplicates`, `t19-unified-search`, `t31-renames-merges`, `t51-owner-capabilities`, `t31-profile-404-test`, records lanes)

- **Landed (main `8d0e115` before this record):** 92 follow-up "other personal data" (D-059, migration 0027), 37 duplicate detection (0028), 19 unified search (0029), 31 renames, merges and closed listings (0030), 51 owner capability updates (0031), and the regression's two ticket 31 follow-ups. Every lane: two-axis review and re-review (the follow-up: one reviewer); no critical or high finding open. Details and commits: `docs/review/LANE-LOG.md`.
- **Ticket 19:** one box reads a place, specialties (exact EN labels, group labels, reviewed NL/FR aliases only) and name text; specialties are the same removable filter pills; `match=name`; `/api/shops` reads `q` the same way; suggestions (`/api/search/suggest`) keep context; an accessible combobox (the atlas's own input over shadcn Command). NL/FR aliases are stored but searched only once `aliases_reviewed` is set (none is). What waits for which taxonomy question: `docs/review/TAXONOMY-OPEN-QUESTIONS.md`, "Update 2026-11-10". **D-060** (chips as pills under the box, not inside it) **waits for the owner**.
- **Ticket 31:** 308 for past slugs and merged duplicates (to published listings only), 410 for closed listings once published (the approved validation-set page), the unknown slug's 404 for drafts, pending, suppressed and never-published ones; admin close, merge and rename; a closed listing is never published again. **D-061** (never-public and merged addresses) **waits for the owner**.
- **Ticket 51:** owners propose what they make; approval reads "Owner reported" (dated when sent); only an editor's check against a public evidence link reads "Editor checked"; a withdrawal restores the row exactly.
- **Ticket 37:** staff-only candidates with reasons, never merged; the public hint names published listings only.
- **Full regression on the final tree (main `41fc7e8` + `t31-profile-404-test`, 2026-11-10, Node 24.14.1):** `pnpm check` 0 (format, typecheck, lint, 423 unit, contrast); `pnpm test:integration` 311 passed (32 files); `pnpm test:db` 67 PASS; **full e2e 1200 passed, 0 failed, 833 skipped** (once-per-run and journey-only guards; every width and theme with axe, WebKit and Firefox journeys, the publishing project), after a first full run that found the outdated profile 404 test (1188 passed, 1 failed, 11 not run: the publishing project waits on the rest), fixed in `t31-profile-404-test`; `pnpm budget` 0 after recording the new route's baseline; `pnpm auth:verify` against a local production server 13 checks, 0 failed (**hosted check not run**: no deployment); `pnpm secrets:scan` no leaks; `pnpm audit:deps` passes its gate (one low, one moderate, both shadcn CLI tooling, unchanged). Several targeted runs during the wave failed on database timeouts under machine load (load average 10–28); none of those were counted as passes.
- **P0:** 59 of 84 done; 19 ready for Claude, 4 for a human (40, 41, 67, 68), 1 blocked (03, the taxonomy table), 1 won't fix (85).
- **Next ready P0:** 90 (results first on Explore), 52 then 57 (CSV import; 37 has landed; must call `is_erased`), 50 (media; private storage), 21, 23, 27, 34, 35, 36, 42, 53, 54, 58, 62, 63, then the readiness tickets 64–66.
- **Blocked:** Cloudflare tiles (the only Cloudflare login on this machine is another organisation's; nothing was done there; `docs/operations/MAP-TILES.md` "Provisioning"); hosted sign-in, mail, Turnstile and staff MFA checks; production deployment, DNS and credentials (owner approval).
- **Owner decisions open:** the six taxonomy questions; D-060; D-061; copy drafts of this wave (COPY: unified search, no-longer-listed is the approved set's, closing/merging/renaming, owner capabilities, possible duplicates).

### 2026-11-10: Owner rulings (taxonomy Q1–Q6, D-060, D-061) and the next wave (lanes `alias-activation`, `taxonomy-rulings-1110`, `t90-results-first`, `t52-import-preview`, `records-1110-wave2`, `e2e-suggest-refill`, `t57-import-apply`)

- **Landed:** `alias-activation` (main `aec9801`, migration 0033), `taxonomy-rulings-1110` (`9368a57`), `t90-results-first` (`8a8b709`, migration 0032), `t52-import-preview` (`69f99c7`, migration 0034), `e2e-suggest-refill` (`1087697`), `t57-import-apply` (`27e64aa`, migration 0035). LANE-LOG has each lane's commits, checks and review rounds.
- **Taxonomy (D-062):** the rulings are in the files as drafts; nothing approved or activated. Q1 "Cutting" label; Q2 no automatic group and member chips (already so); Q3 contour, laser and kiss cutting worded, engraving alone is not laser cutting; Q4 trade print, white ink, 3D printing and mailing stay inactive, folding prepared as finishing; Q5 proposals per term (foil names no technique; digital is the professional service; large format is defined by how the press takes the material, not a width; risograph names the process, the label is the owner's); Q6 aliases activated one by one by a named reviewer's sign-off (`reviewed_aliases`), none yet. The approval document: `docs/review/TAXONOMY-APPROVAL-2026-11-10.md`. Ticket 03 stays open.
- **D-060** (chips below the box) and **D-061** (never-public listings 404; redirects only to published targets; 410 only for closed listings that were public) are recorded as approved; COMPONENT-STATES carries D-060's conditions, tested in e2e.
- **Ticket 90 (done):** results first on tablet and desktop after a place, text or filter search; the sort note stays in the results header (COPY §5); a map view alone keeps the introduction (Claude's reading, for the owner); the empty scope beside the plate, centred on the searched place. Phones keep the map-first shell (D-026).
- **Ticket 57 (done):** approving a checked file imports its ready rows as private drafts with the source on record (licence, attribution, acquisition method, allowed use, date) and `imported` evidence; a possible duplicate only when an editor marks it; erased values and town-only points never come back; contact details hidden (D-042); rollback once per batch: untouched drafts deleted (ADR-0010, D-063, for the owner), untouched published listings suppressed, touched ones named. Ticket 95 (P0, new): duplicates within one file.
- **Ticket 52 (done):** `/admin/imports`, the CSV dry run: source metadata (docs/05; OpenStreetMap not offered), file limits (900 KB, 5,000 rows, 50 columns, UTF-8), columns from EN/NL/FR header names or the editor's mapping, per-row problems (formula cells refused and shown as text), duplicates, postal code and point as a shop write takes them, erased values and town-only points refused; nothing written. 5,000 rows in 257 ms (`docs/review/evidence/52-import/batch-scale.md`). Hand-offs for 57 in its ticket.
- **Copy:** `docs/review/COPY-OWNER-APPROVAL-2026-11-10.md` lists 58 rows of public copy that still need the owner (a row can hold several strings; 6 are approved rows flagged because the product cannot back them yet) (verification, completeness, PREPTA, privacy and deletion, production capabilities, SEO, legal), with location and reason.
- **Cloudflare:** still blocked (the only login here is another organisation's). `docs/operations/MAP-TILES.md` "Provisioning" now names the exact permissions and resources (no secrets).
- **Regression (2026-11-10, Node 24.14.1):** the full e2e ran on main `8a8b709` plus lane t52 at `733081f` (its review fixes): 1211 passed, 1 failed, 870 skipped (once-per-run and journey-only guards), 11 not run. The failure was ticket 52's own count (other specs add and remove listings in parallel); the 11 were the publishing project behind it. Ticket 52's re-review fixes (`69f99c7`: the blank-file check, the form parsing, the error log, a type) change only `/admin/imports`; on that tree `imports.spec.ts` was rerun at every width (passed) and the publishing project with `--no-deps` (11 passed), and `pnpm check` 0 (438 unit, contrast), `pnpm test:integration` 318 passed (33 files), `pnpm test:db` 67 PASS, `pnpm budget` 0 (42 routes, `/admin/imports` recorded), `pnpm secrets:scan` no leaks (289 commits), `pnpm audit:deps` 0 (one low, one moderate, unchanged). The three lanes landed before it were checked on Node 25.9 (the shell's default; LANE-LOG says so); the full run covers them on Node 24.
- **P0:** 62 of 85 done (52, 57 and 90 this wave; 95 added); 17 ready for Claude, 4 for a human (40, 41, 67, 68), 1 blocked (03, the taxonomy approvals), 1 won't fix (85).
- **Second full e2e run** (main `239dae4` plus lane t57 at its first build, Node 24.14.1): 1211 passed, 1 failed (the suggestions journey: the box already held the text; fixed and landed in `e2e-suggest-refill`, rerun on three engines 10 passed), 870 skipped, 1 not run behind it (ticket 57's journey, then run in the publishing project: passed). A file filter limited the publishing project to that journey (1 test, not the first run's 11); the width projects run in full as its dependencies. Ticket 57's later fixes were checked by its own tests (LANE-LOG).
- **Next P0, ready now:** 50 (media; `sharp` as a pinned direct dependency to re-encode and strip EXIF, a storage interface with a local adapter, no provider), 21, 23 (the landing page, which replaces the stack-check home page and its "no shops yet" meta description), 27, 34, 53, 62. 58 (admin reporting; 57's hand-off) and 95 (import duplicates within one file). **After their blockers:** 35 and 36 (23), 42 (41, the owner's), 54 (50), 63 (54), then the readiness tickets 64–66.
- **Blocked:** Cloudflare tiles (account); hosted sign-in, mail, Turnstile and staff MFA checks; production deployment, DNS and the public site (not authorised); legal pages (D-010).
- **Owner decisions open:** every taxonomy definition (the approval document) and the NL/FR alias reviewer; the 58 copy rows (COPY-OWNER-APPROVAL); ticket 57's defaults: a possible duplicate imported only when an editor marks it, imported contact details kept hidden (D-064, under D-042; or leave them out), and D-063 (a rollback deletes never-public drafts, ADR-0010); the "map view" reading of ticket 90.

### 2026-11-13: Owner rulings of 2026-11-12 and the next P0 wave (lanes `t23-landing`, `e2e-activity-isolation`, `t95-import-decisions`, `copy-accuracy-1113`, `t50-media`, `e2e-forward-poll`, `t50-followup`, `records-1113`)

- **Landed:** `t23-landing` (main `e905bca`), `e2e-activity-isolation` (`6ab0ea1`), `t95-import-decisions` (`7aa2757`, migration 0036), `copy-accuracy-1113` (`52f8f6e`), `t50-media` (`c9f7c71`, migration 0037), `e2e-forward-poll` (`e1894cd`), `t50-followup` (`da5b437`), `t50-queue-widths` (`2a952c6`), then the records lane that carries this entry. LANE-LOG has each lane's commits, checks and review rounds: tickets 23, 95 and 50 had two-axis reviews and re-reviews; `copy-accuracy-1113`, `t50-followup` and the three e2e lanes one reviewer each. No critical or high finding is open.
- **Ticket 23 (done):** the landing replaces the stack-check page: the approved headline "Find the right print shop, not just the nearest one.", subhead and search; the live preview of the atlas (Belgium from 1024 px, map-first on phones kept); "In this view" from 1280 px; chips and counts from published data only, never a fixed number; no verified shops, testimonials or nationwide claims; the brand description is the subhead. Phones show the hero, then the map; the phone map-first landing is ticket 35. Screenshots: `docs/review/evidence/23-landing/` (desktop 1440, phone 390 portrait and 844 landscape, light and dark).
- **Ticket 95 (done):** a file checked against itself; each possible duplicate (of a listing or an earlier row) decided by an editor on what the preview showed, kept with the batch, never merged; approvals applied once (a stale tab after a rollback refused); D-063's rollback conditions (ADR-0010); no imported email or phone stored until D-064's conditions are built.
- **Ticket 50 (done):** logos and photos with rights (holder, licence, credit, consent, uses, alt text), checked by their bytes, re-encoded without EXIF or GPS by sharp 0.35.5 (pinned), private until an editor approves; a local media store only (D-067: no production store, no new provider, the tile bucket untouched); uploads through Route Handlers; unapproved images and files deleted 30 days after upload; the personal-data export lists them. Approved images are shown nowhere until ticket 54 (with the owner's choice of store).
- **Copy:** demonstrably inaccurate drafts fixed (the "forms being built" note, the import wording, the claim's news consent removed for the owner to confirm (PR-9), the nomination hint, the removal mails); `docs/review/COPY-OWNER-APPROVAL-2026-11-10.md` "Update 2026-11-13" lists each before and after and every decision still the owner's.
- **Taxonomy:** nothing approved. `docs/review/TAXONOMY-APPROVAL-PACK-2026-11-13.md` lists the five demo-active terms that block ticket 03's production sync (and the two groups, whose definitions need a schema change first), the four disputed wordings and the alias questions, with how to answer. Ticket 03 stays blocked.
- **Checks (2026-11-13, Node 24.14.1).** **Full e2e on the final tree (main `da5b437` plus `t50-queue-widths`, which then landed as `2a952c6`; the records lane is documents only): 1266 passed, 0 failed, 930 skipped (once-per-run and journey-only guards), exit 0**, every width and theme with axe, WebKit and Firefox journeys and the publishing project. Before it, the first full run on main `c9f7c71` (after ticket 50): 1244 passed, 1 failed, 939 skipped, 12 not run; the failure was the Firefox panning journey reading the list before it followed Forward (a test race, fixed in `e2e-forward-poll`: 60 passed over four repeats in Firefox and Chrome), and the 12 were the publishing project behind it (then 12 passed alone). `pnpm test:integration` first 348 passed, 3 failed: the enum list lacked 0037's enums, and the media test's cleanup had deleted the fixture admin's MFA factor while the staff-MFA test ran (both fixed in `t50-followup`; the local fixture restored as `scripts/db.ts` seeds it); then **351 passed (35 files)** on `t50-followup`'s tree. `pnpm test:db` PASS (68); `pnpm test` 447 passed; lint, typecheck, format 0; `pnpm budget` 0 (two new routes recorded); `pnpm secrets:scan` no leaks (320 commits); `pnpm audit:deps` within its gate (one low, one moderate, unchanged).
- **P0:** 65 of 85 done (23, 95, 50 this wave); 14 ready for Claude, 4 for a human (40, 41, 67, 68), 1 blocked (03, the taxonomy approvals), 1 won't fix (85).
- **Next P0, ready now:** 21, 27, 34, 35 (the phone map-first landing), 36, 53, 58, 62, and 54 (approved media on profiles; its production store needs the owner). **After their blockers:** 42 (after 41, the owner's), 63 (after 54), 64 and 65 (after the feature tickets), 66 (after 64). The D-064 contact storage lane once its conditions are set.
- **Blocked:** Cloudflare tiles (the only login here is another organisation's; nothing done there); a production media store (the owner's approval, ticket 54); hosted sign-in, mail, Turnstile and staff MFA checks; production deployment, DNS and the public site (not authorised); legal pages (D-010, counsel).
- **Owner decisions open:** the taxonomy pack; the copy rows (PR-9 confirm, the restore of a removal-approved listing, F-2, V-1, C-4 and the flagged rows; legal L-1 to L-14 with counsel); D-064's legal basis, privacy notice and review date before any imported contact is stored; D-067 (the production media store and its provider); the NL/FR alias reviewer.

### 2026-11-14/15: Owner rulings of 2026-11-13 and the next P0 wave (lanes `test-isolation`, `privacy-removal-lock`, `t34-landscape`, `t35-landing-phone`, `t27-use-my-location`, `t36-add-a-shop-entry-points`, `e2e-route-cleanup`, `t54-profile-media`, `t21-profile-mini-map`, `t58-admin-report`, `records-1114-rulings`)

- **Landed:** `test-isolation` (main `5021e5a`), `privacy-removal-lock` (`686d3df`, migration 0038), `t34-landscape` (`2a12c6b`), `t35-landing-phone` (`73c7b77`), `t36-add-a-shop-entry-points` (`a5c5f10`), `t54-profile-media` (`a74233a`, migration 0039), `t21-profile-mini-map` (`90d4251`, migration 0040), `t58-admin-report` (`be02274`, migration 0041), `t27-use-my-location` (`40d4da0`). **Main: `40d4da0`.** Not landed: `e2e-route-cleanup` (test hygiene, awaiting its review) and this records lane (awaiting an accuracy review).
- **Rulings recorded:** PR-9 approved (no news consent, no marketing opt-in, purpose-specific mails); D-064 imported contacts stay withheld, with the exact handling proposed for counsel (`docs/review/D-064-CONTACT-HANDLING-PROPOSAL.md`); D-067 Cloudflare R2 selected (not provisioned; ADR-0011 proposes the delivery path); D-068 privacy removals not restorable by an ordinary restore (built, migration 0038).
- **Test isolation (owner, 2026-11-13):** no test touches a seeded account's security fixtures; every file makes its own staff accounts (`tests/support/staff-session.ts`), regression test `tests/integration/test-fixtures.test.ts`. Local databases kept leftovers from runs before the fix (sessions and step-ups on the seeded admin and stranger); cleaned on 2026-11-15 with the owner's authorisation (see that entry).
- **Tickets:** 34 (landscape side panel), 35 (landing map-first on phones), 27 (Use my location), 36 (add-a-shop entry points, verified), 54 (approved media on profiles), 21 (profile mini-map), 58 (atlas report and stale queue). 62 blocked on a taxonomy decision (a client-type term, row §6 of the taxonomy table).
- **Decision tables for the owner:** `docs/review/TAXONOMY-DECISIONS-2026-11-14.md` (five demo terms, two groups, foil, digital/large format/risograph, aliases, the client type for 62); `docs/review/COPY-DECISIONS-2026-11-14.md`; new Claude's drafts in COPY.md this wave (landing and explore inline "Search" label, locate refusal, media credit and takedown, atlas report).
- **Checks:** `pnpm test:integration` 376 passed (40 files), exit 0, on the workspace before ticket 58's review fixes (main then `90d4251` plus the open lanes; after them only `admin-report.test.ts`, 3 passed, and `locate-logs.test.ts` were rerun; the full integration suite, build and budget were not rerun on main `40d4da0`); `pnpm test:db` PASS; `pnpm test` 448 passed; lint, typecheck, format 0; `pnpm audit:deps` exit 0 (1 moderate minimatch, 1 low deepmerge, both transitive; no high or critical); `pnpm secrets:scan` no leaks. **E2E:** one full run on the workspace mid-wave (1310 passed, 2 failed: one fixed in `e2e-route-cleanup`, landed 2026-11-15; one, the 844×340 wheel check, mitigated and passing since; 1106 skipped by the projects' own guards; the publishing project then run apart: 14 of 14 after reruns). After it, targeted suites only, on every file changed since: the map-related specs at every width (511 passed), phone widths and WebKit after the last fix (113 passed, 0 failed), landing, landscape, profile, locate, admin report, media and add-shop. **Not a full regression on the final tree:** the machine ran at load 17–30 (another project's containers), and repeated failures were database timeouts ("Something went wrong on our side"), each passing on rerun; a full run on main `40d4da0` is the first step of the next session.
- **P0:** 72 of 85 done (34, 35, 36, 54, 21, 58, 27 this wave); 6 labelled ready for Claude, of which 53 and 63 are unblocked, 42 waits only on ticket 41's owner part (its pages are built) and 64–66 on 42, 62 and 63, 4 for a human (40, 41, 67, 68), 1 blocked (03, taxonomy approvals), 1 needs the owner (62, a client-type term), 1 won't fix (85).
- **Next P0:** 53 (claim evidence documents, local store), 42 and 63 (link previews and licensed media in share outputs), then the readiness tickets 64–66; 62 once its term is approved.
- **Owner decisions open (2026-11-15):** the taxonomy approvals (`docs/review/TAXONOMY-OWNER-APPROVAL-2026-11-15.md`, ticket 03 and 62); the copy rows (`docs/review/COPY-DECISIONS-2026-11-14.md`, `docs/review/COPY-REVIEW-2026-11-15.md`); counsel's legal drafts (L-rows, D-064's lawful basis, PR-3); the NL/FR alias reviewer; the human parts of 40, 41, 67 and 68; `release_membership` auto-rejecting a pending removal request (D-068 L5); ticket 54's dated rights (L11). Ruled on 2026-11-15: D-068 safeguards (D-069), ADR-0011 (D-070), near me (D-071), ticket 35's counts (D-072), freshness (D-073), the test-session cleanup.
- **Blocked:** Cloudflare (R2 media store and tiles: no authorised Print Shop Atlas/PREPTA account; nothing done on the other organisation's); hosted sign-in, mail, Turnstile, staff MFA checks; production deployment, DNS and the public site (not authorised); legal pages (counsel).

### 2026-11-15 (afternoon): Owner rulings of 2026-11-15, final regression, next P0 wave (lanes `copy-promises-1115`, `t35-counts-test`, `t27-near-me`, `budget-admin-report`, `t42-og-city-capability`, `t63-share-media`, `records-1114-rulings`, `records-1115-rulings`, `adr-0011-no-store`, `d068-gate`, `t53-claim-documents`, `records-1115-final`)

- **Landed (main):** `e2e-route-cleanup` (`926cc1e2`, the morning), `copy-promises-1115` (`77dc753a`), `t35-counts-test` (`fdafaada`), `t27-near-me` (`34184e93`), `budget-admin-report` (`fcb9e1f9`), the stack `t42-og-city-capability` + `t63-share-media` (`421bf20c`), the stack `records-1114-rulings` + `records-1115-rulings` + `adr-0011-no-store` (`a2933a3a`), the stack `d068-gate` + `t53-claim-documents` (`42b9d129`). Not landed: `e2e-landscape-wheel` (not a fix; ticket 97).
- **Rulings recorded:** D-069 (D-068 safeguards, migration 0042), D-070 (ADR-0011 accepted with `private, no-store`), D-071 (near-me), D-072 (landing counts), D-073 (freshness alerts; privacy triage in FRESHNESS.md), D-074 (no taxonomy approval invented; the final table in `docs/review/TAXONOMY-OWNER-APPROVAL-2026-11-15.md`).
- **Tickets done:** 42 (city and capability link previews), 63 (licensed media in share outputs), 53 (private claim evidence documents); the D-071 follow-up of 27 and the D-072 test of 35. New, needs triage: 96 (landing map past 50 shops), 97 (844×340 first wheel, dark).
- **Test sessions cleaned (D-075, the owner's authorisation of 2026-11-15):** the local Docker database only (`print-shop-atlas-db-1`, database `atlas`): 407 sessions of the two seeded fixture accounts, all created 2026-11-07 to 2026-11-13 by earlier e2e sign-ins (229 of `u-admin@fixtures.example.test`, 178 of `u-stranger@fixtures.example.test`), and the 3 staff step-ups that referred to them (cascade). Backed up first to the session scratchpad as CSV (mode 600, not committed). No session newer than 2026-11-14 existed; no hosted Neon user or other project touched; test isolation unchanged.
- **Checks (Node 24.14.1):**
  - **Full E2E** on the workspace with every lane applied, 1 worker: 1413 passed, 7 failed, 1132 skipped by the projects' guards, 14 not run (the publishing project); exit 1. 6 of the 7 were database statement timeouts (2 s) in bursts; 1 the 844×340 wheel (ticket 97). **Not a clean full regression.** The 844×340 landscape case: passed in 7 of 8 runs there; repeated 15 times per theme later, light 15 of 15, dark 13 of 15.
  - After the fixes, the changed areas only: targeted E2E 404 passed, 13 failed (2 test bugs in new steps, fixed), then 167 passed, 0 failed; publishing project 14 of 14 (twice); the report, removal, admin and admin-report specs after the last D-069 change: 89 passed, 0 failed; the publishing project again 14 of 14.
  - `pnpm test:integration` 402 passed (43 files), exit 0, after the last D-069 change; `pnpm test:db` PASS; `pnpm check` exit 0 (450 unit tests, format, lint, typecheck, contrast); `pnpm budget` exit 0 (after recording `/admin/report`'s baseline).
  - **Machine:** an orphaned PREPTA ghostscript process (`gs … /tmp/prepta-eps-…`, about 22 hours, one core) and other projects' containers were left untouched, as the owner instructed ("Preserve Ella and PREPTA processes and containers").
- **P0:** 75 of 85 done. Not done: 03 (blocked: the taxonomy approvals), 62 (needs info: the "Serves the trade" row), 40 and 41 (built; their owner parts), 64, 65, 66 (ready for Claude: security verification, the a11y/privacy/performance audit, production readiness without deployment), 67 and 68 (a human: real devices, the launch gate), 85 (won't fix).
- **Blocked:** Cloudflare (R2 and tiles: no authorised account; Ella's never used); the R2 adapter (no approved local or test R2 infrastructure); hosted sign-in, mail, Turnstile, staff MFA; production deployment, DNS and launch (not authorised).
- **Owner decisions open:** the taxonomy table (rows 1–12); copy rows (COPY-REVIEW-2026-11-15 C-1 to C-8); the design departures of ticket 42's preview from the approved og-city (ticket 42 is done as built; changing it is the owner's call); counsel L-1 (whether to state the legal response limit) and L-2 (backups); D-064's legal basis.

### 2026-11-15 (evening): Security hardening, R2 adapter, readiness (lanes `t98-pdf-evidence-safety`, `t99-r2-adapter`, `t64-security-headers`, `t66-readiness`, `t42-og-design`, `t65-design-system-gate`, `t97-landscape-investigation`, `records-1115-evening`)

- **Reconciled:** main `5e67a0ec` held all landed work; the abandoned lanes `d068-safeguards` and `t53-claim-evidence` hold nothing unique; `e2e-landscape-wheel`'s commit was later moved into `t97-landscape-investigation` and landed there. GitButler (cause of the earlier incident not established): unique commit titles, and each lane's commit count against main checked before and after every land (held for every land of this wave).
- **Landed (main):** the 98+99 stack (`0b952308`), `t64-security-headers` (`d8f4209d`), `t66-readiness` (`a6633a4e`), `t42-og-design` (`4670d0f6`); then `t65-design-system-gate` (`1c605a67`), `t97-landscape-investigation` (`c930880d`) and `t98-pdf-deploy-lock` (`a10f57e7`); this records lane lands last (LANE-LOG).
- **Ticket 98 (release blocker) done:** PDF claim evidence is off by default (D-076): the review bypassed the hand-written structural check, so PDFs need `CLAIM_PDF_EVIDENCE=on` and a ClamAV scanner, and production stays images-only until ticket 100 (P1: a normaliser in the isolated scanner). Images are re-encoded; editors open only made-safe documents, for their own claim, each opening audited; strict download headers; threat model `docs/review/CLAIM-EVIDENCE-THREAT-MODEL.md`.
- **Ticket 99 (R2) built, hosted gate open:** the S3-API driver with separate private buckets, tested against an isolated local S3-compatible store (8 tests); revocation commits first and files follow (orphan sweep, migration 0046). **Not proof of hosted R2:** `docs/operations/R2-STORAGE.md` gate needs the owner's Cloudflare account.
- **Ticket 64 (ready-for-agent; started, first lane landed):** threat-to-test matrix `docs/review/SECURITY-VERIFICATION-2026-11-15.md` (17 covered, 8 partial, 0 gap); F1 (medium) security headers fixed; audit 0 critical/high; secret scan clean. Open: gap tests G1–G10, lows F2–F5, a script policy with nonces, platform rate rules.
- **Ticket 65 (ready-for-agent; started, first lane landed):** `/design-system` answers 404 in any build whose site URL is not local (a gate; removing or replacing it stays open); Lighthouse and recorded J5–J9 not done; the map part waits on ticket 22.
- **Ticket 66 (ready-for-agent; its lane landed, acceptance criteria met, In items open below):** deployment env check, monitoring adapter with redaction, RUNBOOK, LAUNCH-CHECKLIST (no hosted check ticked); **restore drill rehearsed locally**: `pg_dump -Fc` → `pg_restore` into `atlas_restore_drill_20261115` (left for the owner to drop): counts, 214 policies, 138 functions, 17 published rows and pgTAP 68 equal.
- **Ticket 97 (P1, ready-for-human):** the failure follows Playwright's viewport override in Google Chrome: run by run on one build, a page made at 1440×900 and resized with `setViewportSize` sent the wheel to the page in 18 of 100 runs; a real Chrome window resize, 0 of 100; Firefox, WebKit and bundled Chromium on the same path, 0. No mechanism inside Chrome found; synthetic wheels only. Fix in the test's setup (the split tests are made at their size), assertions unchanged: `--repeat-each=30` light and dark 60 passed. The first classification ("only under load") is withdrawn. **Owner:** accept or reject the deviation (the ticket asked for a fix in the app); real phones' touch check added to ticket 67.
- **E2E timeouts:** queries take about 1 ms warm; a bounded run and the full run of 18:20 UTC with slow-statement and lock-wait logging showed none; the earlier 2-second timeouts were stalls of the local Docker environment under load (another project's process held a core; host load up to 21). The last full run's 2 failures were the same class, more precisely seen: at 19:53:17 UTC four freshly opened connections (consecutive backend ids; pg's default 10 s idle timeout had closed the pool) each hit the 2 s statement timeout on their first search statement, with the 15-minute host load near 30; the earlier one was a 2 s connect timeout. No timeout was changed. For launch: measure the first query on a fresh connection to the hosted database (ticket 66's hosted checks).
- **Checks (Node 24.14.1):** full E2E of 18:20 UTC (before the last review fixes and ticket 97's fix): 1437 passed, 0 failed, 1159 skipped (project guards); after the review fixes the affected specs 156 passed, 0 failed; `pnpm test:integration` 414 passed; pgTAP PASS; `pnpm budget` exit 0. **Final full E2E on main `c930880d` + this records lane** (`playwright test --workers=1`, 19:34–20:02 UTC): **1421 passed, 2 failed, 1159 skipped (project guards), 14 did not run** (the publishing project, which waits for every project to pass); exit 1. The 2 failures (`390x844-light`: `explore.spec` J4 no-JavaScript list, `pages.spec` Show more with a filter) followed the database timeouts above; rerun on the same tree `--repeat-each=5`: 10 passed, exit 0. Publishing project alone (`--project=publishing --no-deps`): 14 passed, exit 0. `pnpm check` on the final workspace: exit 0 (466 unit).
- **Local infrastructure added (ours, isolated):** compose profiles `scanner` (ClamAV) and `storage` (MinIO), both started by `pnpm db:start`. No Ella or PREPTA resource used. Two unknown files appeared at the repository root during the wave (`yline-mockup.png`, `yline-mockup_1.png`), not created by Claude: left untouched and uncommitted.
- **P0:** 76 of 87 done (98 and 99 added this wave; 98 done). Not done: 03 (blocked: taxonomy), 62 (needs info), 40, 41, 67, 68, 99 (a human: owner parts, real devices, launch gate, hosted R2), 64, 65 and 66 (ready-for-agent: Claude's next work, first lanes landed), 85 (won't fix).
- **Lane `t98-pdf-deploy-lock` (main `a10f57e7`; `pnpm check` exit 0, 466 unit; `pnpm build` exit 0; ticket checker exit 0):** any deployment build now refuses `CLAIM_PDF_EVIDENCE=on`, scanner or not, until ticket 100 (the records review found "off in production until ticket 100" was policy only); the hosted-scanner item of ticket 98 moved to ticket 100, unticked.
- **Ticket 66, not built from its In list:** monitoring of auth errors, database latency, tile errors and failed mails (the adapter exists; 29 `console.error` sites in `lib`, `app` and `components` are not yet routed through it; wiring waits for a provider); rate limits are platform rules (LAUNCH-CHECKLIST J). It was started before its blocker 64 was done. Its acceptance criteria are met, but these keep it open (ready-for-agent).
- **FR states:** FR-025 (claim evidence): images implemented; PDFs implemented locally and refused by every deployment until ticket 100 (D-076). FR-051 (retention and purge): media removal commits first and the files follow, with an orphan sweep (ticket 99); hosted purge on R2 unverified. FR-050 (reproducible setup, deployment checklist): implemented; the deployment env check refuses wrong production settings; the hosted checklist is unticked. FR-047 (graceful fallback): the media route answers 503 on a store error (ticket 99); monitoring of tile and mail failures not wired. FR-049 (no hidden fields or unpublished records exposed) and FR-053 (staff account security), ticket 64: the threat-to-test matrix shows 17 covered, 8 partial; site-wide headers added; gap tests G1–G10 open. FR-040 (city and capability previews, ticket 42): implemented; the owner's approval items open. FR-004, FR-045 (accessibility, performance, ticket 65): axe in the suite; Lighthouse, J5–J9 records and screen-reader notes open.
- **Visual QA artifacts:** `docs/review/evidence/42-og/COMPARISON.md` with the side-by-side PNGs (approved og-city vs built); `docs/review/evidence/97-landscape-wheel/` (probes, results, the runs' commands and exit codes).
- **Blockers (replaces the afternoon's list):** Cloudflare account (hosted R2 gate, tiles, Turnstile; Ella's never used); a scanner host (only with ticket 100); a mail provider (no SMTP transport built); hosting project and region, domain, monitoring provider, Neon production branch; counsel (L-1, L-2); the owner's taxonomy (12 rows), copy (C-1..C-8) and OG approval items; production deployment, DNS and launch (not authorised). The afternoon's "R2 adapter (no approved local or test R2 infrastructure)" is resolved: the adapter is built and tested against local MinIO.
- **Next steps:** ticket 64's gap tests G1–G10 and lows F2–F5; ticket 65's Lighthouse, J5–J9 and screen-reader records; route the remaining `console.error` sites through the monitoring adapter; ticket 100 when the owner wants PDFs; the owner's decisions above.

### 2026-11-18 and 19: OG decisions, tickets 64–66, the Next.js patch, the final regression (lanes `t42-og-owner-decisions`, `t64-gap-tests`, `t65-audit`, `deps-next-16-4-5`, `t66-smtp-monitoring`, `records-1118`)

- **Owner's instruction of 2026-11-18** ("Final OG decisions and continued release hardening"). Main `3f22ee93` after the lanes; LANE-LOG has checks, reviews and land commands.
- **Ticket 42 (OG decisions):** wordmark Space Grotesk 700 in every preview and the social templates; S1 pins (28×22, 6 px notch) for exact positions, dashed tiles without a notch for city-level ones; the eyebrow from the gazetteer's point, no plate number; figures "N shops listed · N shops report offset or digital printing in-house", counting only what the shop declared or an editor checked ("demo" in the figure for demo data; a 0 figure left out); long names end in an ellipsis; the maker credit under the wordmark at 14 px (needs the owner's sign-off, N-6). OSM attribution determined from provenance: none is shown because no OSM data is, and `pnpm data:guard` fails if OSM-sourced positions appear. Evidence: `docs/review/evidence/42-og/COMPARISON.md`, `qa/` (Chrome thumbnail sheets at 360, 315, 140 px).
- **Ticket 64 (ready-for-human):** gap tests G1–G11 pass; F2 fixed (`CLIENT_IP_HEADER` or the last `x-forwarded-for` entry), F3 fixed; the full content security policy (D-077: inline scripts allowed, nonces would end Partial Prerendering, SRI tried and insufficient), every e2e page failing on a violation; F4, F5, R-CSP and the picomatch exception written for the owner (N-1 to N-4). `pnpm secrets:scan` exit 0; `pnpm audit:deps` exit 1 (picomatch high: no fixed release, tooling only). Next.js 16.4.3 → 16.4.5 for two moderate advisories (`next build` refused 16.4.3).
- **Ticket 65 (blocked by 62; its own work done):** J5–J9 over every public route (`tests/e2e/audit.spec.ts`, 234 passed); J5 found MapLibre's zoom buttons without the brand focus ring (fixed); local Lighthouse recorded (`docs/review/evidence/65-lighthouse/`): accessibility 100 everywhere; misses on phones: Explore performance 65, LCP 3.83 s, CLS 0.735 and the landing's CLS 0.198 (the results sheet sized by script; ticket 101, P1); SEO 66 is the demo build's noindex. Screen-reader checks prepared, not performed (`docs/review/SCREEN-READER-CHECKS.md`, for ticket 67).
- **Ticket 66 (ready-for-human):** SMTP transport (nodemailer 10.3.1, TLS required to any provider, tested against Mailpit's SMTP); every server operational event through the redacting monitoring adapter (errors by name, code and kind only); `db_slow` and `db_client_error` from every pooled connection; a deployment build refuses mail without a provider; RUNBOOK (monitoring by event, deployment checks) and LAUNCH-CHECKLIST hosted steps for Neon, R2, tiles, Turnstile, MFA and SMTP, all unticked. Open: N-5 (tile errors are the tile host's signals) and every hosted check.
- **Database timeouts (owner's section 4):** `docs/review/E2E-DB-TIMEOUTS-2026-11-18.md`. Cause: CPU starvation of the shared Docker VM (other projects' containers) at the moment the pool opened several cold backends; a cold first search costs 15–25 ms, warm 1.5 ms; no slow query, lock or fixture involved. Most likely cause, by elimination; not reproduced at the failing load (near 30): the probes ran at load ≤ 16. Two full runs at load ≤ 10: no statement over 200 ms, no lock wait, no cancellation. No timeout changed.
- **Full E2E on main `3f22ee93`, one worker:**
  - Run 1 (2026-11-18 17:01–17:30 UTC, load 3.2–6.8): **1,670 passed, 3 failed, 1,213 skipped**, exit 1. The 3 failures (publishing project) are ticket 102: a second change to a listing seconds after the first did not show on the profile. They pass alone (14 of 14; repeated, 15 of 15).
  - Run 2 (2026-11-19 09:07–09:36 UTC, load 2.6–10.3): **1,673 passed, 0 failed, 1,213 skipped**, exit 0, the publishing project included. Its cache-debug logging was not captured (Playwright drops the server's stdout); ticket 102's next step pipes it.
  - Not counted as a pass of run 1. Release readiness cannot be claimed while 102 is open.
- **Other checks (final tree):** `pnpm check` exit 0 (475 unit); `pnpm test:integration` exit 0 (424); `pnpm test:db` exit 0, PASS (68). Local test data from a timed-out test (7 rows, all `admin-e2e.example.test`) removed after a backup; an older leftover from 2026-11-10 left untouched.
- **FR states:** FR-040 (city and capability previews) implemented with the owner's decisions; FR-048 at risk until ticket 102 is understood; FR-049/FR-053 (security): gap tests pass, owner acceptances open; FR-004/FR-045: J5–J9 pass, Lighthouse misses on phones (101); FR-047 (graceful fallback): mail failures and database health now reported; FR-050: deployment checks extended to mail and the client-address header.
- **Visual QA artifacts:** `docs/review/evidence/42-og/` (comparison, `qa/` sheets), `43-social` and `45-share` re-rendered, `64-csp/SRI-EXPERIMENT.md`, `65-lighthouse/`.
- **Owner decisions:** one pack, `docs/review/OWNER-DECISIONS-2026-11-18.md` (N-1 to N-9 new; taxonomy, copy, L-1, L-2 and providers unchanged, not asked again).
- **Blockers:** Cloudflare account (R2 gate, tiles, Turnstile; never Ella's), mail provider, hosting project and region, domain, monitoring provider and channel, Neon production branch, counsel; staging validation not authorised.
- **Technically ready for a controlled hosted staging deployment? Not yet.** The code builds, checks and tests pass, and a
  full E2E run on main `3f22ee93` passed (run 2). But P0 ticket 102 (a profile can keep the first of two quick changes;
  intermittent, cause unknown) is open, and a staging run needs the owner's providers and acceptances first (the hosting
  project, Neon branch, Cloudflare account, SMTP provider, Turnstile keys; N-1 to N-5). With 102 fixed and those in
  place, the LAUNCH-CHECKLIST section 2 plans can be run.
- **Next steps:** ticket 102 (P0: reproduce with the server's cache log, then fix); ticket 101 (phone sheet layout shift); the owner's N-1 to N-9; then a separately authorised staging validation with LAUNCH-CHECKLIST section 2.
- **Unknown files:** `yline-mockup.png`, `yline-mockup_1.png` still untouched and uncommitted.

### 2026-11-19: Ticket 102 fixed, ticket 101 fixed, N-1 to N-8 (lanes `t102-profile-freshness`, `t101-phone-shell-cls`, `build-cache-off`, `claim-evidence-signin-redirect`, `n1-csp-script-attr`, `n3-og-content-cache`, `n7-demo-preview-titles`, `records-1119`)

- **Owner's instruction of 2026-11-19** ("Fix P0 correctness and mobile performance before staging"). Main `c192e4d7`; LANE-LOG has checks, reviews and land commands. No deployment, DNS change or provisioning; nothing of Ella's or PREPTA's touched.
- **Ticket 102 (P0, ready-for-human):** cause shown and reproduced: Next.js 16.4.5's `"use cache"` handler checks entry times on the monotonic clock against tag expirations its file-system cache writes with `Date.now`, so a clock shift lets an entry outlive a change; a wall clock 1.5 s behind reproduces run 1's three failures at their three assertions; the cache's own log names the layer (`docs/review/evidence/102-freshness/`). Whether a clock correction happened in run 1 is not shown (owner O-1). Fix: profiles read live (D-078, ADR-0007 amendment), +1.1 ms locally. The publishing project now runs on a second server with its wall clock 20 s behind and reads the first as another instance; new freshness spec (quick, overlapping and concurrent changes, editor then owner, history, a late answer, suppression and erasure through a change). Red 6 of 14 → green 19 of 19, repeated.
- **Ticket 101 (fixed, ready-for-human: the owner's review of D-079, O-3):** Lighthouse mobile, Explore CLS 0.735 → 0.000 and performance 77 → 100, landing CLS 0.198 → 0.000 and 91 → 100, LCP 0.92 s and 1.06 s; every layout shift in a browser at 360–430 px, light and dark, Explore 0, landing ≤ 0.011 (`docs/review/evidence/101-cls/`). The phone Filters button is drawn from the first paint (D-079, for the owner's review). **Landscape phones still shift (0.33–0.79): ticket 103, P0.**
- **Security (N-1 to N-4, `docs/review/SECURITY-N1-N4-2026-11-19.md`):** N-1 narrowed (`script-src-attr 'none'`, tested; nonces would end Partial Prerendering); N-2 cannot reach any trust decision (grants checked), analytics risk for acceptance; N-3 measured (65 ms a preview, about 60 a second per process) and fixed (previews kept by content, never stale: 5 ms a repeat), image routes added to the platform rules; N-4 closed (advisory withdrawn 2026-11-18, audit exit 0, one moderate dev-only minimatch advisory left).
- **N-5 to N-8:** tiles watched by several signals (RUNBOOK), browser failures to be counted by ticket 104 (P0: the owner's N-5 asks for that signal); N-6 unchanged; N-7 done (demo previews and their link titles say "Demo:"); N-8 as directed (no proxy header trusted before staging shows it).
- **Found and fixed on the way:** a cached `next build` served stale CSS (now built from nothing, about 6 s); the claim evidence step was an empty page without JavaScript (Proxy redirect, ticket 105).
- **Other checks (main `c192e4d7`, after the E2E runs):** `pnpm check` exit 0 (478 unit); `pnpm test:integration` exit 0, 46 files, 429 tests (after restarting our ClamAV container, the second time today: its log shows no self-check after 15:08:59; the run before the restart failed only the PDF file's start, 45 of 46 files); `pnpm test:db` PASS (68); `pnpm audit:deps` exit 0; `pnpm secrets:scan` no leaks.
- **Full E2E on main `c192e4d7`** (Node 24.14.1, one worker, each run from a fresh build, 13:25–16:56 UTC): runs 1, 2,
  5, 6 and 7 exit 0, each 1,684 passed, 0 failed, 1,237 skipped, the publishing project (ticket 102's tests) 19 of 19 in
  each; runs 5, 6 and 7 in a row. Runs 3 and 4 exit 1: 2 and 1 failures (Explore without JavaScript and the
  share kit's sign-in at 768; the add-shop duplicate hint at 390 dark), each after the database stalled: the database log shows a 21-row indexed lookup and the duplicate check
  cancelled at the 2 s statement timeout, and the app logged connections not opened within 2 s. What stalled it is not
  established (other work shared the machine, but load does not predict it: run 7 passed at similar load); the app
  answered with its failure messages ("Nothing was sent"). A gap found there: the J6 audit's "/explore: answers 200"
  passed while the server logged that page's failed search (the page is streamed, so its status is sent before the
  list), so that check cannot see a list that failed to load. The publishing project waits for every other project, so it did not run in those two
  (19 not run); right after run 3 it passed alone, 19 of 19, and the failed tests 10 of 10. Every skip has its reason
  stated: 29 reasons, all but one a test kept to the projects it is for (770 server checks run once, 126 landscape
  tests that set their own viewports, 87 phone-shell tests, …); one an engine limit (Firefox under automation never
  answers a refused location prompt; Chromium and WebKit run that test). No silent skip, no assertion weakened.
- **Owner decisions:** only what is new, `docs/review/OWNER-DECISIONS-2026-11-19.md` (O-1 to O-7); staging dependencies and costs, `docs/review/STAGING-DECISIONS-2026-11-19.md` (about $27–45 a month).
- **P0:** 76 of 90 done (tickets 103 and 104 added; 102 waits for the owner's O-1).
- **Technically ready for an explicitly authorised staging deployment?** No. Ticket 102 is fixed and its tests passed
  in every full run that reached them, and the local gates pass; but ticket 103 (P0, landscape phones shift on load) is
  open, and the instruction puts mobile performance before staging. Whether staging may start with 103 open is the
  owner's (O-7). Besides: the owner's acceptance of 102's cause (O-1), the accounts and decisions S-1 to S-8 (hosting,
  Cloudflare, Neon, mail, monitoring), then the authorisation itself.
- **Next steps:** tickets 103 (landscape, P0) and 104 (tile failures, P0); the owner's O-1 to O-7 and the staging accounts (S-1 to S-8); then a separately authorised staging validation with LAUNCH-CHECKLIST section 2.
- **Unknown files:** `yline-mockup.png`, `yline-mockup_1.png` still untouched and uncommitted.

### 2026-11-20: Ticket 103 fixed, ticket 104 built, O-1 to O-7, sections 11 and 12 (lanes `t103-landscape-first-paint`, `t104-tile-failure-count`, `o6-image-drawing-bound`, `streamed-page-checks`, `db-stall-diagnostics`, `o4-csp-risk-record`, `records-1120`)

- **Owner's instruction of 2026-11-19** ("Owner decisions O-1/O-3–O-7 and final pre-staging hardening"). Main `b378cc00` (the six lanes to `3b16232f`, then the records review's wording lanes `t104-caveat-once-per-visit` and `t104-comment-once-per-visit`); LANE-LOG has checks, reviews and land commands. No deployment, DNS change or provisioning; nothing of Ella's or PREPTA's touched.
- **Ticket 103 (P0, done):** landscape phones no longer move when the page runs. The panel is drawn from the first paint wherever scripts run, and the map lies under the whole shell with the panel over its left side, so a change of view never moves it (D-080). Every layout shift, 240 cases (ten sizes 568–932 px, the landing, Explore and the near-me view, light and dark, demo and production chrome, with and without a 21px bottom inset): 0 (before 0.28–0.80; the near-me view 0.64–1.09). Lighthouse mobile in landscape, before and after alternating: performance 63–84 → 99–100, CLS → 0.000, Explore's LCP at 667×375 4.06 → 0.92 s. Measured on the lane, then again on the final tree (240 cases 0; Lighthouse 18 runs at 100, CLS 0.000). Left: a session-only List view on a full load 0.30, for the owner's decision (R-103, not accepted on the owner's behalf); recorded: a notice 0.02, a cramped list link 0.057 (`docs/review/evidence/103-landscape-cls/`). Real devices: ticket 67.
- **Ticket 104 (P0, done):** a map's street-tile failure is counted once per visit by its kind (http, network, other; an aborted tile not counted) on the staff activity page, and logged at most once a minute per process; to verify on the hosted Worker: RUNBOOK "Tiles".
- **Owner's rulings:** O-1 ticket 102 closed with the qualification (what was reproduced is confirmed; the original clock event is not); the cache layers checked (CDN, server, previews, the browser's router; Back and Forward in one tab recorded). O-2 settled by D-078. O-3 D-079 approved; ticket 101 closed. O-4 **open**: `docs/review/CSP-RISK-2026-11-20.md` for the owner's explicit decision before public launch (a unit guard keeps the code free of HTML from data). O-5 conditions met, hosted rate rule pending. O-6 images drawn per request bounded per server process (strictly per module instance) (a burst's added memory about 35–40% lower, refusals in tens of milliseconds): `docs/review/SECURITY-O5-O6-2026-11-20.md`. O-7 met: both on main, the final regression passed (run 2 clean; run 1's three failures were the Mac's idle sleep) and ticket 103's measurements hold on the final tree.
- **Section 11:** no e2e test passes on an error page any more (the fixture fails it); the J6 audit checks each route's data; a server with an unreachable database shows the accessible error page on the landing and Explore, and Proxy's outage page (now an accessible page, before a bare line) on profiles, places and capabilities.
- **Section 12:** database timeouts now say which kind (`pool`, `connect`, `statement`) and `db_slow` how full its pool was. A stall this wave came with another project's containers on the shared Docker VM using most of its CPU (not touched); no timeout changed.
- **Other checks (the workspace before landing):** `pnpm check` exit 0 (488 unit); `pnpm test:integration` exit 0 (46 files, 432 tests; our ClamAV container restarted, its clamd hung again); `pnpm test:db` PASS (74).
- **Full E2E on main `3b16232f`:** two full runs in a row, Node 24.14.1, one worker, each from a fresh build, 3121 tests (ten Chrome projects, the WebKit and Firefox journeys, the publishing project). **Run 1** (10:17–11:22 UTC): 1698 passed, **3 failed**, 19 did not run, 1401 skipped. The three failures (`audit.spec.ts` /methodology, `explore.spec.ts` without JavaScript, `landscape.spec.ts` 568×270 loading, all 1440x900-light) are "Test timeout of 30000ms exceeded" after 15.0, 15.0 and 2.8 minutes of wall time: the Mac went to idle sleep three times during the run (power log, UTC: 10:19:10–10:34:11, 10:35:51–10:50:52, 10:52:41–10:55:27), and each failed test spans one of those periods; the 19 not run are the publishing project, which waits for every other project. Recorded, not erased; not a code failure. **Run 2** (11:22–11:55 UTC, sleep prevented with `caffeinate`): **1720 passed, 0 failed**, 1401 skipped. Every skip in both runs states its reason (30 reasons, the layouts and engines a test does not apply to; the largest "server checks run once", 806). No `db_slow` line and no database timeout in either run's server output.
- **The final tree (main `b378cc00`, the regression's `3b16232f` plus two wording lanes):** `pnpm check` exit 0 (56 files, 488 unit tests, after each lane); `admin.spec.ts` and `basemap.spec.ts` on every project from a fresh build: 30 passed, 72 skipped, 0 failed; ticket 103's 240 cases (all 0) and 18 Lighthouse runs (100, CLS 0.000) on the build with the first lane (the second changes a comment only).
- **Staging:** corrected pack `docs/review/STAGING-DECISIONS-2026-11-20.md`: proposed, for the owner: a `staging` branch in the existing Neon project `print-maps` (its roles' passwords to be reset on it), Vercel Pro in `fra1` with a `staging` environment behind Vercel Authentication (Hobby's terms exclude commercial use), Cron Jobs not on staging (the job routes by hand), mail needing an owner-held domain for more than one tester; about $25–47 a month before VAT. Nothing provisioned.
- **P0:** 79 of 90 done.
- **Technically ready for an explicitly authorised protected staging deployment?** **Yes, technically**, for a protected staging the owner explicitly authorises: the code blockers 103 and 104 are on main, and the final regression passed (run 2: 1720 passed, 0 failed). Not possible yet: the authorisation itself and the accounts (`STAGING-DECISIONS-2026-11-20.md` "The owner's actions"). Not needed for a protected staging, needed before public launch: O-4, R-103, the legal gates, the hosted checks (LAUNCH-CHECKLIST section 2) and ticket 67 on real devices.
- **Next steps:** the owner's O-4 decision, R-103 (ticket 103's session-kept List view), and the staging authorisation and accounts (`STAGING-DECISIONS-2026-11-20.md` "The owner's actions"); then LAUNCH-CHECKLIST section 2 on staging; ticket 67 on real devices.
- **Unknown files:** `yline-mockup.png`, `yline-mockup_1.png` still untouched and uncommitted.


### 2026-11-22: R-103 resolved, protected staging prepared (lanes `r103-view-per-visit`, `staging-prep`, `records-1122`)

- **Owner's instruction of 2026-11-22** ("Final staging preparation"). Main `9c934bd8` (480) → `60e52437` (482) →
  `17103e82` (484), then the records lane. The two unapplied lanes keep theirs (`d068-safeguards` 3,
  `t53-claim-evidence` 1).
- **R-103 (D-081):** a List view chosen earlier no longer switches a fresh Explore link after its first paint. The
  view is kept for the visit in the page's memory (`lib/map/shell.ts`), not `sessionStorage`; the search carries
  `view=list` in its link; a link naming its view wins. `r103.mjs`, 12 sizes, light and dark: before (main
  `9c934bd8`) 0.27–0.43 on split landscape sizes and 0.17–0.21 in portrait; after 0 everywhere. Lighthouse (30 runs):
  fresh landing and Explore links CLS 0.000 in all 21, performance 100 in 20 (a cold first run 78 from blocking
  time); list links CLS 0.000, 0.057 at 667×325. Left: a list link on a cramped screen, 0.012–0.057. PRODUCT-SPEC
  FR-005 "Switching" and COMPONENT-STATES §3a amended with the ruling.
- **Tests:** red first (`landscape.spec.ts`, `phone-shell.spec.ts`). Focused e2e (ten specs: the shell, landscape,
  Explore, search, results, map, filters, landing, locate) on five Chrome projects, WebKit and Firefox: 324 passed and
  1 failed (unified-search's suggestion test, desktop Chrome, at two workers: not reproduced in 5 repeats alone or a
  second parallel run of the four suggestion-heavy specs, 156 passed; the change does not touch it); the local
  WebKit and Firefox browsers had to be reinstalled first (`playwright install`, the cache was gone). `pnpm check`
  exit 0 (488 unit). `pnpm test:db` 74 PASS.
- **Staging (STAGING-CONFIG, the owner's checklist):** Neon branch `staging` (`br-young-forest-b9vl2c7g`) in
  `print-maps` (Free plan, $0): 47 migrations, new passwords for the four login roles, `data:guard` passes, policy
  plan no changes, TLS 1.3 verified, pgTAP: every test that runs without fixtures passes (staging has none by
  design). `content:sync` refuses: five active definitions await the owner (D-035, D-074). `neondb_owner` still has
  `main`'s password (operator-only; the owner resets it). The operator's settings: `.env.staging.local` (gitignored,
  600). `vercel.json` functions in `fra1`; `pnpm auth:verify` passes Vercel's protection with the bypass header (13
  of 13 locally, header on every request). The pgTAP run found a test defect: the catalogue checks depended on the
  collation (now bags). Nothing deployed, bought or pointed at DNS.
- **Security:** O-4 stays a documented residual risk; the owner allowed the policy for protected staging only
  (D-077, CSP-RISK). Hosted rate rules, storage, staff MFA and sign-in stay open until verified.
- **Can protected staging be deployed once the inputs come?** Yes: after the authorisation, the Vercel team and
  token, the Cloudflare account and tokens, and the mail credentials, Claude can configure, deploy and run the checks
  (STAGING-CONFIG §6). Without approved definitions staging has no capabilities; without a mail domain, one tester.
- **Unknown files:** `yline-mockup.png`, `yline-mockup_1.png` still untouched and uncommitted.

### 2026-11-22 (later): Final verification, Neon isolation, staging blocked on accounts (lanes `guard-operator-pin`, `records-1122b`)

- **Owner's instruction of 2026-11-22** ("Final staging preparation and controlled deployment"): protected staging
  authorised once account access and paid-plan approvals are explicitly in place; no purchase, public deployment or
  production. Main `c2808589` (485) at the start; the working tree equal to it (only the two `yline-mockup` images).
- **Final verification of the current tree** (`docs/review/evidence/staging-2026-11-22/verification.txt`):
  - Full e2e, Node 24.14.1, one worker, fresh build, 13 projects: **1724 passed, 0 failed, 0 flaky**, 1411 skipped
    (3135 tests, 35.4 min, no `db_slow`). This replaces the 2026-11-20 runs as the verification of the current tree.
  - The desktop suggestion test that failed once: 10 of 10 on two workers, and passed in the full run.
  - `pnpm test:integration`: 432 of 432, after restarting our ClamAV container (its precheck said "unexpected
    version": the environment fault seen before, not the code). `pnpm test:db` 74 PASS. `pnpm check` exit 0.
  - `pnpm secrets:scan` no leaks (496 commits). `pnpm audit:deps` exit 0; one moderate (`minimatch` via the shadcn
    CLI's tooling, no runtime use).
  - A deployment-mode build of a clean export of main against staging's database, with placeholders for the missing
    providers: the guard accepts the staging configuration, exit 0, and no secret or database host reaches the client
    files.
- **Neon isolation (STAGING-CONFIG §1):** organisation, project and branch confirmed; 47 migrations with main's
  checksums; Neon's operation log shows nothing on `dev` since 2026-11-20 and only a storage unarchive on `main`
  (no compute, no SQL); `.env.staging.local` ignored, mode 600, staging endpoint only; the operator URL refused in an
  app environment (now pinned by a test). **Restore drill:** `staging` restored to 21:20 UTC from its own history in
  seconds, then checked (47 migrations, logins, pgTAP); the preserved state stays as `staging`'s parent
  (`staging-pre-drill`), 4 of 10 branches.
- **Accounts (read-only checks):** the Vercel account's only team is Hobby and holds PREPTA's and an Ella project,
  so staging needs a new Pro team: a new $20 a month charge awaiting approval. No Cloudflare account for the atlas
  exists (Ella's is never used); no Resend account; no `CONTACT_EMAIL`. **Nothing was provisioned or deployed.**
- **Staging data:** no places and no taxonomy, so no shop can exist on staging (a shop needs a place). The
  architecture cannot isolate a staging-only taxonomy fixture today, so the taxonomy stays empty; a bounded
  staging-only test seed is proposed for the owner (STAGING-CONFIG §7). The five definitions:
  `docs/review/TAXONOMY-FIVE-APPROVAL-2026-11-22.md`.
- **Hosted integration tests:** none run; they need the deployment. Not claimed.
- **Unknown files:** `yline-mockup.png`, `yline-mockup_1.png` still untouched and uncommitted.

### 2026-11-28: Hosting cost review (lane `hosting-cost-review`)

- The owner asked for $0 a month at first. Review: `docs/review/HOSTING-COST-REVIEW-2026-11-28.md`, from official
  provider pages of 2026-11-28. Nothing provisioned, deployed, bought or migrated; no code changed.
- Proposal, awaiting the owner:
  - Cloudflare Workers Free + R2 free for tiles and media ($0, was $5). The tile Worker's CPU is to be measured at
    MAP-TILES step 6.
  - A Vercel Pro trial (14 days, a new atlas-only team) for the hosted staging checks.
  - Vercel Pro ($20 a month) only when the pilot goes public.
- Rejected:
  - Vercel Hobby: its terms allow personal or non-commercial use only; an hourly cron fails there; it would share
    pause risk with PREPTA's and Ella's projects.
  - Netlify Free: functions in Ohio, no protected staging, `proxy.ts` on Deno edge functions with `pg` unproven, and a
    300-credit hard stop.
- The owner pushed the repository to GitHub (`origin`) and imported it as Vercel project `printmaps` (Hobby team). It
  has no deployment; a build there fails at the deployment guard and the hourly cron.

### 2026-11-28 (later): The owner's $0 set-up: Hobby, Cloudflare free, Porkbun, Resend (D-082)

- **Landed on GitHub `origin/main`:** `b8544392` (`hobby-vercel-config`: Git pushes never deploy; the retention job
  becomes a Vercel Schedule every 30 minutes, which Hobby allows), `d71b084a` (`hosting-cost-review`), then
  `staging-test-seed` and `records-1128`. The Vercel project `printmaps` has no deployment.
- **Not deployed:** the owner first clarifies Vercel's Hobby terms for this project (STAGING-OWNER-CHECKLIST step 1).
- **Built:** the staging test data (`pnpm db:seed --staging-test-on <host>`; STAGING-CONFIG §7). Unit 493, integration
  438, pgTAP 74: all pass. An independent review found no critical or high issue; its five findings are fixed.
- **Documented:** STAGING-CONFIG §2–6 for Hobby Preview deployments, Cloudflare free plans on `workers.dev`, Resend on
  `mail.printshopmap.com` with the Porkbun records; MAP-TILES with Workers Free and the CPU gate; the owner's
  checklist ($0); `docs/review/BRAND-RENAME-INVENTORY-2026-11-28.md`.
- **To check at the first deployment:** Shareable Links on Hobby, a Schedule's runs through the protection, the alias
  name, the proxy's region, the tile Worker's CPU against 10 ms.
- GitButler now works in single-branch mode after `but land`; new lanes still start with `but commit -b`.

### 2026-11-29: Vercel configured, Node 26, CI on GitHub (lanes `node-26`, `e2e-timing-races`, `ci-check-local-site`, `records-1129`)

- **Vercel `printmaps` (Hobby), configured by Claude with the owner's go-ahead:** Node.js 26.x; ten Preview variables
  (the seven secrets as Sensitive, from `.env.staging.local` through the CLI's stdin, never printed; production has
  none); Protection Bypass for Automation. Still no deployment: Vercel's answer on Hobby's terms comes first.
- **Node 26** (the owner's request; ADR-0006 amendment): `.nvmrc` 26, `engines` `^24 || ^26`. On 26.13.1:
  `pnpm check` exit 0 (unit 493), integration 438, pgTAP PASS, e2e in parallel: 1704 passed, 1 failed (claims, intermittent on 24 too), 19 not run, the same figures as Node 24 (1704, 1 failed: the suggestion test, 19).
  - The Node 26 runs exposed three timing races in the tests, each passing alone: the attribution test's `goto`, the
    prefetch test's start page, the map Back test's click. Fixed; the two latter 90 of 90 on repeat.
  - Intermittent under parallel workers on Node 24 and 26 alike (shared database, map timing): claims "nothing
    public changes", explore "Show all 17 shops" twice, and the suggestion test of 2026-11-22. The 19 tests "did not
    run" are the same on both versions. Not fixed yet.
  - A one-worker run on 26 was stopped: it was disturbed (`.env.local` moved aside for a few seconds by mistake, a
    13.8-minute stall).
- **CI on GitHub:** the first run failed at `pnpm check` (no `.env.local` before the bootstrap, so the deployment
  guard applied). The check step now names the local site. The later steps had never run on GitHub; the next push
  shows them.

### 2026-11-29: Commit identity rewritten (lane `history-shas`)

- **The owner's request:** every commit on `main` now has author and committer `Leander Hoedt
  <leander.hoedt@gmail.com>` (487 of 495 had the Ella address). The owner ran `git filter-repo --mailmap` in a fresh
  clone and force-pushed it (`--force-with-lease` on the old head `7b4d5352`). Claude checked the clone first: every
  commit's tree, dates, names and message are unchanged, except the hashes that messages quote, which filter-repo
  rewrote. Every commit hash changed; `main` is now `225fb187`.
- **Lane `history-shas`:** the 841 old hashes quoted in 55 tracked files (STATUS, LANE-LOG, DECISIONS, tickets,
  evidence, `.gitleaksignore`'s fingerprints) are mapped through filter-repo's commit-map. Gitleaks on `main`, as CI
  scans it: 494 commits, no leaks.
- **Still holding the old history, local only:** the self-remote `gb-local` (the old push-remote), the branches
  `d068-safeguards` and `t53-claim-evidence`, and four `refs/t3` checkpoints. Until they are removed, a local `pnpm
  secrets:scan` (all refs) finds the five test fixtures in those commits under their old fingerprints. GitHub can
  serve the old commits by hash until its garbage collection; GitHub Support can purge them.

### 2026-11-29: The owner's answers; SeaweedFS for the local S3 store (lanes `seaweedfs-storage`, `owner-answers-1129`)

- **CI on GitHub** got past the secret scan, then failed at the bootstrap: MinIO's images are gone from Docker Hub and
  quay.io (`pull access denied for minio/minio`). The owner: no MinIO; SeaweedFS instead. `compose.yaml`'s `storage`
  is now SeaweedFS 4.53 (Apache-2.0, `mini` mode; same port and credentials, telemetry off). Probed first: unsigned
  and wrongly signed requests 403, `If-None-Match: *` 412, copy, paginated list, a missing key's delete 204.
  `r2-store` and `privacy-export`: 13 passed. Production stays Cloudflare R2 (the same S3 API): Cloudflare's local
  emulator serves R2 only to Workers, not over S3, and real R2 stays the hosted gate (R2-STORAGE.md), not every push.
- **The owner's answers:** Vercel Hobby is allowed for this project (checklist step 1: the first deployment no longer
  waits for it); the owner's own Cloudflare account exists (not Ella's); Resend and the Porkbun records are done;
  `CONTACT_EMAIL` is given, the owner's address for now, set as a Preview variable by Claude.
- **The domain is `printshopmap.com`**, not `printshopsmap.com` (the .com registry has no such name; `printshopmap.com`
  was registered at Porkbun on 2026-11-28 and carries the Resend records). Corrected in the documents. Resend's records
  as found in DNS: a CNAME `send.mail` → `send.forge.rmta.net`, the DKIM TXT, DMARC `p=none` (STAGING-CONFIG §4).
- **CI's offline build** then failed on GitHub (its first run there): `unshare --net` gives the build its own
  loopback, so the prerender could not reach the database on the runner's `127.0.0.1:55432` (the macOS sandbox,
  `scripts/no-network.sb`, allows loopback). `scripts/ci-build-offline.sh` now carries that one port into the
  namespace over a Unix socket (`scripts/loopback-bridge.ts`). Proved in a Linux container: direct connection refused,
  bridged connection answered, the internet still unreachable. Lane `ci-offline-build-db`.
- **Brand: Print Shop Map** (owner 2026-11-29, matching the domain; D-082 had Print Shops Map). Still inventory only,
  no rename in the app. The Cloudflare resources are named from the domain: `printshopmap-tiles`, `-media`,
  `-evidence`, the widget `printshopmap`.
- **Cloudflare (2026-11-29):** the plugin signed in to the owner's prepta.app account (empty: no PREPTA resources; the
  older connector showed the owner's personal account, left untouched). One production set, no staging copies (the
  owner): R2 enabled by the owner; buckets `printshopmap-tiles` (Western Europe), `printshopmap-media` and
  `printshopmap-evidence` (EU jurisdiction, the owner's choice), no public access; Turnstile `printshopmap` (hostnames
  `printshopmap.com`, `printmaps-staging.vercel.app`), its site key and secret in Vercel Preview (the secret Sensitive,
  piped from `.env.staging.local`). Three `-staging` buckets made first were empty and deleted.
- **CI on GitHub, first complete run:** everything passes up to and including the build and the budget; e2e 1690
  passed, 15 failed, all Linux-only: Firefox's map has no WebGL (8), the touch-scroll test (4 sizes), one
  layout-shift sum, one tile-request count, and the intermittent claims test. Open.
- **Mail variables set (Preview):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `MAIL_FROM` (`hello@mail.printshopmap.com`,
  the owner's choice) and `SMTP_PASSWORD`, the Resend key, Sensitive, piped from `.env.staging.local` (never printed).
- **Still needed for the first deployment:** the Cloudflare
  sign-in or tokens (R2 buckets, Turnstile, the tile Worker), the testers' addresses.

### 2026-11-29: Production (D-083): Neon `main`, the first deployment, tiles on GitHub

- **The owner (D-083):** one production environment, private until launch; Europe and the whole Americas first; their
  street basemap at about $1.20 a month accepted; no large transfers through the owner's mobile connection.
- **Vercel:** every variable moved from Preview to Production (site URL `https://printmaps.vercel.app`), the R2 and
  Turnstile values added. First production deployment `dpl_tVxPWAXPYdDNgqBcFYNTtS9eYMfh` (commit `3000a459`), READY:
  install with Node 26 and pnpm 11.21 through Corepack works on Vercel; 56 pages prerendered from `main`.
  - **Exposure, about two minutes:** Hobby's Standard Protection does not cover the production `vercel.app` address;
    `printmaps.vercel.app` answered 200 without a login (an empty database, the about page and the explore shell).
    Vercel Authentication is now on **all** deployments (`deploymentType: all`, accepted on Hobby): every path
    checked redirects to Vercel's login (pages, API, images, robots.txt, the sitemap).
- **Neon `main`:** was empty; all 47 migrations applied, the four app roles' passwords set, each login checked through
  the pooler, `data:guard` clean. Vercel's three database URLs and `.env.staging.local` point at it. `staging` is
  unused (its passwords rotated too); delete it in the console when convenient.
  - **A leaked password, rotated:** a script of Claude's printed `DATABASE_URL_PUBLIC` (with `atlas_public`'s
    password) into the session while parsing the env file's quoted values. Rotated at once on `main` and `staging`
    with a new random value, Vercel updated; the role can only read published data, and none exists. The seven
    Vercel secrets from the file were re-set without quotes in case the 2026-11-28 upload had kept them.
- **Cloudflare:** the tile Worker `printshopmap-tiles` deployed through the plugin's API (a rolldown bundle of
  `workers/tiles/index.ts`, SHA-256 checked after its round trip through R2), R2 binding `TILES`, origins
  `printmaps.vercel.app` and `printshopmap.com`, observability off; the account's workers.dev subdomain `printshopmap`.
  An allowed origin gets 404 for a missing archive, another origin 403. The `cf` CLI would need the Vite plugin and a
  separate package; not added.
- **Tiles:** `.github/workflows/tiles.yml` (lanes `tiles-workflow`, `tiles-make-room`): the dry run found 85 GB free
  and 90 GB for Europe and the Americas at zoom 15; the real run (46288365246) frees about 30 GB first. The owner set
  the repository secrets. `NEXT_PUBLIC_MAP_TILES_URL` points at `europe-americas-20261129.json` (format checked at build;
  the map shows tiles once the upload is done, no rebuild).
- **Open:** the tile run's result and the map in the browser; the retention Schedule's runs through the protection;
  `pnpm auth:verify` and LAUNCH-CHECKLIST A–J with the bypass header; the geographic-scope ADR; Cloudflare budget alert
  (about $3) and two-factor sign-in (owner).

### 2026-11-29: Europe and the Americas: ADR-0012 proposed (lane `geo-scope-adr`)

- `docs/adr/0012-geographic-scope-europe-americas.md` (**Proposed**): the scope by ISO code in four waves (Benelux;
  EU/EEA, UK, CH; US and CA; Latin America and the Caribbean), what "covered" means (places, a coverage polygon,
  postal and phone rules, reviewed copy and legal text; no published listing elsewhere), GeoNames (CC BY 4.0) and
  Natural Earth as sources, additive schema changes, and the drafted spec change for PRODUCT-SPEC §0.3. Tickets
  `.scratch/geo-expansion/issues/01–14` (needs-triage), including the owner's globe view (09, printed-atlas style)
  and Explore panel (10, no paid placement). It lists every Belgium-only assumption with file and line.
- **Retention fix** (lane `retention-cold-start`): the Schedule's first production runs failed on a cold Neon compute;
  scheduled jobs now wait up to 10 s to connect. Deployed (`dpl_Ftyx8Ju5F2pUGc8grqB14XhP1nP1`); a manual run answered
  200. `pnpm auth:verify` against production: 13 checks, 0 failed.
- **Owner:** approve or amend ADR-0012 and its 12 open questions; the five taxonomy terms.

### 2026-11-29: Tiles live; retention verified

- **Street tiles, Europe and the Americas:** run 46288365246 (GitHub) extracted Protomaps build 20261129 at zoom 11–15
  and uploaded `europe-americas-20261129.pmtiles` to `printshopmap-tiles`: 90,695,752,631 bytes in 1,352 parts, size
  checked after upload. About 2 h 45 min, nothing through the owner's connection. R2 storage above the free 10 GB: about
  $1.21 a month (D-083). Through the Worker from the site's origin: TileJSON (zoom 11–15, bounds −170,−56 to 45,72),
  `/health` 200, street tiles 200 in Ghent, Lisbon, New York, São Paulo and Anchorage; Tokyo 204 (outside); another
  origin 403. 0.8–1.8 s a tile from Belgium on workers.dev (no edge cache, as MAP-TILES says). The map shows them
  without a rebuild. Open: the CPU gate (MAP-TILES step 6) after a day of use.
- **Retention:** the Schedule's runs at 19:20 and 19:50 on `dpl_Ftyx8Ju5F2pUGc8grqB14XhP1nP1` completed
  (`retention_purge`, all counts 0); the two before the fix had failed on a cold database.

### 2026-11-30: The owner's ADR-0012 ruling at work (D-084)

- **Recorded:** the owner's ruling verbatim (`docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md`); ADR-0012 accepted with
  amendments, PRODUCT-SPEC v1.4, D-084, tickets regrouped by wave (US opens on its own), ticket 77 superseded; the five
  taxonomy definitions approved (die cutting with the kiss-cutting clarification), synced locally in non-demo mode,
  not to production.
- **Landed:** ticket 62 "Serves the trade (as reported)" (a client-type audience attribute, never a capability; shown
  only while a published listing reports it, checked live); geo ticket 01 country rules (migration 0049: `countries`,
  publication `closed`/`public` on production and `test` only off it, a publish gate, durable border and postal
  warnings, an audited operator command); the starter-listings plan (`docs/review/STARTER-LISTINGS-PLAN-2026-11-29.md`);
  the globe and Explore validation designs (`docs/brand/validation/globe/`, `docs/brand/validation/explore-panel/`,
  54 screenshots) for the owner's visual approval.
- **Production is behind `main`:** migrations 0048 and 0049 are not applied to Neon `main`; the next deployment migrates
  first. Hosted, `pnpm data:guard` fails for any shop on the staging-test places (none exist on `main`).
- **Security:** a helper agent's script printed the `neondb_owner` URL of Neon `main` that `.env.local` held (two hosted
  owner URLs no code reads). Owner: reset that password, remove the two lines, make the file mode 600 (Claude's
  permissions refused the edit). The helper scripts now never echo a URL.
- **Running:** geo ticket 02 (indexed place lookup and the 250,000-place benchmark).

### 2026-11-30 — Geo ticket 02 landed: places resolve in PostgreSQL

- Migration 0050: `place_names` (one row per folded name, kept by a security-definer trigger owned by NOLOGIN
  `place_indexer`, so writers of `places` need no rights on it), `lookup_places` (security invoker; exact and prefix
  inputs; at most 20 per kind; ambiguous names never resolve), a GIN index on postal codes. No server keeps the gazetteer
  in memory any more; Explore makes 2 lookups per request (one per Next render), `/api/shops` 1.
- **Benchmark, 250,000 synthetic places (local):** name 0.47 ms p50 / 0.61 p95, alias 0.55/0.64, prefix 2 letters
  1.76/3.88, postal 0.53/0.63, place page 0.45/0.88, a 12-word query 0.78/0.91, CSV 5,000 rows dry run 213/221, 50
  concurrent clients 2.27/9.87 (11,744 parses/s). No sequential reads. Sizes: `places` 94.7 MB, `place_names` 83.8 MB,
  postal index 5.7 MB; about 380 bytes per place for this ticket. Neon estimate: full scope 180–290 MB of the free
  plan's 1 GB per project. The region filter's full scan (10.3 ms at 250k, cached an hour) goes to ticket 03.
- Production is behind `main`: migrations 0048–0050 wait for the next deliberate deployment (migrate Neon `main` first).
- Running: geo ticket 03 (same-named places).

### 2026-11-30 — Geo ticket 03 landed: same-named places

- Migration 0051: `places.official_names`, `population`, `source_ref` (unique per source), `region_code`; per-country
  postal rules on every place write (`postal_fits`, fails closed); `lookup_places` with labels (region, country),
  population order inside the cap of 20 (search country first for postal codes), qualified names ("Paris, Texas",
  "Portland, OR") found beyond the top 20; `place_regions()` (indexed, replaces the full scan); `country_at` owned by a
  new NOLOGIN `geo_reader` (coverage_areas only; ADR-0007 exception note, security-review addendum: owner's sign-off
  asked). Same-named place pages carry their label in the title; Ghent's is unchanged.
- Reviewed correction: "9000AB" no longer finds Ghent (it now matches the write path); pinned by a test.
- Benchmark (250k, local): name 0.89 ms p50, code beside a place 2.11 ms (two rounds), qualified name beyond the top 20
  1.63 ms, `place_regions()` 6.1 ms vs 9.4 for the old scan; database 238.9 MB.
- Running: geo ticket 04 (the gazetteer loader; dry run on GitHub's network; production loads only with the owner's
  approval).

### 2026-11-30 — Geo ticket 04 landed: the gazetteer loader (Wave 0 complete)

- `pnpm gazetteer` (files, dry-run, apply, rollback) and `.github/workflows/gazetteer.yml` (manual; a disposable
  Postgres in the runner; downloads on GitHub's network; dry run only; uploads only the report, after a credential
  check). Migration 0052: login role `gazetteer_loader` (no password until an operator sets it for an approved load;
  writes only its own sources' places and polygons; nothing on `place_names` or shops; the loader mark reserved).
- Rules: places match by (source, source_ref) and never change slug; an existing place with the same label needs an
  explicit `use`/`distinct`; places 2–25 km outside their country are loaded and listed, beyond 25 km they need an
  acknowledgement; dropped postal codes are kept and listed; a place whose name is a taxonomy term is left out and
  listed (**owner to approve this policy**); the methodology page must carry each source's attribution (data guard),
  **wording awaits the owner**.
- Production apply: designed in GAZETTEER ("Production load": a protected GitHub environment with the owner as required
  reviewer), not built; needs the owner's approval and Neon free-tier check first.
- Wave 0 is complete (tickets 01–04). First GitHub dry run for BE NL LU started (run 46433231788).

### 2026-11-30 — First real gazetteer dry runs (GitHub, nothing written)

- Statbel's land-area file answers GitHub's runners with a bot-protection page, so Belgium cannot run there.
  Proposal in `docs/gazetteer/be.md`: the owner downloads it once on wifi and municipal totals (about 565 rows,
  CC BY 4.0) are committed, pinned. **Awaits the owner.**
- NL LU (run 46442404544): succeeds. 342 municipalities and 100 communes would load, about 0.9 MB, all within the
  border tolerance. Fixed on the way: the CBS query (`WijkenEnBuurten`), ACT's columns (pinned), the NL map unit
  (`NLX`), the naming rules (affixes, historic and colloquial names, misleading aliases, Latin-script English names).
- Still wrong in that run, being fixed on `gazetteer-official-names`: official names (Steenwijkerland, Gulpen-Wittem,
  Son en Breugel came out as their towns), English names of a different place (Ouderkerk aan de Amstel, Borssele,
  Almere Stad), descriptive and affixed aliases from GeoNames, and 124 postal rows with pre-merger codes.
- No production load: it needs the owner's separate approval, the methodology credit wording and the taxonomy-name
  policy decision.

### 2026-11-30 — NL and LU ready for a load decision (dry run clean)

- GitHub run 46451028236 (report: `docs/review/evidence/geo-04-gazetteer-loader/dry-run-nl-lu-2026-11-30.md`):
  342 NL municipalities and 100 LU communes, official names from CBS and ACT (D-085), other official languages
  (fy, de, lb) from GeoNames, 0 English names awaiting a decision, every postal row joined (NL 20 by place name, LU 104
  through the manifest's merger map), about 0.9 MB.
- The 16 English-name decisions (`nameEn`, docs/gazetteer/nl.md and lu.md) are Claude's proposals for the owner's
  review with the load approval (e.g. Vlissingen not Flushing, The Hague, Luxembourg City, Bergen (Limburg)).
- A production load still needs: the owner's approval, Neon `main` migrated (0048–0052), the methodology credit
  wording (data guard), the taxonomy-name policy, and the loader role's password set by the operator.
- Belgium waits for the owner's choice of land-area source (Statbel blocks GitHub's runners).

### 2026-11-30 — Geo ticket 06 landed: international phone numbers

- Full (`max`) libphonenumber-js, server-only; unallocated numbers refused; international format shown; migrations
  0053 and 0054 (not yet on Neon `main`). Fixes an earlier bug: an erased Luxembourg number could return in
  international format.
- **For the owner (D-086, privacy):** erasing a Luxembourg-style short number (`+352 20 00 00`) leaves the bare
  "20 00 00" in free text, so it can be re-added there (exact fields are still refused). The alternative scrubs more
  text, such as "200 000". Owner's call.
- D-087 (owner): review depth proportionate to risk, cheaper subagent models. Next: ticket 08 (moderation by country).

### 2026-11-30 — Geo ticket 08 landed: moderation by country

- Country filter on every admin queue and the report, `country` import column, nomination country choice, in-country
  place lookup, "today" at UTC+3, claim-evidence guidance for BE/NL/LU, review-capacity record (empty = not ready).
  Migrations 0055 and 0056 (not yet on Neon `main`).
- **For the owner:** name the reviewers and their languages per country; approve the new copy (nomination country
  field, import messages, filter labels, evidence guidance).
- CI on `main` is red only on 16 browser tests already known to fail on Linux (Firefox map, touch scroll); same set
  before and after today's lanes.

### 2026-11-30 — Geo ticket 12 landed: miles and regional addresses

- Miles (10/20/40 mi) for US, GB, PR, VI; km elsewhere; ranking, storage and the `radiusKm` API stay in km; region in
  address lines where the country needs it; BE/NL/LU output unchanged. No migration.
- **For the owner:** (1) mile steps query whole km (16/32/64), so shops up to about 100–400 m inside the shown radius can
  fall in the next step; exact steps need a migration; (2) 40 mi (64 km) exceeds the API's 60 km, so the phone filter
  button shows no count for it; raising the API maximum to 64 is your call; (3) methodology needs approved mile copy
  before a miles country publishes.
- Benelux code prerequisites (01–04, 06, 08, 12) are all on `main`. Ticket 05 (validation) now waits on owner
  approvals: production migrations 0048–0056, the NL/LU load, the credit wording, the taxonomy-name policy, Belgium's
  land-area source, reviewers.

### 2026-12-01 — Geo ticket 18 landed: the map reaches every country in scope; CI fixes

- World sheet at 1:50m (800 kB, 248 kB gzipped), wide views refused with a note, Belgium's framing unchanged.
- CI: the job limit is 60 min; the publishing flows now run even when another browser test fails (they had been skipped
  behind the known Linux-only failures: 15 on run 46536648601, none from today's work).
- **For the owner:** the map's new note and ocean names; the methodology page needs a "borders are not authoritative"
  statement (ADR-0012 §4) before world borders count as launch copy.

### 2026-12-01 — Geo ticket 07 landed: names in every European script

- Greek and Cyrillic names are found with or without accents, order as letters and get transliterated slugs; Latin
  names, cursors and existing slugs unchanged. Migrations 0057, 0058 (not yet on Neon `main`).
- **For the owner:** choose the Greek/Cyrillic fallback typeface (`docs/review/evidence/geo-07-typeface/README.md`;
  IBM Plex Sans proposed). Its code is on lane `geo-07-greek-cyrillic-fallback`, unapplied, until then. Today link
  previews already draw Greek/Cyrillic headings in Plex Sans through the image renderer's fallback.
- Follow-ups before those countries open: Ukrainian/Serbian letters sort after я; the duplicate check ignores
  Greek/Cyrillic legal forms (e.g. ООД).

### 2026-12-01 — Dependency advisory (cross-spawn)

- CI's audit failed on a new critical advisory (Windows only, reached through the shadcn CLI); cross-spawn pinned to
  7.1.2 in `pnpm-workspace.yaml` `overrides`. Remove the override once the parents require a fixed version.

### 2026-12-01 — CI state (run 46621394424, commit e8b68c16)

- Pass: dependency audit, integration, pgTAP, offline build, budget, publishing flows.
- Fail: 16 browser tests, all Linux-only and seen before: Firefox map and locate (8), WebKit filters (2), phone touch
  scroll (4), claims (1), street-tile failure counting (1, intermittent). Not yet fixed.
