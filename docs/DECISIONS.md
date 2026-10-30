# Decisions Register

The initial baseline is a proposal. Record actual human approval and nontrivial divergences as dated ADRs. Do **not** mark a proposed decision approved without confirmation.

| ID | Decision | Baseline | Status | Owner/next action |
|---|---|---|---|---|
| D-001 | Public name | Print Shop Atlas (working name) | Pending | Check domain/trademark and approve |
| D-002 | Brand concept | A: Printed Atlas vs B: Workshop Index | **Approved 2026-10-29: Direction A, with conditions** (ADR-0003) | Validation set approved 2026-10-30 (D-025) |
| D-003 | PREPTA disclosure | Explicit, subordinate maker credit; neutral search | **Approved 2026-10-29: "A project by PREPTA"** (ADR-0003) | Strings in `docs/brand/COPY.md` §2/§9; never claim independence |
| D-004 | Launch region | Belgium pilot, extensible to Benelux | Proposed | Approve sourced starting region |
| D-005 | UI language | English first, NL/FR ready | Proposed | Confirm; DP-24 adds NL/FR search aliases |
| D-006 | DB/auth/storage | Supabase PostgreSQL/PostGIS/Auth/Storage | Proposed | DP-26 recommends keeping it; data-access ADR (DP-18) at implementation start |
| D-007 | Map tech | MapLibre + compliant hosted tiles | Proposed | Choose tile provider and legal terms (DP-16, before Gate C) |
| D-008 | PREPTA URL/assets | Supplied by owner, never guessed | Blocked | Provide verified URL and approved logo/assets |
| D-009 | Initial real dataset | Licensed, manually moderated | Blocked | Provenance/license and source approval; DP-25 recommends no OSM import in pilot |
| D-010 | Data controller and legal | Identify and review before public launch | Blocked | Controller + privacy counsel (incl. GDPR Art. 14 approach, SPEC-AUDIT G-11) |
| D-011 | Issue tracking | Matt Pocock local Markdown tracker | **Done 2026-10-29** | Configured by `/setup-matt-pocock-skills`: `.scratch/<feature>/`, default triage labels, single-context domain docs (`docs/agents/*`) |
| D-012 | Shop profile claims | Manual editor approval | Proposed policy | Confirm support workload |
| D-013 | Version control workflow | GitButler, one new lane per change, no worktrees, `/implement` per ticket | **Accepted 2026-10-29** (owner instruction) | ADR-0002; landing per D-021 |
| D-014 | Spec amendment batch (AM-01…AM-15) + new FR-051…FR-054 | `docs/review/SPEC-AUDIT.md` §4, §8 | **Approved 2026-10-29 and applied** (spec v1.1) | Consistency pass: `docs/review/CONSISTENCY-AUDIT.md` |
| D-015 | Brand mark/wordmark | 3 explorations in `docs/brand/marks/` | **Approved 2026-10-29: Mark 1 "Sheet Point", subject to final visual validation** (ADR-0003) | Validated and approved with D-025 (2026-10-30); small sizes per D-029 |
| D-016 | Evidence/claim label vocabulary | Editor checked / Owner reported / Imported from [source] / Owner claimed / Capabilities reviewed n of m | **Approved via DP-AM** (AM-07, AM-13) | Field renamed `evidence_level` (CONSISTENCY-AUDIT K-05) |
| D-017 | Search, ranking, in-house semantics | SPEC-AUDIT A-01…A-03 | **Approved:** in-house + ranking via DP-AM (AM-01, AM-02); parser via AM-16 (D-023, 2026-10-30) | — |
| D-018 | Taxonomy + editorial copy source of truth | Repo `content/` files synced to DB | **Approved via DP-AM** (AM-10) | ADR-0004; FR-037 conflict resolved |
| D-019 | Analytics | No client analytics, zero anonymous cookies, server aggregates | FR-033 scope **approved via DP-AM** (AM-09); "no client analytics in MVP" is still a proposed default | Counsel to confirm no consent banner needed |
| D-020 | Accessible vermilion token | Add `--vermillion-ink #C2381F`; `#EC5037` graphics/≥24px only | **Approved 2026-10-29** (owner approved `#C2381F`; AM-14) | `docs/brand/DESIGN-TOKENS.md` |
| D-021 | Lane landing policy | Land after green checks + `/code-review`, no unresolved critical/high | **Approved 2026-10-29** | ADR-0002 amendment; log in `docs/review/LANE-LOG.md`; brand/architecture/irreversible/production still need the owner |
| D-022 | Consistency-pass doc fixes | K-05…K-14 applied (terminology/doc sync); K-01…K-04 interpretations | Applied 2026-10-29; **owner may veto** | `docs/review/CONSISTENCY-AUDIT.md` |
| D-023 | Unified search (AM-16) | processes, finishing, names, places; EN/NL/FR + synonyms; chips; never implies verification | **Approved 2026-10-30 with refinements** | Spec FR-006 v1.2 |
| D-024 | Nomination website optional (AM-17) | URL **or** identifying details; dedupe, rate limits, spam protection; unpublished until moderated; no public submitter data | **Approved 2026-10-30 with refinements** | Spec FR-020 v1.2 |
| D-025 | Brand validation designs | Landing (desktop/mobile, interactive map), shop page, IG 4:5 + 9:16, OG, claim flow, logo validation incl. Mark 1 refinements | **Approved 2026-10-30** after the P1 round and re-review: the Printed Atlas identity, portrait map-first interaction, responsive logo variants (D-029) and the Ghent basemap prototype (D-030) are implementation baselines. The brand is final; creative exploration reopens only for a demonstrable problem. | Follow-ups become tickets: landscape (D-031), the selected-shop journey (release-critical), map quality, real-device validation. Then `/to-tickets` (ADR-0003). |
| D-026 | Phone default on `/explore` + landing | Map-first with half-height results sheet | **Approved 2026-10-30 with UX requirements** | Spec FR-005 v1.2; COMPONENT-STATES §3a; TEST-SEAMS J10 |
| D-027 | Landing H1 + long attribution sentence | "Find the right print shop, not just the nearest one." + COPY §2 long form | **Approved 2026-10-30** | The neutrality statement must be backed by ranking tests (FR-032 v1.2) |
| D-028 | Distance ranking for city-precision shops | Public reference point; expected (mean) distance R·f(d/R); "≈ … · approximate" labels | **Approved 2026-10-30**: the mean-distance formula and the 25% viewport rule, with six owner clarifications | ADR-0005 (owner text quoted); spec FR-011 v1.3; TEST-SEAMS S1 |
| D-029 | Logo at small sizes | Tickless small-size variant at 16–24px; full Sheet Point with crop marks ≥ 32px; consistent favicon/Apple touch/avatar; tested at 1×/1.25×/1.5×/2×, light/dark | **Approved 2026-10-30** (Option 2, tickless at ≤ 24px; the drawn variants were approved with D-025) | DESIGN-TOKENS §6; LOGO-SPEC |
| D-030 | Prototype basemap | OpenStreetMap-derived extract of Ghent (ODbL), styled with the map tokens; no tiles from public OSM servers | **Approved 2026-10-30 for the Ghent prototype only**, with 10 requirements | `docs/brand/validation/landing/data/osm-ghent/README.md`. The production tile provider stays DP-16 (D-007) |
| D-031 | Landscape phones and short viewports | Side panel: compact scrollable results panel on the left, interactive map on the right | **Approved 2026-10-30** with 10 refinements | COMPONENT-STATES §3a; spec FR-005 v1.3; TEST-SEAMS J10 |
| D-032 | Frontend stack locked | Next.js App Router, React + strict TypeScript, Tailwind v4, shadcn/ui (official CLI, Radix), Lucide, MapLibre, Supabase PostgreSQL/PostGIS + Auth/Storage, pnpm, Vitest + Playwright. Brand tokens override shadcn defaults. Dark mode follows the system; the approved header has no theme switch | **Accepted 2026-10-30** (owner clarification, not a redesign) | ADR-0006; docs/03 "Locked frontend stack"; docs/02 "Tailwind and shadcn/ui integration"; evidence `docs/review/stack-validation/` |

All proposals and defaults with alternatives: `docs/review/DECISION-PACK.md`.

ADR template for decisions: `docs/adr/NNNN-short-name.md` with Context, Decision, Alternatives, Consequences, Requirements affected, Approval/date, Revisit trigger.
