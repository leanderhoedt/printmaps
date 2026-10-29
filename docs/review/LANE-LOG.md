# Lane Log — landed GitButler lanes

One entry per lane: what it contains, how it was verified and reviewed, which findings were fixed, and its commit references. Landing policy: owner authorisation of 2026-10-29 (land after green checks + `/code-review`, no unresolved critical/high findings; branding/architecture/irreversible/production changes still need the owner).

## starter-pack-import

| Field | Value |
|---|---|
| Content | Owner-provided starter pack, verbatim (spec, brand, architecture, growth, trust, quality docs, prompts, glossary, ADR-0001), plus owner-approved setup output (`docs/agents/*`, CLAUDE.md § Agent skills, § Version control as first written) |
| Commit | `383949f` "Import starter spec pack and agent workflow setup" |
| Tickets | none (pre-ticket phase) |
| Checks | No code. Nothing to lint, typecheck or build. |
| Review basis | Owner approvals in session ("write as-is"; GitButler setup; lane rule). Both Gate A reviewers read these files as their standards and spec sources. The issues they found in them (CLAUDE.md skill-flow contradiction) are fixed in `gate-a-review`. |
| Landed | `383949f` on `gb-local/main`, 2026-10-29 (`but land starter-pack-import --yes`, after `but pull --check` was ok) |
| History note | It first shared a lane with the Gate A commit. The standards reviewer flagged that as a breach of "one change per lane", so it was split into its own stacked branch (`but branch new starter-pack-import --below nvw`) and lands first. |

## gate-a-review

| Field | Value |
|---|---|
| Content | Prompt 01 outputs: `docs/review/*`, `docs/brand/*` (concepts, prototypes, screenshots, marks, decision, screen review, tools), ADR-0002, DECISIONS/STATUS/GLOSSARY updates |
| Commits | `e673a41` "Gate A: spec audit, …" + the review-fix commit (this log is part of it) |
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-29) | `node docs/brand/tools/contrast.mjs` exit 0 · `node docs/brand/tools/axe-check.mjs` (both prototypes, 32 views) exit 0 · same harness on `docs/brand/marks/index.html` exit 0 · PNG signature/dimension script: all screenshots valid, IG covers 1080×1350 |
| Review | Matt Pocock `/code-review`, two axes in parallel sub-agents, fixed point `383949f` |
| Landed | `e673a41` + `d14c4b9` on `gb-local/main`, 2026-10-29 (`but land gate-a-review --yes`) |

### Findings and resolutions

