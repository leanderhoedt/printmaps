# Project Status — Print Shop Atlas

**Updated:** 2026-10-30
**Current phase:** **D-025 approved (2026-10-30).** The brand and validation set are implementation baselines. D-028 is confirmed with clarifications and the landscape side panel decided (D-031); both are recorded in spec v1.3. Next: review and land the D-025 lanes, record the frontend stack clarification (owner, in progress), then `/to-tickets`. No implementation tickets yet.
**Branch:** GitButler workspace (`gitbutler/workspace`), target `gb-local/main` (local only, no forge remote). Landed: `383949f`, `e673a41`, `d14c4b9`, `5aa69fb`, `f55b9c3`, `58966ae`, `ce1ecd7`, `7fa481d`, `c22973a`. Unlanded, stacked: `visual-review-d025` → `d025-p1-revision` → `d025-approval-records` → `d031-landscape-validation`. They land after `/code-review` under D-021. The stack-clarification lane is in progress.
**Issue tracker:** local Markdown, `.scratch/<feature>/` (`docs/agents/issue-tracker.md`). No tickets yet.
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
| `but land starter-pack-import --yes`, `but land gate-a-review --yes` | landed `383949f`, then `e673a41` + `d14c4b9` |
| Application tests | **None. No application code exists yet.** |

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
- [ ] Claude: two-axis `/code-review` on the D-025 lanes, fix findings, land them (D-021).
- [ ] Claude: record the frontend stack clarification (Next.js App Router, strict TypeScript, Tailwind v4, shadcn/ui, MapLibre, Supabase, pnpm, Vitest + Playwright): ADR-0006, architecture and brand docs, CLAUDE.md, and a rendered branded validation screen.
- [ ] **You (optional):** open `docs/brand/logo/favicon-test.html` in your browsers for the real-tab favicon check.
- [ ] **You (after the lanes land):** run `/to-tickets` on `docs/01-PRODUCT-SPEC.md` v1.3 + `docs/review/IMPLEMENTATION-PATH.md` (owner's ticket instructions, slices, release classification, remaining weaknesses) + `CONSISTENCY-AUDIT.md` §4 (FR-001–054) + `docs/brand/VISUAL-REVIEW.md` round 2 + `docs/brand/BRAND-VALIDATION.md` §9 + the stack ADR (Next.js/shadcn).
- [ ] **You:** paste `prompts/02-IMPLEMENT.md`, then run `/implement <ticket>` per ticket (lanes land per D-021).

## Human input required before public deployment
Approved name/domain (D-001), PREPTA URL and brand assets (D-008), licensed starter dataset and gazetteer source licence (D-009), data controller + contact email + privacy/terms review incl. GDPR Art. 14 approach (D-010), tile provider (DP-16), SMTP provider (DP-29), EU hosting region (DP-28), trademark clearance of name and mark (Gate C).

## Visual QA artifacts
- Gate A concepts: `docs/brand/screenshots/concept-a/`, `docs/brand/screenshots/concept-b/` (each with `REVIEW.md`), `docs/brand/screenshots/marks-board-1440.png`.
- Validation set (lane `brand-system-validation`): `docs/brand/screenshots/{system,logo,social,landing,profile,claim}/`, each with `REVIEW.md`. Evaluation: `docs/brand/BRAND-VALIDATION.md`.
- D-025 review board: `docs/brand/review/index.html` (renders in `review/shots/`, round-1 renders in `review/before/`). Critique: `docs/brand/VISUAL-REVIEW.md`. `screenshots/landing/` is superseded by the board.

## Handoff log (append after each development session)

### 2026-10-29 — Starter docs created
- Repository implementation: not started.
- Tests executed: none; no app code exists yet.
- Ticket graph: to be generated by installed Matt Pocock skill.
- Risks: brand and data licensing remain deliberately provisional.

### 2026-10-29 — Setup + Gate A review
- Setup: GitButler repo, Matt Pocock skills (local Markdown, `.scratch/`), lane rule (ADR-0002).
- Gate A outputs produced (see Completed). Lane `gate-a-review` holds the starter-pack import commit, then the Gate A commit.
- Tests executed: contrast script (exit 0), screenshot dimension checks, overflow checks, axe parity audit. No application tests (no app code).
- Migration state: none (no DB yet).
- Blockers: brand approval (Gate A), amendment approval, and every production item listed above.

### 2026-10-29 — Gate A decisions
- Owner approved Direction A + Mark 1 (conditions), DP-AM and the landing policy. Spec v1.1 applied, consistency audit done, design-system docs written (lane `gate-a-decisions`).
- Two-axis review of `gate-a-decisions`: all high findings fixed (see `docs/review/LANE-LOG.md`).
- Commands: `python3 docs/review/tools/check-fr-coverage.py` exit 0 (54/54). `node docs/brand/tools/contrast.mjs` exit 0. Stale-term scan: `grep -rn "claim_source\|Sponsor link\|Owner confirmed\|Editorially checked\|Business claimed" docs/0*.md GLOSSARY.md` hits only intentional history notes.
- Migration state: none (no DB yet). Blockers: D-023…D-027 owner decisions, plus the production items above.

### 2026-10-30 — Brand validation set
- Built the shared design system, logo validation, social/story/OG, landing with the live MapLibre map (Natural Earth, public domain), phone `/explore` options board, profile pages and claim flow.
- Checks run by Claude: `landing-interaction-check.mjs` exit 0 (17/17); `axe-check.mjs` profile + claim 192/192 exit 0; `contrast.mjs` exit 0. Builder-run: landing axe 48/48, components light/dark, logo PNG export.
- Fixes: demo claim dates no longer in the future (13 re-shots); page-local notice patches replaced by `atlas.css` fixes (35 re-shots).
- Review: two-axis `/code-review` found 13 issue groups (6 high), all fixed. Final checks by Claude: interaction 24/24; axe 126/126 + 6/6; contrast, coverage and PNG checks exit 0.
- Blockers: owner decisions D-023…D-028 (in BRAND-VALIDATION §8), then `/to-tickets`.

### 2026-10-30 — Owner decisions recorded (lane `spec-v1-2-decisions`)
- Approved: D-026 map-first (UX requirements quoted in COMPONENT-STATES §3a), AM-16, AM-17, D-027, and the D-028 principle. Claude's D-028 formula (expected distance R·f(d/R), ADR-0005, revised after review from an RMS draft) awaits owner confirmation.
- Two-axis review of this lane: all findings fixed (LANE-LOG). Checks: `check-fr-coverage.py` exit 0; `expected-distance.py` self-check ok; `contrast.mjs` exit 0.

### 2026-10-30 — D-025 P1 round (lane `d025-p1-revision`)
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

### 2026-10-30 — D-025 approved; decisions recorded (lane `d025-approval-records`)
- **Owner decisions:**
  - D-025: the validation set is approved as implementation baselines.
  - D-028: formula and 25% viewport rule confirmed, with six clarifications.
  - D-031: landscape side panel, with ten refinements.
- **Recorded in:** DECISIONS, ADR-0003, ADR-0005, spec v1.3 (FR-005 landscape and real devices, FR-009 selected-shop journey and map quality, FR-011 viewport inclusion), TEST-SEAMS S1 and J10, COMPONENT-STATES §3a, IMPLEMENTATION-PATH (follow-ups, release classification), BRAND-VALIDATION §9 (baselines, validated vs prototype-only).
- **Next:** the owner also asked to lock the frontend stack (Next.js/shadcn) before tickets; that work runs in its own lane.
- **Commands:** `python3 docs/review/tools/check-fr-coverage.py` exit 0 (54/54) after the spec v1.3 edits.

