# Project Status — Print Shop Atlas

**Updated:** 2026-10-29
**Current phase:** Gate A decisions recorded. Brand **validation designs** in progress. No implementation tickets yet.
**Branch:** GitButler workspace (`gitbutler/workspace`), target `gb-local/main` (local only, no forge remote). Landed: `383949f`, `e673a41`, `d14c4b9`. In-flight lanes: `gate-a-decisions` (this update), then `brand-system-validation`.
**Issue tracker:** local Markdown, `.scratch/<feature>/` (`docs/agents/issue-tracker.md`). No tickets yet.
**Brand gate:** Direction A + Mark 1 **approved with conditions** (ADR-0003). Validation designs **pending owner approval** (D-025).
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
| FR coverage script (spec MUST FRs vs traceability rows) | 54/54, exit 0 |
| `but land starter-pack-import --yes`, `but land gate-a-review --yes` | landed `383949f`, then `e673a41` + `d14c4b9` |
| Application tests | **None. No application code exists yet.** |

## In progress
- Brand validation set (ADR-0003 §6):
  - desktop landing with an interactive map, and mobile landing;
  - shop detail page;
  - Instagram 4:5 feature and 9:16 story/Reel cover;
  - Open Graph card plus a Reddit preview check;
  - claim-your-shop flow;
  - logo validation (16/32/64, colourways, misread check, nav/social tests);
  - shared design system (`docs/brand/system/`).

## Next actions
- [ ] Claude: finish the validation set, run checks and `/code-review`, land `brand-system-validation`, and write `docs/brand/BRAND-VALIDATION.md` (evaluation: originality, consistency, readability, accessibility, memorability, print-industry relevance).
- [ ] **You:** approve the validation designs (D-025), and decide AM-16 (search parser) and AM-17 (nomination URL optional).
- [ ] **You:** run `/to-tickets` on `docs/01-PRODUCT-SPEC.md` v1.1 + `docs/review/IMPLEMENTATION-PATH.md` + `CONSISTENCY-AUDIT.md` §4 (FR-001–054).
- [ ] **You:** paste `prompts/02-IMPLEMENT.md`, then run `/implement <ticket>` per ticket (lanes land per D-021).

## Human input required before public deployment
Approved name/domain (D-001), PREPTA URL and brand assets (D-008), licensed starter dataset and gazetteer source licence (D-009), data controller + contact email + privacy/terms review incl. GDPR Art. 14 approach (D-010), tile provider (DP-16), SMTP provider (DP-29), EU hosting region (DP-28), trademark clearance of name and mark (Gate C).

## Handoff log

### 2026-10-29 — Starter docs created
- Repository implementation: not started. Tests executed: none. Ticket graph: to be generated.

### 2026-10-29 — Setup + Gate A review
- GitButler repo, Matt Pocock skills, lane rule. Gate A outputs, code review, fixes, landed (see LANE-LOG).

### 2026-10-29 — Gate A decisions
- Owner approved A + Mark 1 (conditions), DP-AM and the landing policy.
- Spec v1.1 applied; consistency audit done; design-system docs written.
- Migration state: none (no DB yet).
- Blockers: validation-design approval (D-025), AM-16/AM-17, plus the production items above.
