# Project Status — Print Shop Atlas

**Updated:** 2026-10-29
**Current phase:** Gate A review complete. **AWAITING HUMAN APPROVAL** of the brand direction and spec amendments.
**Branch:** GitButler workspace (`gitbutler/workspace`). The starter import is on **`starter-pack-import`**; the Gate A work is on **`gate-a-review`**. Target `gb-local/main`, local only (no forge remote). `lh-branch-1` is an empty placeholder lane created by setup.
**Issue tracker:** configured. Local Markdown under `.scratch/<feature>/` (`docs/agents/issue-tracker.md`). No tickets yet.
**Brand gate:** two concepts rendered and reviewed, recommendation made, **no approval recorded** (`docs/brand/BRAND-DECISION.md`).
**Production launch:** Not authorized.

## Completed
- [x] Core requirements file (`docs/01-PRODUCT-SPEC.md`, FR-001–FR-050).
- [x] Baseline brand system (`docs/02-BRAND-SYSTEM.md`).
- [x] Architecture, growth, trust/privacy and release process documentation.
- [x] Claude Code contract, glossary and two implementation prompts.
- [x] Git initialised via GitButler (`but setup --init`). Matt Pocock skills configured via `/setup-matt-pocock-skills`:
  - local Markdown tracker in `.scratch/`;
  - default triage labels;
  - single-context domain docs (`docs/agents/*`, CLAUDE.md § Agent skills).
- [x] Version-control rule recorded: one new GitButler lane per change, never worktrees, `/implement` per ticket (`docs/adr/0002-gitbutler-lanes-no-worktrees.md`, D-013).
- [x] Gate A planning outputs (prompt 01):
  - `docs/review/SPEC-AUDIT.md`. All 50 FRs audited: 16 clear, 33 need a rule, 1 conflict (FR-037). Also 7 contradictions, 19 ambiguities, 16 gaps (proposed FR-051–054) and 20 legal/privacy risks with acceptance measures.
  - `docs/review/DECISION-PACK.md`. 3 choices needed now, 7 pre-launch decisions, 24 defaults (with alternatives) that apply unless you object.
  - `docs/review/TEST-SEAMS.md`. Seams S1–S11, fixture set D01–D24, deterministic success/failure assertions, and the local vs staging-only split.
  - `docs/review/IMPLEMENTATION-PATH.md`. Slices SL0–SL14 as a DAG, the first demo, provider blockers, and the lane workflow.
  - `docs/brand/CONCEPT-A-PRINTED-ATLAS.md`, `docs/brand/CONCEPT-B-WORKSHOP-INDEX.md`. Tokens, type, rights review, motifs, map language, component states, mobile strategy.
  - Prototypes `docs/brand/prototypes/concept-{a,b}-*.html`. Each shows home hero, explore map/list (desktop + phone list/map), shop profile, a state sheet and an Instagram 4:5 cover, all labelled ILLUSTRATIVE CONCEPT · DEMO DATA.
  - Marks: `docs/brand/marks/` (3 original SVG explorations + favicon variant + board).
  - `docs/brand/BRAND-DECISION.md` (recommendation: **Concept A + Mark 1**; AWAITING HUMAN APPROVAL) and `docs/brand/SCREEN-REVIEW.md`.
  - `docs/DECISIONS.md` (D-011 done, D-013 accepted, D-014–D-020 proposed) and `GLOSSARY.md` (Lane, Integration branch).

## Commands run this session (real results)
| Command | Result |
|---|---|
| `but setup --init` | ok: repo initialised, `gitbutler/workspace`, `gb-local` remote |
| `but commit -b gate-a-review …` (starter pack import) | commit `mul` on new lane `gate-a-review` |
| `node docs/brand/tools/contrast.mjs` | exit 0: all required pairs pass. Found: spec `--vermillion #EC5037` fails AA text (3.31:1), so `--vermillion-ink #C2381F` is proposed. |
| Playwright CLI 1.56.1 + Chrome screenshots | 15 per concept + mark board. PNG signatures and dimensions verified; both IG covers exactly 1080×1350. |
| Overflow checks at 360/390/768/1280/1440 | no page-level horizontal overflow (both concepts) |
| `node docs/brand/tools/axe-check.mjs` (both prototypes, 16 views each incl. dark state sheets; axe-core 4.10.2 + overflow) | **exit 0**: 32/32 ok (B needed a markup fix first; it was 24 violation types) |
| `node docs/brand/tools/axe-check.mjs docs/brand/marks/index.html` | **exit 0** after fixing label contrast and 360px overflow |
| Two-axis `/code-review` (Matt Pocock) of `gate-a-review` | Standards and spec findings fixed in this lane; see `docs/review/LANE-LOG.md` |
| Application tests | **None. No application code exists yet.** |

## Visual QA artifacts
`docs/brand/screenshots/concept-a/` · `docs/brand/screenshots/concept-b/` · `docs/brand/screenshots/marks-board-1440.png` · per-concept `REVIEW.md` (reproduction commands, iterations, limitations).

## Next actions (in order; human-invoked where noted)
- [ ] **You:** pick the brand direction and mark (`docs/brand/BRAND-DECISION.md` §8). Claude then writes ADR-0003 and the DESIGN-TOKENS / COMPONENT-STATES / COPY docs.
- [ ] **You:** approve, reject or edit the spec amendment batch (DECISION-PACK DP-AM). Claude then applies AM-01…AM-15 + FR-051…054 to `docs/01-PRODUCT-SPEC.md` with decision entries.
- [ ] **You:** decide whether to land `gate-a-review` onto `main` (`but land gate-a-review`, needs your approval).
- [ ] **You:** run `/to-tickets` on `docs/01-PRODUCT-SPEC.md` + `docs/review/IMPLEMENTATION-PATH.md`. Verify FR-001–FR-050 (+ adopted FR-051–054) coverage and blocking edges.
- [ ] **You:** paste `prompts/02-IMPLEMENT.md`, then run **`/implement <ticket>` per ticket** (not `/implement-spec`: it uses worktrees, see ADR-0002). Each ticket gets a new lane, landed with your approval before its dependents start.
- [ ] Validate full local implementation and production release gates.

## Human input required before public deployment
Approved name/domain (D-001), PREPTA URL and brand assets (D-008), licensed starter dataset (D-009), data controller + contact email + privacy/terms review (D-010), tile provider (DP-16), SMTP provider (DP-29), EU hosting region (DP-28), admin MFA (FR-053 proposal), GDPR Art. 14 approach (counsel).

## Open questions (non-blocking for local work)
- PREPTA public URL and permission to show the name/logo. Today it is a text credit only.
- The starter city cluster for the Belgium pilot. Ghent is used only in fixtures.
- Whether you want a durable authorisation to land a ticket lane once its tests and code review pass, instead of approving each `but land`.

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
