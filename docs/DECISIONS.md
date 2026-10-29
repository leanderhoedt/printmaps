# Decisions Register

The initial baseline is a proposal. Record actual human approval and nontrivial divergences as dated ADRs. Do **not** mark a proposed decision approved without confirmation.

| ID | Decision | Baseline | Status | Owner/next action |
|---|---|---|---|---|
| D-001 | Public name | Print Shop Atlas (working name) | Pending | Check domain/trademark and approve |
| D-002 | Brand concept | A: Printed Atlas vs B: Workshop Index | Pending: comps ready 2026-10-29 | Human chooses after reviewing `docs/brand/BRAND-DECISION.md` (DP-01) |
| D-003 | PREPTA disclosure | Explicit, subordinate maker credit; neutral search | Proposed policy | Confirm the canonical strings in DECISION-PACK DP-03 |
| D-004 | Launch region | Belgium pilot, extensible to Benelux | Proposed | Approve sourced starting region |
| D-005 | UI language | English first, NL/FR ready | Proposed | Confirm; DP-24 adds NL/FR search aliases |
| D-006 | DB/auth/storage | Supabase PostgreSQL/PostGIS/Auth/Storage | Proposed | DP-26 recommends keeping it; ADR-0004 (data access, DP-18) at implementation start |
| D-007 | Map tech | MapLibre + compliant hosted tiles | Proposed | Choose tile provider and legal terms (DP-16, before Gate C) |
| D-008 | PREPTA URL/assets | Supplied by owner, never guessed | Blocked | Provide verified URL and approved logo/assets |
| D-009 | Initial real dataset | Licensed, manually moderated | Blocked | Provenance/license and source approval; DP-25 recommends no OSM import in pilot |
| D-010 | Data controller and legal | Identify and review before public launch | Blocked | Controller + privacy counsel (incl. GDPR Art. 14 approach, SPEC-AUDIT G-11) |
| D-011 | Issue tracking | Matt Pocock local Markdown tracker | **Done 2026-10-29** | Configured by `/setup-matt-pocock-skills`: `.scratch/<feature>/`, default triage labels, single-context domain docs (`docs/agents/*`) |
| D-012 | Shop profile claims | Manual editor approval | Proposed policy | Confirm support workload |
| D-013 | Version control workflow | GitButler, one new lane per change, no worktrees, `/implement` per ticket | **Accepted 2026-10-29** (owner instruction) | ADR-0002; `but land` only with human approval |
| D-014 | Spec amendment batch (AM-01…AM-15) + new FR-051…FR-054 | `docs/review/SPEC-AUDIT.md` §4, §8 | Proposed | Human approves/rejects (DP-AM) before `/to-tickets` |
| D-015 | Brand mark/wordmark | 3 explorations in `docs/brand/marks/` | Pending | Human picks (DP-02); logo ADR after choice |
| D-016 | Evidence/claim label vocabulary | Editor checked / Owner reported / Imported from [source] / Owner claimed / Capabilities reviewed n of m | Proposed | Part of DP-AM (AM-07, AM-13) |
| D-017 | Search, ranking, in-house semantics | SPEC-AUDIT A-01…A-03 | Proposed | Part of DP-AM (AM-01, AM-02) |
| D-018 | Taxonomy + editorial copy source of truth | Repo `content/` files synced to DB | Proposed | Part of DP-AM (AM-10); resolves FR-037 conflict |
| D-019 | Analytics | No client analytics, zero anonymous cookies, server aggregates | Proposed | DP-13; counsel to confirm no consent banner needed |
| D-020 | Accessible vermilion token | Add `--vermillion-ink #C2381F`; `#EC5037` graphics/≥24px only | Proposed | Part of DP-AM (AM-14) if Concept A is chosen |

All proposals and defaults with alternatives: `docs/review/DECISION-PACK.md`.

ADR template for decisions: `docs/adr/NNNN-short-name.md` with Context, Decision, Alternatives, Consequences, Requirements affected, Approval/date, Revisit trigger.