| # | Axis | Finding | Severity | Resolution |
|---|---|---|---|---|
| 1 | Std | Lane held two changes (starter import + Gate A) | High | Split into `starter-pack-import` + `gate-a-review`; land in order |
| 2 | Std | CLAUDE.md skill flow still prescribed `/implement-spec` | High | Step 4 now says `/implement` per ticket (ADR-0002) |
| 3 | Std + Spec | "Defaults I will apply unless you object" overlapped DP-AM (approval by silence) | High | DECISION-PACK §C: "no approval assumed". Spec-text items only via DP-AM. AM-16 (parser) and AM-17 (nomination URL) are listed as needing approval. FR-020 applies as written meanwhile. |
| 4 | Std | Dark-theme danger hover failed contrast: 2.03:1 (A), 2.29:1 (B) | High | Label uses `var(--panel)`: 7.10:1 / 7.56:1. Pairs added to `contrast.mjs`. Dark state sheets added to the axe harness. |
| 5 | Std | ADR-0003 booked twice (brand vs data access) | Medium | Data access → ADR-0004, renderer → ADR-0005 (DECISION-PACK, DECISIONS) |
| 6 | Std + Spec | Accessibility evidence not reproducible (scratch harness); REVIEW logs stale or contradictory | High | `docs/brand/tools/axe-check.mjs` committed (axe + overflow, exit codes). REVIEW notes corrected. STATUS records exit codes. |
| 7 | Std + Spec | TEST-SEAMS cited D01–D24, but D21–D23 were undefined and D01–D10 untabled | Medium | Full D01–D10 table. D21 (proximity), D22 (country), D23 (media rights) defined. |
| 8 | Std | Seam IDs S1–S11 collided with slice IDs S0–S14 | Medium | Slices renamed SL0–SL14 everywhere |
| 9 | Std | DP-02 cited the wrong BRAND-DECISION section; DP-03 "one string" vs prototype variance | Low | Fixed references and wording |
| 10 | Std | DECISION-PACK claimed DECISIONS.md tracks every DP | Low | Gate-level status in DECISIONS.md; per-item status in DECISION-PACK |
| 11 | Std | SCREEN-REVIEW overstated width coverage | Low | Wording now matches the evidence |
| 12 | Std | B prototype passed `?comp` unvalidated into `querySelector` | Low | Allowlisted |
| 13 | Std | Smells: `note.includes('expected FAIL')`; accent ternary in the mark board | Low | Explicit `expect` field; `accent` in `marks[]` |
| 14 | Std | Smells: tokens and mark paths duplicated across files | Low | Deferred with reason. A single tokens source arrives with `docs/brand/DESIGN-TOKENS.md` + `system/atlas.css` (next lanes); final logo assets in `docs/brand/logo/`. The Gate A prototypes stay as a frozen record. |
| 15 | Std | Concept B text at 8.5–10.5px | Low | Documented, not fixed: B was not selected |
| 16 | Std | GLOSSARY "Editor verified" not aligned with AM-07 | Low | Fixed in the follow-up decisions lane (GLOSSARY evidence vocabulary) |
| 17 | Std | New A tokens used before an ADR | Low | ADR-0003 (follow-up decisions lane) |
| 18 | Spec | Reddit disclosure / anti-spam not reflected | Medium | SPEC-AUDIT R-21 + TEST-SEAMS S8 template check |
| 19 | Spec | 02 deliverables deferred without saying why; modal/pagination/upload states missing | Low | BRAND-DECISION §7 explains the direction-specific deferral. COMPONENT-STATES (next lane) covers those states. |
| 20 | Spec | Maker credit placements omitted the privacy page (spec §0.2) | Medium | Added to BRAND-DECISION §6 and TEST-SEAMS J8 |
| 21 | Spec | TEST-SEAMS lacked media-rights failure cases and proximity/country dedupe; audit row dropped proximity | Medium | S5 rights cases (D23), S2 proximity (D21) and country (D22) cases; SPEC-AUDIT FR-022 row restored |
| 22 | Spec | SPEC-AUDIT: A-03 had no amendment; G-items without text; "FR-055" typo | Medium | AM-16/AM-17 added as needing approval. G-items noted for the consistency pass. Typo fixed. |
| 23 | Spec | IMPLEMENTATION-PATH: FR-013/014 only partial; no owner for journey J1 | Medium | Per-slice parts listed. FR-014 done only with SL9. J1 owned by SL1. |
| 24 | Spec | CLAUDE.md VC wording loosened ("follow-up commits") | Low | Kept: review fixes for the same change belong on its lane, as the owner's landing conditions require ("fix and rerun before landing") |

Unresolved critical/high findings: **none**.

## gate-a-decisions

| Field | Value |
|---|---|
| Content | The owner's Gate A decisions recorded and applied:
- ADR-0003 (Direction A + Mark 1, with conditions) and ADR-0002 amendment (landing policy), plus CLAUDE.md;
- spec v1.1 (DP-AM: AM-01…AM-15 + FR-051…054);
- doc syncs in 02–06 and GLOSSARY, `COPY.md`, and `CONSISTENCY-AUDIT.md` (focus areas, K-01…K-14, FR-051…054 acceptance criteria, FR→slice→seam→scenario matrix);
- DECISIONS / DECISION-PACK / BRAND-DECISION / SPEC-AUDIT / TEST-SEAMS / STATUS updates. |
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-29) | FR coverage script: spec has 54 MUST FRs (001–054), traceability matrix has 54 rows, exit 0. Stale-term scan (`claim_source`, "Sponsor link", "Owner confirmed", …) is clean outside intentional history notes. One unapproved wording drift (FR-021 "optional evidence URL") was caught and reverted. |
| Review | pending: two-axis `/code-review` |
| Landed | recorded by the next lane |
