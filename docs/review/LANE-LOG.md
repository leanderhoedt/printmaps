# Lane Log, landed GitButler lanes

One entry per lane: what it contains, how it was verified and reviewed, which findings were fixed, and its commit references. Landing policy: owner authorisation of 2026-10-29 (land after green checks + `/code-review`, no unresolved critical/high findings; branding/architecture/irreversible/production changes still need the owner).

## starter-pack-import

| Field | Value |
|---|---|
| Content | Owner-provided starter pack, verbatim (spec, brand, architecture, growth, trust, quality docs, prompts, glossary, ADR-0001), plus owner-approved setup output (`docs/agents/*`, CLAUDE.md § Agent skills, § Version control as first written) |
| Commit | `2bb1410` "Import starter spec pack and agent workflow setup" |
| Tickets | none (pre-ticket phase) |
| Checks | No code. Nothing to lint, typecheck or build. |
| Review basis | Owner approvals in session ("write as-is"; GitButler setup; lane rule). Both Gate A reviewers read these files as their standards and spec sources. The issues they found in them (CLAUDE.md skill-flow contradiction) are fixed in `gate-a-review`. |
| Landed | `2bb1410` on `gb-local/main`, 2026-10-29 (`but land starter-pack-import --yes`, after `but pull --check` was ok) |
| History note | It first shared a lane with the Gate A commit. The standards reviewer flagged that as a breach of "one change per lane", so it was split into its own stacked branch (`but branch new starter-pack-import --below nvw`) and lands first. |

## gate-a-review

| Field | Value |
|---|---|
| Content | Prompt 01 outputs: `docs/review/*`, `docs/brand/*` (concepts, prototypes, screenshots, marks, decision, screen review, tools), ADR-0002, DECISIONS/STATUS/GLOSSARY updates |
| Commits | `a1d6950` "Gate A: spec audit, …" + the review-fix commit (this log is part of it) |
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-29) | `node docs/brand/tools/contrast.mjs` exit 0 · `node docs/brand/tools/axe-check.mjs` (both prototypes, 32 views) exit 0 · same harness on `docs/brand/marks/index.html` exit 0 · PNG signature/dimension script: all screenshots valid, IG covers 1080×1350 |
| Review | Matt Pocock `/code-review`, two axes in parallel sub-agents, fixed point `2bb1410` |
| Landed | `a1d6950` + `ba9539e` on `gb-local/main`, 2026-10-29 (`but land gate-a-review --yes`) |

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

Content: the owner's Gate A decisions, recorded and applied.
- ADR-0003 (Direction A + Mark 1, with conditions), ADR-0004 (taxonomy source of truth), ADR-0002 amendment (landing policy), and CLAUDE.md.
- Spec v1.1 (DP-AM: AM-01…AM-15 + FR-051…054, with acceptance criteria in §4.10).
- Doc syncs in 02–06 and GLOSSARY.
- `CONSISTENCY-AUDIT.md`, `DESIGN-TOKENS.md`, `COMPONENT-STATES.md`, `COPY.md`.
- DECISIONS / DECISION-PACK / BRAND-DECISION / SPEC-AUDIT / TEST-SEAMS / STATUS updates, and `docs/review/tools/check-fr-coverage.py`.

| Field | Value |
|---|---|
| Commits | `bda1bd6` + `d6e260f` (review fixes) |
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-30) | `python3 docs/review/tools/check-fr-coverage.py` exit 0 (54/54) · `node docs/brand/tools/contrast.mjs` exit 0 (including the "Approved A" light/dark pairs) · stale-term grep (STATUS handoff log) clean except intentional history notes |
| Review | Two-axis `/code-review` on `ba9539e...gate-a-decisions`; findings below |
| Landed | `bda1bd6` + `d6e260f` on `gb-local/main`, 2026-10-30 (`but land gate-a-decisions --yes`) |

### Findings and resolutions: spec axis

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 | AM-10 promised an ADR; none existed | Medium | ADR-0004 (taxonomy and content source of truth). Future ADRs are no longer pre-numbered. |
| S2 | FR-051–054 criteria lived outside the canonical spec and differed from it | High | Moved verbatim into spec §4.10. CONSISTENCY-AUDIT §3 now points there. |
| S3 | ADR-0003 paraphrased the owner's PREPTA-discovery requirement; the 04 educational sidebar was unreconciled | Medium | Verbatim quote. COPY §9 adds the bounded "From PREPTA" educational sidebar (LATER, approved content only). |
| S4 | AM-16 (parser) assumed in COMPONENT-STATES/COPY while still pending | Medium | Marked as AM-16-dependent, with the fallback behaviour stated |
| S5 | Spec text beyond AM-01/AM-03/AM-02 scope (FR-007 trade/counts, FR-008 URL schema/history/view, FR-011 other sorts, FR-014 split dates, FR-037 admin read-only, §3 enterprise number) | High | Reverted to the approved text. Remaining doc-syncs are listed in K-14/K-15 (owner may veto). |
| S6 | Phone default switched to map-first while the audit claimed 0 behaviour changes | High | K-04 is now a behaviour-affecting item needing the owner (D-026). List-first stays in force; map-first is shown in the validation designs for a decision. |
| S7 | Landing H1 and long attribution recorded as approved | High | Marked as proposals (D-027) in spec §7, FR-030, ADR-0003 and COPY |
| S8 | Validation gate before `/to-tickets` said to be "moved" | Not a defect | Matches the owner's words ("Once … the remaining brand/landing approvals are completed, use … to generate … tickets"), now quoted in ADR-0003 and the audit |
| S9 | FR-054 "Belgium bbox" wrong (includes Lille, Maastricht, Aachen, Luxembourg) and blocks NL/LU; FR-051 notice trigger undefined; FR-053 universal negative | High | Coverage-country polygon check; 23-month notice + 30-day deletion; DB-privilege test on role grants |
| S10 | FR-019 slug-history 308 could reveal suppressed listings | High | Redirects resolve only to published listings; historical slugs of suppressed/archived listings return that listing's own status |
| S11 | Dark-mode labels white on `#FF7A60` (2.56:1) and `#89A2FF` (2.42:1); new tokens missing from `contrast.mjs` | High | `--on-accent` token (dark `#151A1D`: 6.85 / 7.25:1). The "Approved A" light+dark sections cover every semantic and social pair: exit 0. The design-system builder was told before it finished `atlas.css`. |
| S12 | COPY banned "independent" in §9 but only about ownership in §12 | Low | §12 now bans any use in UI copy |

### Findings and resolutions: standards axis (new items only; overlaps with the spec axis are resolved above)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| T1 | AM-16 leaks: spec §3 `offset` search alias; FR-037 and FR-054 alias-collision rule | High | §3 now uses filter-UI grouping (K-02 needs no parser). Collision checks are conditional on AM-16. |
| T2 | AM-14 map tokens not added to 02 | Medium | 02 adds `--panel-2`, `--on-accent` and the map tokens by reference to DESIGN-TOKENS §1 (authoritative, checked by `contrast.mjs`) |
| T3 | False refs: K-06 (S1 view columns), K-12 (S9 href), K-05 (AM-07 rename), seam pointers for FR-051–054 | High | Assertions added to TEST-SEAMS S1, S9, S6, S8, S10; SPEC-AUDIT AM-07 renamed to `evidence_level` |
| T4 | STATUS lost "Visual QA artifacts" and the handoff "append" rule | Medium | Restored verbatim. New entry appended. |
| T5 | Stale text: CLAUDE.md "50" FRs; IMPLEMENTATION-PATH "proposed"; DECISION-PACK header; "built by PREPTA" in DP-03, D-008, BRAND-DECISION | Medium | Updated |
| T6 | String drift ("Capabilities reviewed · date", tooltip wording, "Made by the PREPTA team", missing methodology/privacy placements) | Medium | One string everywhere. COPY §6 mirrors spec §6. COPY §9 adds methodology and privacy rows and drops the variant. |
| T7 | GLOSSARY "Attribution" collided with map/source attribution; Freshness wording | Low | Merged into "Maker disclosure"; Freshness aligned with COPY |
| T8 | Dangling paths to `system/`, `logo/`, `validation/` | Low | Marked as arriving in the `brand-system-validation` lane |
| T9 | LANE-LOG table broken by a multi-line cell | Low | Content moved above the table |
| T10 | OG safe area 1080×566 vs 60px margins; 12px floor vs 11px grid refs | Low | 1080×510; floor applies to readable text, decorative `aria-hidden` refs may be 11px |
| T11 | "Final" labels before the mark validation | Low | DESIGN-TOKENS: logo tokens provisional until D-025 |
| T12 | `starter-pack-import` landed without its own `/code-review` | Judgement | Kept as documented: owner-provided verbatim content plus owner-approved setup. Reported to the owner, who can request a retro review. |
| T13 | One lane mixes several decision records (06 "atomic") | Judgement | Kept: one change, "record the owner's Gate A decisions". Splitting would leave the spec and ADRs inconsistent between lanes. |
| T14 | Duplicated rules across docs (decisions, labels, attribution, FR maps) | Judgement | Canonical homes named: spec §6 (labels), COPY §2 (strings), CONSISTENCY-AUDIT §4 (FR matrix), DECISIONS.md (decisions). The others point to them. |

Unresolved critical/high findings: **none**.

## brand-system-validation

Content: the Direction A validation set the owner requested (ADR-0003 §6).
- Shared design system: `docs/brand/system/` (atlas.css, 57-symbol icon sprite, signatures generator, component gallery).
- Logo validation: `docs/brand/logo/` (hinted 16/32/64, colourways, PNG exports, LOGO-SPEC).
- Social, story and OG: `docs/brand/validation/social/`.
- Landing with the live MapLibre map, plus phone `/explore` options: `docs/brand/validation/landing/` (Natural Earth public-domain data with build scripts).
- Profile and claim flow: `docs/brand/validation/profile|claim/`.
- Screenshots and REVIEW logs per area, `docs/brand/tools/landing-interaction-check.mjs`, an http-capable `axe-check.mjs`, contrast pairs, and `BRAND-VALIDATION.md` (evaluation + owner decisions).

| Field | Value |
|---|---|
| Commits | `9e2510c` + `9bc1b2c` (review fixes) |
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-30, after review fixes, run by Claude) | `landing-interaction-check.mjs` exit 0 (24/24) · `axe-check.mjs`: 18 product pages × 7 distinct views = 126/126 ok, review boards 6/6 desktop · `contrast.mjs` exit 0 · `check-fr-coverage.py` exit 0 · 115 PNGs valid, social sizes exact · `logo/export-png.mjs` exit 0 (builder) |
| Review | Two-axis `/code-review` on `d6e260f...brand-system-validation`; findings below |
| Landed | `9e2510c` + `9bc1b2c` on `gb-local/main`, 2026-10-30 |

### Findings and resolutions (both axes, condensed)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| B1 | Two marks: navs and favicons used the Gate A geometry and `#EC5037`; validated mark only on boards | High | Sprite marks use the validated `logo/` geometry (16 keeps crop marks), point fixed `#C2381F` in both themes, favicons from `logo/` |
| B2 | City-level labels on shops rendered as exact pins (FR-014) | High | D01–D13 labelled "demo position" (exact, synthetic). D10 is the city-precision example with the system approximate marker + area. Gallery state added. |
| B3 | PREPTA in the results panel and unclaimed profile content; REVIEW/validation claims false | High | Removed. Every remaining mention listed in BRAND-VALIDATION §6 (verified by grep). |
| B4 | Claim callback to a claimant-supplied number (hijack risk) | High | Callback only to the shop's public number on record; the input was removed |
| B5 | Pending decisions shown as defaults (D-023 "specialty" label, D-024 optional website, D-026 map-first default) | High | Label per FR-006; AM-16/AM-17 captions; `explore.html` opens list-first; D-026 covers the landing phone too |
| B6 | Accessibility: text < 12px, phone targets < 44px, focus lost on Enter/Esc, malformed params dead end | High | Fixed in the system and pages. Interaction check covers focus and malformed links. |
| B7 | Unescaped data in HTML templates; no SRI on the CDN script; prototype-key lookup bug | Medium | Escaped/DOM-built; SRI sha384 on MapLibre js + css; `Object.hasOwn` |
| B8 | Copy drift (count, sort note, locate label, empty state, labels, stepper, footers, CTA, OG watermarks/dates, share-kit attribution) | Medium | Aligned to COPY.md / spec §6 everywhere |
| B9 | Evidence overstated ("16 views" were 7 distinct; stale dimensions; misread check presented as a test) | Medium | Harness reports 7 distinct views per page; numbers corrected; misread check labelled design analysis |
| B10 | Missing: FR-019 public 404/410 pages; live filters (in-house, phone sheet) | Medium | `profile/gone.html?type=404|410` added; in-house switch + filter sheet live on explore |
| B11 | Social used non-token colours, reimplemented S6/S7 (different Ghent fingerprint), halftone off-spec | Medium | Shared `signatures.js` for S6/S7 with spec values; token colours only; new pairs in `contrast.mjs` |
| B12 | Smells: duplicated helpers across map/build scripts; speculative CSS; mysterious regex | Low | `atlas-shared.mjs`; unused overrides removed; `COMBINING_MARKS` |
| B13 | New product question surfaced: ranking point for city-precision shops (privacy vs fairness) | Owner | D-028 raised with a recommendation |

Unresolved critical/high findings: **none**.

## spec-v1-2-decisions

Content: the owner's 2026-10-30 approvals recorded.
- D-026 map-first (FR-005, COMPONENT-STATES §3a, TEST-SEAMS J10), AM-16 unified search (FR-006), AM-17 optional nomination URL (FR-020), D-027 headline + attribution (FR-030/032, COPY), D-028 precision-aware distance (FR-011, ADR-0005, FR-054 area).
- DECISIONS, CONSISTENCY-AUDIT, IMPLEMENTATION-PATH, STATUS updates. D-025 is recorded as not approved.

| Field | Value |
|---|---|
| Checks | `check-fr-coverage.py` exit 0 · `expected-distance.py` self-check ok · `contrast.mjs` exit 0 |
| Review | Two-axis `/code-review`; findings below |
| Landed | `75a98f3` + `614dcb7` on `gb-local/main`, 2026-10-30 (recorded by `visual-review-d025`) |

### Findings and resolutions

| # | Finding | Severity | Resolution |
|---|---|---|---|
| V1 | `√(d²+R²/2)` is the RMS, not the expected distance: a systematic penalty of up to ~10%; label wrong | High | True mean distance R·f(d/R), tabulated + self-checked (`expected-distance.py`); ADR-0005 revised |
| V2 | Formula and §3a details recorded as owner-approved; owner text not in repo | High | Owner requirements quoted verbatim (ADR-0005, COMPONENT-STATES §3a); formula flagged as Claude's design awaiting confirmation |
| V3 | Stale "pending" AM-16 text (FR-037, FR-054.4, D-017, TEST-SEAMS S8, CONSISTENCY-AUDIT, DECISION-PACK, BRAND-DECISION, ADR-0003) | High | Updated to approved |
| V4 | TEST-SEAMS contradicted ADR-0005 (D10 "sorts first"); no fixture areas; D10/D14 tie vs "no ties" | High | Fixture areas; pinned order `[D01, D07, D09, D03, D10]`; same-place ties resolve by name |
| V5 | `hidden` precision, bbox/radius inclusion, displayed-vs-ranking distance, reference-point definition, area > 0 undefined | High | Defined in FR-011/FR-054 + ADR-0005; tests added |
| V6 | §3a added a landscape side sheet and short-height peek (not asked); J10 missing 360/safe-area/keyboard/fetch-error | Medium | Removed; bottom sheet at half everywhere; J10 extended |
| V7 | Duplicate hint could probe pending/suppressed records | Medium | Published listings only (FR-020, COPY, TEST-SEAMS) |
| V8 | Methodology (FR-043) not updated for D-028; A-03 precedence dropped; 04 footer ≠ D-027 | Medium | FR-043 + S8 check; precedence in FR-006; 04 updated |
| V9 | STATUS/LANE-LOG carried the visual-review lane's work (one change per lane) | Medium | Moved out; that lane records its own entries |
| V10 | Approximate area circle (2 km) inconsistent with R (≈ 7 km) | Medium | No area circle; dashed marker + "exact location not public" |

Unresolved critical/high findings: **none**.

## visual-review-d025

Content: the consolidated critical visual review the owner asked for before deciding D-025 (2026-10-30).
- Board `docs/brand/review/`: `capture.mjs`, `index.html`, `shots/`, axe and interaction results.
- Critique `docs/brand/VISUAL-REVIEW.md`, from an independent reviewer plus Claude.
- Prototype fixes found during the review:
  - a zero-result deep link no longer shows the stale list;
  - footers no longer call the approved attribution a proposal;
  - attribution is removed from the phone menus;
  - the interaction check expects the D-026 map-first default.

| Field | Value |
|---|---|
| Commit | `ee7a584` |
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-30) | `landing-interaction-check.mjs` exit 0 (24/24) · `axe-check.mjs` over the validation pages, 0 violations (`review/axe-results.txt` in that commit) |
| Review | Two-axis `/code-review` over the whole D-025 stack (`614dcb7...71a2761`, 2026-10-30). Findings C1–C17 are under `d025-approval-records`. |
| Landed | **yes**, 2026-10-30: `but land visual-review-d025 --yes` (fast-forward) → `ee7a584`, `c47667e`. `but pull --check` up to date before the stack landed |

## d025-p1-revision *(stacked on `visual-review-d025`)*

Content: the owner-approved P1 round (D-025 Option 1), the Ghent basemap (D-030) and the small-size mark (D-029), re-reviewed independently and fixed in the same round.
- **Landing and `/explore`:**
  - map-first phone shell;
  - OSM-derived Ghent extract and plate (`validation/landing/data/osm-ghent/`);
  - sheet snaps, gestures and touch containment;
  - padding and the "in this view" count on the unobstructed map; controls placement;
  - D-028 distances, plus the proposed street-zoom rule (ADR-0005 §5);
  - atlas signatures, ink clusters, collision-placed labels.
- **Social:** shop-owned share templates, unnumbered markers, 26px disclosures; plate re-synced (`sync-plate.mjs`).
- **Profile:** OSM plate; D10 without an area circle.
- **Logo:** tickless 16/24 small mark, a consistent favicon set, the tab comparison board.
- **Board:** before/after section; 320, 430, short-height and landscape shots.
- **Docs:** VISUAL-REVIEW round 2, BRAND-VALIDATION, COMPONENT-STATES, DESIGN-TOKENS, COPY, LOGO-SPEC, DECISIONS (D-025 status, D-029, D-030), ADR-0005 §5 proposal, TEST-SEAMS J10, STATUS.

| Field | Value |
|---|---|
| Tickets | none (pre-ticket phase) |
| Checks (2026-10-30, run by Claude) | `landing-interaction-check.mjs` exit 0 (54/54) · `axe-check.mjs` 125/125 views + board 3/3, 0 violations · `contrast.mjs` exit 0 · `check-fr-coverage.py` 54/54 · `expected-distance.py` ok · `logo/export-png.mjs` exit 0 · `logo/favicon-compare.mjs` exit 0 · `review/capture.mjs` exit 0 (123 PNGs) · 392 PNGs valid, social sizes exact |
| Review | Independent design review of the live pages (round 2) with a fix pass, then a targeted re-verification (round 3) with a final small pass (findings R1–R12 below). Two-axis `/code-review` over the stack: findings C1–C17 under `d025-approval-records`, fixed in this lane's commit `ylq` and the top lane. |
| Landed | **yes**, 2026-10-30: `but land d025-p1-revision --yes` → `8e0af01`, `662597b`, `6ab046d` |

### Findings and resolutions (independent design review)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| R1 | A list drag from the bottom ~90px scrolled the page | P1 (reviewer) | Headless-Chrome input artefact: touch input stops about 88px above the emulated viewport bottom. The reviewer reproduced it on a plain page and retracted the finding. The real gap (drags on non-scrollable sheet parts) is fixed with a touchmove guard. Check A runs with a taller window. |
| R2 | Small and short screens: map 18–27% unobstructed | P1 | 42–44% band, 32–34% unobstructed; re-measured by the reviewer |
| R3 | Landscape (844×390) not built | P1 (reviewer) / P2 (approved plan) | Decided 2026-10-30: D-031 side panel. Prototype renders are in lane `d031-landscape-validation`. |
| R4 | Floating controls covered markers | Regression | Framing and count use the unobstructed box, including the marker height. Controls on the right edge, or in the switch row on narrow or short screens. |
| R5 | No labels at the default zoom; collisions; peripheral homonym hamlets | P2 | District names from z10, inner-city names only below z11.5, greedy collision pass |
| R6 | City-level marker at street zoom implied a location and gave downtown visibility | P2 | Rule (ADR-0005 §5) in the prototype, with a note row and one-tap Zoom out. Confirmed by the owner on 2026-10-30. |
| R7 | Short phones opened at z9, below the OSM minzoom, so the blank basemap was back | P1 (round 3) | City framing never goes below z9.5 (the OSM minzoom), so water, parks and major roads always draw. One outlying shop starts outside the view, and the count says so. |
| R8 | Clusters named "Map marker"; Filters 42px; "Show all 13" with the Ghent chip; anchor unnamed; ⓘ note clipped on short screens | P2/P3 | Fixed |
| R9 | Dark favicon.svg lost the ink square; the 32px PNG showed ticks in the 2× tab | P2 | One tickless paper-tile composition for dark tabs and the 16/32 PNGs |
| R10 | "No. 001 · Ghent" read as a rank; D10 card negative line; OSM credit 22/16px | P2 | "Print shop · Ghent"; line removed; 26/20px |
| R11 | Doc ↔ build conflicts (Hide list, scroll, README area circle, share assets "NOT BUILT", LOGO-SPEC, controls) | P3 | Docs aligned |
| R12 | Open: selected card has no actions, extract edge, no street names, camera not in the URL, plate numbering, `select=` drops filters, "··" markers outside the box, no names on short phones, scroll smoothness on real devices (the touch guard now runs only while the list can't scroll) | P2/P3 | Listed in VISUAL-REVIEW "Remaining weaknesses" |

Unresolved critical/high findings in the built scope: **none**. Landscape is an open owner decision.

## d025-approval-records *(stacked on `d025-p1-revision`)*

Content: the owner's 2026-10-30 approvals recorded.
- D-025 approved (validation set as implementation baselines);
- D-028 formula and 25% viewport rule confirmed with six clarifications;
- D-031 landscape side panel.

Records: DECISIONS, ADR-0003, ADR-0005, spec v1.3 (FR-005, FR-009, FR-011), TEST-SEAMS S1 and J10, COMPONENT-STATES §3a, IMPLEMENTATION-PATH (owner's ticket instructions verbatim, follow-ups, release classification, remaining weaknesses → slices), BRAND-VALIDATION §9 (baselines; validated vs prototype-only), VISUAL-REVIEW, STATUS.

| Field | Value |
|---|---|
| Checks | `check-fr-coverage.py` exit 0 (54/54) · `contrast.mjs` exit 0 · after the review fixes: interaction 55/55, axe 125/125 (`d025-p1-revision` commit `ylq`) |
| Review | Two-axis `/code-review` over the D-025 stack `614dcb7...71a2761` (2026-10-30); findings below |
| Landed | **yes**, 2026-10-30: `but land d025-approval-records --yes` → `4025503`, `43d769c`, `3da8826` |

### Findings and resolutions (two-axis code review of the D-025 stack)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| C1 | "A project by PREPTA" at 26px mono caps on social artboards, about 80–90% of the wordmark's cap height (BRAND-DECISION §6: ≤ 40%) | High (standards) | `credit()` in Plex Sans, sentence case, ≤ 40%. Wordmarks resized; og-shop, og-city and story layouts adjusted; all artboards re-shot (`ylq`) |
| C2 | D-031 "Validate the landscape behavior in actual browser renders" not done | High (spec) | Side panel built and rendered at 844×390 / 667×375 / 740×360 in lane `d031-landscape-validation` |
| C3 | Stale "proposed/awaiting" statuses after the approvals; board text "D-025 not approved" | Medium | Updated: COMPONENT-STATES, COPY, BRAND-VALIDATION §6/§7/§9, STATUS, LOGO-SPEC, board, LANE-LOG |
| C4 | Owner texts not verbatim: D-030 ten requirements, D-031 ten refinements, D-025 ticket instructions | Medium | Quoted verbatim: osm README, COMPONENT-STATES §3a, IMPLEMENTATION-PATH |
| C5 | Remaining P2/P3 not mapped to tickets | Medium | IMPLEMENTATION-PATH "Remaining prototype weaknesses → slices" |
| C6 | D-030 requirements 3 and 8 partly met, not stated | Medium | Status table in the osm README |
| C7 | Phone list follows the view, so the 25% rule could hide city-level shops from normal results (D-028 clarification 1) | Medium | A search, `select=` link or pick frames city-level shops in; checks added. ADR-0005 §5, FR-011, S1 updated |
| C8 | Map-share thresholds inconsistent (45 / 44 / 40%) | Medium | ≥ 45% at 812px tall and up, ≥ 40% at 700px and below, everywhere |
| C9 | Landscape trigger also matched a short portrait phone | Low | Landscape orientation with height ≤ 500px |
| C10 | BRAND-VALIDATION §9 "real browser renders" overstated | Low | Says headless, emulated touch, simulated tabs |
| C11 | Stale share-image alt text (unclaimed profile) | Low | Fixed |
| C12 | Release classification credited to the owner | Low | Labelled as Claude's proposal; the owner's instructions quoted verbatim |
| C13 | OG disclosures 20px vs "≥ 26px" | Low | Rationale recorded: OG shown at about 0.42× |
| C14 | OSM link `noopener` without `noreferrer`; ⓘ 32px; snaps 320/250ms; ad-hoc map colours and shadows | Low | Fixed: `noopener noreferrer`, 40/44px, 200ms token, plate colours, `--e-1` |
| C15 | Favicon pages: 11px labels, "(ticks)" label; STATUS handoff without commands | Low | Fixed |
| C16 | Smells: dead cobalt `.cl` CSS, stale contrast pair, unused `SHARE.note`, `$1${body}$2` replacer | Judgement | Fixed. Accepted as prototype code (the production stack replaces it): duplicated `mercY`/`esc`/bbox literals, short names, `atlas-map.js` divergent change |
| C17 | Scope: P2 items built in the P1 round (velocity snaps, one-finger pan, Esc, 44px targets); scale bar and "Update results" hidden on phones | Low | Accepted: directly related to P1 #3 (sheet) and owner priority 6 (accessibility). The phone list always follows the view |
| C18 | Segmented control (Map \| List) focus ring drawn inside the ink-filled pressed segment, below 3:1 (found by the stack-lane review; inherited from `atlas.css`) | High (accessibility) | Ring moved outside the button: 3px, 2px offset, `z-index` on focus (`d025-p1-revision`). The d031 review found the unpressed-focused state still over ink (S1), so a page-coloured halo now sits under the ring (`d031-landscape-validation`). Lowest ring contrast against either side, measured from pixels by `landing-interaction-check.mjs` (375×812 / 844×390): light pressed 5.5 / 5.2:1, unpressed 4.4 / 5.3:1; dark pressed 10.4 / 10.4:1, unpressed 8.3 / 9.6:1 |

Unresolved critical/high findings: **none**. C18 was completed in `d031-landscape-validation`, which landed with the stack.

## d031-landscape-validation *(stacked on `d025-approval-records`)*

Content: the D-031 landscape side panel, built in the landing and `/explore` validation prototype and checked in browser renders at 844×390, 667×375 and 740×360. The owner asked: "Validate the landscape behavior in actual browser renders". Also in this lane:
- the board re-captured with the landscape renders and a selected-shop state;
- the reality table moves landscape to WORKING (prototype);
- docs: VISUAL-REVIEW, BRAND-VALIDATION §9, COMPONENT-STATES §3a reference values.

| Field | Value |
|---|---|
| Checks (2026-10-30, Claude) | First pass: `landing-interaction-check.mjs` exit 0, 62/62. After the review fixes (pass 3 + P11), run by Claude: `landing-interaction-check.mjs` exit 0, **73/73**. Landscape at all three sizes: panel present, map ≥ 60% of the width (66.0 / 62.8 / 66.0%), no overlap, panel scroll keeps the map centre, one-finger pan, Map \| List in four states, rotation keeps camera, selection, filters, query and map instance, compact cards with evidence labels and city-level notes, focus-ring contrast, safe-area hook, full views at 844×340 / 667×325 / 740×304 / 568×270, map failure, session view, no-JS; axe on two live landscape states. · `axe-check.mjs` 125/125, 0 violations · `capture.mjs` exit 0 (128 PNGs, 8.75 MB) · board axe 3/3 · 397 PNGs valid |
| Review | Two-axis `/code-review` of this lane (297fc75 + the focus fix 6ab046d): no critical or high findings. Ten Standards and ten Spec findings, fixed in pass 3 (below). Claude verified the fixes with the checks above and renders; they had no separate re-review. Claude also added P11 and a guard against no-op `replaceState` calls on resize (Safari throws after 100 calls in 10 s) |
| Landed | **yes**, 2026-10-30: `but land d031-landscape-validation --yes` → `297fc75`, `9e110a2` (main at `9e110a2`) |

### Findings and resolutions (two-axis code review of d031)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 | Focus ring of the *unpressed* segment next to the pressed one paints over ink: 2.7:1 light, about 1.5:1 dark. C18's "Verified in light and dark" covered only the pressed state | Medium | Page-coloured halo under the ring (`box-shadow: 0 0 0 7px var(--color-page)`); the redundant offset is gone. Pixel contrast, see C18 |
| S2 | The ⓘ focus ring is clipped by the landscape panel head (`overflow: hidden`, 0/4px padding) | Medium | Head padding 6px top and right |
| S3 | Landscape Map view hides the only `role="status"` count (`display: none`) | Medium | Visually hidden, kept in the accessibility tree |
| S4 | 48px landscape search row not recorded (§2 says 56px) | Low | Recorded in COMPONENT-STATES §3a prototype choices |
| S5 | Landscape block copies the portrait declarations; JS repeats the CSS media queries and has drifted (compact query), so at 700×600 the count box runs under the controls | Medium (judgement) | One shared map-first block. CSS sets `--shell` per media query and JS reads it on resize. `visibleBox()` uses the controls' measured rects |
| S6 | Landscape H1 is a raw `18px` | Low | `min(var(--fs-h3), 2.3vw)` |
| S7 | Repeated shell switches; detent names stand for views | Low (judgement) | Shell checks go through `phoneShell()`, `landShell()`, `mapFirst()`. Detent-as-view accepted as prototype code (C16) |
| S8 | `touch()` and `land` are misleading names | Low (judgement) | Renamed `mapFirst()` and `landShell()` |
| S9 | Split view with neither button pressed contradicts §2 "the active one ink-filled" | Medium | COMPONENT-STATES §2 notes the landscape split state (prototype choice, §3a). 02-BRAND-SYSTEM "one pressed" is on the arch lane: reconciled there |
| S10 | LANE-LOG blank line before C18; RESULT placeholder; STATUS stack list | Low | Fixed |
| P1 | Refinement 7 safe areas: no test hook. At 47/47/21 insets the count box runs under the controls, rulers under zoom and attribution, logo and Filters dialog inside the inset | Medium | `?insets=L,R,B` emulates the insets (`--inset-l/-r/-b`, from `env()`). Box, rulers, logo and dialog clear them. Check added |
| P2 | Refinement 10: browser-chrome heights untested; at 568×270 the landing opens on "0 shops" with a 0px list | Medium | Full views below a threshold: the panel must show the count plus the first card down to its capability and provision, and the map ≥ 150px. Map \| List switches full views. Checks at 844×340, 667×325, 740×304, 568×270 |
| P3 | Remaining verification not in tickets | Medium | IMPLEMENTATION-PATH SL2: safe areas, browser chrome, failure states, real devices, seam J10 |
| P4 | Explore panel fits 0 whole cards; the landing stacks header → H1 → search (133px map box at 740×360) | Low–medium | Compact cards in the split panel (one whole card at the three sizes, except the landing at 740×360, where the evidence label needs a scroll); search, Filters and the switch in one row, then the compact H1 |
| P5 | The landscape trigger also turns off cooperative gestures in a 1280×480 mouse window | Low | One-finger pan only for touch pointers; the layout trigger is unchanged |
| P6 | Claude's choices written into the owner's D-031 row | Low | Relabelled "Prototype reference: Claude's implementation choices, not owner decisions" |
| P7 | Map unavailable at 667×375: Filters and the switch cover the banner title | Medium | Banner below the Filters + switch row |
| P8 | Back to the split view leaves the session at `list`; reload opens List | Low–medium | The session stores the view shown |
| P9 | JS `compact` not portrait-only (see S5) | Low | Same fix as S5 |
| P10 | No-JS landscape: the 64px `--panel-top` fallback hides the count row | Low | Static per-page fallback: 112px landing, 64px explore |
| P11 | Found after pass 3 (Claude): the compact card hid the evidence labels and the city-level note, against D-028 clarification 2 ("Clearly distinguish approximate city-level locations…"), FR-006 ("shows their existing evidence labels") and the spec's card rule ("capability confidence"). It came from Claude's pass-3 brief | Medium | Compact cards keep the first capability's evidence label (on its own line) and the city-level note. To keep the split at 740×360, the threshold counts the first card down to its capability and provision, not the whole card. The interaction check asserts the labels and notes |

Not fixed, accepted: at 568×270 (below the owner's sizes) one unlisted "··" marker outside the counted area can sit under the switch; listed markers stay clear. Safe areas are checked through the emulation hook only, not on devices (SL2 real-device ticket).

## arch-stack-nextjs-shadcn

Content: the owner's "Mandatory architecture clarification" (2026-10-30), recorded and validated (D-032, ADR-0006):
- a Next.js 16 App Router app, scaffolded with the official CLIs;
- shadcn/ui components restyled through the brand tokens, plus the brand components;
- the `/design-system` validation screen, Vitest and Playwright + axe;
- docs: ADR-0006, docs/03 "Locked frontend stack", docs/02 "Tailwind and shadcn/ui integration", CLAUDE.md "Implementation stack".

A Sonnet subagent built it at the owner's request; Claude reviewed, rebased and recorded it.

| Field | Value |
|---|---|
| Commits (after the rebase onto `9e110a2`) | `84aa31e` scaffold (generated) · `61aed2a` brand the stack · `326d861` ADR-0006 and docs · `e08abeb` shadcn add `native-select` `toggle` (generated) · `6b18ad9`, `63de091`, `1414406` review fixes · then the records commit (D-032, STATUS, this entry, COMPONENT-STATES §1, IMPLEMENTATION-PATH, 02 split-state note) |
| Checks (2026-10-30, Claude, Node 24.14.1, after the rebase) | `pnpm install --frozen-lockfile` 0 · `pnpm check` 0 (format:check, typecheck, lint, 35 unit tests, contrast) · `pnpm build` 0 · `pnpm test:e2e` 0 (88 = 11 tests × 8 projects). Before the rebase the subagent also ran `test:e2e:evidence` 0 (44 PNGs in `docs/review/stack-validation/`) |
| Review | Two-axis `/code-review` (`614dcb7..222b027`): Standards 2 high, 4 medium, 3 low + smells; Spec 0 high, 2 medium, 9 low. Findings below |
| Landed | **yes**, 2026-10-30: `but land arch-stack-nextjs-shadcn --yes` after `but pull --check` (up to date) → `84aa31e`, `61aed2a`, `326d861`, `e08abeb`, `6b18ad9`, `63de091`, `1414406`, `0d89a35` (records commit). Main at `0d89a35` |

### Findings and resolutions (two-axis code review of the stack lane)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| A1 | Hidden dependency on the unlanded D-025 lanes: `tokens.css` ink clusters, the `public/brand` favicon files and the tickless rule in `logo.tsx` came from `d025-p1-revision` | High (standards) | Resolved by order: the D-025 stack landed first, then this lane was rebased onto `9e110a2`. The `public/brand` files are byte-identical to `docs/brand/logo/`, and the token parity test passes |
| A2 | Segmented-tab focus ring inside the ink-filled active tab: about 2.7:1 light, 1.5:1 dark | High (standards) | Ring outside the control (3px, 2px offset), with a page-coloured halo on joined segments. A test measures ten control types in both themes (≥ 3:1). It also caught `transition-colors` fading the ring in. The prototype's `.segmented` got the same fix (C18) |
| A3 | COMPONENT-STATES breaches: segmented control as a Radix tablist; Sort as a Radix Select; `disabled` without reason text; Sonner default toasts | Medium | `aria-pressed` buttons from shadcn `toggle`. Sort is shadcn `native-select`. `aria-disabled` + reason text, activation blocked. `lib/toast.tsx` is the only toast API (5 s, errors persist, `status`/`alert` roles); ESLint blocks direct `sonner` imports |
| A4 | Arbitrary colours and shadows in `button.tsx` and `input.tsx` | Medium | Derived tokens in `app/tokens.css`. `token-hygiene.test.ts` fails on raw or arbitrary values |
| A5 | D-032 not recorded, no STATUS update, ADR without the owner text verbatim | Medium | ADR-0006 quotes the owner's message verbatim and marks 14 Claude choices as not owner-accepted. D-032, STATUS and this entry are in the records commit |
| A6 | Ticket widths dropped 360 and 1280 | Medium (both axes) | e2e at 360, 390, 768, 1280 and 1440; docs fixed |
| A7 | Button follows atlas.css over COMPONENT-STATES §1 without recording it | Low | COMPONENT-STATES §1 now carries the atlas.css values (records commit) |
| A8 | Leftover shadcn defaults: durations, `sm:` breakpoint, radii, text scale | Low | Reset in `globals.css`; durations, radii, type and z-layers come from tokens |
| A9 | Hygiene: `pnpm dlx shadcn@latest`, e2e rewrote tracked PNGs, `reuseExistingServer`, no `format:check` | Low | `pnpm exec shadcn add`. Evidence PNGs only via `test:e2e:evidence`. `reuseExistingServer: false`. Prettier + `format:check` in `pnpm check` |
| A10 | Spec lows: unrequested theme toggle and `next-themes`; docs/03 rule 9 loosened the second-UI-library rule; "all copy is approved" claim; unseen choices shown as owner-accepted; deferred components unrecorded | Low | Theme toggle and `next-themes` removed (dark mode follows the system). Rule 9 limited to the CLI's declared dependencies. Claim dropped. 14 choices marked. Deferred components listed for SL3 |
| A11 | Smells: pass-through theme provider and `utils`; repeated class strings; versions tabled in three places | Judgement | Theme provider gone with `next-themes`. `lib/field-control.ts`, `t-fade` and `SegmentedControl` extracted. Accepted: `lib/utils.ts` (shadcn's `cn`), repeated overlay header and close-button classes, the version tables |

Known limits (subagent's report): toast roles sit on the message element because Sonner has no per-toast role, so a screen reader may announce an error twice (no screen-reader test yet). The nested-overlay rule relies on shadcn `data-slot` names. Fonts still need the network at build time (SL3, `next/font/local`).

Unresolved critical/high findings: **none**.


## tickets-atlas-v1

Content: the ticket backlog from `/to-tickets` (owner-invoked), after the owner approved the breakdown with revisions on 2026-10-30 (D-033):
- `.scratch/atlas-v1/spec.md` (priorities, milestones A–E, dependency graph, waves, critical path, rules, status lifecycle, FR → ticket matrix, owner inputs, specification notes; its tables and graph are generated from the tickets) and 78 ticket files;
- `docs/review/tools/check-tickets.py` (consistency check; `--write` refreshes the generated sections of spec.md);
- records: D-033 in DECISIONS (owner approval, verbatim, and the `/implement` resolution), the ADR-0002 amendment note, CLAUDE.md skill flow step 4;
- stale references fixed: STATUS (arch lane landed, tracker), LANE-LOG (arch lane landed), DECISIONS D-006 (superseded by D-032), spec §10 Gate A state line, IMPLEMENTATION-PATH pointer.

| Field | Value |
|---|---|
| Owner revisions applied | Every MUST in P0 (draft 52–58 and 61 moved, split into baselines where useful); analytics and the PREPTA owner panel in P0; landing, share assets and the editor generator no longer wait for the phone sheet or the media pipeline; the map-to-profile journey is the early slice 11; incremental gates from 02 in every ticket; milestones A–E |
| Checks (2026-10-30, Claude) | `python3 docs/review/tools/check-tickets.py` exit 0 (78 tickets: P0 68, P1 2, P2 8; 54/54 MUST FRs in P0; launch gate depends on every P0 ticket; generated sections current). Negative tests on a scratch copy, each exit 1 with the expected error: a bare-number blocker pointing at a later ticket; a renamed ticket with a stale spec.md; a launch gate that skips P0 tickets (47 reported); a P2 ticket set to ready-for-agent. `python3 docs/review/tools/check-fr-coverage.py` exit 0 |
| Review | Two-axis `/code-review` of `0d89a35...aa87667`: Standards 1 high, 8 medium, 5 low; Spec 2 high, 9 medium, several low. All high and medium findings fixed (below). Both reviewers re-verified the fixes on `7379c4f`: every finding resolved, no new high or medium. Their new lows were fixed before landing: nomination review after publishing; the claim-approved event wired by the owner dashboard (shorter path); WebKit/Firefox/budget lines only once 02 has landed; the D-033 resolution marked as vetoable; docs/06 step 3; TEST-SEAMS, docs/03 and IMPLEMENTATION-PATH preview paths; a status pointer in triage-labels; STATUS ticket range; FR references and title of the P1 polish ticket |
| Landed | **yes**, 2026-10-30: `but land tickets-atlas-v1 --yes` after `but pull --check` (up to date) → `68ab49d` |

### Findings and resolutions (two-axis code review of the backlog)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| TS1 | spec.md and STATUS let Claude implement with `tdd` "unless the owner starts /implement", against D-013, ADR-0002 §3 and CLAUDE.md step 4 | High (standards) | Recorded as D-033 with the owner's words verbatim ("Keep implementation autonomous", "proceed with Ticket 01"); ADR-0002 amendment note and CLAUDE.md step 4 updated; `/implement` stays available to the owner |
| TS2 | spec.md duplicated ticket data (one copy per ticket, docs/06) | Medium | The tables, graph, waves and matrix are generated from the tickets by `check-tickets.py --write` and verified on every run |
| TS3 | Per-ticket gates required WebKit/Firefox and the bundle budget before 02 exists | Medium | Gates apply "once 02 has landed" |
| TS4 | ADR-0006 ticket requirements incomplete (keyboard and focus-visible, `lib/toast`, server-side authorisation, `/design-system`); 14 and 42 lacked the stack criteria | Medium | The full ADR-0006 list is in every UI ticket; the distance and city/capability preview tickets are UI tickets with e2e |
| TS5 | Checker ignored bare-number blockers and truncated Sources | Medium | Whole-line parsing; negative test added |
| TS6 | Status vocabulary undefined (`blocked`, `done`; P2 rule) | Medium | spec.md §6 status lifecycle; the checker accepts exactly those statuses; P2 stays untriaged until re-prioritised |
| TS7 | Owner approval not in DECISIONS | Medium | D-033; ticket sources cite D-033 |
| TS8 / SP11 | IMPLEMENTATION-PATH "tickets win" overrode the owner's verbatim instructions | Medium | Limited to slicing and order; requirement conflicts need a decision or ADR |
| TS9 / SP9 | PREPTA placements incomplete: transactional email footer, COPY §11 subjects, privacy-policy credit, claim neutrality line | Medium | spec.md §6 lists every COPY §9 placement; email templates (07) carry the subjects and footer; the claim entry shows the neutrality line (BRAND-VALIDATION §6); "profile is live" email in nomination review |
| TS10–14 | Glossary drift, LANE-LOG placeholder, divergent change, size definitions, missing demo steps, a made-up function name, checker style | Low | Share assets naming; this entry; doc fixes kept here as the owner asked; size definitions fixed; every ticket has a **Demo** line (spec §12); function name removed; checker rewritten |
| SP1 | The licensed-media ticket was P1 although FR-041 and FR-016 require approved image rights and allowed-use checks | High (spec) | P0, after the media tickets; share assets and templates still ship without media first |
| SP2 | Final gates did not depend on every P0 ticket; the security audit promised surfaces it did not depend on | High (spec) | The security audit, the accessibility audit and the launch gate depend on every ticket they verify; the checker enforces that the launch gate depends on every P0 ticket |
| SP3 | PREPTA panel gate misread "approved claims" | Medium | Gate = verified URL + approved product content (FR-031), with the three TEST-SEAMS S8 cases |
| SP4 | No queue for suppressed records (FR-034) | Medium | Added to the publishing ticket |
| SP5 | Phone marker → sheet card → View profile not tested | Medium | Criterion added to the phone shell ticket |
| SP6 | Missing edges (zero-results CTA and landing link, analytics before emitting tickets, SLA view after privacy requests, landing chips after filters) | Medium | New Add-a-shop entry-points ticket; analytics before the claim, share and PREPTA tickets; edges added |
| SP7 | "Serves the trade" filter in P1 despite COPY §5, SPEC-AUDIT A-18 and the approved components | Medium | P0 |
| SP8 | robots.txt disallows `/api` while link previews used `/api/og` | Medium | Previews use `opengraph-image` routes outside `/api`; noted in spec.md §9 |
| SP10 | STATUS quoted "proceed with Ticket 01" | Medium | The quote is in the owner's message (its last paragraph); D-033 records it verbatim |
| SP-low | Tablets, P2 references and criteria, the 500-point check, LCP wording, proximity threshold, card capability count, debounce, P3 polish, size definitions | Low | Tablet checks in the landscape ticket; provisional P2 criteria with FR/ADR references; the S1 aggregate check moves with the P2 clustering ticket; COMPONENT-STATES LCP wording; ≤ 150 m / same postal code; up to three capabilities; 250 ms debounce; a P1 consistency-polish ticket |

Unresolved critical/high findings: **none**.

## t01-walking-skeleton

Content: ticket 01 (`.scratch/atlas-v1/issues/01-walking-skeleton.md`).
- Local Supabase stack and the first migration (RLS and column grants), labelled demo seed, typed server-only data access.
- `/shops/[slug]` profile, `proxy.ts` for real 404s, ADR-0007, README developer steps.
- Unit, integration (S4 part) and e2e (S6 part, S7) tests.

| Field | Value |
|---|---|
| Checks (2026-10-30, Claude, Node 24.14.1) | First commit: `pnpm check` exit 0 · `pnpm test:integration` exit 0 (4) · `pnpm test:e2e` exit 0 (107). After the review fixes: `pnpm typecheck` and `pnpm lint` exit 0 (no warnings) · `pnpm test` exit 0 (40) · `pnpm test:integration` exit 0 (4) · `PROFILE_EVIDENCE=1 pnpm test:e2e` exit 0 (123 passed, 8 projects; screenshots in `docs/review/evidence/01-walking-skeleton/`) · `check-tickets.py` exit 0. After the re-check fixes: `pnpm check` exit 0 (40 unit) · `pnpm test:integration` exit 0 (4) · `pnpm test:e2e` exit 0 (123 passed) |
| Review | Two-axis `/code-review` of `68ab49d...657ea40`: Standards 1 high, 5 medium, 6 low; Spec 1 high, 3 medium, 7 low. All fixed (below). Both reviewers re-checked `99066be`: every finding resolved, except one new medium they both found: the Proxy prefetch skip was dead code for real prefetches (Next hides the header) and a bypass for crafted requests. Fixed by removing it, with a regression test. Their lows were fixed too: one overflow helper, a shared system-page layout, accurate ADR-0007 §1 and client wording with the intentional owner-rights views noted (Supabase lint 0010), docs/03, COPY §13 drafts marked, STATUS counts |
| Landed | **yes**, 2026-10-30: `but land t01-walking-skeleton --yes` after `but pull --check` (up to date). The commit is listed in STATUS |

### Findings and resolutions (two-axis code review of ticket 01)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| 1S / 3P | The bundle secret scan never loaded the key (Playwright doesn't read `.env.local`), so only the variable name was searched | High (standards) | `playwright.config.ts` loads `.env.local`; the test fails when the key is unset and searches for its value |
| 1P / 7S | Anon could select the base `shops` table; TEST-SEAMS S4 requires a denial, with reads through `public_shops` | High (spec) | Published projections `public_shops` and `public_shop_capabilities` (allowlisted columns, `security_barrier`); no anon select on listing tables; S4 test asserts the denial and the exact column set |
| 2S / 2P | Ticket file damaged (DoD item and `## Comments` lost, `Status: done` before landing) | Medium | Rebuilt from main; status `in-progress` until landing; the checker now requires `## Comments` |
| 3S | axe failed only on serious or critical violations; axe and overflow helpers duplicated | Medium | Zero violations required; shared `tests/e2e/helpers.ts` used by both specs |
| 4S / 4P | No error or not-found UI; Proxy failed open and could serve a cached profile | Medium | Branded `app/not-found.tsx` (approved `gone.html` copy) and `app/error.tsx` (COPY §13); Proxy fails closed with 503 and logs; prefetches skip the lookup |
| 5S / 8P | Keyboard, focus-visible, touch targets and screenshots unproven | Medium | E2E: keyboard reaches the website link with a ≥ 2px focus ring, ≥ 44px tall on phones; screenshots at all eight projects |
| 6S | `as` casts and value lists repeated across the migration and TypeScript | Medium | Postgres enums, so generated types are unions; `Record` label maps; view rows validated; ordering done in SQL |
| low | Cache tags inline; evidence data clump; label module location; repeated "missing" markup; per-prefetch queries; ADR-0007 missing from DECISIONS and template sections; only one capability asserted; empty capability table; invented "a data source" copy; branch note; stale README, docs/03 and STATUS lines; canonical metadata and `fixture` source type outside scope | Low | Cache-tag module with TEST-SEAMS S6 names; `evidenceLabel(capability)`; `lib/shops/capability-labels.ts`; `Missing` component; prefetch skip; D-006 points to ADR-0007, which has "Requirements affected" and "Revisit"; all five D01 rows asserted; "Not provided" when a shop has no capabilities; imported evidence needs a source (DB constraint, no invented copy); migration notes single location; docs fixed; canonical left to ticket 09; `other` source type |

Unresolved critical/high findings: **none**.

## adr-0007-security-review

Content: the owner-requested security review of ADR-0007 before it becomes the pattern for later database-backed features (`docs/review/ADR-0007-SECURITY-REVIEW.md`, D-034). It also fixes ticket 01 (`.scratch/atlas-v1/issues/01-walking-skeleton.md`, follow-up comment).
- Migration `20261031100000_public_read_hardening`: least-privilege projection owner `projection_reader`; write privileges revoked; deny-by-default privileges.
- Public client with a 2 s timeout and no retries. Proxy: a `no-store` 503, and a matcher for every path under a listing.
- Tests: pgTAP (`pnpm test:db`), REST boundary as `anon` and `authenticated`, Proxy unavailability, e2e request matrix and client navigation.
- `pnpm db:advisors` with evaluated exceptions.
- ADR-0007 dated amendment; TEST-SEAMS S4/S6, docs/03, docs/06, README, CLAUDE.md commands.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit (security-invoker draft): `pnpm check` exit 0 (43 unit) · `pnpm test:integration` exit 0 (14) · `pnpm test:db` PASS (6) · `pnpm test:e2e` exit 0 (126 passed). After the review fixes (definer views owned by `projection_reader`): `pnpm check` exit 0 (40 unit) · `pnpm test:integration` exit 0 (15) · `pnpm test:db` PASS (13) · `pnpm db:advisors` exit 0 (two evaluated lint-0010 exceptions) · `pnpm test:e2e` exit 0 (126 passed, 42 skipped server-only duplicates) · the client navigation test 120/120 over 12 repeats · `check-tickets.py` exit 0. Red check: the first privilege tests failed on the ticket 01 schema for F1–F3; the final suite is red there too but aborts once `projection_reader` is missing, so its count is not evidence; the function tripwires caught a deliberately bad function in a rolled-back transaction |
| Review | Two-axis `/code-review` of `0cb4e02...c85fbea`. Standards: 5 medium, 5 low, plus judgement smells. Spec: 3 medium, 5 low. Both re-checked `f851447`. Spec: 1 new medium (F9, SQL functions) and 2 lows. Standards: every earlier finding resolved, 8 new lows (R1–R8). All fixed (below) |
| Landed | **yes**, 2026-10-31: `but land adr-0007-security-review --yes` after `but pull --check` (up to date). The next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of the security lane)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| P5 | Security-invoker views made `shops` directly readable over REST, against the owner's "Public roles cannot directly read restricted underlying tables" and TEST-SEAMS S4; the review doc claimed the tables exposed only the view columns | Medium (spec) | Design reversed: owner-rights views owned by the least-privilege `projection_reader`; the public roles have no privilege on the listing tables; S4 back to main plus additions |
| P6 | Column grants to `authenticated` apply to every row any policy exposes, which collides with owner workflows (ticket 10) | Medium (spec) | Public data stays in the projections; a rule for ticket 10 is in the ADR-0007 amendment |
| S8 | postgrest-js retried refused GETs with a backoff, so the "refused" 503 test equalled the hang test, and an outage would delay every request to the timeout | Medium (standards) | `db: { timeout: 2000, retry: false }` on the public client; refused asserted < 1 s (F8) |
| S9 | e2e prefetch test: fixed sleep, never checked the prefetch, async listener race | Medium (standards) | Starts on `/`; `page.route` reads each body before fulfilling; `expect.poll` for the prefetch; the document is checked after the full-page fallback |
| S7 | The GraphQL test could not fail | Medium (standards) | Pins the "not enabled" response; enabling GraphQL needs its own boundary test |
| S2 | ADR §2 rewritten in place, losing the original text; §1 and the client docstring went stale | Medium (standards) | Original restored; dated amendment section (ADR-0002 pattern) |
| S3 | "At most a wrong status" contradicted F7 (warm cached data) | Medium (standards) | Corrected in the ADR amendment and the review doc |
| S1 / P1 | The review doc claimed every check was automated; LANE-LOG and STATUS had no entry | Medium | Automated or manual marked per row; forged `Next-Action` added to e2e; this entry and STATUS |
| N1 | SQL functions planned in ADR §1 had no rule; a `postgres`-owned definer function would bypass RLS | Medium (spec re-check) | Rule in the amendment; pgTAP allowlist of executable functions and no RLS-bypassing definer functions (F9); both shown to catch a bad function |
| low | Global PUBLIC execute revoke and supabase_admin defaults described too broadly; wrong rollback note; scripts missing from docs/06, docs/03 and CLAUDE.md; mixed role names; `member` vs the glossary; `URL` shadowing; thunks in `describe.each`; hard-coded counts; network I/O in unit tests and a private Next import; INFO lints hidden by `db:advisors`; only drafts tested; the derived-values rule decided the map design in advance; supabase_admin defaults; page reads without a timeout; the DB-fails-after-check case unstated | Low | All fixed: comments and docs corrected; `signedIn` and "public roles"; before/after row snapshot; Proxy tests moved to integration with a setup file; `scripts/db-advisors.mjs` prints INFO; pgTAP covers draft, pending, suppressed and archived; the derived-values rule removed; residuals stated |
| N2 | CLAUDE.md commands line edited without a request (spec re-check) | Low | Kept: the standards review asked for it, and it documents the two new commands only |
| R1–R8 | Standards re-check lows: rollback note did not revoke the role's grants; misleading red-check count; `no-store` asserted on 404s only; embedding test accepted any error and skipped the reachable projection path; no-retry trade-off undocumented for page reads; Proxy test vacuous without the anon key and with no lower bound on the hang; no pin for `projection_reader` CREATE; ticket numbers 39–40 vs 40–41 | Low | All fixed: rollback revokes first; wording corrected; e2e asserts `no-store` on the profile; exact 42501 and the `taxonomy_terms → public_shop_capabilities` path asserted; trade-off documented; the test sets its own key and bounds the hang at ≥ 1.9 s; pgTAP pins no CREATE; the amendment notes the correction |

Unresolved critical/high findings: **none**.

## t02-offline-setup-ci

Content: ticket 02 (`.scratch/atlas-v1/issues/02-offline-setup-ci-quality-gates.md`).
- Bundled OFL fonts and `.env.example` with its test.
- README fresh-clone path, plus `pnpm bootstrap` and `pnpm db:migrate`.
- CI workflow; WebKit and Firefox journey projects; the e2e no-outside-network guard.
- `pnpm budget`, `pnpm audit:deps` and `pnpm secrets:scan`.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit: `pnpm check` exit 0 (43 unit) · `pnpm test:e2e` exit 0 (134; the first run caught the font family names, fixed) · fresh clone all exit 0. After the review fixes: `pnpm check` exit 0 (43) · `pnpm budget` exit 0 (5 routes) · `pnpm test:e2e` exit 0 (134 passed, no outside requests) · `actionlint` exit 0 · Linux `unshare --net` build exit 0 · README commands in a fresh clone, all exit 0 (STATUS). Red checks: `.env.example` with two variables removed fails its test; a lowered baseline and a route without a baseline both exit 1; actionlint flags a broken workflow; a spec fetching example.com fails the network guard; a build with loopback denied fails, which is why loopback stays on |
| Review | Two-axis `/code-review` of `f3cf412...d7471d8`. Standards: 1 high, 1 medium, 5 low. Spec: 4 medium, 9 low. All fixed (below). Both re-checked `efb3521`: every finding resolved except 2 partial; new: 1 latent medium (the budget would count route handlers and metadata routes) and lows, all fixed (R rows below) |
| Landed | **yes**, 2026-10-31: `but land t02-offline-setup-ci --yes` after `but pull --check`. The next lane records the commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 02)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 | The CI step `sudo unshare --net` leaves loopback down, but Turbopack reaches its loader processes over 127.0.0.1, so the step would fail. The macOS proof had allowed localhost, and sudo dropped the build's environment | High (standards) | The step brings loopback up and passes PATH, `NEXT_TELEMETRY_DISABLED` and `CI`. Checked in a privileged Linux container: no external network, build exit 0. A macOS build with loopback denied fails, so the docs now say "no network except loopback" |
| S2 | `.env.example` test passed for the wrong reasons: missed `DEMO_MODE=true`, checked three values only, and missed bracket and destructured reads and the root configs | Medium (standards) | All three gaps closed; the README must name every variable too |
| P1 | TEST-SEAMS "no ambient network" was not enforced in Playwright | Medium (spec) | `tests/e2e/fixtures.ts` aborts and fails any request outside localhost; red-checked |
| P2 | TEST-SEAMS §5 listed commands that did not exist and said nothing had run | Medium (spec) | §5 lists the real commands; `pnpm db:migrate` added; `db:seed:demo` noted for ticket 06 |
| P9 | Budget routes were hard-coded, so `/design-system` (204.3 kB) and future routes went unmeasured | Medium (spec, standards) | Routes come from the build's route manifest; a route without a baseline fails; baselines per route; `--update` keeps the tolerance |
| P10 | The `.env.example` MFA comment said MFA was configured, but TOTP is off in `config.toml` | Medium (spec) | The comment says it is off until ticket 16 |
| low | Status and LANE-LOG out of step; the README skipped `--offline` and CI skipped `bootstrap`; no nightly run; docs/06 policy column widened without a decision; the docs/03 sentence was dropped; the font coverage note was misleading; the audit wording was wrong (ESLint also brings `minimatch`); "five widths in light and dark" was inaccurate; ADR-0006 #11 and the stack-validation note were stale; scripts were missing from CLAUDE.md and docs/03; stale "CI sets the variables" comments; the gitleaks image was pinned by tag; numbers repeated across docs; a dead line; cancel-in-progress cancelled `main` runs | Low | All fixed: the fresh clone re-ran the exact README commands; CI uses `bootstrap`, runs nightly, and cancels only pull-request runs; docs/06 keeps its policy column and notes that CI is stricter; the docs/03 sentence is restored and the README lists every variable; the font note states the Latin-1 fallback; audit wording corrected; widths stated exactly; ADR-0006 and the stack note marked done; commands added; comments fixed; gitleaks pinned by digest; docs/06 points to the baseline file; the dead line removed |
| P8 | Font coverage shrank from all subsets to Latin-1 | Low | Accepted for the Belgian pilot and documented in `app/fonts/README.md`, with the trigger: a listing that needs Latin Extended letters |
| R1 | The budget measured every manifest entry, so route handlers and metadata routes (sitemap, robots, Open Graph images) would crash it or get fake baselines; `--update` could absorb a regression | Medium (latent, both re-checks) | Reads Next's `route-bundle-stats.json` (page routes only, no `vm` evaluation); `--update` adds missing routes only, `--update-all` rewrites; red-checked |
| R2 | The network guard was opt-in; docs claimed CI ran every row on every push, S8 coverage, and no network after install; no committed sandbox profile; audit and polyfill wording | Low | ESLint `no-restricted-imports` for specs (red-checked); docs/06 states what CI runs and when; TEST-SEAMS §5 says S8 comes with ticket 03; the README names the browser download; `scripts/no-network.sb` committed; wording fixed; the fixture notes that routing turns off the HTTP cache |

Unresolved critical/high findings: **none**.

## t03-taxonomy-content-sync

Content: ticket 03 (`.scratch/atlas-v1/issues/03-taxonomy-content-sync.md`).
- `content/taxonomy`, `scripts/content-sync.ts` (`pnpm content:sync`) and migration `20261031130000_taxonomy_content`.
- Integration tests (S8) and the pgTAP allowlist.
- D-035 (taxonomy activation and demo mode); glossary terms.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit: `pnpm check` 0 · `pnpm test:integration` 0 (25) · `pnpm test:db` PASS (13) · `pnpm test:e2e` 0 (134). After the review fixes: `pnpm check` 0 (43 unit) · `pnpm test:integration` 0 (31) · `pnpm test:db` PASS (13) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (134) · `pnpm budget` 0 · `pnpm content:sync` twice, the second run "No change (35 rows)" · `DEMO_MODE=false`: exit 1 listing the active drafts · a remote `NEXT_PUBLIC_SUPABASE_URL` with demo mode: exit 1 · the script on Node 22.12.0: exit 0 |
| Review | Two-axis `/code-review` of `d6dfc52...0ef688f`. Standards: 1 high, 4 medium, 6 low. Spec: 3 medium, 5 low. All fixed or recorded (below). Both re-checked `c04085d`: all resolved; new lows fixed (an `in` check accepted keys like `constructor`; the demo test now builds an explicit draft; the YAML error is matched exactly; deploy order documented). Spec's remaining medium, landing with AC 1 open, is answered by the basis under Landed |
| Landed | By `but land t03-taxonomy-content-sync --yes` right after this commit and `but pull --check`; the next lane records the landed commit in STATUS. **Basis for landing with AC 1 open:** its engineering half passes (every term exists; outside demo mode the sync fails on an active unapproved term, tested). The rest is the owner's approval of definitions, an owner input: the owner's instruction (D-033) says such inputs are documented as blockers and "should not prevent independent implementation work from progressing", and spec.md §6 says owner-dependent inputs block production verification only. Ticket status `blocked` until the owner approves |

### Findings and resolutions (two-axis code review of ticket 03)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 / P1 | The D-035 gate failed open: `.env.local` sets `DEMO_MODE=true`, so a sync from a bootstrapped checkout pointed at a remote database would publish unapproved drafts with only a warning | High (standards) | `syncTarget` allows demo mode only for a loopback URL; the CLI exits 1 otherwise (tested, and checked end to end) |
| S2 | The `.ts` script needed default type stripping (Node 22.18+), but the supported range starts at 22.12 | Medium | `--experimental-strip-types`; run on Node 22.12.0 and 24.14.1 |
| S3 | Tests depended on the content's current draft state and on a hard-coded row count | Medium | Fixtures derived from the real content with the `yaml` library (approve all, deactivate all, one draft); expected counts and ids computed from the content |
| S4 | "an approved term live everywhere" could pass for the wrong reason | Medium | The test starts from an all-inactive state, so each sync visibly turns terms on |
| S5 | Validation gaps: an empty entry crashed, parse errors and missing or empty files lost the file name, impossible dates and out-of-range sort passed | Medium | All handled with file and entry in the message; empty entry, impossible date, unparsable YAML and a missing file are tested |
| P2 | AC "only values with an approved definition are active" ticked though nothing is approved | Medium (spec) | Unchecked as owner-blocked; ticket status `blocked`; dependents may proceed |
| P3 | Ticket demo "reload a profile": cached profiles keep the old label | Medium (spec) | Documented: `"use cache"` keys include the build ID, so taxonomy changes (always a commit and a deploy) reach profiles with the next build, or after a local server restart; in-build invalidation is ticket 25 |
| low | Untyped client and hand-written row types; two non-atomic upserts; `projection_reader` granted a table no projection reads, and every group public; symlinked argv guard; `"group?"` marker, duplicated readdir and draft checks; glossary and docs/03 gaps; boundary test without `taxonomy_groups`; broad or wrong aliases (offsetdruk, hoogdruk, rotatiedruk, diepdruk, typographie); definitions with capability claims (sheetfed "high quality", trade print "unbranded") or a process-like white-ink wording; seed placeholders active with empty definitions | Low | All fixed: typed with the generated `Database`; the non-atomic case is documented, and a rerun completes it; no `projection_reader` grant, and groups public only with an active term; `realpathSync` guard; `optional` rule flag and shared helpers; glossary terms and the docs/03 tree; boundary test covers `taxonomy_groups`; aliases removed where not exact; definitions reworded; seed placeholders inactive |
| S10 | Parsing, the database diff and the CLI in one file (docs/03 plans `lib/content/`) | Low (judgement) | Kept in one script: a split needs `.ts` import extensions in Node's type stripping, so it waits for a second content type |

Unresolved critical/high findings: **none**.

## t04-site-chrome

Content: ticket 04 (`.scratch/atlas-v1/issues/04-site-chrome-message-catalogue.md`).
- Site chrome (header with links and the owner button, phone menu, footer, skip link, demo ribbon) and the message catalogue (chrome and system pages).
- The PREPTA link builder (D-036) and the chrome preview on `/design-system`.
- Unit, render and e2e tests; dark projects at 1280 and 768; evidence screenshots.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit: `pnpm check` 0 (50) · `pnpm test:e2e` 0 (173). After the review fixes: `pnpm check` 0 (58 unit and render) · `CHROME_EVIDENCE=1 pnpm test:e2e` 0 (211; one hydration race found and fixed, the menu test then 55/55 over 5 repeats) · `pnpm budget` 0, page routes 179.8 → 187.5 kB gzip for the client navigation, baseline re-recorded (`--update-all`). Red checks: the previous `site-chrome.tsx` fails the copy test, whose self-test covers each string form. Probe builds with a live nav item: with and without the Suspense boundary both pass today (the only dynamic route has `instant = false`) |
| Review | Two-axis `/code-review` of `fdc9c8e...a2fa6f9`. Standards: 1 high, 4 medium, 7 low. Spec: 3 medium, 5 low. All fixed or recorded (below). Both re-checked `552d915`. Spec: all nine resolved, four lows. Standards: all resolved but one medium: the AST copy test still missed ternary and `&&` children, string props on custom components, constants and default parameters. Fixed: every string is classified by where it renders (child, copy attribute, call argument, elsewhere), and the self-test covers each case. Lows fixed: footer stacks below 1024 px as in the prototype; the crawl asserts it found links; no empty nav when only the owner button is set; the layout description comes from the catalogue and the layout is scanned; `OWNER_CTA` exported for ticket 07; ticket 09 now carries the profile-copy hand-off; ticket 06 notes that `DEMO_MODE` is build-time. Kept: the click-until-open retry (the menu needs hydration, like the prototype's script-driven menu) |
| Landed | By `but land t04-site-chrome --yes` right after this commit and `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 04)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 | `usePathname` in the root-layout header without Suspense: under Cache Components it suspends below dynamic params, and the docs say the build fails | High (standards) | The navigation renders in a Suspense boundary with a hook-free `SiteNavView` as fallback. The failure did not reproduce today (`instant = false` on the only dynamic route), so the boundary protects later routes |
| S2 / P3 | The demo ribbon was frozen at build time on prerendered pages but read at request time on profiles | Medium | `DEMO_MODE` is inlined per build (`next.config.ts` `env`); both env vars are documented as build-time; the off state is tested by rendering |
| S3 | Nav links 17 px instead of the prototype's 15 px | Medium (standards) | `--fs-control-sm` (15 px), tested; sheet links at the title size with −0.01em |
| S4 / P2 | The copy test's regexes missed several forms (and stripped URLs as comments); the sheet's "Close" and the 404, error, 503 and title strings were literals | Medium | TypeScript-AST scan with a self-test; sheet `closeLabel` from the catalogue ("Close menu"); system-page and title strings in the catalogue; profile copy with ticket 09 |
| S5 | The preview and live navs would share the "Primary" landmark name | Medium (latent) | `SiteHeader` takes a label; the preview says "Preview navigation" |
| P1 | No "For shop owners" button (COMPONENT-STATES §6); the menu screenshots were mid-animation | Medium (spec) | `cta` on `SiteHeader`: secondary button from md up, full-width button in the sheet, both tested; screenshots after the sheet settles |
| P8 | The PREPTA link kept any query of the configured URL; no visible outbound mark | Medium (spec) | The query is dropped, a ↗ is shown, the rendered link is tested; D-036 records the parameters |
| low | Duplicated test helpers; repeated nav class strings; underline colour and the 3 px ring not tested; footer `<a>` vs `Link` and an inconsistent API; no `SheetDescription`; footer grid 4/8; no dark tests at 768 and 1280; COPY additions without a decision; STATUS said "landed" early | Low | Helpers shared in `tests/e2e/helpers.ts`; a `navLink` cva; colour and 3 px tested; `Link` and required `items` on both; `aria-describedby={undefined}`; the 4/4/4 grid; dark projects at 1280 and 768; D-036; STATUS wording |
| low, kept | +7.7 kB of sheet code on every page while the live nav is empty; `content-sync.ts` keeps its own `=== "true"` check; the footer uses the 32 px lockup (unchanged since the stack lane, LOGO-SPEC §5 asks for the small mark) | Low | Ticket 08 renders the nav on every page anyway, so no lazy loading. The script cannot import `.ts` modules without extensions under Node's type stripping. The footer lockup follows with the landing (ticket 23) |

Unresolved critical/high findings: **none**.

## owner-rulings-git-index

Content: the owner's rulings of 2026-10-31 and the git index investigation. No code.
- DECISIONS and ADR-0007: D-034 accepted with conditions. D-035: five concepts approved for development and demo use; the definitions are not approved. D-036 approved with requirements. Spec §8 and ticket 03 now name the decision pack as the owner input.
- STATUS records `74d3465` (ticket 04); ticket 03 gets the D-035 comment.
- `docs/review/GIT-INDEX.md`: why `git status` differs from `but status`.
- `docs/review/TAXONOMY-DECISION-PACK.md` (D-035): every one of the 34 terms with labels, definition, aliases, kind, scope, overlaps and open questions, plus a critical review and 12 owner decisions. Nothing in it is approved, and no YAML changed.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude) | `pnpm format:check` 0 · `python3 docs/review/tools/check-tickets.py` 0 · the git index facts re-run read-only (`GIT_OPTIONAL_LOCKS=0`) before writing |
| Review | One reviewer checked both axes, the owner's message (spec) and the docs conventions (standards), on `acbde64`; then the decision pack on `4bacbe0`. Records: 0 critical or high, 2 medium, 7 low, all fixed (below) |
| Landed | By `but land owner-rulings-git-index --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (review of the records lane)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| R1 | ADR-0007 still said "Accepted by Claude"; the owner's acceptance and its binding conditions were only in a DECISIONS cell | Medium | ADR-0007 status line gives the dated owner acceptance and the six conditions verbatim |
| R2 | Spec §8 and ticket 03 still asked to approve "at least the five the demo uses" | Medium | Both now name the 34-term decision pack as the owner input; the five concepts are demo-only, definitions not approved |
| R3 | GIT-INDEX: wrong base tree, and "in this case" understated a recurring drift | Low | Base tree `1606196` (on `a2fa6f9`); drift recurs after commits and amends until the next apply-branch checkout; cleared at 11:30 |
| R4 | GIT-INDEX: cite ADR-0002, not the owner alone; `git diff HEAD` without `GIT_OPTIONAL_LOCKS=0`; muddled consistency line | Low | Fixed as suggested |
| R5 | "D-035 approved for development and demo only" overstated the scope | Low | "Five concepts approved for development and demo use; the definitions are not approved" in STATUS and here |
| R6 | No findings table; no `Commands` bullet in STATUS | Low | Added |
| R7 | The decision pack, referenced here, landed in another lane | Low | The pack is in this lane |
| R8 | D-036 requirements paraphrased | Low | Quoted verbatim |

Unresolved critical/high findings: **none**.

## t17-about-methodology

Content: ticket 17 (`.scratch/atlas-v1/issues/17-about-methodology.md`).
- `/about` and `/methodology` from `content/pages/*.md` (`lib/editorial.ts`, `components/editorial/markdown.tsx` on marked 18.1.1).
- Content lint, renderer unit tests, e2e for both pages, nav and footer links, budget baselines for the two routes.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit: `pnpm check` 0 (66) · `pnpm test:e2e` 0 (265) · `pnpm budget` 0. After the review fixes: `pnpm check` 0 (69 unit) · `pnpm test:e2e` 0 (265 passed, 83 skipped) · `pnpm budget` 0, both routes 187.5 kB (baselines added with `--update`; `marked` runs on the server only). One e2e run failed with 503s because Docker had stopped. It was discarded and rerun after restarting the local stack |
| Review | Two-axis `/code-review` of `74d3465...eeecfec`. Standards: 3 medium, 4 low. Spec: 4 medium, 8 low. Fixed or recorded (below). Both reviewers re-checked `1a73279`: every finding resolved, no new critical, high or medium. New lows, all fixed: removal priority scoped to removal and privacy requests (FR-052.2); owner edits "reviewed the same way" (FR-026); the launch hand-off written into ticket 66; escapes in titles and headings unescaped (tested); output tracing of `content/pages/*.md` verified in `.next/server/app/*/page.js.nft.json` |
| Landed | By `but land t17-about-methodology --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 17)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 | Unsupported Markdown silently dropped or garbled (nested and loose lists, quotes, code, rules, images, `mailto:`, formatting in headings and the lede) | Medium (standards) | Every unsupported token throws, so `next build` fails; headings and the lede must be plain text |
| S2 | No test for the renderer's security claims | Medium (standards) | `tests/unit/editorial-markdown.test.tsx`: links (target, rel, screen-reader note), raw HTML and unsafe links throw |
| S3 | e2e About check skipped itself when the link was hidden | Medium (standards) | `isPhone(info)` as in chrome.spec.ts |
| P1 | "Three ways in" counted a claim as an entry; "editors review each one" overstated imports | Medium (spec) | Suggestions or licensed imports approved per batch; a claim links an owner and adds no shop |
| P2 | No public correction path, no "no account", no access requests | Medium (spec) | Corrections section per FR-021 and FR-052 |
| P3 | No source coverage and no completeness disclosure (docs/05, COPY §3) | Medium (spec) | "Coverage and sources" on Methodology; "not complete" on About |
| P4 | "Adding an input to this list" read as adding to the never list | Medium (spec) | Moved to the ranking intro, with "a recorded architecture decision" |
| low | `//host` treated as internal; layout duplicated SystemPage; fs read in `components/` without server-only; stale chrome.spec comment; viewport rule wording, zoom-out note and hidden listings; spotlight permission, stories; never-list without payment, ownership, evidence level; unbacked "PREPTA can't see" claim; unsourced generalisation; label tests incomplete; lint missed "independence" | Low | All fixed: `internal()` rejects `//` and `/\`; EditorialArticle composes SystemPage; `lib/editorial.ts` with server-only; comment; ADR-0005 wording; permission and no stories; COPY §2 one-liner and the full never-list; the pending marker covers what PREPTA can see and legal review; spec §1 wording; all 8 labels and 3 tooltips tested; lint rule |
| low, kept | The pages describe launch features (suggestions, claims, search) in the present tense | Low | The site is not public. The launch checklist (ticket 66) confirms each described feature exists; only the correction forms, linked from the footer, are marked as being built |
| low, kept | COPY §12 "claims that a shop uses PREPTA" is not linted | Low | The approved one-liner itself says "whether a shop uses PREPTA". It stays a review item |
| low | Ticket marked `done` before STATUS and LANE-LOG were in the lane | Low | Both are in the lane before it lands |

Unresolved critical/high findings: **none**.

## t05-place-gazetteer

Content: ticket 05 (`.scratch/atlas-v1/issues/05-place-gazetteer.md`).
- Gazetteer schema, coverage boundary and shop write trigger (migration `20261031160000_place_gazetteer.sql`).
- Fixture places, `lib/places.ts`, the content:sync collision check.
- Tests and `docs/GAZETTEER.md`.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit `e94a7b6`: `pnpm check` 0 (73 unit) · `pnpm test:integration` 0 (43) · `pnpm test:db` PASS (13) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (265) · `pnpm budget` 0. After the review fixes (database and tests only): `pnpm db:reset` · `pnpm test:integration` 0 (57, including ticket 07's work in progress in the worktree) · `pnpm test:db` PASS · `pnpm db:advisors` 0 · `pnpm check` 0 (73). The e2e run is not repeated: the fixes change no page. The rollback was dry-run in a rolled-back transaction |
| Review | Two-axis `/code-review` of `0fecb54...e94a7b6`. Standards: 1 medium, 5 low. Spec: 2 medium, 7 low. All fixed or recorded (below). Re-checked on both axes at `b666fad`: every finding resolved, nothing new at medium or above (one cosmetic comment wrap, fixed) |
| Landed | By `but land t05-place-gazetteer --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 05)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| S1 / P1 | The postal-code check took any four digits in the string (`90001`, `B-9000 junk`, `9000 AB` passed) | Medium | Country format first (BE `^[0-9]{4}$`, NL `^[0-9]{4}[A-Z]{2}$`), then the place's codes; the code is stored in its format; each case tested |
| P2 | Ticket `done` and review claimed before review and landing | Medium | As for earlier tickets: this LANE-LOG entry and the final status are in the lane before it lands |
| S2 | `{""}` and `{9000,NULL}` passed the postal-codes array check | Low | `cardinality = 0` or a strict pattern over `array_to_string(…, 'null')`; tested |
| S3 | An unknown `place_id` raised the trigger's message with `<NULL>` instead of the foreign key error | Low | The trigger returns and the foreign key reports it (23503, tested) |
| S4 | Constraint tests could pass vacuously; 2 km tolerance untested; collision test did not exercise normalisation | Low | The base row is inserted first and each case names its constraint; border tests (Wattrelos passes, Roosendaal fails); collision with `liege` against Liège |
| S5 | The migration fails on a database that already has places | Low, kept | Documented in the header: places held only local fixtures, and `pnpm db:reset` reloads them; production is empty |
| S6 / P3 | Fixture postal codes: Brussels lacks shared 1040 and 1050; Antwerp lacks 2150 (Borsbeek, 2025); "every code" overstated | Low | Codes added; the comment says the codes come from general knowledge, not bpost, and can be shared; Antwerp's area is the TEST-SEAMS value from before the merger |
| P4 | Cross-country postal codes (BE/NL 3012) and LU `L-1009` | Low, recorded | docs/GAZETTEER.md "Ambiguous names"; search ticket 19 refines it |
| P5 | An update of only the place could echo a stored (perhaps hidden) point once a second coverage country exists | Low | On an update that keeps the point, the message says "The stored map point is outside {country}." without coordinates; tested with a test-only second coverage area |
| P6 | Nothing keeps fixture places out of production | Low | docs/GAZETTEER.md warns against `db reset --linked` and `--include-seed`; ticket 06's production guard also checks the fixture source (hand-off) |
| P7 | Provenance and reference points rely on the procedure only | Low | Procedure step 4 checks licence, version and attribution of every place's source, reference points inside the coverage area, and no fixture source |
| P8 | Baarle-Hertog lies 3.5 km outside the generalised boundary | Low | Documented, with the workaround (city level without a point until an official boundary is loaded) |
| P9 | Ticket 10 hand-off named the wrong error | Low | 42501 without the grant; "outside the coverage countries" with the grant and no policy |

Unresolved critical/high findings: **none**.

## t07-magic-link-sign-in

Content: ticket 07 (`.scratch/atlas-v1/issues/07-magic-link-sign-in.md`).
- `/login`, the `/auth/callback` confirm page, and the Server Actions.
- `lib/auth`, `lib/mail` (transport and templates), and the rate-limit migration.
- Proxy session refresh, Supabase Auth settings, and the S6 contour field port.
- Tests and docs (docs/AUTH.md, D-037).

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit `8d498fa`: `pnpm check` 0 (80) · `pnpm test:integration` 0 (57) · `pnpm test:db` PASS · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (307) · `pnpm budget` 0. After the review fixes: `pnpm check` 0 (81 unit) · `pnpm test:integration` 0 (62) · `pnpm test:db` PASS (17) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0 (baselines added for `/login` and `/auth/callback`). The sign-in e2e passed 216/216 over 3 repeats; one earlier repeat showed a truthful "couldn't send" on WebKit under 36 parallel journeys, cause not reproduced, so failures are now logged by step |
| Review | Two-axis `/code-review` of `e7f3ca8...8d498fa`. Standards (security focus): 2 medium, 6 low. Spec: 1 high, 6 medium, 5 low. Fixed or recorded (below). Spec re-check of `91e144a`: the high is resolved for landing (residual recorded); new: 1 medium (ticket 66 did not list the D-037 CAPTCHA as a launch blocker; fixed) and 2 lows (the address in the link URL, documented and handed to tickets 61 and 66; the unexplained WebKit send failure, now logged by step and listed in STATUS next actions). Standards re-check of `91e144a`: all eight resolved; a hung Auth server can still hold a refresh for about 30 s through auth-js retries (low, kept). New lows, fixed: only an account created by this request is deleted after a failed send; the address in the link URL is documented and handed to tickets 61 and 66 |
| Landed | By `but land t07-magic-link-sign-in --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 07)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| P1 | The public Supabase Auth API bypassed the lane. `/signup` gave an auto-confirmed session for any address (account takeover in advance), enumerated addresses, and `/otp` sent Supabase's own mail outside our limits | High (spec) | `enable_signup = false` and the email provider off (`supabase/config.toml`). Probed and tested: no account, no session and no mail through the public API, and our admin-link flow still works. Residual: `/otp` with `create_user: false` still distinguishes addresses (GoTrue looks the user up first). Recorded as an owner decision: Auth CAPTCHA (D-037, docs/AUTH.md) |
| S1 | Proxy dropped @supabase/ssr's no-store headers, so a prefetch with a refreshed session was cacheable for a year | Medium | Headers copied onto the response; tested through `proxy()` with an expired session |
| S2 | The one-time token was spent on GET: mail scanners and login CSRF | Medium | The confirm page; the token is spent by an origin-checked POST, and the verified user must match the address shown |
| P2 | Accounts were made when a link was requested, even when nothing was sent | Medium | The new account is deleted when the send fails (tested). Purge of unused unconfirmed accounts handed to ticket 61. Docs corrected |
| P3 / S6 | Unsalted SHA-256 keys (FR-051.1 asks for HMAC) | Medium | HMAC-SHA-256 keyed with `ABUSE_HMAC_SECRET` (`.env.example`, README, `pnpm db:env`); tested |
| P4 | The "sent" state differed from the approved claim.html | Medium | State panel with the S6 contour field (ported from `signatures.js`, parity test), h1 "Check your inbox.", countdown "Available again in m:ss", "Use a different email", the hint line |
| P5 | Session and authorisation boundaries were barely tested | Medium | Forged cookie (e2e), forged and revoked tokens (integration), Proxy refresh headers (integration), and a pgTAP file for the new table and function (4 tests) |
| P6 | Failure states never ran in a browser | Medium | The rate-limit state runs in the browser at every width with axe; send-failed shares the banner (unit) and the action path (integration) |
| P7 | Ticket claimed review, landing and runs not yet recorded | Medium | STATUS and LANE-LOG carry the commands and results; the final status lands with the lane, as for earlier tickets |
| S3 | `x-forwarded-for` can be chosen off Vercel; lockout by filling an address's limit | Low | Documented in docs/AUTH.md; ticket 66 checks the host |
| S4 | No fail-fast timeouts on Auth and database calls | Low | 5-second fetch timeout on the session and service clients, `db.timeout` on the service client; the inbox timeout is tested with a hanging server |
| S5 | A missing `NEXT_PUBLIC_SITE_URL` threw after the slot was taken | Low | Checked first, truthful failure, nothing counted (tested) |
| S7 | Tests could not catch a missing refresh or an untested timeout | Low | Both tested now |
| S8 | `safeNext` unused; redundant table grant; `connection()` "redundant" | Low | `next` is carried through the confirm page for later tickets; the grant is removed; `connection()` kept, because without it Next.js reported `Date.now()` while prerendering (observed) |
| P8 | The §9 footer reads oddly on sign-in mail | Low, owner | Kept verbatim; owner question in D-037 |
| P9 | "Try again in an hour" was not a real cooldown | Low | The function returns the wait; the page says "Try again in N minutes" |
| P10 | The service role used by a public action was not recorded | Low | D-037 |
| P11 | A failed resend leaves the earlier link dead | Low, documented | docs/AUTH.md; "Nothing was sent" stays true |
| P12 | `/explore` no-cookie check had no owner | Low | Hand-off in ticket 08 |
| also | An existing S4 integration test signed in with a password, which is now off | n/a | It signs in with an admin link, like owners |
| process | A stray `git rm --cached app/auth/callback/route.ts` wrote the raw index while the route became a page | n/a | Reported to the owner. The index is not used by GitButler (GIT-INDEX.md), and the lane carries the deletion through `but` |

Unresolved critical/high findings: **none** (P1 fixed; its residual is an owner decision, recorded as D-037).

## owner-wave-3-records

Content: the owner's 2026-10-31 rulings on content and the taxonomy (one e2e test changed with the About text).
- About's PREPTA description (D-038; COPY §9).
- `docs/review/TAXONOMY-DECISIONS-SUMMARY.md` (D-035, 12 decisions).
- STATUS records `0a465d7` (ticket 07).

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | After the review fixes: `pnpm typecheck` 0 · `pnpm lint` 0 · `pnpm exec playwright test tests/e2e/editorial.spec.ts` 0 (every width and theme, WebKit and Firefox) · `vitest tests/unit/content-lint.test.ts` 0 · `pnpm format:check` 0 · `python3 docs/review/tools/check-tickets.py` 0. The full e2e suite is not rerun: only About's text and its test changed |
| Review | One reviewer, both axes (owner instructions and COPY rules; doc conventions): 0 critical or high, 3 medium, 7 low; resolved below |
| Landed | By `but land owner-wave-3-records --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (review of owner-wave-3-records)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| 1 | prepta.app appears nowhere else; D-008 says the PREPTA URL is owner-supplied | Medium | D-038 records the provenance: a public web search, used only to check the wording. The credit's URL stays an owner input (D-008) |
| 2 | Ticket 17 still said the text stays pending | Medium | Ticket 17 comment: blocker resolved by D-038 |
| 3 | No typecheck or lint recorded for the changed test | Medium | Both run and recorded above |
| 4 | The removed marker also named legal review | Low | D-038: legal review stays with D-010 |
| 5 | The disclosure sentence was not asserted | Low | e2e asserts "created by the team behind PREPTA" |
| 6 | Two attribution sentences back to back on About | Low, owner | Transparent and not promotional; raised with the owner in the wave report |
| 7–9 | Summary wording: DTG has no chip, the offset words are a proposal, contour cutting is the pack's proposed addition | Low | Reworded |
| 10 | Lane entry said no code and had no findings table | Low | Fixed |

Unresolved critical/high findings: **none**.

## d037-auth-turnstile-mail

Content: D-037 (owner direction 2026-10-31).
- Turnstile on `/login` and on Supabase Auth's public endpoints.
- Purpose-specific mail templates and the new footer.
- docs/AUTH.md rewritten as the final design.
- COPY §8, §9 and §11; `.env.example` and the README.
- Tests; hand-offs to tickets 06, 60 and 66.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | First commit: `pnpm check` 0 (84) · `pnpm test:integration` 0 (66) · `pnpm test:e2e` 0 (337). Final, after the review fixes, on this lane's tree alone (the ticket 06 lane unapplied with `but unapply`, the database reset to this lane): `pnpm check` 0 (89 unit) · `pnpm test:integration` 0 (68) · `pnpm test:db` PASS (17) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0. The local stack was restarted with `[auth.captcha]` and Cloudflare's test secret; GoTrue's behaviour was probed by hand and in integration tests. The link-cap fix after the last re-check is unit-tested (6 template tests) |
| Review | Two-axis `/code-review` of `137268b...dab1c2c`. Spec: 2 high, 4 medium, 5 low. Standards (security focus): 3 medium, 3 low (two overlap with the spec's). All fixed or recorded (below) |
| Landed | By `but land d037-auth-turnstile-mail --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of D-037)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| P1 / S1 | The Turnstile widget was never reset. A token is single-use, so every retry after a refusal (and a second "Send again") failed until reload | High (spec) | A fresh widget after every answer from the server (`useAttempt` keys the widget). The real widget cannot run offline; a manual check with real keys is handed to ticket 66 |
| P2 | AUTH.md said Turnstile "closes" the `/otp` check, against "do not claim enumeration is eliminated" | High (spec) | Reworded: it narrows the residual; the limits are stated plainly |
| S2 | The demo bypass read `DEMO_MODE` at request time, and the build guard was not on `main` | Medium | The bypass also needs a local site and database, read at request time (`demoModeProblem`, in this lane); tested, including a deployment started with `DEMO_MODE=true` |
| P4 / S3 | "Same or a second widget" left `/otp` reachable with `/login` tokens | Medium | A dedicated, undeployed widget for Supabase Auth; production table updated |
| P3 | Stale launch-blocker wording; no explicit owner decision on the residual | Medium | D-037, STATUS and ticket 66 ask the owner to accept the residual (recommended) or remove it with a larger change |
| P5 | Claim initiation is ticket 33, not 10; no hand-offs; the unauthorised-modification test could be added now | Medium | Test added (a new owner's session cannot write `shops`, `shop_capabilities` or `public_shops`); hand-offs to tickets 10, 33 and 39 |
| P6 | Roles and claims described in the present tense | Medium | Marked "planned, release-blocking" (tickets 10, 33, 39) |
| S4 | No hostname check on siteverify results | Low | The answer must name our own hostname; tested |
| S5 | Body placeholders could forge paragraphs or the footer | Low | Every value is one line of at most 300 characters; tested |
| S6 | Verifier test did not check the request or the error paths | Low | Secret, token, client IP, non-2xx, other hostname and the 2048-character bound are tested. The action wiring stays covered by the manual widget check (ticket 66) |
| P7 | `/magiclink` and `/resend` missing from the list | Low | Listed |
| P8 | Production list incomplete | Low | Anonymous, phone and OAuth off, `enable_confirmations`, allowed hostnames, CSP note, host rate rule |
| P9 | Failed CAPTCHAs are not counted by our limits | Low | Documented; host rate rule (ticket 66) |
| P10 | Ticket 07 cited `transactional()` and the old footer | Low | Updated |
| P11 | No inactivity-notice template | Low | COPY §11 says later templates come with their tickets (61) |

| re-check | Spec: all fixed; new medium: the recorded counts predated the fixes (rerun and recorded above); lows: the no-privilege test did not assert the sign-in worked (asserted now); the exact-hostname rule (production table). Standards: all fixed; new low: the 300-character cap could cut a sign-in link (links are never capped or flattened now; tested) | Medium, low | Fixed |

Unresolved critical/high findings: **none**.

## t06-demo-fixtures-guard

Content: ticket 06 (`.scratch/atlas-v1/issues/06-demo-fixtures-visibility-guard.md`).
- The fixtures in `supabase/seed.sql`.
- The demo-mode build guard (`next.config.ts`, `lib/demo-mode.ts` from D-037).
- `scripts/data-guard.ts`, the seed lint, fixture and 404-identity tests, and the older tests widened to the full fixture set.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | Final, after the review fixes, on this lane's tree (ticket 10's work kept out of the worktree) with the database reset to it: `pnpm check` 0 (92 unit) · `pnpm test:integration` 0 (75) · `pnpm test:db` PASS (17) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337; the 404 identity now compares every header but the date) · `pnpm budget` 0. Real runs: `next build` and `next start` with `DEMO_MODE=true` and a public site URL exit 1; `pnpm data:guard` exits 1 outside the local demo |
| Review | Two-axis `/code-review` of `67a6dbf...df3fdaf`. Spec: 1 high, 5 medium, 3 low. Standards: 1 high (the same), 1 medium, 2 low. All fixed or recorded (below) |
| Landed | By `but land t06-demo-fixtures-guard --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 06)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| P1 / S1 | `pnpm data:guard` failed open: `.env.local` always sets `DEMO_MODE=true`, so a shell pointed at production skipped the check (reproduced) | High | `guardMode` skips only the local demo (DEMO_MODE=true with a local site and database). Tested for each environment, and the CLI's exit codes by running it |
| P2 | "Fails the CI check" was overstated | Medium | Ticket wording corrected: the tests run in CI, and the deployment pipeline runs the guard (ticket 66) |
| P3 | FR-050 narrowed without a decision; `next start` not shown | Medium | D-039; real `next build` and `next start` runs both exit 1 |
| P4 | 8 of 13 fixture terms are inactive, so several rows show no public capability | Medium | By design (D-035: five demo concepts). Recorded in ticket 06 and handed to tickets 13 and 19 |
| P5 | D22 did not share D01's normalised name | Medium | D22 is now named "Demo Print House 01"; ticket 37 note |
| P6 | Ticket marked done before review | Medium | As for earlier lanes: LANE-LOG and the status land together |
| S2 | Seed lint read only the first insert and one id prefix | Medium | Every row of every shops insert; the integration test checks every seeded shop |
| P7 | 404 identity compared two headers | Low | Every header but the date |
| P8 | Seed lint brittle | Low | See S2 |
| P9 / S3 | Some fixture properties untested; guard negatives untested | Low | D18 = D19, D21 about 80 m, S1 box, and suppressed and archived shops not reported, all tested; D17 has its check date |
| S4 | content-sync re-implements the demo check | Low, kept | Older code. It checks only the database (it needs no site URL); merging it is not in this ticket's scope |
| also | pgTAP test 11 assumed only D01 was published | n/a | It compares with the published fixtures, listed before switching role; an unpublished leak still fails it |

| re-check | Both reviewers re-checked `f9fa337`: every finding resolved, nothing new at medium or above. New lows: the lint assumed `is_demo` is the last column (now required and tested); a `;` inside a value would end a statement early (noted; the count still catches lost D01–D22 rows); `guardMode`'s tests live in the integration file (nit) | Low | First fixed, others noted |

Unresolved critical/high findings: **none**.

## t10-roles-rls

Content: ticket 10 (`.scratch/atlas-v1/issues/10-roles-rls-authorization.md`).
- Migration `20261031180000_roles_memberships.sql`, `scripts/roles.ts` and the fixture accounts.
- `tests/integration/authorization.test.ts` and `supabase/tests/roles.test.sql`; the pgTAP allowlist gains the user's own roles and memberships.
- `docs/ROLES.md`.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | Final, after the review fixes, database reset to this lane: `pnpm check` 0 (93 unit) · `pnpm test:integration` 0 (88) · `pnpm test:db` PASS (22) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (337) · `pnpm budget` 0 · `pnpm audit:deps` 1 low and 1 moderate, both in development tooling, as before · `pnpm secrets:scan` 0. **Process gap found and fixed:** `secrets:scan` had not been run for t07, D-037 or t06. Its first run here found 3 false positives from t07's commit `0a465d7`: a deliberately forged token and a fake attacker password in sign-in tests. They are listed in `.gitleaksignore`, and the current lines carry `gitleaks:allow`. The scan now passes, and it is run for every lane from here on |
| Review | Two-axis `/code-review` of `e250974...61b9083`. Spec: 2 medium, 7 low. Standards (security focus): 2 medium, 7 low. All fixed or recorded (below) |
| Landed | By `but land t10-roles-rls --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

### Findings and resolutions (two-axis code review of ticket 10)

| # | Finding | Severity | Resolution |
|---|---|---|---|
| P1 / S4 | `service_role` could write memberships, without audit; three docs said otherwise | Medium | Every membership write is revoked from `service_role` too; triggers audit memberships; ticket 39 gets the audited privileged path (hand-off); docs corrected |
| S2 / P5 | UPDATE and TRUNCATE of roles were not audited | Medium | One trigger function audits insert, update, delete and truncate on both tables; pgTAP covers grant, change and revoke |
| S1 | A malformed `ROLES_DATABASE_URL` printed the password | Medium | The client is built inside `try`; only the message is printed, with the URL masked (checked: "Invalid URL", no password) |
| P2 | Done claimed before the checks ran | Medium | LANE-LOG and STATUS carry the final results before landing |
| S3 | `service_role` could forge audit rows | Low | `db_role` column (default `current_user`) without an insert grant for `service_role`; all other privileges revoked except select and column insert; pgTAP |
| S5 / P8 | Production bootstrap underspecified | Low | docs/ROLES.md: use the hosted `postgres` direct connection in the operator's shell; MFA enrolment follows (ticket 16) |
| S6 | Privilege tests missed column-level grants | Low | pgTAP uses `has_any_column_privilege` for INSERT, UPDATE and REFERENCES on roles and memberships |
| S7 / P9 | `ROLES_DATABASE_URL` in `.env.local` contradicted "never in the app's environment" | Low | docs: local `.env.local` only; never in a deployed app's environment |
| S8 | `data:guard` did not report fixture accounts | Low | It reports any `@fixtures.example.test` account (integration test) |
| S9 | CLI claimed a change when nothing changed | Low | It says "No change" and writes no event |
| P3 / P4 | AUTH.md still said "planned"; the new-user test did not check roles or memberships | Low | AUTH.md updated; the registration test asserts no role and no membership |
| P6 / P7 | Role-check helper and FR-026 progress overstated; ticket 05 note not carried | Low | FR wording corrected; hand-offs to ticket 16 (helper, `coverage_areas`) |
| P9b | "Denied by RLS" wording | Low | docs: refused for lack of a write privilege, with no write policy either |
| S6b | S4 insert refusals accept 42501, which an RLS check would also give | Low, kept | No table has a public insert policy, so 42501 can only be the missing privilege (pgTAP proves the privilege side) |

| re-check | Both reviewers re-checked `75a52b2`: every finding resolved, nothing new at medium or above. New lows: `data:guard` read one page of accounts (it pages now; fixtures test passes); the operator's name in audit `details.before` needs FR-051 pseudonymisation (ticket 61 hand-off) | Low | Fixed / handed off |

Unresolved critical/high findings: **none**.

## t26-nominate-a-shop

Content: ticket 26 (`.scratch/atlas-v1/issues/26-nominate-a-shop.md`).
- `/add-shop`, `lib/nominations.ts`, and migration `20261031190000_nominations.sql`.
- The shadcn Textarea and Checkbox (CLI, restyled, on `/design-system`), and the shared `AlertBanner`.
- Integration and e2e tests; D-040.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), after the second-pass fixes, on the final tree | `pnpm check` 0 (97 unit; 1 lint warning in `tests/e2e/shop-profile.spec.ts`, from ticket 06, not this lane) · `supabase db reset` 0 · `pnpm test:integration` 0 (101) · `pnpm test:db` 0 (24) · `pnpm db:advisors` 0 (no unexpected findings) · `pnpm test:e2e` 0 (389 passed, 83 skipped) · `pnpm budget` 0 (`/add-shop` 194.4 kB, baseline added with `--update`; `/design-system` 208.4 kB within its limit) · `pnpm secrets:scan` 0 after the amend |
| Review | Two-axis `/code-review` of `c9d7cb6`, then a second two-axis pass on `70021d9`: findings and fixes below |
| Landed | By `but land t26-nominate-a-shop --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

| Finding | Axis | Severity | Fix |
|---|---|---|---|
| The acknowledgement mail could reach any address, 5 per IP an hour, with the visitor's shop name in the subject | Standards | High | 5 an hour per address (HMAC key, any client); fixed subject "We received your suggestion"; tested |
| Website check accepted IP literals (`127.0.0.1`, `0x7f.1`, `2130706433`, `169.254.169.254`, `[::1]`) | Standards | Medium | Named public host only (letters or punycode TLD), in code and in the table check; tested. Fetch-time SSRF checks handed to ticket 37 |
| An identical pending nomination was folded into the first (`repeat_count`), dropping its details | Both | Medium | Stored and linked (`possible_duplicate_of`), never merged; tested |
| The whole gazetteer was read for every post, before the rate limit, capped at 1000 rows | Standards | Medium | Read in pages, kept for 10 minutes per server instance |
| A ticked consent was lost after any error (React form reset, Radix initial state) | Standards | Medium | The checkbox remounts with what was sent; e2e |
| Checkbox touch target 24px | Standards | Medium | The label wraps the box: a 44px row; e2e measures it |
| Duplicate hint ignored the website domain; no zod; no S2 audit event | Spec | Medium | Same-host hint (published only), a zod schema, `submission.created` audit event (actor `public`); tested |
| Code checks weaker than the table checks (`!!`, emoji, `localhost.`, long encoded URLs) | Standards | Low | Code points, non-empty name key, URL cap 2048 in code and table; tested |
| "Nothing appears in the atlas until then" read as a promise of inclusion | Spec | Low | "Nothing about it is published unless an editor approves it." (page and mail) |
| No focus target on the thank-you; failures not logged | Standards | Low | The heading takes focus (e2e); each failure logs its step, never the input |
| FR-020 and FR-023 recorded as done | Spec | Low | Partial: moderation is ticket 32, fuzzy duplicates 37 |

Second pass (`70021d9`): no critical or high finding.

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| The acknowledgement body still carried the visitor's shop name to an unverified address; `+tag` addresses had separate limits | Standards | Medium | Fixed: no visitor text in the mail; the limit key drops `+tags`; tested |
| The duplicate hint and gazetteer read with the service role (ADR-0007 §1 "never for page reads") | Standards | Medium | Fixed: anon client, `public_shops` and `places`; the service role only writes and counts; docstring updated |
| An overridden hint left no trace for the editor (FR-022 "human decision") | Spec | Medium | Fixed: `hinted_shop_id`; a stale confirmation shows the hint again; tested |
| `.localhost`, `.local`, `.internal` hosts passed | Standards | Low | Fixed in code and table; tested |
| The hint used one of the 5 hourly attempts | Spec | Low | Fixed: the hint comes before the rate limit (public data) |
| Shared hosts (facebook.com …) gave false website hints | Spec | Low | Fixed: excluded until ticket 37's canonical URLs |
| Honeypot named `fax` could be autofilled | Both | Low | Fixed: `leave_blank`, labelled "Leave this field empty" |
| Transport failures and RPC errors not told apart in logs | Standards | Low | Fixed: each step logged, never the input |
| Checkbox label: repeated class string, `/design-system` demo used the old pattern, weight and size differed from `.check` | Standards | Low | Fixed: one `checkboxLabel` in `lib/field-control.ts`, used by the form and the demo |
| `take_nomination_slot(ip_key)` also takes mail keys | Standards | Low | Fixed: parameter `key` |
| Authenticated privacy test never asserted the sign-in; RPC tried as anon only | Spec | Low | Fixed |
| FR-022 not marked partial; stale test header | Spec | Low | Fixed |
| A failed audit insert only logs | Spec | Low | Kept: the nomination is in; the log tells operations |
| Rows in `nomination_requests` stay until the next request | Spec | Low | Kept: the scheduled purge is ticket 61 (hand-off) |
| Same-name query unpaged (1000-row cap per place); place matched by name | Standards | Low | Kept, `ponytail:` comment: no municipality has 1000 published shops; ticket 37 adds proximity |
| `x-forwarded-for` parsing and the HMAC helper repeat sign-in's; `minutesText` sits in `alert-banner.tsx` | Standards | Low (judgement) | Kept: two short call sites; extract when a third appears |
| The acknowledgement mail is beyond the ticket's In list | Spec | Low | Kept: the owner asked for a nomination template (D-037 §2) |

## t46-press-kit

Content: ticket 46 (`.scratch/atlas-v1/issues/46-press-kit.md`).
- `/press` from `content/pages/press.md`; `components/press/logo-downloads.tsx`; `lib/press.ts`.
- Approved logo copies in `public/brand`; 4× lockup exports in `docs/brand/logo/png`; logo-ground tokens.
- Unit and e2e tests.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), after the review fixes, on the final tree | `pnpm check` 0 (123 unit; 1 lint warning in `tests/e2e/shop-profile.spec.ts`, from ticket 06) · `pnpm test:integration` 0 (101) · `pnpm test:db` 0 (24) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (402 passed, 92 skipped) · `pnpm budget` 0 (`/press` 195.9 kB, baseline added with `--update`; no other baseline changed) · `pnpm secrets:scan` 0 · visual check of `/press` at 1440 light and dark and 390 light and dark (screenshots in the session scratchpad, not tracked) |
| Review | Two-axis `/code-review` of `eb61f3a`: no critical or high finding; findings and outcomes below |
| Landed | By `but land t46-press-kit --yes` after `but pull --check`; the next lane records the landed commit in STATUS |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| "Social kit" mostly missing but FR-044 marked done | Spec | Medium | FR-044 partial; share images handed to ticket 45 |
| The facts left out licensed imports and their "not checked by us" label | Spec | Medium | Added: imports, their label, and how they name source and date |
| The 4× lockups are new renders, counted as approved by the lane itself | Spec | Medium | Kept, recorded as D-041 for the owner's confirmation (same generator and geometry), with the one-line removal path |
| Press strings missing from COPY.md | Standards | Medium | COPY §9 "Press page details" row, Claude's draft |
| Card class repeated (sign-in form and press cards); editorial heading style copied | Standards | Medium | `panel` in `lib/surface.ts`, used by both; `sectionHeading` exported by the editorial renderer |
| Logo-ground tokens without owner sign-off or a test | Standards | Medium | D-041 (owner may veto); `tokens.test.ts` keeps them fixed at the light paper and ink |
| No reversed or 24-grid small mark; "reversed on red" overstated LOGO-SPEC | Both | Low | Small mark: 24 grid (preview at 24px), 16 grid and reversed; "on red, the reversed mark only" |
| Logo rules incomplete (lockup ≥ 120px, 25–31px, small-mark clear space, beyond the tick ends) | Spec | Low | Added |
| One-sentence description unlabelled | Spec | Low | Marked as Claude's draft in COPY §9 |
| Preview data and switches in the component; `format` name clash; key union restated; e2e count hard-coded; eyebrow duplicated the footer label | Standards | Low | Preview size in `LOGO_FILES`; `fileLabel`; keys typed from the catalogue; count from `LOGO_FILES`; eyebrow uses `footer.press` |
| Ticket status `done` before landing | Spec | Low | Kept: the lane records the landed state, as earlier lanes do; landing is the last step |
| `export-png.mjs` does not check lockup sizes; 4× rows repeat the 1× rows | Standards | Low | Kept: `tests/unit/press-kit.test.ts` checks every listed size |
| Two placeholders replaced without `around()` | Standards | Low | Kept: `around()` splits at one name for elements; this is text |

## wave-3-close

Content: STATUS records for the landed wave (t46's landed commit `987e457`, next tickets, blockers). Markdown only.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1) | `pnpm format:check` 0 · `check-tickets.py` 0 · `pnpm secrets:scan` 0 |
| Review | Records only, no code. Facts checked against `git log main` (all six commits on main) and the ticket graph (08, 09, 16, 73 have every blocker done) |
| Landed | By `but land wave-3-close --yes` after `but pull --check` |

## gitbutler-guard

Content: the owner's request (2026-10-31) to investigate raw git-index writes and strengthen the GitButler instructions. A PreToolUse hook (`.claude/settings.json`, `scripts/hooks/guard-git.mjs`, `tests/unit/guard-git.test.ts`); CLAUDE.md "Version control"; an ADR-0002 amendment (root cause: a six-command denylist and no enforcement).

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), final tree | `pnpm check` 0 (216 unit, of which 93 guard cases) · the hook end to end: a write exits 2 with the message, `GIT_OPTIONAL_LOCKS=0 git log` exits 0; proven live in this session (`git prune --dry-run` was blocked before it ran) · `pnpm test:e2e` 0 and `pnpm secrets:scan` 0 on the combined wave-4 tree |
| Review | Two-axis `/code-review`, then a second standards pass on the rewrite; findings below |
| Landed | By `but land gitbutler-guard --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| Ordinary commands got through: shell keywords (`do`, `then`), `{ }`, `!`, `$(…)` in double quotes, `git -C $(…) add`, `timeout`, `find -exec`, wrapper options (`xargs -n 1`, `sudo -u`), `bash <<EOF` | Standards | High | Every `git` word is checked; substitutions and shell-fed heredocs are checked recursively; 43 new cases |
| An apostrophe in a `$(cat <<'EOF' …)` commit body hid the rest of the command; a `)` before a backtick in a body blocked a legitimate commit | Standards (pass 2) | High | Substitutions are parsed recursively by the same shell parser (heredocs inside them included), not matched by counting quotes |
| Unquoted heredoc bodies not expanded; shells behind wrappers (`xargs sh -c`, `timeout bash -c`, `bash -ce`) not checked; `config --unset` read as a read; the locks check a substring test | Standards (pass 2) | Medium | All fixed and tested; the locks check is per invocation (assignment, `export`, `env`, `--no-optional-locks`) |
| The main-module check failed open on a path with a space or a symlink | Standards | Medium | The repo's `realpathSync` idiom, inside a try |
| A bare `git status` / `git diff` can refresh the index | Both | Medium | Blocked without `GIT_OPTIONAL_LOCKS=0`; also `describe --dirty` |
| The ADR called the wave-2 event a write; the amendment's status overstated the owner's approval | Spec | Medium / Low | Reworded: wave 2 was a misreading, wave 3 a real write; "recorded by Claude, the owner may change it" |
| Docs overclaimed what the hook covers | Both | Medium | CLAUDE.md and the ADR describe the exact rule and its limits |
| Read-only commands blocked (`ls-remote`, `cherry`, `range-diff`, `fsck`, `format-patch`, `symbolic-ref --short`, `tag --sort`, `config <key>`, `--help`, `clone` to another directory) | Standards | Low | Allowed |
| The read-only list repeated in three places | Standards | Low | CLAUDE.md and the stderr message point to the hook's lists |
| Text piped into a shell, script files, `git init` elsewhere, `man git commit` unquoted | Standards | Low | Kept as documented limits or harmless blocks |

## e2e-skips-lint

Content: the owner's request (2026-10-31) to inventory the 92 skipped e2e tests, name the ones that must run before launch, and fix the remaining lint warning. `docs/review/E2E-SKIPS.md`; `oncePerEngine()` in `tests/e2e/helpers.ts`, so the S7 client-navigation test now also runs on WebKit and Firefox; the `shop-profile.spec.ts` lint warning; hand-offs to tickets 64 and 66.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), combined wave-4 tree | `pnpm check` 0 (lint: no warnings) · `pnpm test:e2e` 0 (404 passed, 92 skipped: S7 now passes on Chrome, WebKit and Firefox) · `pnpm budget` 0 · `pnpm secrets:scan` 0 |
| Review | Two-axis `/code-review`; findings below |
| Landed | By `but land e2e-skips-lint --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| The hand-off said tagging S7 `@journey` would run it on WebKit and Firefox, but `once()` skips every other project | Both | Medium | Fixed in code instead: `oncePerEngine()`, and S7 passes on all three engines |
| "Plain HTTP checks" was not true of the browser-based once-only tests | Standards | Low | Reworded |
| Ticket 66 co-owns the staging run but had no note; the ticket 64 note left out the favicon, chrome-link and press checks | Standards | Low–medium | Both tickets now list every once-only check |

## owner-wave-4-rulings

Content: the owner's rulings of 2026-10-31. D-038 to D-041 approved; D-037 conditional acceptance; taxonomy rulings (D-035) in the decision pack §0 and applied to drafts only: group `cutting` ("Cutting & finishing") with `die_cutting` and two new inactive drafts, `digital_contour_cutting` and `kiss_cutting`; `uv_print` relabelled "UV inkjet"; `gravure` relabelled "Rotogravure"; spec §3 finishing list; ticket hand-offs (03, 13, 19); STATUS's open decisions. No definition approved; nothing synced to production.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), combined wave-4 tree | `pnpm check` 0 · `pnpm test:integration` 0 (taxonomy sync 18) · `pnpm content:sync` 0 locally (demo mode) · `check-tickets.py` 0 · `pnpm test:e2e` 0 · `pnpm secrets:scan` 0. The production-mode taxonomy check still refuses the five active unapproved drafts, as intended |
| Review | Two-axis `/code-review`; findings below |
| Landed | By `but land owner-wave-4-rulings --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| The pack's `die_cutting` entry still proposed including kiss and contour cutting, with their aliases, "Recommended: yes" | Spec | High | Rewritten as die-only; the aliases moved to the new terms |
| The two new drafts were missing from the pack's table and entries; the pack still said 34 terms and "changes no YAML" | Both | Medium | Rows 35 and 36, §3 entries with the definition text, counts and §1 updated (36 terms) |
| `laser_cutting` was put in the cutting group without a ruling | Spec | Medium | Removed from the group; its overlap with "digitally controlled cutting without a physical die" is open in decision 9; the contour draft no longer narrows to "a blade" |
| The pack still implied the 19 drafts could be approved as written | Spec | Medium | "Drafted, wording review pending"; decision 12 says the owner reviews the wording first |
| A group goes public with its first approved member, without a definition | Spec | Low | Ordering rule in §0 and ticket 03: group definitions and approval first |
| Spec §3's finishing list lacked the new ids | Spec | Low | Added with the ruling's reference |
| STATUS still listed D-041 and the old D-037 question as open | Spec | Low | Updated |
| The FR alias in the pack and the YAML differed | Standards | Low | Aligned ("impression jet d'encre UV") |
| The taxonomy test lists every group; "Cutting & finishing" holds only cutting terms | Standards | Low | Kept: explicit test; the label is the owner's wording |

## d037-hosted-verification

Content: the owner's D-037 conditional acceptance (2026-10-31): verify the hosted authentication architecture before accepting the residual. `scripts/auth-verify.ts` (`pnpm auth:verify`), new sign-in integration tests, docs/AUTH.md "Hosted verification" with the release checklist. After the first review the design changed (pure hardening, no product change):
- Supabase Auth's public endpoints are closed with Cloudflare's always-fail test secret (locally and in the hosted checklist), not by a second "undeployed" widget. The `/otp` existence check is unreachable for every client.
- A send-email hook (`20261031200000_discard_auth_email.sql`, `[auth.hook.send_email]`) discards all of Supabase Auth's own mail. A signed-in account could otherwise make GoTrue mail any address (email-change confirmations), as observed locally.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), final tree | `pnpm check` 0 (216 unit) · `pnpm test:integration` 0 (104) · `pnpm test:db` 0 (24, incl. the function allowlist) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (404 passed, 92 skipped) · `pnpm budget` 0 · `pnpm auth:verify` exit 0 (29 checks, 0 failed, 2 skipped by design locally) · local runs with Cloudflare's `2x` and `3x` test secrets: 21/21 probes refused each (docs/AUTH.md table) · `pnpm secrets:scan` 0 · the hosted checklist: **PENDING** (needs the hosted project) |
| Review | Two-axis `/code-review`, then a second two-axis pass on the revised design; findings below |
| Landed | By `but land d037-hosted-verification --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| The "undeployed widget" did not hold: hostname rules don't stop automated solvers, and GoTrue checks only `success` | Spec | Medium | Replaced by the always-fail secret; no token passes |
| "GoTrue never sends mail" was false: `PUT /auth/v1/user` (email change) and `/reauthenticate` mail any address for a signed-in account | Spec | Medium | Send-email hook discards it; integration test; documented |
| The harness could probe a misconfigured project (creating accounts, sending mail) and could end "0 failed" on a mistyped hosted run | Standards | Medium | Preflight abort; explicit target; no fallbacks; hosted inputs required |
| Release-gate docs (ticket 66, STATUS, AUTH.md) still described two widgets | Spec (pass 2) | High | Rewritten; the checklist confirms the secret value by hand, since the harness cannot read it |
| Claims beyond the evidence (Supabase per-IP limits; "auth:verify checks the settings"; the replay test; irreproducible rows) | Both | Medium / Low | Removed or reworded; commands and exit codes recorded; how to get a fresh `/login` token |
| `/invite` not probed; `AUTH_VERIFY_SPENT_TOKEN` documented but unused; a redundant replay test case | Standards | Low | Probed; removed; removed |
| `lib/db/types.ts` not regenerated for `discard_auth_email` | Standards | Low | No code calls it; ticket 08's lane regenerates the types |

## t08-explore-list

Content: ticket 08 (`.scratch/atlas-v1/issues/08-explore-list-neutral-ranking.md`). `/explore`: server-side place search with ADR-0005 ranking (`20261031210000_discovery_ranking.sql`: `ranking_reader`, `shop_ranking_source`, `expected_distance_factor`, `ranking_distance_m`, `search_shops`), `lib/discovery`, branded directory cards, the empty state, the 404 search form; works without JavaScript. ADR-0007 amendment and security-review addendum for the new role.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1), final tree | `pnpm check` 0 (234 unit) · `pnpm test:integration` 0 (111) · `pnpm test:db` 0 (30, incl. the f(u) oracle and the `ranking_reader` pins) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (470 passed, 100 skipped: the 8 new skips are in E2E-SKIPS.md) · `pnpm budget` 0 (`/explore` 192.4 kB) · `pnpm secrets:scan` 0 · visual check at 1440 light, 390 dark and 1280 without JavaScript |
| Review | Two-axis `/code-review` of `cdd01e1`; findings below |
| Landed | By `but land t08-explore-list --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| Search unbounded: `.in()` over every id fails at about 300 shops (414); `max_rows` truncates silently | Spec | High | `search_shops` returns at most 50 rows with the total (FR-046); capabilities are read in pages; integration test for the cap |
| Search results cached with no invalidation: a suppressed listing stays listed up to an hour (FR-048) | Standards | High | Not cached until ticket 25 adds invalidation; the gazetteer stays cached with a `places` tag |
| `ranking_reader` attributes and writes not pinned; no security-review record | Standards | Medium | pgTAP pins; ADR-0007-SECURITY-REVIEW addendum |
| Gazetteer pager and capability mapping duplicated | Standards | Medium | `lib/gazetteer.ts` and `toShopCapability`, shared with nominations and the profile |
| Zero state untested; Clear filters pointless without a query; no Add a shop | Both | Medium | `NoResults` component with a unit test; Clear filters only with a query; Add a shop (COPY §5) |
| "{n} shops match" overclaims when nothing filters | Spec | Medium | "{n} shops listed", plus "Showing the nearest {shown}" past the page (COPY draft) |
| Place search lists every shop (no radius) | Spec | Medium | Kept: FR-011 makes the place an anchor ("distance to the search anchor"); the radius facet is ticket 71. Reported to the owner |
| `ranking_reader` deviates from ADR-0007's "owned by projection_reader" | Spec | Medium | Needed so projections still cannot read stored points (pgTAP test 12); ADR amendment and security review recorded; reported to the owner |
| The 404 page lacked the search form and Explore link (ticket 01 hand-off); no no-cookie check on `/explore` (ticket 07 hand-off) | Spec | Medium / Low | Both done and tested |
| Demo distances from synthetic points unlabelled; `hidden` shown as city level; tracking parameters reported as malformed; no canonical link | Spec | Low | "demo position"; its own line; ignored; canonical `<link>` in metadata (a redirect cannot reach a no-JS visitor once the shell has streamed) |
| Loading state without `aria-busy`/spinner, stuck after back navigation | Both | Low | COMPONENT-STATES §1 state; reset on `pageshow` |
| Name key untrimmed and locale-collated; raw sizes in `globals.css`; hand-written enum type | Standards | Low | `trim(...) collate "C"`; tokens; enum from `Database` |
| An exact listing without a point would sort last | Standards | Low | Handed to ticket 25 (publishing check); a table constraint broke draft fixtures |
| Invariance test did not check its writes | Spec | Low | Checked |

## t09-shop-profile

Content: ticket 09 (`.scratch/atlas-v1/issues/09-shop-profile-complete.md`). The complete public profile: masthead with catalogue number, breadcrumb, the two signals (owner claim; capabilities reviewed), the capability sheet with §6 label notes and the provision legend, Products & clients, Sources & freshness, contact with permission and provenance, the photo placeholder, absolute canonical and Open Graph URLs, honest `LocalBusiness` JSON-LD. Migration `20261031220000_profile_projection.sql`; D-042; ADR-0007 security-review addendum.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude), final tree | `pnpm format:check` 0 · `pnpm typecheck` 0 · `pnpm lint` 0 · `pnpm test` 0 (243 unit) · `pnpm test:integration` 0 · `pnpm test:db` 0 (38, incl. `profile_projection.test.sql`) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (536 passed, 100 skipped, all in E2E-SKIPS.md) · `pnpm budget` 0 (`/shops/[slug]` 197.4 kB) · `pnpm secrets:scan` 0 · visual check of the 1440 screenshot against the approved design |
| Review | Two-axis `/code-review` of the first commit, then a second two-axis pass on the fixed tree (`0b95714`); findings below. No critical or high finding is open |
| Landed | By `but land t09-shop-profile --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| Canonical and `og:url` resolved against localhost | Spec | High | `metadataBase: siteUrl()`; `siteUrl()` throws when `NEXT_PUBLIC_SITE_URL` is missing; e2e asserts the absolute URLs |
| Evidence notes were hover tooltips, which do not open on touch | Spec | High | Popover from a button (click, tap, Enter; Esc returns focus), tested on all 12 projects; D-042 |
| Catalogue numbers had gaps from drafts | Standards | Medium | Numbered by trigger on first publish; pgTAP (draft, first publish, publish again) |
| Contact details shown without recorded permission or provenance | Spec | Medium | `contact_permission_on` and `contact_source`; the projection shows email and phone only with both; pgTAP and e2e (D01 shown, D07 private) |
| Note copy, then the §6 labels and "Not provided", outside the message catalogue | Standards | Medium (both passes) | All in `messages/en.json` (`evidence.*`, `profile.notProvided`) |
| Design gaps: signal icons, the reviewed text naming checked capabilities, the claimed note, the photo mark | Spec | Medium | Built |
| Popover content had no accessible name; its look differed from the approved ink-fill tooltip | Standards (pass 2) | Medium | `aria-label` on the content (e2e finds the dialog by name); ink fill; docs/02 and COMPONENT-STATES §4 note the popover (D-042) |
| New projection columns without the ADR-0007 security review | Standards (pass 2) | Medium | Addendum in `docs/review/ADR-0007-SECURITY-REVIEW.md` |
| No database test for the numbering trigger or the contact gate | Standards (pass 2) | Medium | `supabase/tests/profile_projection.test.sql` (8 tests) |
| Breadcrumb hand-written | Standards (pass 2) | Medium | shadcn Breadcrumb from the pinned CLI, branded ("/" separator, tokens, no `role="link"` on the current page), on `/design-system` |
| "Sources & freshness" dated log missing (COMPONENT-STATES §4) | Spec (pass 2) | Medium | `evidenceLog`, from recorded dates only; unit and e2e |
| The reviewed text said "the rest are …" when every capability is checked | Spec (pass 2) | Low | The second sentence only when some are unchecked |
| `og:title` differed from COPY §10 | Spec (pass 2) | Low | `{Shop}: {City} · Print Shop Atlas` |
| Backfill order not guaranteed; D-042 "no gaps" overclaimed | Both (pass 2) | Low | `row_number()` by creation, then `setval`; D-042 says a failed publish can skip a number |
| `PROFILE_EVIDENCE` also rewrote the ticket 01 screenshots | Standards (pass 2) | Low | Ticket 09 uses `PROFILE09_EVIDENCE` |
| Checked-capability filter duplicated in the page | Standards (pass 2) | Low | `reviewSignal` returns the names |
| Minimum order, Languages and shop type rows of the approved design | Spec (pass 2) | Low | No schema field yet: noted in the ticket for the owner-edit tickets, never guessed |
| Catalogue number not a component; `underlineLink` repeats link classes; contact regexes in the page; two template helpers | Standards (pass 2) | Low | Kept: one use each today; the share image (ticket 45) is the second user of the number and extracts it then |
| `siteUrl()` accepts `http://localhost:3000` in a production build | Spec (pass 2) | Low | Release gate (ticket 66) checks the production value |

## t16-editor-mfa-admin

Content: ticket 16 (`.scratch/atlas-v1/issues/16-editor-mfa-admin-shell.md`). Supabase MFA (TOTP) on; one server check for every `/admin` page, Server Action and Proxy decision (`lib/auth/staff.ts`, `lib/auth/staff-access.ts`): role, a TOTP factor registered with an operator's one-time set-up code, `aal2`, a sign-in under 12 hours old. Proxy: 404 for non-staff, 403 (the branded refusal page fetched from the configured origin) for staff without a factor, sign-out after 12 hours. `/admin` shell, `/admin/mfa` (set-up code, QR, first code; finish a factor added without a code; the sign-in challenge). Migration `20261031230000_staff_factors.sql`; `pnpm roles setup-code` and `reset-mfa`; account audit events; fixture TOTP secret. D-043; ADR-0007 amendment; security-review addendum.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1, workspace with this lane and `t24-share-profile` applied), final tree | `pnpm format:check` 0 · `pnpm typecheck` 0 · `pnpm lint` 0 · `pnpm test` 0 (248 unit) · `pnpm test:integration` 0 (118) · `pnpm test:db` PASS (50, incl. `staff_factors.test.sql`) · `pnpm db:advisors` 0 · `pnpm test:e2e` 0 (563 passed, 127 skipped: the 27 new ones in E2E-SKIPS.md) · `pnpm budget` 0 (new baselines for `/admin`, `/admin/mfa`, `/admin/forbidden`) · `pnpm secrets:scan` 0 |
| Review | Two-axis `/code-review` of the first commit (`47f57be`), then a second two-axis pass on the revised design (`9c5baf0`); findings below. No critical or high finding in either pass |
| Landed | By `but land t16-editor-mfa-admin --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| Whoever holds the mailbox could enrol first (before the person, after a reset or a self-removal), or enrol straight through Supabase Auth; only an accepted residual covered it | Spec | Medium-high | One-time set-up codes handed over outside email: a factor counts only once `register_staff_factor` registers it with the code (pgTAP, integration, e2e); self-service removal dropped; reset issues a new code. The mailbox path needs no accepted residual |
| Factor changes made straight through Supabase Auth were not audited | Spec | Medium-high | Trigger on `staff_factors` audits registration and removal, whoever makes them (Supabase Auth's removals through a narrow insert policy). Codes typed straight against Supabase Auth's API stay unaudited: documented in D-043, and such a factor still cannot be registered |
| The 403 fetch trusted the Host header's port | Both | Medium / Low | URL from `NEXT_PUBLIC_SITE_URL`; the e2e build serves and tests on that origin (:3100) |
| A request header skipped Proxy for the refusal page | Standards | Low | Removed; `/admin/forbidden` renders only for staff without a factor |
| Non-staff learned that the admin area exists (docs/03) | Standards | Low | Signed-out and no-role visitors get the ordinary 404 on every `/admin` path (e2e) |
| Actions answer "failed", not 403; no shared guard; no admin RPC rule | Spec | Medium | Kept: a Server Action has no HTTP status (as D-040); each calls `readStaffSession`; no admin RPC exists, and tickets 25, 32 and 39 carry the rule |
| Ticket marked done before review, STATUS and LANE-LOG | Both | Medium | Records written in the lane before landing; the ticket's evidence rewritten after the second pass |
| Self-service factor removal not asked for, and it reopened the mailbox window | Spec | Medium | Dropped; replacing an authenticator is the admin's reset |
| Proxy fetching its own page is a change to ADR-0007's model | Standards | Medium | Dated ADR-0007 amendment and security-review addendum |
| Form errors were bare alerts, not the COMPONENT-STATES §6 banner | Standards | Medium | `AlertBanner` |
| The verified-TOTP filter repeated in four places | Standards | Medium | `readStaffSession` returns `factor` and `pendingFactor` |
| Every sign-in audited, owners included (docs/05 minimisation) | Spec | Low | Staff sign-ins only |
| `getUser` twice per admin request; `staff()` name; `.env.example` said TOTP off; `AccountEvent` list | Standards | Low | One `getUser` in Proxy; `currentStaff`; updated; trimmed to the app's events |
| 12-hour sign-out not tested end to end | Spec | Low | Kept: the decision is unit- and integration-tested; Proxy's branch is three lines |
| `/admin` uses the public header and footer | Spec | Low | Kept: one design system (CLAUDE.md); the admin is isolated by route, check and noindex |
| A failed role query reads as "no role" | Standards | Low | Kept: fails closed (404 now, so it reveals nothing) |
| *Second pass* | | | |
| An unregistered factor added at AAL2 beside the registered one would still open `/admin` (its codes also put `totp` in `amr`) | Spec | Medium | Any unregistered verified factor blocks access until registered or reset (unit, integration); `max_enrolled_factors = 1` (integration: refused even at AAL2) |
| The non-staff 404 carried admin-only headers | Spec | Medium | The 404 is returned before those headers are set; e2e compares with a missing page's headers |
| Field errors were not linked to their fields | Standards | Medium | `AlertBanner` takes an `id`; invalid fields point to it with `aria-describedby` |
| Issuing a set-up code wrote no audit event, and a re-issue overwrote who issued it | Standards | Medium | `mfa.setup_code_issued` in the same transaction |
| Admin pages copied the `SystemPage` layout | Standards | Medium | They use `SystemPage` |
| The code hash had two sources of truth (SQL and TypeScript) | Standards | Low-medium | `public.setup_code_valid` checks a code; TypeScript only checks the length |
| `audit_staff_factor()` kept default execute privileges; off-token `tracking-*` and `rounded-sm`; issuer literal; `AccountEvent` list; `grant` compared an untrimmed address | Standards | Low | Revoked; removed and `rounded-md`; `messages.brand.name`; trimmed list; trimmed |
| No keyboard path in the admin e2e | Spec | Low | The set-up code is submitted with Enter |
| D-043 called the change residual-free while listing residuals; set-up codes go beyond FR-053 | Spec | Low | Residuals listed plainly (direct Auth API actions unaudited, preview origin, 404 during outages); the owner asked to confirm the set-up-code step |
| The seed's U-ADMIN factor has a public TOTP secret | Spec | Low | Ticket 66 hand-off: keep `seed.sql` away from production and branches (extend ticket 06's guard) |
| `getClaims` falls back to `getUser` with HS256 keys (two Auth calls); staff opening `/admin/forbidden` directly get 200; no test fails if a future action skips the check | Both | Low | Kept: correct, admin-only traffic; the page says what the 403 would; hand-offs in tickets 25, 32 and 39 |

## t24-share-profile

Content: ticket 24 (`.scratch/atlas-v1/issues/24-share-profile-link.md`). "Share this profile" on the profile: Copy link (canonical URL, `lib/toast`), Share… only where `navigator.share` exists (quiet on cancel), a text-only card of real fields, and a masthead "Share" link to the panel.

| Field | Value |
|---|---|
| Checks (2026-10-31, Claude, Node 24.14.1, workspace with this lane and `t16-editor-mfa-admin` applied), final tree | Same run as t16's final checks: `pnpm format:check` 0 · `pnpm typecheck` 0 · `pnpm lint` 0 · `pnpm test` 0 (248 unit, incl. `share-text.test.ts`) · `pnpm test:integration` 0 · `pnpm test:e2e` 0 (563 passed, 127 skipped; `share.spec.ts` on all 12 projects, no new skips) · `pnpm budget` 0 (`/shops/[slug]` 198.0 kB) · `pnpm secrets:scan` 0 |
| Review | `/code-review` by one review agent reporting the Standards and Spec axes separately (a small lane; the skill's two parallel agents were not used); findings below. No critical or high finding |
| Landed | By `but land t24-share-profile --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| Ticket marked done before STATUS and LANE-LOG; `## Comments` twice | Standards | Medium | Records written in the lane; one heading |
| The approved phone design's sticky Website/Share bar has no owner | Spec | Medium | Handed to ticket 45, with the share images |
| "In-house: Digital" read as fact, without the evidence label (docs/04, COPY §1) | Spec | Low | "Reported in-house: …", "Reported outsourced: …"; the linked profile carries each label |
| Share title without "· Print Shop Atlas" (COPY §10); help text and new strings not in COPY | Spec | Low | Title per §10; help "Made only from public listing data."; strings recorded in COPY §7 as Claude's draft |
| Panel order differed from the design (contact → photos → share) | Spec | Low | Reordered |
| `"use client"` over the whole panel | Standards | Low | Only the buttons (`share-buttons.tsx`) |
| Process/finishing filter repeated; `kind: string`; `shareText` returned more than text; `share.short` vague | Standards | Low | The page passes the sheet; typed from `ShopCapability`; `sharePayload`; `share.masthead` |
| The catalogue-number extraction promised for ticket 24 (ticket 09 log) | Spec | Low | Moved to ticket 45, the share image |
| Canonical URL built in three places; `justify-start` repeated; default button size where the design has small | Standards / Spec | Low | Kept: one each today; 44 px touch targets need the default size on phones |

## neon-migration

Content: tickets 79–84, 86 and 87 (`.scratch/atlas-v1/issues/79-…87-*.md`), owner decision D-044 (ADR-0008). Supabase replaced by Postgres 17 + PostGIS (Neon in hosted environments, Docker locally) reached only by the server through least-privileged login roles (`atlas_public`, `atlas_app`, `atlas_operator`; `projection_reader` and `ranking_reader` unchanged), and Supabase Auth by self-hosted Better Auth 1.7.10 with no HTTP handler mounted; staff TOTP MFA is the app's own and keeps every D-043 rule. Local and CI stack: Docker Compose (Postgres + PostGIS + pgTAP, Mailpit). No hosted Neon check has run: ticket 88 waits for the owner's Neon organisation; ticket 85 waits for the owner's answer on hosted Supabase data (none on record).

| Field | Value |
|---|---|
| Commits | `bc0291b` (79) · `3ac02ee` (80) · `90b9663` (81) · `abd26ec` (82) · `ee3d945` (83, 84) · `ba092ab` (86) · `e7fc337` (87, 88 runbook, 85 on hold) · review fixes (this entry's last commit) |
| Checks (2026-11-01, Claude, Node 24.14.1, workspace with only this lane applied; the owner's uncommitted `neon.ts` makes `format:check` and `typecheck` report that one file) | `pnpm db:reset` 0 · `pnpm test:db` PASS (51 pgTAP) · `prettier --check` only `neon.ts` · `pnpm typecheck` 0 errors outside `neon.ts` · `pnpm lint` 0 · `pnpm test` 0 (253 unit) · `pnpm contrast` 0 · `pnpm test:integration` 0 (108, incl. the link-expiry test added after the run of the other gates) · `pnpm test:e2e` 0 (564 passed, 136 skipped, as E2E-SKIPS) · `pnpm secrets:scan` 0 · `pnpm budget` 0 · `pnpm auth:verify` against a local production build 13/13 (before the review fixes, ticket 86) |
| Fresh copy (ticket 86) | The lane's files without `neon.ts`, `node_modules`, `.next` or `.env.local`, in an empty directory: `pnpm install --frozen-lockfile` 0 · `pnpm bootstrap` 0 · `pnpm check` 0 · `pnpm test:integration` 0 · `pnpm test:db` 0 · `pnpm test:e2e` 0 · `pnpm budget` 0; `gitleaks dir` hits only Next's per-build keys in `.next/` and the generated `.env.local` (untracked) |
| Hosted | **None run.** Neon project, hosted pgTAP, `auth:verify` on a deployment, SMTP and Turnstile: PENDING (ticket 88, docs/review/NEON-CUTOVER.md, docs/AUTH.md "Verification") |
| Review | Two-axis `/code-review` (`e36d6af...e7fc337`, parallel Standards and Spec agents); findings below. One high (Standards), fixed; no critical. Re-checked after the fixes with the full gates above |
| Landed | By `but land neon-migration --yes` after `but pull --check` |

| Finding | Axis | Severity | Outcome |
|---|---|---|---|
| `atlas_app` could delete accounts (the cascade drops roles and memberships) and change an account's address | Standards | High | Grants cut to what Better Auth uses: no DELETE on `auth."user"` or `auth.account`, UPDATE only on `name`, `emailVerified`, `image`, `updatedAt`; pgTAP pins the columns |
| A cold Better Auth instance checks its schema even without a cookie, so after a restart during an outage an anonymous `/admin` request got 503 (found while testing the D-046 finding) | Spec | Medium | `readStaffSession` answers "signed out" without any lookup when no session cookie is present; integration test with a broken database and a Proxy test (503 with a session, the ordinary 404 without) |
| D-046: a signed-in non-staff account gets 503 on `/admin` during an outage; the Proxy comment said the whole site answers 503 then | Both | Medium | Kept and documented as a residual in D-046: roles live in the database, so staff status cannot be read during an outage; profiles answer 503 then too. Comment corrected; ADR-0007's old "404 during outages" line marked as changed by D-046. Owner may rule otherwise |
| `atlas_app` registers a factor with a direct UPDATE; its policies are `using (true)` | Standards | Medium | Kept: the app role writes Better Auth's tables and `staff_step_ups`, so its credential already equals sign-in as anyone; a definer function would not change that. ADR-0008 now says what the grants guarantee for `atlas_app` and that `DATABASE_URL_APP` is as sensitive as `BETTER_AUTH_SECRET`; docs/03's RLS sentence corrected |
| An address mismatch on the confirm page signed out the request's own session, not the one the link had just started | Spec | Low | Signs out with the cookie the link issued; integration test asserts no session remains (red, then green) |
| The atomic TOTP guard (`last_used_step`) had no test | Spec | Low | `spendCode` moved to `lib/auth/staff.ts`; integration test: two racing requests with one code, one succeeds, a stale read fails; fails when the guard is removed |
| ADR-0008 said the handler is mounted with paths disabled | Standards | Low | "No Better Auth HTTP handler is mounted at all" |
| Missing `ABUSE_HMAC_SECRET` showed "too many tries" at `/admin/mfa` | Standards | Low | Throws, like a missing `MFA_ENCRYPTION_KEY` (fails closed) |
| Client-IP parsing and HMAC fingerprints copied three times | Standards | Low | One `lib/abuse.ts` (`clientIp`, `fingerprint`) |
| Test pools lacked the TIMESTAMP parser; `type Role` held URL names; `otpauthUri`'s default issuer | Standards | Low | Added; `PoolUrl`; issuer required (the app passes `messages.brand.name`) |
| `staffAccess` modelled Supabase's `aal`/`amr` claims, faked by `staff.ts` | Standards | Low | Takes the session's sign-in time and its step-up; same rules, unit tests rewritten (found before the review, ticket 87) |
| Ticket 86 lacked its evidence and LANE-LOG entry | Spec | Medium | Ticket comments and this entry |
| `@neon/config` and `@neon/env` are installed but imported by nothing in the lane | Spec | Low | Added by the owner's `neon init` with the uncommitted `neon.ts`; kept for the owner, flagged in the report |
| Neon organisations and project names were listed before the owner confirmed "Ella" is not PREPTA's | Spec | Low | Read-only listing of names only (no database, branch or setting opened or changed); recorded in NEON-MIGRATION and the report; nothing is created until the owner names the organisation |
| Ticket 85's script not written | Spec | Info | Deliberate: no hosted Supabase data on record; ticket `needs-info` |

Assertions changed or dropped with the move (ticket 86):

| Test | Change | Why |
|---|---|---|
| sign-in: the public Auth API answers alike; the public Auth endpoints refuse every CAPTCHA token; email-change and reauthentication mail discarded; the admin API answers only the service role | Dropped | They tested Supabase's public Auth API, which no longer exists. Replaced by HTTP probes that every Better Auth, REST, GraphQL and Supabase-style path answers 404 and creates nothing (`tests/e2e/sign-in.spec.ts`, `pnpm auth:verify`) |
| sign-in: a newly registered owner cannot change any listing through the API | Moved | `tests/integration/authorization.test.ts` scenario 5 and the app-role write refusals |
| sign-in: Proxy refreshes the session on `/login`; cookie-setting responses never cacheable | Dropped | Proxy no longer touches sessions (Better Auth sessions are database rows; only the confirm and sign-out actions set cookies, and Server Action responses are not cached); admin responses still assert `private, no-store` (e2e) |
| `staff-access` unit tests | Rewritten | Same rules over `signedInAt` and `steppedUp`; the pending-factor case is gone (one factor per account, only in our table) |
| `pnpm db:advisors` | Replaced | pgTAP: no SECURITY DEFINER owned by a role that bypasses RLS, RLS on every table, every function fixes its search path, per-role read, write and execute allowlists |

## neon-tooling

Content: owner ruling 2026-11-06 §4 (Neon dependencies) and §1 (organisation, D-048) for ticket 88. `neon.ts` formatted and commented (Neon Managed Auth off, 7-day TTL for throwaway branches), `@neon/config` kept as a dev dependency for the Neon CLI (`neon config plan` reports no changes on `main`), `@neon/env` removed (it injects the owner role's connection string, against ADR-0008's per-role URLs), `.neon` stays gitignored (organisation and project ids only). Runbook scope rewritten for the Prepta organisation.

| Field | Value |
|---|---|
| Commits | `f99f629`, `419cc64` |
| Checks | Final tree, below (`neon-tooling`, `auth-db-role` and `t88-neon-dev` applied together): `pnpm db:reset` 0 · `pnpm check` 0 (format, typecheck, lint, 254 unit, contrast) · `pnpm test:db` PASS (58) · `pnpm test:integration` 111/111 · `pnpm test:e2e` 0 (564 passed, 136 skipped as E2E-SKIPS; two earlier full runs each had one load-related timeout, fixed without changing an assertion) · `pnpm budget` 0 · `pnpm auth:verify` 13/13 against a local production build · `pnpm secrets:scan` 0 (71 commits) · `pnpm audit:deps` 0 (1 low, 1 moderate advisory; the gate fails on high) |
| Review | Two passes (one agent, both axes, with `auth-db-role`). First pass: "high" that the runbook named the Prepta organisation against D-044, the review predated the owner's ruling; resolved by recording it (D-048) and rewriting the scope; lows: neon.ts never applied by the runbook (now step 1 and 4), project name, Postgres major. Second pass: no finding |
| Landed | By `but land neon-tooling --yes` after `but pull --check` |

## auth-db-role

Content: owner ruling 2026-11-06 §5 (`DATABASE_URL_APP` privilege review) and §3 (accept the D-046 limitation), D-047, plus the hosted-branch tooling ticket 88 needed. Migration 0003: Better Auth's own login role `atlas_auth` (`DATABASE_URL_AUTH`); `atlas_app` loses schema `auth`. Migration 0004: `register_staff_factor` runs as the NOLOGIN owner `staff_registrar`, the only role that sets `registered_at`; `atlas_auth` trimmed to what magic-link sign-in writes. Migration 0005: `setup_code_valid` also runs as `staff_registrar` (the app never reads a code hash or deletes a code) and the replay guard cannot be pushed into the future. Tooling: `pnpm db:passwords`, `pnpm db:seed --fixtures-on <host>`, `content:sync --demo-on <host>`; `isLocal`/`targetHost` refuse a URL whose `host` parameter could redirect it; pgTAP takes role membership inside its rolled-back transaction (Neon's owner is no superuser).

| Field | Value |
|---|---|
| Commits | `2d07fee`, `2d70a18`, and the second-review commit (this entry) |
| Checks | Final tree, below: `pnpm db:reset` 0 · `pnpm check` 0 (format, typecheck, lint, 254 unit, contrast) · `pnpm test:db` PASS (58) · `pnpm test:integration` 111/111 · `pnpm test:e2e` 0 (564 passed, 136 skipped as E2E-SKIPS; two earlier full runs each had one load-related timeout, fixed without changing an assertion) · `pnpm budget` 0 · `pnpm auth:verify` 13/13 against a local production build · `pnpm secrets:scan` 0 (71 commits) · `pnpm audit:deps` 0 (1 low, 1 moderate advisory; the gate fails on high) |
| Review | Two passes. First: one high, fixed; second: no critical or high; findings below |
| Landed | By `but land auth-db-role --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| With `DATABASE_URL_APP`, an editor holding an admin's mailbox could clear the admin's factor (`registered_at` → null), delete it, insert their own sealed secret and register it without the set-up code; the ADR claimed this impossible | 1 | High | 0004: only `register_staff_factor`, as `staff_registrar`, sets `registered_at`; pgTAP: the app can neither unregister, register nor insert a registered factor, and the function's owner and SECURITY DEFINER are pinned |
| The app role could still read set-up code hashes (offline guessing within 24 hours) and delete an operator's code | 2 | Medium | 0005: `setup_code_valid` runs as `staff_registrar`; the app has no right on `staff_enrolment_codes` (pgTAP) |
| Role-attribute and membership tests left out `atlas_auth` (a console-created role with more rights would pass) | 1 | Medium | Both tests list `atlas_auth` and `staff_registrar` |
| `atlas_auth` had grants Better Auth's magic-link flow never uses | 1 | Low | Revoked: account INSERT, verification UPDATE, user `name`/`image` UPDATE (checked against Better Auth 1.7.10's code) |
| The app role could set `last_used_step` far ahead and lock every editor out of step-up | 2 | Low | 0005: at most two 30-second steps ahead of the database clock (pgTAP) |
| A `?host=` parameter overrides a URL's host in pg, so `isLocal`, `localOnly`, the seed and the demo sync could be fooled | 2 | Low | `targetHost` returns null for such a URL; every guard uses it (unit and integration tests) |
| `db:passwords` reported success when it skipped a role | 2 | Low | Lists the roles set; exits 1 naming any role skipped |
| Bundle scan lacked `DATABASE_URL_OPERATOR`; the Proxy outage test did not model a full outage or the accepted non-staff 503 | 1 | Low | Added; the test covers admin and stranger sessions with the staff tables down, then everything down, and no session (404) |
| The runbook's pgTAP command put the password on the command line and used `sslmode=require` | 2 | Low | Variables inherited from the shell; `verify-full` with the system CA bundle (added to the db image) |
| 0003 had no rollback line; a pool comment still said the app role handles sessions; a redundant pool parameter; three copies of the local-host list | 1, 2 | Low | Fixed; the scripts reuse `isLocal` |
| The everything-down Proxy case relies on Better Auth keeping its ended pool | 2 | Low | Kept, commented: it models the session store refusing connections |
| No unit test of the seed host guard | 2 | Low | `seedTarget` tested in `tests/integration/db-migrate.test.ts` |

Changed tests (ticket 86 rule): `tests/integration/authorization.test.ts` S4 write loop allows 30 seconds (29 round trips against Neon); `tests/integration/fixtures.test.ts` checks the guard with literal local URLs and asserts the hosted branch is checked, not skipped; `tests/e2e/admin.spec.ts` width sweep is `test.slow()` (60 axe scans, 15 seconds idle, past 30 under load averages of 30–60 on the development machine; it passed alone each time and no assertion changed).

## t88-neon-dev

Content: tickets 88 (done for the development branch) and 85 (`wontfix`), D-048. Verified the Neon organisation (Prepta) and project (`print-maps`) with the Neon CLI; created branch `dev`; migrated, seeded and checked it (docs/review/NEON-CUTOVER.md "Results"); documented the differences from the local stack, which moved to Postgres 18 to match. Ticket 85 closed with evidence that no hosted Supabase project or real data existed. Stacked on `auth-db-role` (it records that lane's results).

| Field | Value |
|---|---|
| Commits | `cb7437b` and the records commit (this entry) |
| Hosted (Neon `dev`, 2026-11-06) | migrations 0001–0005 · pgTAP 58/58 (`verify-full`) · integration 111/111 · e2e (before 0005) 515 passed, 49 configuration-blocked (sign-in and admin need Turnstile; the demo ribbon needs local demo mode), 136 skipped · `auth:verify` against a production build on `dev` 13/13 · no pooler or timeout errors |
| Not verified | browser sign-in and MFA with real Turnstile and SMTP on a deployment (ticket 66) |
| Review | With `auth-db-role` (second pass): STATUS stale and ticket 88's records ticked before they existed (both written in this lane before landing); ADR wording "never a PREPTA project" → "never another PREPTA project" |
| Landed | By `but land t88-neon-dev --yes` after `but pull --check` |

## t89-place-search-scope

Content: ticket 89 (`.scratch/atlas-v1/issues/89-place-search-scope.md`), owner ruling D-045. A place search lists the place's shops and those within 15 km of its centre by ranking distance, widening to 30 and 60 km, then everywhere, through links that work without JavaScript and live in the URL (`within`). Migration 0006: `search_shops(place, limit, within_km)`, `search_scope_counts(place, steps)` and one `in_scope` predicate; never a stored private point. Explore: the scoped count, "{n} more further away.", a link to the next step that adds shops with how many it adds, and an empty scope that offers it. ADR-0005 §5, FR-011, the methodology, COPY §5 (Claude's draft) and TEST-SEAMS S1 describe it.

| Field | Value |
|---|---|
| Commits | `554e06c`, `ace7b02`, and the second-review commit (this entry) |
| Checks (2026-11-06, Claude, Node 24.14.1, Postgres 18.6) | `pnpm db:reset` 0 · `pnpm check` 0 (format, typecheck, lint, 256 unit, contrast) · `pnpm test:db` PASS (58) · `pnpm test:integration` 117/117 · `pnpm test:e2e` 0 (586 passed, 136 skipped as E2E-SKIPS) · `pnpm budget` 0 · `pnpm secrets:scan` 0 |
| Review | Two passes, each one agent reporting Standards and Spec separately (a mid-size lane); no critical or high in either |
| Landed | By `but land t89-place-search-scope --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| ADR-0005 §5, FR-011 and the methodology still said a search always includes city-level listings | 1 | Medium | Amended: always included within the scope, at any zoom (the owner's verbatim clarification untouched) |
| "Counts per scope" only partly built: a widen step could add nothing (Ghent 15 → 30), and Rotterdam took three dead clicks | 1 | Medium | `search_scope_counts`; the link goes to the next step that adds shops and says how many |
| No test showed the ranking distance deciding inclusion across places | 1 | Medium | Boundary tests just short of and just inside the distance of an exact (D13) and a city-level (D14) listing, for the list and the counts |
| The empty-scope panel copied the no-results panel | 1 | Medium | One `EmptyPanel` for both |
| Repeated link classes, an inline second query, a reach test on named columns, `within` vs ticket 15's `radiusKm`, methodology wording | 1 | Low | `underlineLink`; the counts replace the second query; `select *`; hand-off in ticket 15; reworded |
| Duplicate steps double-counted; the distance computed once per step; `in_scope` not `parallel safe`; "Show all 1 shops" | 2 | Low | `distinct` steps, one distance per shop, `parallel safe`, "Show the 1 shop" |
| Stale docs (ADR-0007, ADR-0008 allowlists, the ticket) and no S1 seam for the scope | 2 | Low | Updated; TEST-SEAMS S1 bullet |
| "Show all N shops" shows the nearest 50 when N > 50 until ticket 15 pages | 2 | Low | Kept: the existing "Showing the nearest 50." line says so |
| A hidden-listing fixture for the scope; a scope with an unresolved place is not reported | 1 | Low | Kept: hidden listings take the same expected distance as city-level ones (ADR-0005); the unknown-place notice already explains |

## t14-stored-point-scan

Content: ticket 14 (`.scratch/atlas-v1/issues/14-precision-aware-distance.md`), without the markers. The expected-distance ranking, the displayed distance and the labels came with tickets 08 and 89; this lane adds the scan that no Explore payload (with or without a place, every scope) carries the stored point of a city-level listing, and tightens the profile scan: its strings "3.730" and "51.050" could never match how a number prints. `storedPointsIn` in `tests/e2e/helpers.ts` compares every decimal number in a response with the stored coordinates by value, so trailing zeros and float noise are caught and Ghent's reference point (51.054) is not. City-level and hidden markers moved to ticket 11, which builds the map.

| Field | Value |
|---|---|
| Commits | `kyo` (scan), `vvo` (review fixes) and the records commit |
| Checks | `pnpm check` 0 (256 unit) · targeted `explore.spec.ts` + `profile.spec.ts` 155 passed · full `pnpm test:e2e --workers=4` 0 (587 passed, 145 skipped as E2E-SKIPS; 2026-11-07 at load ~20, after an earlier run under load averages near 300 timed out 96 tests and was discarded) · `pnpm secrets:scan` 0. No database or application code changed, so pgTAP and integration were not rerun for this lane (last run on main: 58 and 117) |
| Review | One agent, both axes (a test-only lane), no critical or high: the first matcher (exact-number regexes) missed float noise such as 3.7260000000000004 (medium; now compared by value); ticket 14 still listed the markers as in scope and ticket 11 had only a comment (medium; moved to 14's Out, an acceptance criterion in 11, the API scan handed to 15); lows: D10 not guarded, the 30 and 60 km scopes not scanned, the ADR-0006 criterion without evidence, FR-014 missing from 11's sources (all fixed) |
| Landed | By `but land t14-stored-point-scan --yes` after `but pull --check` |

## t11-live-map

Content: ticket 11 (`.scratch/atlas-v1/issues/11-map-to-profile-tracer.md`) and the owner's map requirements of 2026-11-07 that this ticket can carry. MapLibre GL JS 6.15.0 in a client leaf loaded with `next/dynamic`, over a static Natural Earth plate; the Printed Atlas development base map (Natural Earth 1:10m, public domain, `public/map/`), every colour a map token, no tile, glyph or sprite server; `NEXT_PUBLIC_MAP_STYLE_URL` for production tiles (ticket 22). Migration 0007: `search_shops` returns each result's marker position (exact: published point; city-level: the place's reference point; hidden: none). S1 markers as buttons named by their list number; popover with name, place, the city-level line, two capabilities, View profile and Website; card ↔ marker selection; clusters per COMPONENT-STATES (32/40/48, zoom to expansion, list popover where no zoom can part them); Esc and focus kept through zooms and lists; list and map side by side from lg.

| Field | Value |
|---|---|
| Commits | `c249727`, `b873f91` (first review), the second-review commit and this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1, Postgres 18.6) | `pnpm db:reset` 0; `pnpm check` 0 (267 unit); `pnpm test:db` 0 (58 pgTAP); `pnpm test:integration` 0 (119); `pnpm exec playwright test --workers=4|3` (rebuilds, :3100): 643 passed, 171 skipped (classified in E2E-SKIPS), 0 failed; `pnpm budget` 0 (/explore 199.2 kB gzip, limit 211.5 kB); `pnpm secrets:scan` no leaks. Two earlier full runs were discarded, not counted: one with 1 failure (axe colour contrast on the scale bar at 390, read mid fade-in; fixed: only the canvas fades now), one with 26 failures that were all server-side DB timeouts (2 s pool limit) while the machine's load average passed 30 from other projects' containers; the e2e rerun after both had no DB timeout in the server log |
| Visual QA | Screenshots at 1440 and 390 in light and dark, before and after a selection (not committed; described here). Good: the S1 ink markers, ink clusters, vermilion selection with ink ring and halo, the warm land and dashed rail read as the Printed Atlas, not a MapLibre demo; dark mode repaints from the tokens. Weak, recorded: the development base map is empty at street zoom (production tiles, ticket 22); on a 390px phone the map is a 320px band and the credit can sit over a marker after centring (ticket 28); every city-level shop of a town shares one point, so they always cluster and open as a list |
| Review | Two passes, two axes each (Standards and Spec agents in parallel); first pass: two highs (missing halo, 11px credit) and mediums, all fixed; second pass: no critical or high, two mediums (keyboard focus lost after a list choice and after a cluster zoom), fixed with tests that fail without the fix |
| Landed | By `but land t11-live-map --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| Selected marker without the 4px vermilion halo; its `outline: 0` removed the dashed city-level outline and the focus ring | 1 | High | Halo from `--marker-selected-halo`; the dashed outline stays; `:focus-visible` ring (higher specificity than the dashed outline) |
| Credit and scale at 11px (minimum 12px) | 1 | High | `--fs-label` |
| Clusters fanned out a shared point, against COMPONENT-STATES "Cluster" (list popover); fixed 40px | 1 | Medium | Clusters zoom to their shops and list them where no zoom can part them; 32/40/48 by count; max zoom 17 so near neighbours part |
| `NEXT_PUBLIC_MAP_STYLE_URL` unread; no static plate or fade; popover without capabilities; card ring silent for clustered shops | 1 | Medium | Style URL honoured; Natural Earth plate and fade-in; two capabilities; the ring finds the cluster |
| Hard-coded labels, duplicated helpers and class strings, one 365-line effect, un-aborted fetch, uncancelled frame, state kept across searches, scrim colour wrong in dark mode | 1 | Medium | Labels in messages; `format`, `cardTitle`, `underlineLink`, `panel`; helpers out of the effect; abort and cancel on unmount; a new map per search; `--scrim` |
| Choosing from a cluster list or zooming a cluster removed the focused button, so focus fell to the page and Esc was lost | 2 | Medium | Focus moves into the shop's popover; a regrouping hands focus to what stands for the lead shop; tests (the zoom test fails without the fix) |
| List items not named as their markers; a list opened over an old selection; HTML labels doubling a production style's; the anchor cluster hidden by its own popover | 2 | Low | Fixed |
| Plate as inline SVG (≈11 KB, twice with the RSC payload) rather than an image; clusters grow to 44px on touch instead of only their hit area; no halo pulse; a map whose `load` never fires stays on "Loading map…" | 2 | Low | Kept and recorded: the plate is small and cached per process; 44px clusters are readable on phones; the pulse waits for the phone shell (28), which owns motion on the map; a stuck load shows the plate and the full list ("map later", COMPONENT-STATES) |
| Clustering, Esc focus, the unavailable note and marker names belong to ticket 18 | 1 | Medium (scope) | Built here at the owner's request; ticket 18's remainder recorded there |

Changed tests: `tests/integration/discovery.test.ts` reach test now checks every column (`marker_lng`, `marker_lat` added); `tests/e2e/explore.spec.ts` unchanged; new `tests/e2e/map.spec.ts` (E2E-SKIPS: 2 once-only tests and 2 desktop-only interactions).

## t15-pagination-api

Content: ticket 15 (`.scratch/atlas-v1/issues/15-pagination-sort-api-limits.md`) and the owner's pagination requirements of 2026-11-07. Migration 0008: `search_shops` pages by keyset on the ranking's own order keys, sorts by name on request, takes a lng/lat box (ADR-0005 §5 for city-level and hidden listings), returns the scope total and the rows remaining, and cuts far shops with a degree box before any distance is measured. Explore: a Sort native select (relevance, distance, name) in the link, cursor pages numbered on ("Showing 6–10 of 17.", "Show the next 5", "Back to the start"), a past-the-end panel, widening that starts over. `/api/shops`: the same search, zod-validated parameters with hard limits, 400s that name the parameter, public fields only, `no-store`.

| Field | Value |
|---|---|
| Commits | `77e7a94` (SQL), `f16ddc2` (Explore), `d5b620e` (API), `c232b47` (docs), `61370f4` (review fixes) and this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1, Postgres 18.6) | On `61370f4`: `pnpm db:reset` 0; `pnpm check` 0 (276 unit); `pnpm test:db` 0 (58 pgTAP); `pnpm test:integration` 0 (126); `pnpm exec playwright test --workers=3` (rebuilds, :3100): 667 passed, 261 skipped (classified in E2E-SKIPS), 0 failed, no DB timeout in the server log; `pnpm budget` 0 (/explore 200.9 kB gzip, limit 211.5 kB); `pnpm secrets:scan` no leaks. After the last low fixes (a hidden-input key, docs): `pnpm check` 0 (276) and `tests/e2e/pages.spec.ts` on all 12 projects, 19 passed, 45 skipped, 0 failed |
| Scale | `docs/review/evidence/15-pagination/search-scale.md`: the default 15 km search 21 ms at 5,000 synthetic shops and 82 ms at 20,000 (240 ms before the degree-box cut); everywhere by name 72 / 287 ms; a box 5 / 17 ms; rolled back, nothing kept |
| Visual QA | Page 2 at 1440 light and 390 dark (not committed): the Sort control sits under the count in the brand's compact select; numbering, map markers and the ordered list's `start` continue from 6; the page links follow the cards. Weak, recorded: the page links replace the list rather than append to it (owner draft, COPY §5) |
| Review | Two axes, then a re-review of the fix commit. First pass: Standards one high (the route's hand-written validation instead of zod, docs/03), mediums (inherited names such as `constructor` passed as known; the route duplicating the link parser with a different place cap); Spec one high (widening from a later page kept the cursor), mediums (a page past the end reported total 0; GIST and EXPLAIN baseline not met or recorded; zod). All fixed with tests. Re-review: no critical, high or medium on either axis |
| Landed | By `but land t15-pagination-api --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| Widen link carried the cursor into the wider scope | Spec 1 | High | `cursor: undefined`; e2e "widening the scope from a later page starts the wider list from its start" |
| Hand-written API validation, not zod (docs/03) | Standards 1 | High | `parseApiQuery` with zod `strictObject` in `lib/discovery/query.ts`, beside the link parser |
| `key in HELP` accepted `constructor`, `toString` | Standards 1 | Medium | Null-prototype parameters and a strict schema; e2e cases. Next.js drops a bare `__proto__` key before the route (verified on a built server) |
| Route duplicated the parser; place cap 100 against 80 | Standards 1 | Medium | One module; 80 for both |
| Page past the end reported total 0 | Spec 1 | Medium | The scope total is read again; Explore shows a past-the-end panel; integration and e2e tests |
| No GIST index, no recorded deferral | Spec 1 | Medium | Deferral, trigger and timings recorded in docs/03 PostGIS and the evidence file |
| Gazetteer read outside the 503 path; Sort form without a loading state; repeated sort switch; terse cursor fields; `findPlace` misplaced; name keys capped at 200; the form rebuilding the link by hand | Standards 1 | Low | Fixed |
| docs/03 over-claimed what the cursor guarantees; COMPONENT-STATES still says "Show more"; the ticket 20 count | Spec 1 | Low | Docs state the guarantee exactly; a note for the owner; hand-off |
| Stale hand-offs to 12 and 13; new strings missing from COPY; 400s list faults in two rounds; hidden-input keys would collide with repeated facets | Re-review | Low | Fixed (docs/03 says how issues are listed) |
| Three names for one radius (`within`, `radiusKm`, `within_km`); the sort-note ternary; the search form's literal 80 (importing the constant would pull zod into the browser); a forged past-the-end cursor runs the search twice | Re-review | Low | Kept and recorded: each name matches its surface (page link, API, SQL); the 2 s statement timeout bounds the cost, and rate limiting is ticket 64 |
| `pageSize` in the Explore link; suggestions in the 400; `at` forgeable; `retry-after` on 503 | Spec 1 | Low (scope) | Kept: page size is the API's parameter on the page too (it makes pages testable with 17 fixtures); `at` only numbers the list |

Changed tests: `tests/integration/discovery.test.ts` (reach test: `name_key`, `remaining`; new "Pages, sort and box", 7 tests); `tests/unit/discovery-query.test.ts` (sort, page size, cursor and `parseApiQuery`); new `tests/e2e/api.spec.ts` and `tests/e2e/pages.spec.ts`; `db/tests/public_access.test.sql` (the new signature in the allowlist).

## t25-publishing

Content: ticket 25 (`.scratch/atlas-v1/issues/25-publish-suppress-restore.md`) and the owner's publishing requirements of 2026-11-07. Migration 0009: `change_listing_status`, `change_listing_precision` and `staff_listings`, `security definer` functions owned by the new NOLOGIN role `listing_publisher` (it may update only a listing's status, precision and the status's reason and time). Each checks the actor's editor or admin role and the caller's live Better Auth session token (signed in within 12 hours, stepped up with a registered factor), applies only from the state the editor saw, refuses transitions that do not exist and exact listings without a point, and writes its audit event in the same transaction. `/admin/listings` (suppressed first with reasons and dates, then drafts and pending, then published) and each listing's page with the change its status allows, a precision change, a required reason and a confirmation before suppressing; one Server Action that checks the staff decision, validates with zod and expires `shop:<id>` and `shops:list` with `updateTag`.

| Field | Value |
|---|---|
| Commits | `97878e8` (database), `5ad848e` (admin pages, action, e2e, docs), `95c825f` (first review), `4184ba6` (re-review) and this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1, Postgres 18.6) | On `4184ba6`: `pnpm db:reset` 0; `pnpm check` 0 (281 unit); `pnpm test:db` 0 (65 pgTAP); `pnpm test:integration` 0 (133); `pnpm exec playwright test --workers=3` (rebuilds, :3100): 668 passed (the `publishing` project last), 261 skipped (classified in E2E-SKIPS), 0 failed, no DB timeout in the server log; `pnpm budget` 0 (`/admin/listings` 197.5 kB and `/admin/listings/[id]` 199.5 kB gzip, recorded with `pnpm budget --update`, which adds new routes and keeps every other baseline; `/explore` 202.6 kB, limit 211.5 kB); `pnpm secrets:scan` no leaks. The run on `95c825f` had `pnpm test:db` 1 (the function allowlist still named the old signatures), fixed in `4184ba6` |
| Visual QA | `/admin/listings` and a listing's page at 1440 light and 390 dark (not committed): cards stack on phones without sideways scroll; the suppress button is the danger style; the error banner is the shared AlertBanner after review. Badges and the confirmation are on `/design-system` |
| Review | Two axes, a re-review and a confirmation pass. First pass: Standards one high (the app role could read step-up ids and call the functions as an editor; the database check skipped expiry and the 12-hour limit), mediums (no confirmation before suppressing, no status badge, `in` over prototype keys); Spec mediums (a precision change overwrote the suppression reason; the stored-point test too narrow; no test of the expired tags). Re-review: Standards mediums (no pgTAP pin on the new `auth.session` read; the confirmation could drop its submission under reduced motion), Spec medium (badge not shadcn). All fixed with tests; the confirmation pass found nothing above low on either axis |
| Landed | By `but land t25-publishing --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| `DATABASE_URL_APP` reads `staff_step_ups`, so it could call the functions as a stepped-up editor; no expiry or 12-hour check in the database | Standards 1 | High | The functions take the session token and check it against `auth.session` (owner, expiry, 12 hours, step-up, registered factor); `atlas_app` never reads tokens; ADR-0008 amendment; integration refusals for each case |
| A precision change overwrote the suppression reason the queue shows | Spec 1 | Medium | Precision changes keep the status's reason and time; integration test |
| Stored-point check only in one function; no assertion of the expired tags | Spec 1 | Medium | Pair scan by value across search, `searchShops`, the ranking (integration) and profile, Explore and API (e2e); a Server Action unit test of the exact tags, mutation-checked |
| No confirmation before suppressing; no status badge; `?error=__proto__` gave a 500 | Standards 1 | Medium | shadcn `AlertDialog` and `Badge` via the pinned CLI, restyled, on `/design-system`; own-key lookups |
| No pgTAP pin on `listing_publisher`'s `auth.session` read | Standards 2 | Medium | `listing_publisher.test.sql` (five columns, nothing else in `auth`) and both role allowlists |
| The confirm button closed the dialog, which could drop the submission under reduced motion | Standards 2 | Medium | `requestSubmit` before closing; focus returns to the button; the publishing e2e runs with reduced motion |
| The badge was a hand-written look-alike | Spec 2 | Medium | shadcn `Badge` |
| Enums, transition table and page gates repeated; unused grant and copy keys; stale "until ticket 25" text; 404 identity checked by status only; no map check | 1–2 | Low | One `STATUS_CHANGE` map, `ENUMS`, `staffPage()`; grant and keys dropped; text fixed; body and headers compared; D17's marker checked |
| The token travels as a bind parameter and could reach a statement log | 2 | Low | ADR-0008 amendment; Neon's logging settings checked before production (ticket 66) |
| Pages load every listing to count or find one; `D()` helper repeated; one failing project makes `publishing` "did not run"; draft and pending share the outline badge | 1–3 | Low | Kept: hundreds of listings at most for now; the publishing order is deliberate; the text tells draft from pending (COMPONENT-STATES names no draft badge) |
| Multi-instance cache: `updateTag` reaches only the instance that ran the action | Spec 1 | Low | Recorded in the ADR-0007 amendment: search, map and API are never cached; the profile is behind Proxy's live status check |

Changed tests: new `tests/integration/listings.test.ts` (7), `tests/unit/listing-actions.test.ts` (5), `db/tests/listing_publisher.test.sql` (7), `tests/e2e/publishing.spec.ts` (its own project); `db/tests/public_access.test.sql` (function and role allowlists); `tests/e2e/admin.spec.ts` (the sweep visits the listing pages and the open confirmation; helpers moved to `tests/e2e/staff.ts`).

## milestone-b-review

Content: the owner's milestone B request of 2026-11-07, after tickets 11, 14, 15 and 25 landed. 40 screenshots of the geographic discovery journey at 1440×900 and 390×844 in light and dark, from a production build of `e3eaa7c` (`docs/review/evidence/milestone-b-discovery/`), the capture script kept as text, and a critical UX review (`REVIEW.md`) that hands each issue to a ticket (comments in 18, 22 and 28; new ticket 90, needs triage) or to the owner as copy. Docs and images only: no code, migration or test changed.

| Field | Value |
|---|---|
| Commits | `yzn`, `vtm` and this fix commit on the lane (docs only) |
| Checks (2026-11-07, Claude) | `pnpm format:check` 0. The e2e figures the review cites come from ticket 25's run on `4184ba6` (668 passed, 0 failed, 261 skipped); `e3eaa7c` differs from it in docs only |
| Review | One reviewer on both axes, as the change is documentation (accuracy against the images, and the repo's documentation standards), then two confirmation passes. First pass: one high (the desktop figure read off a downscaled image: results start at about 680 px, not 330), mediums (the phone figure counted the map band twice; a missed issue in the scope line; tickets that did not fit; no hand-offs, so the table read as a second tracker). Second pass: ticket 69 was the wrong home (now ticket 90), plus three lows. All fixed |
| Landed | By `but land milestone-b-review --yes` after `but pull --check` |

## t13-filters

Content: ticket 13 (`.scratch/atlas-v1/issues/13-capability-filters.md`), the first of the owner's next priorities ("filters"). Migration 0010: one predicate, `listing_matches`, filters the search and the scope counts (OR within a facet, AND across, AM-01 in-house only, active terms only, regions from the gazetteer); `ranking_reader` reads three capability and two taxonomy columns of published shops more. The link carries `process`, `product`, `finishing`, `region` (repeatable; an option id, or a group member named on its own) and `inHouse=1`. Explore: a GET filter form (disclosures from md, a full-height sheet with a live count on phones), applied pills with remove links, Clear all and the AND/OR hint; shadcn `toggle` chips and `switch` once the page runs, native checkboxes before (docs/02 rule 9). `/api/shops` takes the same filters; the zod parser moved to `lib/discovery/api-query.ts` (server-only), keeping zod out of the Explore bundle.

| Field | Value |
|---|---|
| Commits | SQL (`lvu`), UI and API (`rwp`), format (`ylw`), docs (`okv`, `8fd792d`), first review (`762eb7f`), re-review (`c508d7f`), confirmation lows and this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1, Postgres 18.6) | On `c508d7f`: `pnpm db:reset` 0; `pnpm check` 0 (288 unit); `pnpm test:db` 0 (67 pgTAP); `pnpm test:integration` 0 (140); `pnpm exec playwright test --workers=3`: 706 passed, 311 skipped (classified in E2E-SKIPS), 0 failed, no DB timeout; `pnpm budget` 0 (`/explore` 207.4 kB, limit 211.5 kB; `/design-system` 219.0 kB); `pnpm secrets:scan` no leaks. After the confirmation-pass lows (the sheet's close path and an aborted late count, `filter-form.tsx` only): `pnpm check` steps 0 (288 unit), `tests/e2e/filters.spec.ts` on all 12 projects 37 passed, 41 skipped, 0 failed, `pnpm budget` 0 (`/explore` 207.5 kB). Earlier runs, superseded: on `8fd792d` the budget failed (`/explore` 235.6 kB: zod reached the client through `query.ts`) and three `pages.spec.ts` no-JS tests failed ("Apply" also matched "Apply filters") |
| Visual QA | Filters at 1440 light (the Process disclosure open beside the switch and Apply) and 390 dark (the sheet with every group, the switch, Reset and "Show 1 shop"); not committed |
| Review | Two axes, a re-review and a confirmation pass. First pass: Spec two highs (member term ids such as `process=offset_sheetfed` were dropped, against TEST-SEAMS S1 and J4; native controls instead of the ticket's shadcn controls without an ADR), Standards one high (the same governance gap, with two false claims in rule 9) and a cross-axis high (the uncontrolled form went stale after removing a pill or Back); mediums (no phone J2, no keyboard path, arbitrary sizes, the live count on the submit button, groups without legends). Re-review: two mediums (Reset leaked into the next opening of the sheet; a wider scope left the sheet's count stale). All fixed with tests; the confirmation pass left lows only, two of them fixed (the close path, an aborted late count) |
| Landed | By `but land t13-filters --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| A link's member term id was dropped (Explore) or refused (API) | Spec 1 | High | `filterIds`: each option, then its members; searches expand a group to its members and a member to itself; unit, API and Explore (J4) tests |
| Native controls instead of shadcn, without an ADR; rule 9 claimed atlas `.chip` is native and NativeSelect a precedent | Spec 1, Standards 1 | High | Progressive enhancement: shadcn `toggle` (`aria-pressed`, COMPONENT-STATES) and `switch` (pinned CLI) once the page runs; native checkboxes only before; rule 9 rewritten; both on `/design-system` |
| The form went stale after removing a pill, Clear all or Back | Standards 1, Spec 1 | High | The page keys the form by the link (minus the cursor) and its total; e2e after pill removal and Back |
| zod in the Explore bundle (budget failed at 235.6 kB) | Gates | High | `lib/discovery/api-query.ts`, server-only |
| No phone J2, no keyboard path, no proof of no full reload; the hint only after a filter | Spec 1 | Medium | Tests added; the hint always shows with the wide form |
| Arbitrary sizes; the count announced from the submit button; groups without legends; panels overlapping | Standards 1 | Medium | Token sizes; a separate status line; fieldsets with legends; one disclosure open at a time |
| Reset leaked into the next opening; a wider scope left the count stale | Re-review | Medium | Closing resets the sheet; the key includes the total; e2e |
| Hydrated chip 40px against atlas 36px; arbitrary translate in the switch; the hint in a client file; pgTAP precondition unstated | Re-review | Low | Toggle size `chip`; spacing tokens; `filter-hint.tsx`; asserted |
| Show closed the sheet outside the reset path; a late count could overwrite the reset | Confirmation | Low | One close handler; the count request is aborted on close or on a newer change |
| Chip counts and the disabled "No shops yet" chip; Esc and outside click on the disclosures; two links for one search while only sheetfed is active (`offset`, `offset_sheetfed`); a tick made before hydration; five filter arguments repeated in three SQL signatures | 1–3 | Low | Kept and recorded in the ticket; the argument list moves together when ticket 62 adds its facet |

Changed tests: `tests/integration/discovery.test.ts` ("Filters", 7), `tests/unit/discovery-query.test.ts` (filters in the link), new `tests/unit/facet-options.test.ts`, `tests/unit/no-results.test.tsx`, new `tests/e2e/filters.spec.ts`, `tests/e2e/api.spec.ts` (filters), `tests/e2e/pages.spec.ts` (exact "Apply"), `db/tests/discovery.test.sql` (2), `db/tests/public_access.test.sql` (allowlists).

## t20-map-results

Content: ticket 20 (`.scratch/atlas-v1/issues/20-map-driven-results-url-camera.md`), the owner's next priority ("responsive map"). Results follow the map: a visitor's settled move puts the view (`bbox`, 3 decimals, rounded outward) in the link as a history entry when "Update results when the map moves" is on (always on phones); in a view the view is the scope and, without a place, distances run from its centre. ADR-0005 §5 (D-028) holds in the database (`view_holds_place`, `search_view_city_level`) and on the map: a city-level marker shows only while a quarter of its town is in view, and a cluster zooms no closer. City-level shops a view leaves out are named with a Zoom out (and in `/api/shops` as `cityLevelOutside`). Migration 0011 finds a box's shops through a btree on the exact listings' published coordinates (D-049). An empty view keeps the map, and a view wider than a search takes leaves the link.

| Field | Value |
|---|---|
| Commits | `b45fa84`, `dbdf19c`, `f428f78` (build); `8bc0ec3`, `2e730fc` (first review); `8f03f55` (re-review); `ca03c62` (confirmation); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1, Postgres 18.6) | On `ca03c62`: `pnpm db:reset` 0; `pnpm check` 0 (293 unit); `pnpm test:db` PASS (67); `pnpm test:integration` 0 (146); `pnpm exec playwright test --workers=3`: 762 passed, 417 skipped (classified in E2E-SKIPS), 0 failed; `pnpm budget` 0 (`/explore` 209.0 kB of 211.5 kB); `pnpm secrets:scan` no leaks; `pnpm audit:deps` 0 (1 low, 1 moderate, below the gate). An earlier full run on `8f03f55` (761 passed, 408 skipped) is superseded by the confirmation fixes |
| Evidence | `docs/review/evidence/20-map-results/`: `box-plan.{sql,md}` (plans as the definer at 20,000 shops, before and after on ticket 15's fixture), 8 screens at 1440 light and 390 dark (`capture.spec.ts.txt`) |
| Review | Two axes, a re-review of both, and a confirmation pass. First pass: Standards three highs (an empty view unmounted the map; a view past 25 square degrees came back malformed and the map snapped back; a view from the link interrupted a gesture), Spec two highs (the empty view; no view-centre order). Re-review: Spec one high (the quiet cluster zoom left a city-level marker on a street block and a stale count). Confirmation: no critical or high; three mediums fixed |
| Landed | By `but land t20-map-results --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| An empty view unmounted the map, so the visitor could not pan back | Standards 1, Spec 1 | High | The map and the notes stay; e2e |
| A view past 25 square degrees came back malformed, and the map snapped back to the results | Standards 1 | High | The view leaves the link and the search runs without it; the camera stays (`keepCamera`); e2e at minimum zoom |
| A view from the link stopped a gesture in flight and lost the visitor's move | Standards 1 | High | A view waits only for the visitor's own move (`gesture`) |
| Without a place, a view ordered by name, not from its centre (FR-011) | Spec 1 | High | The view's centre anchors the distance; integration |
| Run as its definer, the box search read every published listing (the earlier EXPLAIN ran as `postgres`; PostGIS `&&` is not leakproof under the row policy) | Standards 1 | Medium | btree on `exact_lat`/`exact_lng`, lookups by id; plans as the definer; D-049; docs/03 |
| A cluster's zoom stayed quiet: a city-level marker on a street block, a stale count | Spec 2 | High | The cluster's zoom is the visitor's and the results follow; it zooms no closer than the 25% rule and lists its shops where that cannot part them; the map hides city-level markers under the rule and frames results to include them; e2e |
| The view ignored the controls' cover; the follow label copied a class string; focus fell to the page on a rebuild | Standards 1 | Medium | `unobstructed()` with fixed insets; shadcn `Label` with `checkboxLabel`; selection, an open list and focus carried across a rebuild; e2e |
| No `cityLevelOutside` in the API | Spec 1 | Medium | Added with a box; e2e |
| An empty view with no match anywhere was a dead end; Zoom out near the widest view did nothing | Spec 2 | Medium | The zero-results state (unless city-level shops are left out); Zoom out only when it widens; e2e |
| Selection in Back and Forward | Spec 2 | Medium | Reconciled with ticket 18 (`select=`) in the ticket's Boundaries |
| docs/03 still described a GIST plan; STATUS lacked the follow-up | Standards 2 | Medium | docs/03 and D-049; STATUS below |
| A list closed with × came back after a pan; the phone sheet counted with the radius inside a view; the zero-results state under a city-level note | Confirmation | Medium | `listed` reset on close; with a box the box is the API's scope too; the note keeps the empty view; unit and e2e for the API |
| Box rounding (collapsed boxes, zoom-outs short of the target), the 25% rule in three places, zoom maths in the page, a data clump, `return read!`, redundant listeners, keys, the note's copy and announcement, the planar re-check, a perturbation test, timing waits in negative tests | 1–3 | Low | Fixed, except the two short waits that assert nothing happens (kept; no event says "nothing happened") |

Changed tests: `tests/integration/discovery.test.ts` ("Results in a view", 6), `tests/unit/discovery-query.test.ts` (the view in the link, box rounding, zoom out, the API's box scope), `tests/unit/map-shops.test.ts` (`placeKm2`), new `tests/e2e/map-results.spec.ts` (14), `tests/e2e/api.spec.ts` (2), `tests/e2e/map.spec.ts` (choosing a shop through a cluster's list where the 25% rule stops the zoom), `db/tests/public_access.test.sql` (allowlist).

## t28-phone-shell

Content: ticket 28 (`.scratch/atlas-v1/issues/28-phone-map-first-shell.md`), the owner's "responsive map" priority. On phones `/explore` opens on the live map with the results sheet at half (D-026, COMPONENT-STATES §3a). There are three snaps, by drag, flick or the "Resize results" handle (Enter, Space, the arrow keys). The Map | List switch keeps the same map, and `view=list` goes in the link and the session. The controls ride the sheet's edge, and the view and framing use the map above the sheet at half. The list scrolls without moving the map or the page, and a tapped marker raises the sheet to its card. When the map fails, the list stands near-full under the note; without JavaScript, phones get the plain list. Search and Filters share one row. md and lg are unchanged. New: `components/discovery/results-shell.tsx`, `lib/map/shell.ts`.

| Field | Value |
|---|---|
| Commits | `2f21254` (build); `a9ef389` (review); `45d83f7` (confirmation); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `45d83f7`: `pnpm check` 0 (298 unit); `pnpm test:db` PASS (67); `pnpm test:integration` 0 (146); `pnpm exec playwright test --workers=3`: 814 passed, 501 skipped (classified in E2E-SKIPS), 0 failed; `pnpm budget` 0; `pnpm secrets:scan` no leaks. Earlier full runs on `2f21254` (792 passed) and `a9ef389` (806 passed), both 0 failed, are superseded |
| JS budget (docs/06) | `/explore` re-baselined on purpose, from 196,855 to 216,903 bytes (211.8 kB gzip, limit 233.0 kB); only this route; no other baseline touched. Why: the phone shell is interactive on first load (snaps, drag, the handle, the switch, session memory), about 2.8 kB. The same entry absorbs about 17 kB that tickets 11, 13, 15 and 20 added within the old 10% tolerance (192.2 → 209.0 kB): the map slot, the filters with their phone sheet, the sort select, results following the map. The card scroll moved into the lazily loaded map chunk first; it saved 0.1 kB, not enough |
| Evidence | `docs/review/evidence/28-phone-shell/`: 12 screens at 390 light and 360 dark (half, peek, List, a marker and its card, an empty view, the map unavailable), `capture.spec.ts.txt` |
| Review | Two axes, then a confirmation pass. First pass: Spec one high (map unavailable: the sheet over a dead plate, the note over the switch); Standards one high (the touch guard trapped page scroll with no map). Confirmation: one high introduced by the fix (an empty view's half fell to peek and hid its actions), fixed and tested; no critical or high left |
| Landed | By `but land t28-phone-shell --yes` after `but pull --check` |

| Finding | Pass | Severity | Outcome |
|---|---|---|---|
| Map unavailable: the sheet stayed at half over the plate, and the note covered the switch | Spec 1 | High | `:has(.atlas-map[data-state="failed"])`: near-full sheet, the switch and handle step aside, drags ignored; e2e |
| The touch guard cancelled every touchmove with no map, trapping page scroll | Standards 1 | High | Acts only in the shell (`data-snap`) |
| An empty view's half fell to peek, hiding Zoom out and Show all | Confirmation | High | Half measures the list's first item, a card or the empty state, and always stands above peek; unit and e2e |
| `view` went stale in server-built links (a pan brought back List, or dropped it) | Spec 1, Standards 1, Confirmation | Medium | The page builds links without the view; the shell writes it on the current link after each navigation; e2e |
| Peek and half from fixed numbers; the md layout changed (the sort below the map) | Spec 1 | Medium | Measured from the first card, capped by the band; the sort back in the head, the phone copy of the sort note after the cards |
| The zoom only joined the row at near-full; the credit met the zoom at 480–767px | Spec 1, Confirmation | Medium | `data-compact` under 375px wide or 700px tall; the shell always has the narrow control layout |
| The list fallback without JavaScript | Spec 1 | Medium | A `<noscript>` style: phones get the plain list; e2e with JavaScript off |
| The camera jumped after a pan (the sheet's inset read per search) | Confirmation | Medium | Snaps sized once per screen, the map's insets fixed at creation |
| The handle said nothing of its snap or keys; the grip at 1.3:1 | Standards 1, Confirmation | Medium | `aria-describedby` with a live state and the keys; the grip in `muted-foreground` |
| Constants in several files; arbitrary radius and easing; a ResizeObserver on the body; loose types and names | Standards 1 | Medium, Low | `lib/map/shell.ts`; `rounded-t-xl`, `ease-atlas`; the content above the shell observed; typed drag trail |
| Safe-area inset inert without `viewport-fit=cover`; no WebKit touch moves; card selection recentring | Spec 1, Confirmation | Medium, Low | Recorded with hand-offs to 34 and 18; WebKit runs the handle, the drag and J2 |
| Short screens with the demo ribbon: the band wins over the first card at half | Spec 1 | Low | Recorded in the ticket (production has no ribbon) |

Changed tests: new `tests/e2e/phone-shell.spec.ts` (13), new `tests/unit/results-shell.test.ts` (4), `tests/unit/discovery-query.test.ts` (the view in the link).

## t18-map-select

Content: ticket 18 (`.scratch/atlas-v1/issues/18-map-complete-accessible-selection.md`), map completeness and accessible selection.

- **Links.** A `select=` link reopens its shop selected, with its filters. The map reads the id from the link itself, on a first build and after Back and Forward, and selects only a shop on the map. The server never handles it, so an unknown and a suppressed id make the same page (K-11). A selection goes in the link in place and is announced.
- **Keyboard.** Enter on a marker, or on a cluster that lists, takes focus into the popover or list. Esc and the × bring it back. A card's keyboard focus brings an off-screen marker into view.
- **States.** Base-map data cut off is the map unavailable (J3). Attribution shows in every state.

| Field | Value |
|---|---|
| Commits | `995bbd5` (build); `f252027` (review); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `f252027`: `pnpm check` 0 (299 unit); `pnpm test:db` PASS (67); `pnpm test:integration` 0 (146); `pnpm exec playwright test --workers=3`: 873 passed, 536 skipped (classified in E2E-SKIPS), 0 failed; `pnpm budget` 0 (`/explore` 212.4 kB of 233.0 kB); `pnpm secrets:scan` no leaks. An earlier full run on `995bbd5` (857 passed, 0 failed) is superseded |
| Review | Two axes in one pass: one high (Esc in a cluster's list dropped focus to the page, a regression from taking focus into the list), mediums (the × lost focus; Back did not bring an entry's selection back; the card-focus recentring ignored the phone's sheet). All fixed with tests; K-11 confirmed, then tested on the wire |
| Landed | By `but land t18-map-select --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| Esc in a cluster's list dropped focus to `<body>` | High | Back to the cluster (the popover's anchor); e2e |
| The popover's × from the keyboard dropped focus | Medium | Back to what the popover points at; e2e |
| Back kept the selection on screen instead of the entry's `select=` (Next restores an entry's earlier render, without it) | Medium | The map reads `select` from the link on a first build and after Back and Forward; the server never handles it; e2e |
| Card-focus recentring centred under the sheet, and moved the hidden map in List | Medium | An offset to the unobstructed map's middle; nothing while the list covers the map |
| A kept selection re-announced after each pan; `writeSelect` duplicated `writeView` and kept Next's history state; the static credit on the wrong side on wide maps; stale comments and names | Low | Fixed: one `replaceParam` (null state, so Next takes the link); credit corner; names |
| K-11 compared only after hydration | Low | Also on the wire: status, headers, and the body against a same-id control (Next.js adds random keys to every response) |
| A `select=` for a city-level shop a `bbox` view leaves out selects nothing; any base-map data error makes the dev map unavailable | Low | Recorded in the ticket (an owner rule for view against selection; ticket 22 for production tiles) |

Changed tests: new `tests/e2e/map-select.spec.ts` (9), `tests/e2e/map.spec.ts` (focus into a list), `tests/e2e/phone-shell.spec.ts` (the credit at every snap), `tests/unit/discovery-query.test.ts` (`select` in the link).

## t29-og-images

Content: ticket 29 (`.scratch/atlas-v1/issues/29-og-images-home-shop.md`), the owner's "social images" priority. The home page and every shop profile get a 1200×630 PNG link preview: `opengraph-image` routes drawn by Next.js `ImageResponse` (ADR-0009, no new dependency), following the approved designs.

- **Content.** A shop's preview reads only its published record: place, name, up to three capabilities with a known provision and their evidence wording, the mark, and the maker credit. It carries the demo stamp in demo mode and no contact data.
- **When a shop is not public.** It gets the profile's own 404 (K-11), and suppression reaches the image through the shop's tags.
- **Assets.** Colours are read from `app/tokens.css`. The WOFF faces for Satori are IBM's unmodified Plex and Fontsource's Space Grotesk, with their licences.
- **Page tags.** The Open Graph titles follow COPY §10, and the twitter card is `summary_large_image`.

| Field | Value |
|---|---|
| Commits | `8d34317` (build); `b74dbeb` (review); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `b74dbeb`: `pnpm check` 0 (301 unit); `pnpm test:integration` 0 (148); `pnpm budget` 0; `pnpm secrets:scan` no leaks. **First full e2e run, at 3 workers under load:** 872 passed, 563 skipped, 3 failed, all timeouts in tests this lane did not touch (a test timeout, a `page.goto` timeout, a map still loading after 30 s; the run took 11.3 min against about 5). That run does not count. **Second full run, at 1 worker** (the `--last-failed` rerun ran the whole suite, as the `publishing` project depends on all others): 876 passed, 563 skipped (classified), 0 failed. An earlier run on `8d34317` was 876 passed, 0 failed |
| Evidence | `docs/review/evidence/29-og-images/` (README): home, D01, a city-level shop, and three synthetic hard cases |
| Review | Two axes in one pass. One high: a long name wrapped to three or four lines and pushed the maker credit off the card. Mediums: the demo stamp collided with the place; long words and labels overflowed; the credit was too large for the brand's 40% rule; inputs were read on every request. All fixed and re-rendered; no critical or high left |
| Landed | By `but land t29-og-images --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| A long name (3–4 lines) pushed the mark and the maker credit off the card | High | The name steps down in size and takes at most two lines; the signature is pinned to the card's bottom; `nameFit` unit test; renders |
| The place and the demo stamp collided ("Antwerp", "Brussels") | Medium | The place on one line with an ellipsis, beside the stamp; the stamp alone says demo data |
| A long compound name, a long label, a long import source ran off the card | Medium | Long words break; labels and evidence end in an ellipsis |
| The credit was larger than 40% of the wordmark, and in ink | Medium | 12px under 30px (shop), 17px under 44px (home); `--muted` on the paper card |
| Fonts, colours and marks read on every request | Medium | Read once per process; drawing per request stays until a rate limit (64) |
| A missing colour token drew silently in black; crop marks at hand-set numbers; the alt text is the same for every shop; the background differs from the approved design | Low | Throws on a missing token; geometry from one constant; the alt and the background recorded (owner sign-off asked for the background) |

Changed tests: new `tests/integration/og.test.ts` (2), new `tests/e2e/og.spec.ts` (3), new `tests/unit/og-card.test.ts` (2), `tests/e2e/publishing.spec.ts` (the image follows suppression and restore).

## t30-sitemap-robots

Content: ticket 30 (`.scratch/atlas-v1/issues/30-sitemap-robots.md`), the first of the owner's "SEO pages" priority.

- `/sitemap.xml` holds the public pages and exactly the published profiles, read from the published projection at every request.
- `/robots.txt` keeps crawlers out of `/admin`, `/dashboard`, `/api`, `/report`, the sign-in flow and `/design-system`, and not out of the preview images.
- An Explore link whose canonical is not the plain `/explore` is noindex.
- The site's rule (noindex, nofollow until the release gate) lives in `lib/seo.ts`, and no page loosens it.
- The home, about, methodology and press pages have canonical tags.

| Field | Value |
|---|---|
| Commits | `a9055fd` (build); `f398714` (review); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `f398714`: `pnpm check` 0 (303 unit); `pnpm test:integration` 0 (148); `pnpm exec playwright test --workers=3`: 879 passed, 590 skipped (classified), 0 failed; `pnpm budget` 0; `pnpm secrets:scan` no leaks. An earlier full run on `a9055fd` (879 passed, 0 failed) is superseded |
| Review | Two axes in one pass. One high: the sitemap's list was cached per instance, so a suppression expired it only where it happened, and another instance kept a suppressed shop listed for up to an hour (ADR-0007 amendment). Mediums: noindex on tracking and presentation parameters; noindex assertions that could not fail before launch. All fixed |
| Landed | By `but land t30-sitemap-robots --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| A suppressed shop stayed in other instances' cached sitemap | High | Not cached: the published projection is read at every request; `publicTags` keeps `sitemap` for a CDN purge (S6, 64) |
| Tracking or presentation parameters made /explore noindex | Medium | Noindex by canonical (`exploreRobots`) |
| The noindex e2e could not fail before launch | Medium | `tests/unit/seo.test.ts` |
| `/add-shop` in the sitemap; `lastModified` that misses editor edits; no `server-only`; D16 and D20 untested; no canonical on four pages; login and callback dropped the site's nofollow | Low | Fixed |

Changed tests: new `tests/e2e/seo.spec.ts` (3), new `tests/unit/seo.test.ts` (2), `tests/e2e/publishing.spec.ts` (the sitemap follows suppression), `tests/unit/listing-actions.test.ts` (the `sitemap` tag).

## t40-place-pages

Content: ticket 40 (`.scratch/atlas-v1/issues/40-city-pages.md`), the "SEO pages" priority.

- `/places/[country]/[city]` lists a place's own published shops from the discovery search, under its intro from `content/places`, with honest JSON-LD and a link on to the map.
- The Proxy decides the status before the page streams:
  - other names and an upper-case country get a 308 to the English exonym, keeping the query;
  - an ambiguous or unknown name, or a place without published shops, gets the shared 404;
  - a failed check gets a 503.
- A place page is indexable and in the sitemap only with an approved intro and at least 3 published shops.
- Profiles' breadcrumbs link to their place page.
- **The ticket stays `ready-for-human`.** Ghent's intro is Claude's draft, waiting for the owner's approval, so no place page is indexable yet (the code for it is done and unit-tested).

| Field | Value |
|---|---|
| Commits | `1661fc3` (build); `af7c723` (review); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `af7c723`: `pnpm check` 0 (308 unit); `pnpm test:integration` 0 (150); `pnpm exec playwright test --workers=3`: 902 passed, 617 skipped (classified), 0 failed; `pnpm budget` 0; `pnpm secrets:scan` no leaks. An earlier full run on `1661fc3` (902 passed, 0 failed) is superseded |
| JS budget (docs/06) | `/places/[country]/[city]` is a new route: its baseline was recorded with `pnpm budget --update`, which adds routes without one and changes none (203,888 bytes, 199.1 kB gzip) |
| Review | Two axes in one pass: no critical or high. Mediums fixed: an ambiguous name redirected permanently to an arbitrary place; the unmet criterion was not recorded as waiting on the owner; no integration test of the Proxy for places; a list past 50 overstated; duplicated place lookup and two loads per request; a malformed intro broke the page and the sitemap |
| Landed | By `but land t40-place-pages --yes` after `but pull --check`; the ticket stays open for the owner's approval of the Ghent intro |

| Finding | Severity | Outcome |
|---|---|---|
| An ambiguous name of two places redirected permanently to the first | Medium | Only one matching place redirects; an ambiguous name is a 404 |
| "Ghent indexable and in the sitemap" unmet, not recorded | Medium | Ticket `ready-for-human`, TEST-SEAMS S6, STATUS: waits on the owner's approval of the intro |
| No integration test for places in the Proxy | Medium | The matcher and the 503 in `proxy-unavailable.test.ts` |
| 80 shops would say "80" and list 50 | Medium | "The first 50 of 80"; JSON-LD counts the listed |
| Two loads per request; a duplicated finder | Medium | React `cache`; the resolver keeps the slug or the one named place |
| A BOM or CRLF in an intro broke the page and the sitemap | Medium | Tolerated; a unit test reads every intro |
| A shopless place's alias redirected then 404; the query dropped; `/places/BE/…` a 404; a misfiled intro in the sitemap; copy overclaiming; a hard-coded brand; a status unchecked in a test | Low | Fixed |

Changed tests: new `tests/e2e/places.spec.ts` (5), new `tests/unit/place-intros.test.ts` (5), `tests/integration/proxy-unavailable.test.ts` (places), `tests/e2e/publishing.spec.ts` and `profile.spec.ts`.

## t41-capability-pages

Content: ticket 41 (`.scratch/atlas-v1/issues/41-capability-pages.md`), the "SEO pages" priority.

- `/capabilities/[slug]` explains an active process or finishing and lists the published shops that list it. The list is in the FR-011 order of a search without a place: by name, with no editorial boost.
- Each card leads with the page's capability, with its provision and evidence, "Not confirmed" included. Search now puts the filtered terms first on every card, so Explore's filtered cards do the same.
- The Proxy answers 404 for an inactive or unknown term, a product or a wrong-case slug, and 503 when the check fails.
- A page is indexable and in the sitemap only with an approved definition and at least 3 shops that list it in-house or outsourced.
- A profile's process and finishing link to their pages. Place and capability pages share the list section and its JSON-LD.
- **The ticket stays `ready-for-human`.** No taxonomy definition is approved yet (D-035), so no capability page is indexable. The code for it is done and unit-tested.

| Field | Value |
|---|---|
| Commits | `d3b9716` (build); `d77ca97` (review fixes); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `d77ca97`: `pnpm check` 0 (312 unit); `pnpm test:integration` 0 (153); `pnpm exec playwright test --workers=3`: 916 passed, 653 skipped (classified), 0 failed; `pnpm budget` 0; `pnpm secrets:scan` no leaks. The full run on `d3b9716` (914 passed, 0 failed) is superseded |
| JS budget (docs/06) | `/capabilities/[slug]` is a new route: its baseline was recorded with `pnpm budget --update`, which adds routes without one and changes none (203,985 bytes, 199.2 kB gzip) |
| Dependencies | `yaml` 2.9.1 moved from devDependencies to dependencies (the page reads the taxonomy files at runtime); no new package |
| Review | Two axes in one pass: one high, no critical; the high and every medium fixed, and the lows below |
| Landed | By `but land t41-capability-pages --yes` after `but pull --check`; the ticket stays open for the owner's approval of the definitions |

| Finding | Severity | Outcome |
|---|---|---|
| A card showed its first 3 capabilities in taxonomy order, so a finishing page could hide the very capability, and its "Not confirmed" | High | Filtered terms lead each card; "Not confirmed" alone never counts towards indexing (integration and e2e on die-cutting) |
| No internal links to capability pages | Medium | A profile's process and finishing link to their pages |
| The meta description showed a draft definition | Medium | Description and DefinedTerm only for an approved definition |
| The approved, 3-shop path untested; Digital pinned as a draft | Medium | `capabilityIndexable` and `approvedIds` unit tests; known counts integration-tested |
| A plain paragraph as the empty state, with a map link to nothing | Medium | `EmptyPanel` with Add a shop; no map link at zero |
| The list section and JSON-LD duplicated with 40 | Medium | `ListedShops`, `shopListJsonLd` |
| `yaml` a dev dependency; a parse per request; a non-list file; no capability 503 test; the sitemap and the page counted apart; "the map shows them all"; no sort note; copy not in COPY.md; risograph's 404 not noted | Low | Fixed |

Changed tests: new `tests/e2e/capabilities.spec.ts` (5), new `tests/unit/list-pages.test.ts` (4), new `tests/integration/list-pages.test.ts` (2), `tests/integration/proxy-unavailable.test.ts` (the capability matcher and 503).

## t32-nomination-review

Content: ticket 32 (`.scratch/atlas-v1/issues/32-nomination-review.md`), the "claims and moderation" priority.

- `/admin/nominations` is the queue: waiting nominations oldest first, then the 50 latest decisions. A nomination's page shows what was submitted, its duplicate signals and whether the submitter asked to hear back, never the address.
- An editor approves a nomination into a private, city-level draft listing without a map point, and lands on it, or rejects it. Each decision takes a reason and an optional internal note that never leaves the admin pages.
- A rejection mails its reason to a submitter who asked. Publishing a nominated draft mails "Your print shop profile is live", once.
- Migration 0012: a NOLOGIN `nomination_reviewer` owns three security definer functions, which `atlas_app` may execute. Each runs the staff check first. `check_listing_staff` now runs with its owner's rights, so the reviewer reads no session token. The migration is reversible, with the rollback written in it.

| Field | Value |
|---|---|
| Commits | `f6eb95f` (build); `e12191b` (review fixes); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `f6eb95f`: full e2e 917 passed, 653 skipped, 0 failed. On `e12191b`: `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (160); `pnpm test:db` PASS; `pnpm budget` 0; `pnpm secrets:scan` no leaks. Full e2e on `e12191b`: 864 passed, 52 failed, 652 skipped, 2 did not run, in 4.6 h, on a machine loaded by other projects' containers and a stray `gs` process (load average 10–15; none of it ours, left alone). The 52 were timeouts across untouched areas (map, design system, sign-in, phone shell). Rerun on the same commit: `--last-failed --no-deps` 53 passed, 1 skipped (1.1 min), and the `publishing` project alone 2 passed. So every test passed in one of the two runs; no test changed between them |
| JS budget (docs/06) | `/admin/nominations` and `/admin/nominations/[id]` are new routes: baselines recorded with `pnpm budget --update` (204,197 and 204,758 bytes) |
| Review | Two axes, one pass: no critical or high. Mediums fixed or recorded: the queue's order was not guaranteed and its test could not fail; the reviewer role copied the staff check's reads of every session token; the notice is marked told before sending (recorded: at most once); no `sources` row for the draft (recorded) |
| Landed | By `but land t32-nomination-review --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| Queue order rested on `union all` arm order; its test was tautological | Medium | One query with an explicit order; the test asserts both halves and their order |
| `nomination_reviewer` read `auth.session` tokens and staff tables to run an invoker's-rights check | Medium | `check_listing_staff` is `security definer` (owner `listing_publisher`); the reviewer has EXECUTE only (pgTAP allowlist) |
| "Profile live" marked before it is sent, so a failure is never retried | Medium | Recorded as at-most-once in the ticket; the editor sees "could not be sent"; a resend tool waits for the mail provider (DP-29) |
| "Self-report source" not created; S2's `shop_revisions` | Medium | Recorded: listings have no source column; provenance is `submissions.shop_id` and the audit event; revisions are 38's |
| Slug race returned a 500 | Low | Retried with the next number |
| Rejected badge muted, not the error outline | Low | `destructive` (COMPONENT-STATES §3) |
| Mail cut a 500-character reason at 300 | Low | `{reason}` keeps 500 |
| Tautological mail check; `liveNotices` refusal untested; e2e prefix shared with an integration cleanup | Low | Fixed |
| 403 for non-editors; copy and ROLES records; approval sends nothing; whole-queue reads; `text-link` class repeated | Low | Recorded (D-043's 404 for non-staff; COPY §11/§14 and ROLES.md on the lane; the rest in the ticket) |

Changed tests: new `tests/integration/nomination-review.test.ts` (7), new `tests/e2e/nomination-publishing.spec.ts` (1, `publishing` project), `tests/e2e/admin.spec.ts` (the sweep and the no-role 404), `tests/unit/mail-templates.test.ts`, `db/tests/public_access.test.sql`, `tests/integration/listings.test.ts` (shared `tests/support/staff-session.ts`), `tests/integration/nominations.test.ts` (cleanup of its upper-case rows).

## t33-request-a-claim

Content: ticket 33 (`.scratch/atlas-v1/issues/33-request-a-claim.md`), the "claims and moderation" priority.

- An unclaimed profile shows "Not claimed yet" and **Own this shop? Claim it.** The claim runs as the approved D-025 design: entry (with "Free. You never need PREPTA to claim, edit or be listed."), sign-in at `/shops/[slug]/claim/sign-in` (the mailed link continues to the next step), evidence, and `/dashboard/claims/[id]` with the stepper and, when another account also asked, the competing notice (never who).
- Migration 0013: a private `claims` table and a NOLOGIN `claim_requester` owning `request_claim` and `own_claim`, which `atlas_app` may execute. Each first runs `check_account_session`, a security definer owned by `listing_publisher`, so session tokens stay readable by one role. A claim is pending only: no membership, no public change. The database decides the email-domain and callback signals and requires the updates consent; 5 pending claims per account. The migration is reversible, with the rollback written in it.
- Sign-in carries a same-site `next`; `safeNext` now refuses dot segments that resolve to `//host`. The Proxy answers 404 for a claim page of a claimed or unpublished listing.

| Field | Value |
|---|---|
| Commits | `d46ba5e` (build); `3dd6f70` (review fixes); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `3dd6f70`: `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (168); `pnpm test:db` PASS; `pnpm budget` 0; `pnpm secrets:scan` no leaks. Full e2e: 915 passed, 3 failed, 680 skipped, 2 did not run (9.9 min, load average up to 16 from other projects' containers and a stray `gs`). The 3 were timing failures outside this lane: the filters keyboard test (1440 dark, 1280 light) and Firefox's scenario 16 sign-in wait. Rerun on the same commit, `--last-failed --no-deps`: those 3 and the `publishing` project's 2 passed. The full run on `d46ba5e` had the same pattern (3 timing failures, all passing on rerun) |
| JS budget (docs/06) | Four new routes, baselines recorded with `pnpm budget --update`: `/shops/[slug]/claim`, `/shops/[slug]/claim/sign-in`, `/shops/[slug]/claim/evidence`, `/dashboard/claims/[id]` |
| Review | Two axes, one pass: no critical or high. Mediums fixed: the required consent existed only in zod; the sign-in step did not match the approved design; the status page and keyboard path were unchecked at every width |
| Follow-up | `filters.spec.ts` "keyboard: open a group…" failed in two consecutive full runs under load and passed alone: it presses Enter before the disclosure is interactive. A test fix (wait for the disclosure) is its own small lane |
| Landed | By `but land t33-request-a-claim --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| The required updates consent was enforced only by zod; the database stamped it anyway | Medium | `request_claim` takes it and refuses a claim without it (integration) |
| The sign-in step was the generic /login, not the approved claim step | Medium | `/shops/[slug]/claim/sign-in`: "Step 1 of 3 · Sign in", the field hint, the listing beside it |
| Keyboard path, touch targets, status page at every width unchecked | Medium | The e2e sweeps sign-in, evidence (error) and received at 360–1440 light and dark, walks the form by keyboard and measures 44px targets; the profile link is a 44px target on phones |
| `safeNext` let `/.//host` through | Low | Resolved and refused (unit) |
| Host matched case-sensitively in SQL, insensitively in TS | Low | Both lower-case |
| The 5-pending count raced; a double submit gave a 500 | Low | Per-account advisory lock; the second answers `exists` |
| Duplicated layout, a flag argument, a copied slug pattern, an over-wide `own_claim`, "city-level" for hidden listings, errors without messages, tautological and shared-fixture tests | Low | Fixed (`ClaimLayout`, `isClaimableSlug`, one `SLUG`, slimmer `own_claim`, inline errors, integration on shops the e2e never claims, a positive callback test) |
| Notes counter; records outside the commit | Low | Counter recorded as not built; records on this lane |

Changed tests: new `tests/integration/claims.test.ts` (7), new `tests/e2e/claims.spec.ts` (3, once), `tests/integration/sign-in.test.ts` (next), `tests/unit/sign-in.test.tsx` (safeNext), `db/tests/public_access.test.sql`.

## fix-filters-keyboard-flake

Content: a test fix, the follow-up recorded under t33-request-a-claim. `tests/e2e/filters.spec.ts` "keyboard: open a group…" pressed Enter on the native `<details>` before hydration, when the values were still the no-JavaScript checkboxes, so Tab could land on one of them under load. It now waits for the hydrated In-house switch (Radix's `data-state`; the no-JavaScript input has the same role and name but no `data-state`). No assertion was removed or loosened.

| Field | Value |
|---|---|
| Commits | `0f7877c` (first wait); the review fix and this record in the next commit |
| Checks (2026-11-07, Claude) | `pnpm lint` and `pnpm typecheck` 0; the test at 1440 light, 1440 dark and 1280 light, `--repeat-each=3`: 9 passed, after the review fix |
| Review | Two axes (one reviewer, test-only diff): high: the first wait (`switch` visible) matched the no-JavaScript input too, so it did not wait for hydration; medium: its comment said the same. Both fixed |
| Landed | By `but land fix-filters-keyboard-flake --yes` after `but pull --check` |

## t39-claim-decisions

Content: ticket 39 (`.scratch/atlas-v1/issues/39-claim-decisions.md`), the "claims and moderation" priority.

- `/admin/claims` lists claims; a claim's page shows the claimant's role and signals (none approves), notes, the listing's current owner and every claim on it, and the decision form.
- **Approval:** makes the claimant the listing's one owner (a membership, audited by its trigger with the editor as actor). The profile says "Owner claimed · since {date}" at once.
- **Approving over an owner:** needs an override reason. The previous membership ends, that owner's claim reads as ended, and they are mailed. Without the reason the answer is `needs_override`, so competing claims are never both approved silently.
- **Rejection:** the claimant gets the reason, never the internal note.
- **Own claim:** an editor cannot decide their own claim.
- **Claimant's page:** shows the decision (approved, rejected in the error colour, or ended).
- **Migration 0014:** adds the NOLOGIN `claim_reviewer`. It is reversible, with the rollback written in it.

| Field | Value |
|---|---|
| Commits | `caa802f` (build); `fbc2e3e` (review fixes); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `fbc2e3e`: `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (175, and the new file passed a second run without a reset); `pnpm test:db` PASS; full e2e 921 passed, 680 skipped (classified), 0 failed (10.4 min); `pnpm budget` 0; `pnpm secrets:scan` no leaks. The full run on `caa802f` had 2 failures, both in this lane's new tests (a locator matching the route announcer; the admin sweep's timeout too short for its scans), fixed in `fbc2e3e` |
| JS budget (docs/06) | `/admin/claims` and `/admin/claims/[id]` are new routes: baselines recorded with `pnpm budget --update` |
| Review | Two axes, one pass: no critical or high. Mediums fixed: an override left the old owner's page saying "You manage" and told them nothing; a rejection showed a success tick; an editor could approve their own claim; the audit test failed on a rerun |
| Landed | By `but land t39-claim-decisions --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| An override left the replaced owner's claim "approved" and unmailed | Medium | `ended_at`; "You no longer manage {shop}."; "About {shop} on Print Shop Atlas" mail (Claude's draft) |
| A rejected decision rendered as a done tick | Medium | A `rejected` step: error colour, ×, `aria-current` |
| An editor could decide their own claim | Medium | Refused in `decide_claim` (42501), tested |
| The audit assertion failed on a second run | Medium | Reads from this run's first audit id; per-run addresses; passed twice |
| No test of two approvals of different claims at once | Low | Added: one owner, one `needs_override` |
| Override text only in a mutable column | Low | Also in the `claim.approved` event |
| Rejections expired public cache tags | Low | Approvals only |
| Repeated queue-card classes; duplicated result type; an alias; unused fields and copy; the badge's type | Low | `queueCard`, `DecisionResult`, `Account`, removed, a union type |
| Approved and override views unswept; `claim.rejected` unasserted; copy that promised a mailed reason on approval; the page title | Low | Swept, asserted, reworded, "Claim progress" |
| Likely duplicates and fuller prior ownership | Low | Recorded as not built (37, audit log) |

Changed tests: new `tests/integration/claim-decisions.test.ts` (7), new `tests/e2e/claim-decisions-publishing.spec.ts` (1, `publishing` project), `tests/e2e/admin.spec.ts` (claims in the sweep), `tests/e2e/claims.spec.ts` (decided states), `tests/unit/mail-templates.test.ts`, `db/tests/public_access.test.sql`, `tests/support/staff-session.ts` (`verifiedAccount`).

## t43-social-generator

Content: ticket 43 (`.scratch/atlas-v1/issues/43-editor-social-generator.md`), the "Instagram templates" priority.

- `/admin/social` (staff only): editors make The Print Map (post 1080×1350, story or Reel cover 1080×1920, link card 1200×630), Finishing Finder (post) and Shop spotlight (post) from live data, with a preview and a PNG download from `/admin/social/image`.
- Drawn by `ImageResponse` with lib/og's faces, token colours and marks, as the approved D-025 social designs.
- **Plate:** a stylised plate (the shops' public positions on a lettered grid) stands in for the OpenStreetMap street plate until the tiles decision.
- **Numbers:** every number is the discovery search's count over published listings, and capabilities appear only with their evidence labels.
- **Headlines:** up to two lines, no figures, nothing COPY §9/§12 rule out (the rules now live in `lib/content-rules.ts`, shared with the content lint).
- **Spotlights:** need the shop's permission confirmed.

| Field | Value |
|---|---|
| Commits | `7e7cb0d` (build); `0be1dd0` (review fixes); this records commit |
| Checks (2026-11-07, Claude, Node 24.14.1) | On `0be1dd0`: `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (179); full e2e 921 passed, 680 skipped (classified), 0 failed (10.6 min); `pnpm budget` 0; `pnpm secrets:scan` no leaks. The full run on `7e7cb0d` was also green (921 passed, 0 failed) |
| JS budget (docs/06) | `/admin/social` is a new route: baseline recorded with `pnpm budget --update` |
| Visual review | `docs/review/evidence/43-social/` (10 renders, with and without the longest headline), its README lists each deviation from the designs |
| Review | Two axes, one pass: one high, fixed: a custom headline pushed the story and link layouts off the sheet. Mediums fixed: four template switches; Finishing Finder overflowing at 4 shops; figures in headlines; spotlights without permission; rank-like numbers; the in-house line without a qualifier; disclosures under 26px |
| Landed | By `but land t43-social-generator --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| A headline broke the story and link layouts | High | Sized by its own text, capped at two lines on every size; rendered in the evidence |
| The template switch repeated four times | Medium | One `TEMPLATES` record |
| Finishing Finder overflowed with 4 shops | Medium | At most 3, with "{shown} of {n}" |
| Headlines could carry invented numbers or ranks | Medium | Figures and "#" refused |
| Spotlights without the shop's permission | Medium | A required "The shop agreed" confirmation (methodology) |
| "No. 001" and numbered rows read as ranks | Medium | Place only; unnumbered rows |
| "{m} print … in-house" with unchecked capabilities | Medium | "{m} report … in-house" (Claude's draft, recorded) |
| Disclosures under 26px; deviations unrecorded | Medium | 26px; the evidence README and COPY §10 record each |
| Non-null reads; 404 on an outage; `route.tsx` without JSX; the evidence variable in `.env.example`; docs/03's route name; small smells; test gaps | Low | Fixed (null-safe, 503, `route.ts`, `TEST_ONLY`, docs/03, `HEADLINE_MAX`, the headline renders and permission tests) |

Changed tests: new `tests/integration/social.test.ts` (4), `tests/e2e/admin.spec.ts` (the generator in the sweep: the page at every width, each PNG's size over HTTP, the download name, a refused headline, signed out is the 404), `tests/unit/content-lint.test.ts` (rules moved to `lib/content-rules.ts`), `tests/unit/env-example.test.ts`.

## t44-activity

Content: ticket 44 (`.scratch/atlas-v1/issues/44-privacy-safe-analytics.md`), the "PREPTA owner tools and analytics" priority.

- `activity_counts` (migration 0015) stores a count per UTC day, event and dimension, nothing else; the events and their dimensions (docs/04 "Measurement definitions") are checked in the table.
- A NOLOGIN `activity_recorder` owns `record_activity` and `staff_activity`; `atlas_app` never touches the table directly.
- **How counting works:** browsers count with a same-origin `sendBeacon` to `/api/activity` (no cookie, nothing about the request stored, off-list pairs ignored, dropped while the app's pool is busy).
  - A pair is counted once per context in the tab.
  - Website links carry `data-activity` and one listener in the layout counts their clicks.
  - Nominations count on the server.
- `/admin/activity` shows each event over 7 days against the 7 before, the north-star proxy and 14 days by day.

| Field | Value |
|---|---|
| Commits | `4690c50` (build); `d64e2b6` (review fixes); `00f2afc` (one delegated listener, to keep the profile within its budget); this records commit |
| Checks (2026-11-08, Claude, Node 24.14.1) | On `00f2afc`: `pnpm check` 0 (313 unit); full e2e 923 passed, 698 skipped (classified), 0 failed (6.3 min); `pnpm budget` 0. On `d64e2b6`: `pnpm test:integration` 0 (183), `pnpm test:db` PASS, e2e 923 passed, 0 failed; `pnpm secrets:scan` no leaks. The first full run on `4690c50` ran 2.1 h under a load average up to 28 (other projects' workloads): 35 e2e timeouts, a unit timeout (press kit) and one integration failure (`staff-mfa`, an RLS error that passed 3 of 3 runs alone afterwards); all superseded by the runs above |
| JS budget (docs/06) | `/admin/activity` baseline recorded with `pnpm budget --update`. `/shops/[slug]` is at its limit (206.2 kB of 206.2 kB): the per-link client component first pushed it 0.1 kB over, and was replaced by one listener in the layout. The next profile growth needs a justified re-baseline |
| Review | Two axes, one pass: no critical or high. Mediums fixed: the unthrottled beacon could exhaust the app's pool; filter changes and Back/Forward re-counted; the map's and lists' website clicks were missed or miscounted; the admin numbers and the beacon's payloads were untested |
| Landed | By `but land t44-activity --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| A flood of beacons could exhaust the `atlas_app` pool | Medium | Dropped while the pool has waiting requests; content-length checked first; the residual and an edge rate rule (ticket 64) recorded |
| Filter changes re-counted the search; Back/Forward re-counted | Medium | Once per scope and context, in the tab |
| Map popover clicks missed; list clicks counted as Explore cards | Medium | `map` and `list` dimensions; the north star counts card and map clicks |
| Admin counts and the J7 proof untested | Medium | Seeded counts asserted; the beacon bodies asserted exactly |
| Body read before the size check; stringly typed pairs; the north-star predicate in the page; an unrecognised place search uncounted; docs behind; J7 over four pages | Low | Fixed (`lib/activity-events.ts`, nine pages, docs/04, TEST-SEAMS, ROLES) |

Changed tests: new `tests/integration/activity.test.ts` (4), new `tests/e2e/activity.spec.ts` (2, once), `tests/e2e/admin.spec.ts` (Activity in the sweep with seeded counts), `tests/unit/chrome-copy.test.ts` (technical props), `db/tests/public_access.test.sql`.

## t45-share-images

Content: ticket 45 (`.scratch/atlas-v1/issues/45-share-images-public-data.md`), the share-image part of the "Instagram templates" and "owner tools" priorities.

- Every published profile offers "Download share image (PNG)": a post (1080×1350), a story (1080×1920, Instagram's safe areas kept) and its link preview (1200×630), from `/shops/[slug]/share-image`. The Proxy's status check covers that path, so a suppressed or unknown listing gets the shared 404.
- **Images:** as the approved D-025 share designs, with the stylised plate until ticket 22.
  - The place line reads "{place} · {postal code}", or says the exact location is not public.
  - "Prints in-house" or "Capabilities listed" heads up to three rows with their labels.
  - The signals follow, then "Find us on / Print Shop Atlas".
  - The shop's own public position sits on the plate, never a city-level listing's stored point.
- A download counts `social_export_created` by the beacon.

| Field | Value |
|---|---|
| Commits | `879beda` (build); `73c8dde` (review fixes); this records commit |
| Checks (2026-11-08, Claude, Node 24.14.1) | On `73c8dde`: `pnpm check` 0 (313 unit); `pnpm test:integration` 0 (186); `pnpm budget` 0; `pnpm secrets:scan` no leaks. Full e2e: 912 passed, 10 failed, 706 skipped, 3 did not run, in 26 min under a load average up to 43 (other workloads); the 10 were timeouts in map, admin-sweep, sign-in-limit, add-shop-limit, favicon and toast tests that this lane does not touch. Rerun on the same commit, `--last-failed --no-deps --workers=1`: 12 passed, 1 skipped by its project rule, with the `publishing` project. The full run on `879beda` was green (924 passed, 0 failed) |
| JS budget (docs/06) | `/shops/[slug]` re-baselined by hand, this route only, from 191,986 to 211,311 bytes (206.4 kB gzip; the old limit was 206.2 kB). Why: the message catalogue (`messages/en.json`) is bundled whole into every client component that reads it, and grew with the copy of tickets 32–45 (about 11.7 kB gzip of the profile's 19.3 kB growth since ticket 09); the rest is the share buttons (24), the claim card (33) and the activity tracker (44), each within tolerance when it landed. Follow-up: split the catalogue by namespace so client bundles carry only their own strings; `/design-system` (0.4 kB headroom), `/login` (1.5 kB) and `/` (3.1 kB) are next to reach their limits |
| Visual review | `docs/review/evidence/45-share/` (6 renders, with a long record), its README lists the differences from the designs |
| Review | Two axes, one pass: one high, fixed: a long label or source pushed the plate off the story. Mediums fixed: the server-side count could be inflated (HEAD, crawlers, cross-site); a 50-shop ceiling on the marker; the download links' names; the design's content (postal code, "Prints in-house", the signals, the foot); "{shown} of {n}"; deferred hand-offs unrecorded; the image text untested |
| Landed | By `but land t45-share-images --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| A long label or evidence pushed the plate off the story canvas | High | Fixed column widths, one line per row; a long-record render in the evidence |
| Server-side `social_export_created` inflatable by HEAD, crawlers and cross-site loads | Medium | Counted in the browser by the beacon (`data-export`) |
| `shopMarker` stopped at a place's first 50 shops | Medium | Pages through the place |
| Link names without "download" or "share image" | Medium | "Download share image, …" in a list labelled by its heading |
| Differences from the approved design unrecorded | Medium | Postal code, "Prints in-house", signals and the foot built; the README records the plate |
| No "{shown} of {n}"; hand-offs from 24 and 46 neither built nor deferred; image text untested | Medium | Fixed; deferred in the ticket; `shareCardText` compared with the database |
| Duplicated size table; re-inlined patterns; budget attribution; "Find us on" for unclaimed shops; COPY entries | Low | One `SIZES`; the budget attributed above; the owner call recorded; COPY §7 |

Changed tests: new `tests/integration/share-images.test.ts` (3), new `tests/e2e/share-images.spec.ts` (1, once), `tests/e2e/share.spec.ts` (an exact link name).

## t38-corrections

Content: ticket 38 (`.scratch/atlas-v1/issues/38-corrections-problem-reports.md`), in the owner's "claims and moderation" and "PREPTA owner tools" lines (it unblocks 47 and 48).

- Every published profile's freshness note ends "Something wrong or out of date? **Suggest a correction**", which opens `/report/[shopId]`. Anyone, without an account, reports one of two things:
  - a correction: which detail (name, website, postal code, description, a capability or something else), what it should say, an optional evidence link;
  - a problem: what is wrong.
  The Proxy answers 404 for an id that is not a published listing. Nothing public changes on a report.
- **Abuse limits:** a honeypot; 5 reports an hour per client (own key); 5 receipts an hour per address, shared with nominations (`recipientSlot`). A website or evidence link must be a public web address (`isPublicWebsite`, now shared in `lib/external-link.ts`, and the `web_address` domain).
- **Receipt:** the visitor's email, when given, only receives the 07 receipt and is never stored.
- `/admin/reports` (editors and admins with a stepped-up session):
  - Approving a name, website, postal code or description correction applies it at once (cache tags expire), as a revision with the value before and after as stored.
  - A problem report, or a capability or "something else" correction, is acknowledged and links to the listing's page.
  - A rejection changes nothing. Every decision needs a reason, takes an optional internal note and is audited.
- **Migration 0016:** `reports`, `shop_revisions`, the `web_address` domain and the NOLOGIN `report_reviewer` (with `staff_reports`, `decide_report`). It is reversible, with the rollback written in it.

| Field | Value |
|---|---|
| Commits | `9ffe7da` (build); `892301a` (C-XSS at the form, no read on reports); `a4dc961` (review fixes); `e814c51` (budget, test fixes, ticket record); this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | On `e814c51`: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (313 unit); `pnpm test:integration` 0 (202, on `a4dc961`; the reports file 16 of 16 again on `e814c51`); `pnpm test:db` PASS (67); `pnpm budget` 0 after the baselines below; `pnpm secrets:scan` no leaks. Full e2e (`pnpm test:e2e`, 4.9 min): 962 passed, 1 failed, 707 skipped, 4 did not run (the `publishing` project, which waits for every other project). The failure was `phone-shell.spec.ts:106` at 390×844 dark (a flick's velocity, under a load average of about 35 from other workloads), which this lane does not touch. It failed once more in a `--last-failed --no-deps --workers=1` rerun, then passed 9 of 9 (`--repeat-each=3` at 390 light and dark and 360 dark) when the load fell. The `publishing` project then passed 4 of 4 with `--no-deps`. Earlier, on `9ffe7da`: 953 passed and 10 failed (the problem-report resubmit at every width: the select reset, fixed in `a4dc961`) |
| JS budget (docs/06) | Three new routes recorded with `--update`: `/report/[shopId]` 214,145 (the form, the one client component), `/admin/reports` 209,195, `/admin/reports/[id]` 209,756. `/design-system` re-baselined by hand, this route only, from 208,753 to 230,407 bytes (225.0 kB gzip; limit was 224.2 kB). It is a QA page until ticket 65. It grew with the controls added to it since its baseline, and with the message catalogue, which is bundled whole into every client component that reads it (13.5 kB gzip now). `/login` has 0.3 kB of headroom left. **Next lane: split the catalogue so client bundles carry only their own strings**, before ticket 48 adds more copy |
| Review | Two axes, one pass, no critical or high. Mediums fixed: internal hosts accepted as a website or evidence (docs/05 SSRF); the visitor's email stored with no use after the receipt; C-XSS not tested on the public profile; no route from a report to the listing page. Lows fixed: the place trigger ran on every correction; a failed audit insert read as a failed report; app/DB URL rules disagreed; ROLES.md; repeated class strings; the receipt block duplicated; `reportTarget` queried twice. Recorded, not built: per-listing revision history on `/admin/listings/[id]`; applying capability corrections (48/51); the receipt's "correction" wording for problem reports (owner copy call) |
| Landed | By `but land t38-corrections --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| Website correction and evidence accepted `http://169.254.169.254`, `localhost`, private IPs | Medium | `isPublicWebsite` at the form, the `web_address` domain in the table and in `decide_report`; integration cases for each |
| `reports.contact_email` kept indefinitely, used only for the receipt | Medium | Not stored; the receipt goes at submission; `wants_updates` removed from the queue |
| C-XSS: "public profile byte-identical", markup on the profile untested | Medium | The publishing spec compares the profile's text before and after the reports, and applies a name with markup shown as text |
| Capability/other corrections not applied; no path to suppression | Medium/Low | Acknowledged with a link to the listing page; capability edits are 48/51 |
| No per-listing revision history view | Medium | Recorded follow-up; each report's page shows its revision |
| Place trigger fired on every correction (all columns in SET) | Low | One column per correction |
| Audit insert failure reported the saved report as failed | Low | Best effort, as nominations |
| Selects reset to their first option after an answer (found by e2e) | Low | Remounted with what was sent, as the checkbox |
| Duplicated receipt limit, class strings, UUID regex, `Outcome` type; ROLES.md out of date; `reportTarget` twice | Low | `recipientSlot`, `fieldError`, `z.uuid()`, `Outcome` reused; ROLES.md fixed; React `cache` |
| Problem reports get the "correction" receipt wording | Low | Owner copy call, COPY §7 |

Changed tests: new `tests/integration/reports.test.ts` (16), new `tests/e2e/report.spec.ts` (4, every project), new `tests/e2e/report-publishing.spec.ts` (1, `publishing`), `tests/e2e/admin.spec.ts` (the reports pages in the width sweep, timeout 300 s), `db/tests/public_access.test.sql` (the role's grants).

## messages-split

Content: the follow-up recorded by tickets 45 and 38 (their "JS budget" rows): the message catalogue was bundled whole into every client component that read `lib/messages.ts`, so every ticket's copy grew every route's first-load JavaScript.

- `messages/en.json` becomes one file per namespace in `messages/en/` (21, the same keys and order). `lib/messages.ts` assembles them for server code, with the same API. The placeholder helpers `format` and `around` move to `lib/message-format.ts`, which has no strings.
- The 18 modules a client bundle reaches read only their own namespace files: the client components, the shared `alert-banner`, `sign-in-notice` and `filter-hint`, and `lib/shops/capability-labels.ts` (the result cards). The last one was found by the review's stronger guard.
- `tests/unit/client-copy.test.ts` walks each `"use client"` module's imports with the TypeScript compiler: static, relative, `export … from` and `import()`, skipping `import type` and `"use server"` modules. It fails if any reaches `lib/messages.ts`. Red-checked with a relative import, a dynamic import and a re-export of the catalogue.
- The content lint reads every file in `messages/en/`. COPY.md points at the folder. Ticket 74 has the hand-off: Dutch and French need one client-side locale seam.

| Field | Value |
|---|---|
| Commits | `7f7ad93` (split); `6e4ef85` (guard via the compiler, capability labels, ticket 74 hand-off); this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | On the final commit: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (367 unit, the new guard 34); `pnpm test:integration` 0 (202); `pnpm test:db` PASS; `pnpm budget` 0; `pnpm secrets:scan` no leaks. Full e2e, 5.2 min, under a load average up to 49 from other workloads: 951 passed, 12 failed, 707 skipped, 4 did not run (`publishing`). The 12 fell in one burst of database connection and query timeouts in the server log (explore, filters, map, add-shop, chrome, capabilities, the admin sweep), at 1280 light, with one at 1440 light and one in Firefox. Rerun `--last-failed --no-deps --workers=1`: 16 passed (the 12 and the 4 `publishing` tests). The run on `7f7ad93` before the fixes was 961 passed and 2 failed (a query timeout in the admin sweep and the phone-shell flick, both under load) |
| JS budget (docs/06) | First-load JavaScript fell on every route: about 11 kB gzip on most (`/` 204.3 → 193.2 kB, `/login` 209.2 → 198.8, `/shops/[slug]` 207.5 → 196.7, `/explore` 218.0 → 208.9, `/design-system` 225.0 → 213.9). Each route's baseline is the smaller of its old one and its new size: 22 routes are lowered to the new size, so the tolerance now guards the smaller bundles. Nine keep their old, smaller baseline, because their size today still carries growth from earlier tickets within tolerance: `/`, `/_not-found`, `/about`, `/methodology`, `/auth/callback`, `/login`, `/add-shop`, `/press` and `/admin/mfa`. A re-baseline that raised them would absorb that growth (review finding) |
| Review | One combined pass (a refactor with no ticket spec; the goal is the recorded follow-up). No critical or high. Fixed: the guard missed relative imports, re-exports and `import()` (medium; now resolved by the compiler, which found the capability-labels leak); `--update-all` raised nine baselines and absorbed earlier drift (medium; each route keeps the smaller of its old and new baseline). Recorded: the locale is now named in 18 client-side modules (ticket 74 hand-off); `/admin/mfa` ships all of `admin.json` and the report form all of `nominate.json` for one string (low, kept) |
| Landed | By `but land messages-split --yes` after `but pull --check` |

## t48-owner-dashboard

Content: ticket 48 (`.scratch/atlas-v1/issues/48-owner-dashboard-reviewed-edits.md`), the owner's priority line "PREPTA owner tools and analytics".

- `/dashboard` lists an approved owner's listings (with the last owner update and the proposals waiting) and their claims. The signed-in `/login` links to it.
- `/dashboard/shops/[id]`:
  - each of description, website, public email and phone shows what the profile shows now, is marked "Reviewed before it’s published" and has its own proposal form;
  - "Confirm details are current" dates the profile's last owner update at once;
  - the profile link can be copied without any PREPTA sign-up;
  - the PREPTA panel's slot (56) is in the page.
- Proxy answers 403 for a signed-in account that does not manage the listing, for the page and any action posted to it (the branded `/dashboard/forbidden`, fetched like the admin refusal), and redirects a signed-out one to sign in.
- **Proposals:** each is a correction with its author in ticket 38's `reports` and queue. An editor's approval publishes it as a revision and dates the last owner update.
- **Contact details (D-042):** applied with the owner's permission. A lone one applies only when the other detail is empty or already the owner's ("needs both" otherwise). A former owner's proposal is "stale".
- A claim approval counts `listing_claim_approved` (ticket 44).
- **Migrations:**
  - 0017 adds two enum values, with the type-rebuild rollback written in it;
  - 0018 adds the NOLOGIN `owner_editor` with `owner_shops`, `owner_claims`, `owns_shop`, `propose_owner_edit` and `confirm_owner_details`, a unique waiting proposal per owner, listing and field, and the owner-aware `staff_reports` and `decide_report`. It is reversible, with the rollback written in it.

| Field | Value |
|---|---|
| Commits | `0ec21d1` (build); `0d52a4e` (axe link names, test fixes, budget); `4b8241b` (review fixes, docs); this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | On `4b8241b`: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (369 unit); `pnpm test:integration` 0 (214, the owner file 12); `pnpm test:db` PASS (67); `pnpm budget` 0; `pnpm secrets:scan` no leaks. Full e2e on `0d52a4e` (`pnpm test:e2e`, 6.7 min): 1000 passed, 707 skipped, 0 failed, with the `publishing` project. After the review fixes, on `4b8241b`, the affected specs on every project (`dashboard`, `admin` sweep, `report`, `sign-in`; `--no-deps`): 152 passed, 36 skipped by their project rules; the `publishing` project 5 of 5 |
| JS budget (docs/06) | Three new routes recorded with `--update`: `/dashboard/shops/[id]` 197.8 kB gzip (the proposal form, the one new client component), `/dashboard` and `/dashboard/forbidden` 194.0 kB. `/login` 199.6 kB (the "Your shops" link), within tolerance |
| Review | Two axes, one pass. One high, fixed: a former owner's proposals outlived an ownership override. The new owner saw and replaced them under the old author, and an editor could approve them as the shop's permission. Now an owner sees and replaces only their own, and a proposal whose author no longer manages the listing answers "stale". Mediums fixed: one permission and source cover both contact details (D-042), so approving one could publish a detail the owner never gave, rewrite another source's provenance, or (in the first draft) delete the other; now the pair applies together or "needs both", and nothing is deleted. Lows fixed: two concurrent proposals could both be waiting (unique index); the permission was dated at approval (now when sent); the database's refusal of a value read as "try again"; a misleading refusal message; unused owner reads (claimed and decided dates, the slug; values stored without permission are no longer returned); rollback text; duplicated badge variants and contact checks; an untyped allowlist. Recorded: an owner cannot yet withdraw a contact detail (with FR-028's requests, 49); `/dashboard` itself answers a database outage with the error page, not 503 (the shop pages get 503 from Proxy); an action posted to another path is refused by the database, not by a 403 |
| Landed | By `but land t48-owner-dashboard --yes` after `but pull --check` |

| Finding | Severity | Outcome |
|---|---|---|
| A former owner's waiting proposals shown to, replaced by and approvable for the new owner | High | Own proposals only; "stale" at approval; integration test of an override |
| One contact permission and source for both details: a lone approval could publish, re-source or delete the other | Medium | Applied as a pair, or "needs both"; nothing deleted; integration test on D07 |
| Two concurrent first proposals | Low | Unique waiting proposal per owner, listing and field (`on conflict`) |
| Permission dated at approval | Low | Dated when the owner sent it |
| Email the app accepted and the database refused read as "try again" | Low | The app checks the database's rule; a refusal is the field's error |
| "Your session has ended" for a non-owner | Low | "Sign in again with the account that manages this listing" |
| Owner role read unused columns and private contact values | Low | Dropped; values stored without permission are never returned, only which fields hold one |
| Rollback text (function count, re-grants, applied values) | Low | Corrected in 0017 and 0018 |
| Duplicated badge variants, contact-field checks, untyped field allowlist | Low | `ReviewBadge` label, `CONTACT_FIELDS`, a typed list |
| No contact withdrawal; `/dashboard` outage answer; the 403 is path-based | Low | Recorded above |

Changed tests: new `tests/integration/owners.test.ts` (12), new `tests/e2e/dashboard.spec.ts` (3, every project), new `tests/e2e/owner-publishing.spec.ts` (1, `publishing`), `tests/e2e/claim-decisions-publishing.spec.ts` (the approval count), `tests/integration/reports.test.ts` (the audit's owner flag), `db/tests/public_access.test.sql` (the roles' grants).

## t55-share-kit

Content: ticket 55 (`.scratch/atlas-v1/issues/55-owner-share-kit.md`), the owner's priority line "PREPTA owner tools and analytics".

- `/dashboard/shops/[id]/share` (linked from the owner page):
  - previews ticket 45's three share images of the published listing exactly as they download;
  - links each download, counted by the beacon;
  - offers the profile link to copy;
  - has no PREPTA or marketing opt-in;
  - says so when the listing is not public.
- The Proxy's owner check covers the path. `requireOwnerShop` (`lib/owners.ts`) is the owner pages' shared preamble.
- The profile's download link is now the shared `ShareImageLink`.

| Field | Value |
|---|---|
| Commits | `ffff8b3` (build); `4ad665d` (layout, budget); `81a8b65` (review fixes); this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | After the review fixes: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (369 unit, the token hygiene rule included); `pnpm test:integration` for owners and reports 0 (28); `pnpm budget` 0. E2E for the share kit, dashboard, share images and share specs on every project (`--no-deps`): 87 passed, 9 skipped by their project rules. Full e2e on `4ad665d` (`pnpm test:e2e`, 5.1 min): 1022 passed, 0 failed. Since then: the grid's breakpoints, the shared link and owner preamble, copy and tests, all covered by the specs above |
| JS budget (docs/06) | `/dashboard/shops/[id]/share` recorded with `--update` (195.1 kB gzip; no client code of its own) |
| Review | Two axes, one pass. One high, fixed: `sm:` is not a brand breakpoint, so the "two columns" fix generated nothing and the token hygiene test would fail (my unit run came before that edit); now one column, two from md, three from xl. Medium fixed: the unpublished, signed-out and keyboard states were untested. Lows fixed: "yet" for a suppressed listing; the copy-failure toast's "select it below" (the link is now below and selectable); the beacon assertion counted other projects' exports (now this click's request body); the download link duplicated from the profile (shared `ShareImageLink`); a size label read three times; the copied owner-page preamble (`requireOwnerShop`); heading styles; terse names; COPY entries. Kept: `max-h-[60vh]` as on the admin social preview |
| Landed | By `but land t55-share-kit --yes` after `but pull --check` |

Changed tests: new `tests/e2e/share-kit.spec.ts` (3, every project).

## t56-prepta-panel

Content: ticket 56 (`.scratch/atlas-v1/issues/56-prepta-owner-panel.md`), the owner's priority line "PREPTA owner tools and analytics".

- An owner's own listing page shows a "Provided by PREPTA" panel only when both of these hold:
  - `NEXT_PUBLIC_PREPTA_URL` holds an https URL;
  - `content/prepta/owner-panel.md` names the owner's approval.

  As shipped the claim is unapproved, so the panel is absent everywhere (D-050).
- **The link:**
  - drops any configured query;
  - carries only the documented `utm_campaign=owner-panel` parameters;
  - opens a new tab and sends no referrer;
  - counts `prepta_resource_opened`.
- **A malformed claim file:** it hides the panel and is logged; the owner page still works.
- **Shared reader:** place intros and the claim share `lib/approved-text.ts`.

| Field | Value |
|---|---|
| Commits | `97b8e3f` (build); the review fixes and records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | After the review fixes: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (374 unit, the S8 gate 4). Full e2e on `97b8e3f` (`pnpm test:e2e`, 8.6 min, load average up to 49 from other workloads): 1027 passed, 1 failed, 5 did not run (`publishing`). The failure was the admin width sweep's 300 s timeout; its cleanup then met a closed pool, and its own rows from that run (2 reports on D2, 4 accounts, 2 nominations) were deleted by hand. Rerun with `--no-deps --workers=1` at a load of about 8: the sweep and the new placement spec passed, and the `publishing` project 5 of 5. `pnpm budget` 0 |
| JS budget | No route changed beyond tolerance; the panel is server-rendered |
| Review | Two axes, one pass, no critical or high. Medium fixed: a malformed claim file broke the owner page (now hidden and logged). Low fixed: a literal byte-order mark in the parser's regex (the escape is back); the link's colour (`text-link`); the duplicated file reader and type aliases (`readApprovedText`, `ApprovedText`, `PreptaResource`); the misleading `PREPTA_UTM` comment; the map step of the placement test could pass without testing (it now checks every same-origin data response Explore loads); docs/04's listener list. Recorded for the owner (D-050): the claim text, the URL (D-008), whether the panel should link to a separate preflight page, and the `owner-panel` campaign. Recorded gap: the panel's present state is verified by a server-render unit test, not a page-level axe pass, until a build has the URL and the approved claim; approval is not bound to the text (as for place intros) |
| Landed | By `but land t56-prepta-panel --yes` after `but pull --check` |

Changed tests: new `tests/unit/prepta-panel.test.tsx` (4), new `tests/e2e/prepta-placement.spec.ts` (1, once), `tests/e2e/dashboard.spec.ts` (the absent panel), `tests/unit/place-intros.test.ts` (the shared parser), `tests/unit/content-lint.test.ts` (the claim file).

Leftover test rows from timed-out runs on 2026-11-07 and 2026-11-08 (`*@admin-e2e.example.test` accounts and "Demo Widths" nominations) are still in the local database. They are not this lane's, so they were left alone.

## t49-unclaim-disputes

Content: ticket 49 (`.scratch/atlas-v1/issues/49-unclaim-delete-disputes.md`), the owner's "claims and moderation" line.

- **Owner, on their listing's page:**
  - "Step back" (confirmed) ends their membership and marks their claim ended; with no owner left the listing is unclaimed and "Owner claimed" leaves the profile at once;
  - "Ask for this listing to be removed" files a problem report marked as theirs.
- **Editor, on the listing's admin page,** "Owners" lists the owners. Each can be ended, or given to another account by its address, with a reason. The former owner is emailed the reason; a new owner is told.
- **Ending an ownership:** it closes the account's waiting proposals for the listing. Every release locks the listing first.
- **Migration 0019:**
  - `unclaim_shop`, `staff_owners`, `end_ownership` and `transfer_ownership` as `claim_reviewer`; `request_removal` as `owner_editor`; the shared `release_membership`, which no login role runs;
  - `owner_shops` re-created to ignore fieldless requests;
  - reversible, with the rollback written in it.

| Field | Value |
|---|---|
| Commits | `49b1ac9` (build); `4d28dc8` (review fixes, docs); `09e78ad` (owner_shops and fieldless requests); this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | On `09e78ad`: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (374 unit); `pnpm test:integration` 0 (222, the unclaim file 8); `pnpm test:db` PASS; full e2e (`pnpm test:e2e`, 4.4 min) 1034 passed, 707 skipped, 0 failed, with the `publishing` project; `pnpm budget` 0. The build commit's full run was 1034 passed and 0 failed too |
| JS budget | No route beyond tolerance; the new controls are server-rendered (the confirmation is the existing `ConfirmSubmit`) |
| Review | Two axes, one pass, no critical or high. Mediums fixed: a transfer was impossible in a real dispute (a claimed listing takes no claims), so `transfer_ownership` gives it to an account by its address; an owner's removal request was anonymous (now marked as theirs); a lock-order deadlock between stepping back and an editor's decision (every release locks the listing first, which also stops two releases leaving the label with no owner); the reason, emailed to the former owner, was labelled staff-only; the claimant's page said "gave the listing to another account" after any ending. Lows fixed: a step back that released nothing still audited; a former owner's waiting proposals could apply after a return (closed now); the confirmation promised a claim that may be unavailable; the shared component's doc reference; the result type (a union, no `!`); mail template names. Found by e2e: `owner_shops` failed on a waiting request with no field (null key) |
| Landed | By `but land t49-unclaim-disputes --yes` after `but pull --check` |

Changed tests: new `tests/integration/unclaim.test.ts` (8), new `tests/e2e/unclaim-publishing.spec.ts` (1, `publishing`), `tests/e2e/dashboard.spec.ts` (the removal request), `db/tests/public_access.test.sql` (the new functions, `claim_reviewer`'s reports columns).

## t47-removal-privacy

Content: ticket 47 (`.scratch/atlas-v1/issues/47-removal-privacy-requests.md`), launch readiness (FR-052).

- **Two interactions from every profile:** "Request removal or a privacy change", then Send, opens the report form's `removal_privacy` kind; no account needed. The footer's "Removal and privacy" leads to `/removal`.
- **A request:**
  - needs an address and a reason;
  - gets a due date one month out (the database's own trigger);
  - is acknowledged by email.
- **The queue:** waiting requests come first by due date, with the 7-day internal target and an overdue marker.
- **"Hide the listing"** suppresses it through the publishing service and records the hide, in one transaction. A listing already hidden for another reason is left alone and not recorded.
- **The decision's own hide or restore** runs in the same transaction as the decision:
  - approving hides the listing if it is still public;
  - rejecting restores it only if this request hid it.
- **The requester's notice:** it carries the reason, never the note, and can be sent again.
- **An owner's removal request** (ticket 49) is now such a request, at the account's address.
- **Migrations:** 0020 (an enum value) and 0021, both with rollbacks written in them.

| Field | Value |
|---|---|
| Commits | `934076a` (build); `b003cca` (footer link in COPY §4); `3673153` (review fixes); `3811905` (tests, budget, docs); this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | On `3811905`: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (374 unit); `pnpm test:integration` 0 (230, the removal file 8); `pnpm test:db` PASS; `pnpm budget` 0 (`/removal` recorded with `--update`, 194.0 kB). Full e2e (`pnpm test:e2e`, 7.0 min, load average up to 74 from other workloads): 1045 passed, 5 failed, 7 did not run. The 5 were timeouts under load, none in this lane's code: the admin MFA journey (whose cleanup then met a closed pool; its one leftover account was deleted by hand), map-select K-11 (streamed lines), two map-abort waits and a sign-in journey. Rerun at a load of about 13, `--last-failed --no-deps --workers=1`: 12 passed (the 5 and the 7 `publishing` tests), then `publishing` alone 7 of 7. The build commit's run had 1048 passed and 2 Firefox timeouts |
| Review | Two axes, one pass. One high, found by both, fixed: rejecting a request could re-publish a listing that something else had hidden. A "conflict" hide was recorded, and the action restored on rejection. Now hiding and the decision's hide or restore happen in the database, in one transaction each, and restore only what the request hid. Mediums fixed: the decision and the listing change were not atomic, and the change's outcome was ignored; the shop came from a form field; a failed notice could not be resent; the owner's removal request was not a removal request; the restore and approve-without-hide branches were untested (both are now integration tests). Lows fixed: decided removals sorted above newer decisions; the 7-day target was not shown; a dead "wants notice" column; stale copy (the page title, the queue lede, the details label, the action comment); the kind list in four places; only removal requests may hold an address (a table check); the address purge handed to 61 |
| Landed | By `but land t47-removal-privacy --yes` after `but pull --check` |

Recorded for the owner: a partial privacy change (one detail) can only be met by hiding the listing or a correction (no erasure tool for a single detail yet); `/removal` is a new route for the footer link (spec §5 puts the entry point on `/contact`, ticket 60, which will link here).

Changed tests: new `tests/integration/removal.test.ts` (8), new `tests/e2e/removal.spec.ts` (2, every project), new `tests/e2e/removal-publishing.spec.ts` (1, `publishing`), `tests/unit/chrome-copy.test.ts` (the footer), `tests/integration/unclaim.test.ts` and `tests/e2e/dashboard.spec.ts` (the owner's request kind), `db/tests/public_access.test.sql`.

## t60-legal-pages

Content: ticket 60 (`.scratch/atlas-v1/issues/60-contact-privacy-terms.md`), launch readiness (FR-002, FR-052.1).

- `/contact` shows `CONTACT_EMAIL` as a mail link, or, in a local build without one, says it comes before launch. It also gives the faster routes for a listing: corrections, removal and privacy requests, the press kit.
- A build for any deployment (a site URL that is not local) fails without a valid address (`lib/contact.ts`, run by `next.config.ts` like the demo guard).
- `/privacy` and `/terms`:
  - Markdown drafts opening "Pending legal review", for the owner and counsel (D-010), true to the code today;
  - they name Cloudflare Turnstile and Neon (owner-approved, D-037, D-048);
  - the controller and the mail provider are named as pending, and the retention job (61) as planned;
  - they disclose that the map is drawn from data the atlas serves itself.
- The footer is complete, as COPY §4.

| Field | Value |
|---|---|
| Commits | the build, budget and review-fix commits on the lane; this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | After the review fixes: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (381 unit: the guard 2, the page render 2, the content lint over both drafts); `pnpm budget` 0 (`/contact`, `/privacy`, `/terms` recorded with `--update`). Full e2e on the build commit (`pnpm test:e2e`, 6.7 min, load average about 36): 1089 passed, 1 failed, 7 did not run. The failure was the admin MFA journey's 30 s timeout under load, which this lane does not touch; its leftover account was deleted. After the review fixes, at a load of about 10: `legal-pages.spec.ts` and that journey on every project, 43 passed and 9 skipped by their project rules, and `publishing` 7 of 7 |
| Review | One reviewer for both axes, a small diff, with the axes reported apart. Mediums fixed: the privacy draft stated retention and pseudonymisation as done, though the purge is ticket 61 (now "planned … added before launch"); it left out the signed-in session cookie and the IP address and browser stored with a session; it did not name Turnstile and Neon, both owner-approved; COPY had no entry for the new copy. Lows fixed: the nomination email claim; the fingerprints of addresses; the contact copy in the system namespace and an unused key; the guard failing local builds (now non-local sites only, like the demo guard); a copied comment; the address branch untested (a render test) |
| Landed | By `but land t60-legal-pages --yes` after `but pull --check` |

Changed tests: new `tests/unit/contact.test.ts` (2), new `tests/unit/contact-page.test.tsx` (2), new `tests/e2e/legal-pages.spec.ts` (4, every project).

## t12-text-search

Content: ticket 12 (`.scratch/atlas-v1/issues/12-text-search-ranking.md`), discovery (FR-006, FR-011 "with text").

- Migration 0022: `shops.aliases`; `fold_text` and `text_tier` (exact, prefix, word start, trigram ≥ 0.3; D-056); `search_shops`, `search_scope_counts` and `search_view_city_level` take the text, and the tier joins the keyset.
- Explore's one box sends `q`; text that names a place is the place, on the page and `/api/shops` alike (`readText`); the API takes `q` with the S1 limits.
- ADR-0005 §3 amendment, FR-011 note, methodology step, COPY drafts; timing evidence at 5,000 and 20,000 shops.

| Field | Value |
|---|---|
| Commits | `93ee44d` (build); `9846165` (bundle, cursor test); review fixes; this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | After the review fixes: `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 0 (386 unit); `pnpm test:integration` 0 (238, 25 files); `pnpm test:db` PASS (67); `pnpm budget` 0 (`/explore` 209.9 kB against 208.9, limit 229.8; the first attempt put the parser in the shared bundle, +0.4 kB on every route, fixed). E2E subset (explore, api, pages, filters, editorial) on every project: 230 passed, 184 skipped by project rules, 0 failed; the first run's one failure was ticket 15's hand-made cursor in the old five-key format, updated. The full suite runs once for the wave (see STATUS). |
| Review | Two axes, parallel. No critical or high. Mediums fixed: the API read `q=Ghent` as name text while Explore read it as the place (one `readText` now); no timing evidence (search-scale.md); the word-start tier changed a trust-critical rule without a decision record (D-056, FR-011 note); duplicated suggestion markup (one component). Lows fixed: spaces collapsed on the page only; the 0022 header overstated what the app rejects; `name_key` named like a column (`fold_text`); the text folded per row (once per search now); the empty state's body spoke of filters; the beacon's context left the text out; no test of an exact alias or of place aliases through `q`; the methodology e2e did not check the new step; the methodology example would go stale with ticket 19. Not changed (judgement): the text test stays in three functions rather than in `listing_matches`, whose signature takes a shop id; two order booleans instead of one argument. |
| Landed | By `but land t12-text-search --yes` after `but pull --check` |

Changed tests: `tests/integration/discovery.test.ts` (+8 text cases, the column list), `tests/unit/discovery-query.test.ts` (+5 text cases, cursor cases), `tests/e2e/explore.spec.ts` (+2, the new label), `tests/e2e/api.spec.ts` (text limits, text pages, alias and misspelling), `tests/e2e/pages.spec.ts` (the cursor format), `tests/e2e/editorial.spec.ts` (the methodology step).

## owner-decisions-1109

Content: the owner's decisions of 2026-11-09 and the taxonomy decision table (records only, no code).

- `docs/DECISIONS.md` D-051 (Show more), D-052 (one personal detail), D-053 (privacy routes), D-054 (owner-update date), D-055 (PREPTA's free checker as the panel's destination, quoted verbatim from prepta.app), D-056 (Claude's word-start text tier, for veto).
- FR-052.7 and the spec §5 routes table amended; docs/05 bullet for one personal detail.
- Tickets 91 (Show more), 92 (one personal detail), 93 (owner-update date: mostly built in 48), all P0 and in the launch gate; ticket 56's hand-off with the panel draft; ticket 03's pointer to the table.
- `docs/review/TAXONOMY-DECISION-TABLE.md`: 36 terms and 2 groups, each with id, EN/NL/FR labels, meaning, synonyms, includes and excludes, kind and a decision box, six open questions first (drafted by a subagent from the YAML and the 2026-10-31 rulings, reviewed).

| Field | Value |
|---|---|
| Commits | the records commit, D-056, the review fixes |
| Checks (2026-11-09, Claude) | `prettier --check` on the changed files 0; `python3 docs/review/tools/check-tickets.py` reports only ticket 90's three known errors (its priority waits for the owner), as on main. |
| Review | One reviewer for both axes (records only). Two highs, fixed: FR-052 still read as whole-listing only (FR-052.7 added); the checker failed (91–93 not in the launch gate, generated sections stale; `--write` run). Mediums fixed: ticket 93 was mostly built in 48 (reframed; the "confirm details" path recorded as an owner question); D-053 left spec §5 unchanged (amended); D-055 paraphrased PREPTA's page (verbatim now, both pages); the cutting rule contradicted itself (tool terms vs the kiss depth, one rule); Q1 and Q3 change rulings (marked as amendments). Lows fixed: D-051's "where applicable"; ticket 91's SEO criterion; the keyed-hash block marked as Claude's design and added to legal review; ticket 92's business-data rejection test; ticket 93's source-verification date; the table's approval wording for aliases. Not changed: the table's length (one row per term with every field the owner asked for). |
| Landed | By `but land owner-decisions-1109 --yes` after `but pull --check` |

## t61-retention-purge

Content: ticket 61 (`.scratch/atlas-v1/issues/61-retention-purge.md`), launch readiness (FR-051, S9, scenario 14).

- Migration 0023: `retention_purge(at)`, `retention_notices`, `retention_noticed`, `forget_account`, `forget_actor`, `account_activity` with a trigger on new and refreshed sessions, `reports.notice_at`; the role `retention_purger` with a row policy and column grant per table.
- `lib/retention.ts` (`purge`), `GET /api/cron/retention` (Bearer `CRON_SECRET`, hourly in `vercel.json`), the inactivity notice mail, `pnpm roles forget-actor`.
- `docs/operations/RETENTION.md`; the privacy draft states the periods; COPY drafts; hand-offs to 50, 53 and 66.

| Field | Value |
|---|---|
| Commits | the build commit, the review-fix commit, the recheck fixes, this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | After the fixes: `pnpm format:check`, `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (388 unit); `pnpm test:integration` 0 (249, 26 files; retention 11); `pnpm test:db` PASS. E2E (retention, removal, report, legal pages, dashboard, with the `publishing` specs, `--no-deps`): 139 passed, 0 failed, at a load of 20–34. An earlier run without `--no-deps` pulled in the whole suite through the `publishing` project's dependencies: 1110 passed, 4 failed in map and phone-menu specs this lane does not touch (investigated in `e2e-reliability-1`). |
| Review | Two axes, parallel, then a recheck. Highs fixed: a refreshed session did not count as activity (Better Auth slides sessions with an update), so an owner who stays signed in could be deleted (the trigger now fires on updates of the expiry); stored files (FR-051.3) had no owner (tickets 50 and 53 now carry the purge extension as acceptance criteria); operators' names in the trail were never pseudonymised (ticket 10's hand-off: `forget_actor`). Mediums fixed: the caller's clock dated the notice (now the database's); released listings' pages were not refreshed (the route expires their tags); an approved nomination's address could go before its live notice; fingerprints could live ~48 h (1-hour cutoff, hourly job); pending items had no stated policy; copy drafts were missing from COPY.md; the privacy draft overstated pseudonymisation. Lows fixed: policies hold time limits; unused grants; `removal_notice` as one update; the job's clock; an owner's open request blocks deletion; system role names refused by `forget_actor`; the Hobby cron limit recorded. |
| Landed | By `but land t61-retention-purge --yes` after `but pull --check` |

Changed tests: new `tests/integration/retention.test.ts` (11), new `tests/unit/retention-route.test.ts` (2), new `tests/e2e/retention.spec.ts` (1, once).

## e2e-reliability-1

Content: the owner's E2E reliability investigation (2026-11-09): distinguish application defects from machine load, with evidence.

| Failure (run at load 20–70) | Diagnosis | Fix |
|---|---|---|
| J3 `map-select.spec.ts`: base map data cut off, the map showed "ready" instead of "failed" | **Application race.** An error before MapLibre's `load` marked the map failed; `load` then fired (the style is inline, its GeoJSON fails on the way) and set "ready". At low load `load` came first, so the test passed. | `atlas-map.tsx`: a failure is final; `load` never turns a failed map back into a ready one |
| "Esc in a cluster's list…" (`map-select.spec.ts`): no marker to give focus back to | **Test synchronisation.** The test picked `.map-marker:visible` first while the cluster's zoom was still animating; re-clustering changed or hid it. | Wait until markers stop moving (two stable samples), then keep one marker by its accessible name; same assertions |
| Phone menu (`chrome.spec.ts`, 390 Chrome and WebKit): `boundingBox()` null right after `toBeVisible()` | **Benign re-render under load.** No hydration error or detach at low load (a 3 s, 20 ms sampling probe in Chrome and WebKit); under 20× CPU throttling a MutationObserver counted 32 replacements of button-holding nodes after load in 8 runs: the header's Suspense fallback swapping for the same markup. | Poll the box height (same property, same ≥ 44 px threshold) |

| Field | Value |
|---|---|
| Commits | the fix commit, format, the review lows |
| Checks (2026-11-09, Claude) | `pnpm lint` 0; `map-select.spec.ts` and `chrome.spec.ts` on 1440 dark, 390 light and WebKit iPhone: 5 repeats 115 passed, 0 failed (load 5–23); after the review lows, 3 repeats 69 passed, 0 failed (load 8–17). The full suite runs once for the wave (STATUS). |
| Review | One reviewer for both axes. No critical or high; no assertion weaker. Medium addressed: the phone-menu evidence was taken at low load only (the throttled probe above). Lows fixed: `still` now needs two stable samples; the phone-menu comment names the Suspense swap. Not done: a deterministic regression test for the J3 race (it needs CPU throttling inside the suite; the fix is recorded with its reasoning). |
| Landed | By `but land e2e-reliability-1 --yes` after `but pull --check` |

## t93-owner-update-date

Content: ticket 93 (D-054): an approved owner edit dates the profile's "last owner update"; nothing else does.

| Field | Value |
|---|---|
| Commits | the test and records commit |
| Checks (2026-11-09, Claude) | `tests/integration/owners.test.ts` 13 passed (one new test); `prettier --check` 0; the ticket checker reports only ticket 90's known errors. No production code changed: the behaviour was built in ticket 48. |
| Review | One reviewer for both axes (a test and records only). |
| Landed | By `but land t93-owner-update-date --yes` after `but pull --check` |

## prepta-checker-link

Content: ticket 56 follow-up for the owner's D-055: the hidden owner panel points at PREPTA's verified free checker.

| Field | Value |
|---|---|
| Commits | the change and records commit |
| Checks (2026-11-09, Claude) | `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0; `tests/unit/prepta-panel.test.tsx` covers the path (same origin only, plain path or a parse error), the parameters, the unapproved draft and the words COPY §9 and §12 forbid. The panel stays absent until the owner approves the text. |
| Review | One reviewer for both axes. |
| Landed | By `but land prepta-checker-link --yes` after `but pull --check` |

## t22-basemap

Content: ticket 22 (`.scratch/atlas-v1/issues/22-production-basemap-style.md`), the owner's 2026-11-09 tile request (FR-009 map quality, FR-010, FR-047, DP-16).

- Research with measurements (TILE-OPTIONS.md): Protomaps self-hosted on R2 + Worker recommended over MapTiler (D-057, owner approval pending; nothing provisioned).
- `lib/map/atlas-style.ts`: street layers of the Protomaps schema from zoom 11 over the sheet, map tokens only, Noto Sans glyphs in `public/map/fonts` (OFL), the OpenStreetMap credit; `atlas-map.tsx`: tiles from `NEXT_PUBLIC_MAP_TILES_URL`, the sheet's names hand over while tiles work, a tile failure logged once and never fails the map; the credit strip on the brand panel and underlined link; a deployment build needs a tile source.
- E2E: tiles answered by the fixture by default; the real-tile run documented in MAP-TILES.md.

| Field | Value |
|---|---|
| Commits | the build commit, the review-fix commits, this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0 (394 unit: style, guard, no prototype extract); `pnpm budget` 0 (`/explore` 210.0 kB, limit 229.8). E2E with the fixture tiles: basemap, map, map-select 136 passed, 0 failed (load 13–19); with the **real Belgium tiles** (local `pmtiles serve`): basemap, map, map-select, map-results, phone-shell 242 passed, 0 failed on every Chrome width and the WebKit and Firefox journeys, then basemap and map-select again after the last fixes, 80 passed, 0 failed. Screenshots against the real extract regenerated by `shots.mjs` after the fixes. |
| Review | Two axes, parallel. Highs fixed: a street-tile failure left no signal and, with the sheet's layers handed over at zoom 11, bare land (the sheet now stays underneath, its names come back, the failure is logged once); no interaction run against real tiles (the map suites now ran against the real extract). Mediums fixed: the dark credit was MapLibre's translucent strip (brand panel now, evidence regenerated); the tiles covered the plate's grid and borders (they now sit on top); the credit link was not underlined (WCAG 1.4.1); the outage path drew bare land. Recorded for the owner (D-057): Noto Sans instead of Plex for street labels; English town names; the privacy notice must name the tiles host before launch. Lows fixed: `||=` for an empty variable; the source id as a constant; `ExpressionSpecification`; `rel="noopener noreferrer"`; a deployment guard. |
| Landed | By `but land t22-basemap --yes` after `but pull --check` |

Changed tests: new `tests/e2e/basemap.spec.ts` (3), new `tests/unit/basemap-sources.test.ts` (1), new `tests/unit/basemap-config.test.ts` (2), `tests/unit/atlas-style.test.ts` (+2), `tests/e2e/fixtures.ts` (the tile source), `playwright.config.ts`.

## prepta-panel-approved

Content: the owner's approval of the PREPTA owner panel (D-050, 2026-11-09): label "Free artwork check by PREPTA", the one-file check text, "Check a file for free", to `https://prepta.app/tools/print-file-checker`.

| Field | Value |
|---|---|
| Commits | the wording commit, the review-fix commit, this records commit |
| Checks (2026-11-09, Claude) | `pnpm typecheck`, `pnpm lint` 0; `tests/unit/prepta-panel.test.tsx` (exact approved wording, path, approval, no forbidden words); e2e dashboard, owner-publishing, unclaim-publishing, admin and privacy-export specs 40 passed, 0 failed (`--no-deps`). The panel stays absent until `NEXT_PUBLIC_PREPTA_URL` is set at deployment. |
| Review | One reviewer for this lane and ticket 94. No critical or high. Mediums fixed: FR-031 and COMPONENT-STATES named the old label; the D-050 row contradicted itself (rewritten with the owner's words). Lows fixed: stale comments in the e2e spec, README and component. |
| Landed | By `but land prepta-panel-approved --yes` after `but pull --check` |

## t94-owner-confirmed-date

Content: ticket 94 (D-058, owner ruling of 2026-11-09): "Confirm details are current" records an owner-confirmed date, apart from the owner-update date, the editorial check and the evidence dates.

| Field | Value |
|---|---|
| Commits | the build commit, the copy and records commit, the review-fix commit, this records commit |
| Checks (2026-11-09, Claude) | `pnpm typecheck`, `pnpm lint` 0; `pnpm test` 0; `pnpm test:db` PASS (the projection, owner and public allowlists name `owner_confirmed_at`); `tests/integration/owners.test.ts` and `unclaim.test.ts` 21 passed; e2e owner-publishing, dashboard, unclaim-publishing 40 passed with the other lanes' specs, 0 failed. |
| Review | One reviewer for this lane and the panel lane. No critical or high. Medium fixed: a listing left without an owner kept "details confirmed by the owner" (the shared release step now clears it). Lows fixed: the dead-session refusal tested; the owner's page label checked in e2e; COPY §8 and GLOSSARY carry the three dates. Noted, not changed: the pgTAP write allowlist is per table, so the integration test pins the revoked column. |
| Landed | By `but land t94-owner-confirmed-date --yes` after `but pull --check` |

## t59-data-export

Content: ticket 59 (`.scratch/atlas-v1/issues/59-personal-data-export.md`), FR-052.6: an admin exports the personal data linked to one email address.

| Field | Value |
|---|---|
| Commits | the build commit, the review-fix commit, this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint` 0; `tests/integration/privacy-export.test.ts` 4 passed; `pnpm test:db` PASS (the `data_exporter` allowlists); e2e privacy-export (once) passed after the fixes, with admin and the owner specs 40 passed, 0 failed earlier. |
| Review | Two axes in one reviewer. No critical or high. Mediums fixed: the nominator's own text and notice dates were missing; listings showing the address as public email were missing; the "nothing about anyone else" test could not fail (it now adds a co-owner, exports the admin with real tokens and a factor secret, and pins the keys). Lows fixed: 503 on an outage (D-046); a malformed body no longer gives a 500; pending sign-in links, second-factor and set-up-code dates, image, evidence links and audit events naming the account in their details; the identity check named on the page; the export's description no longer overclaims. Noted: an editor without a second factor gets the MFA refusal on `/admin/privacy`, like the rest of `/admin`. |
| Landed | By `but land t59-data-export --yes` after `but pull --check` |

## t92-personal-detail

Content: ticket 92 (`.scratch/atlas-v1/issues/92-personal-detail-removal.md`), D-052, FR-052.7: a removal or privacy request about one personal detail; approving erases that detail only and keeps it from returning.

| Field | Value |
|---|---|
| Commits | two build commits, the e2e commit, two review-fix commits, this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 402 passed; `pnpm test:integration` 263 passed (28 files); `pnpm test:db` PASS; e2e personal-detail, removal, owner and report publishing journeys 4 passed (`--no-deps`), admin and privacy-export specs 6 passed, 36 skipped (run once), 0 failed. Rerun after the last fix. |
| Review | Two rounds, two axes each. Round 1: highs fixed (a description's personal data was hashed as one text; the scrub missed decided requests, reasons and notes; "other" mailed a removal it never made; a hidden listing's description was lost in the editor's form). Round 2: one high fixed (a phone number in national form passed the block; numbers now compare in one international form from the listing's country), mediums fixed (the block now covers every field of the listing; the description and status reason are scrubbed; an erased correction is rejected and scrubbed at once; the last shown value is erased when the field was emptied meanwhile), lows fixed (whole-word boundaries, constraint-safe placeholder, status reason, COPY drift, import criteria). Open for the owner: "other personal data" is not hashed or blocked (ticket comment). |
| Landed | By `but land t92-personal-detail --yes` after `but pull --check` |

## fix-boundary-owner-confirmed

Content: `tests/integration/public-read-boundary.test.ts` allowlists `owner_confirmed_at`, which migration 0024 (ticket 94, D-058) added to `public_shops`. The test had failed on main since ticket 94 landed: its lane ran selected integration files only, not the whole suite.

| Field | Value |
|---|---|
| Commits | one |
| Checks (2026-11-09, Claude) | the file 4 passed; then `pnpm test:integration` 263 passed with ticket 92 |
| Review | Reviewed with ticket 92's second round: no findings |
| Landed | By `but land fix-boundary-owner-confirmed --yes` after `but pull --check` |

## d057-tiles

Content: D-057 as the owner approved it on 2026-11-09 (ticket 22 follow-up): town names in the page's language with their own names (street tiles and the low-zoom sheet); the tile Worker (`workers/tiles`) with its tests and an ODbL fixture; the production, provisioning, cost and licence documents; the privacy notice's map section (draft); a site-wide `Referrer-Policy`. Nothing provisioned: the only Cloudflare login on this machine belongs to another organisation.

| Field | Value |
|---|---|
| Commits | town names, the Worker, the docs, two review-fix commits |
| Checks (2026-11-09, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 404 passed (the Worker 7, the style 7); e2e basemap and map specs at every width 77 passed, 35 skipped (run once), then basemap 21 passed after the last fix; real-tile evidence (`shots.mjs`, local `pmtiles serve`) and sheet-name screenshots at 1440 and 390 |
| Review | Two rounds. Round 1 (two axes): spec high fixed (the low-zoom sheet named towns in English only); mediums fixed (privacy notice's request data, cost bound, monitoring through a cached file, a beta `cf` dependency that changed the lockfile, config contradictions, `TILES_ALLOWED_ORIGINS` defaulting to localhost, docs/03 "pending"); lows fixed (tile number aliases, empty origins, naming, `en-GB`, null names, tests for HEAD, `Origin: null` and the header reread, doc wording). Round 2: no critical or high; mediums fixed (the rate limit bounds a client, not the bill; the account's own analytics named in the privacy notice; two-line labels aligned and captured); lows fixed (stale "produced work" and "Protomaps Worker" wording, compatibility date, health via `head`, a missing origins setting fails closed). |
| Landed | By `but land d057-tiles --yes` after `but pull --check` |

## t91-show-more

Content: ticket 91 (D-051): Show more on Explore. Each page stays a cursor link the server renders on its own; with JavaScript the pages seen in a search stay in the list and on the map.

| Field | Value |
|---|---|
| Commits | the build commit, the focus and e2e commit, the copy records commit, the review-fix commit, this records commit |
| Checks (2026-11-09, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 404 passed; `pnpm test:integration` 263 passed; e2e pages, phone-shell and map-results 137 passed, 235 skipped (run once or per engine), 0 failed; explore, map, map-select, places, capabilities and basemap 283 passed (the one failure, a capability count, belonged to lane `copy-accuracy` and passed after its fix); all after the last fix |
| Review | Two axes. No critical. Spec high fixed (text, filter and phone view across appends untested; the phone list view was in fact lost: the sheet now keeps a view the link named). Mediums fixed: kept pages rebuilt the map on every click (memoised), ids from React keys (pages carry ids), the "no marker" note counted one page, a later append was not announced or focused (found while testing), no full no-JS walk, records. Lows fixed: stale announcement after Back, duplicated scroll code, `format`, the map's ignored prop, the draft marker in COMPONENT-STATES, a singular map status. Open, low: the robots check asserts `noindex` only (`follow` follows the site's pre-launch rule, ticket 30). |
| Landed | By `but land t91-show-more --yes` after `but pull --check` |

## copy-accuracy

Content: the owner's request of 2026-11-09 to review COPY §5, §11 and §14: Claude's draft wording where a string said something the code does not do (`docs/review/COPY-REVIEW-2026-11-09.md`, A1–A3, A5–A8, A12, A14–A16), recorded in COPY as drafts; approved rows left alone (A10, A11).

| Field | Value |
|---|---|
| Commits | the drafts, the capability test, the review-fix commit |
| Checks (2026-11-09, Claude) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 404 passed; e2e capabilities, map-results and places 91 passed; claim-decision, nomination and report publishing journeys 3 passed (`--no-deps`) |
| Review | Two axes in one reviewer. High fixed: the refused-claim mail promised a new claim on a listing someone else already holds. Mediums fixed: capability counts stated provision as fact (now "listed with it"); the approved empty-view line had been changed (restored, owner decision). Lows fixed: privacy notice wording for reports and the 180-day case, "deleted after". |
| Landed | By `but land copy-accuracy --yes` after `but pull --check` |

## records-wave3

Content: D-056 owner-approved; the six taxonomy questions as a decision table (`docs/review/TAXONOMY-OPEN-QUESTIONS.md`, approves nothing); the copy review record; ticket 90 P0 on launch gate 68; spec tables regenerated.

| Field | Value |
|---|---|
| Commits | the records, the review-fix commit |
| Checks (2026-11-09, Claude) | `python3 docs/review/tools/check-tickets.py` passes (94 tickets; 54 MUST FRs covered by P0); `pnpm format:check` 0 |
| Review | With `copy-accuracy`. Mediums fixed: the spec tables were stale for ticket 91 (regenerated after it landed); D-056's row now names its tests. Lows fixed: ticket 90's P0 basis (D-025 conformance), native review for every alias under Q6 (a). |
| Landed | By `but land records-wave3 --yes` after `but pull --check` |

## d056-regression

Content: the owner's D-056 approval asked for regression tests: overlapping names, aliases, accents, place names and ambiguous input were already covered by ticket 12; this adds that a match never implies a capability (card labels unchanged; a capability's name searched as text finds no shop that is not named for it; the parser never turns text into a filter).

| Field | Value |
|---|---|
| Commits | the test, the review-fix commit |
| Checks (2026-11-09, Claude) | `tests/integration/discovery.test.ts` 44 passed; `tests/unit/discovery-query.test.ts` passed |
| Review | One reviewer: a loop that asserted nothing was replaced by the stated result; a parse-level check added. |
| Landed | By `but land d056-regression --yes` after `but pull --check` |

## gitleaks-tile-fixture

Content: `pnpm secrets:scan` flagged `tests/unit/tile-worker.test.ts:21` in the landed D-057 commit (`generic-api-key` on an R2 object name). A reviewed false positive: fingerprinted in `.gitleaksignore`, with the inline allow on the line. D-057's lane had not run the secret scan; it is run before every landing from now on.

| Field | Value |
|---|---|
| Commits | two |
| Checks (2026-11-09, Claude) | `pnpm secrets:scan`: no leaks |
| Review | One reviewer: a real false positive; parity with the earlier fingerprints (inline allow) added. |
| Landed | By `but land gitleaks-tile-fixture --yes` after `but pull --check` |

## t92-other-data

Content: ticket 92 follow-up, D-059 (owner ruling of 2026-11-09): other personal data is decided by a manual review with a defined result; migration 0027; the editor's form; privacy notice, retention (backups and restore procedure), FR-052.7, docs/05; ingestion criteria in tickets 50, 52, 57; the restore drill in 66.

| Field | Value |
|---|---|
| Commits | the build commit and three review-fix commits |
| Checks (2026-11-09, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 415 passed; `pnpm test:integration` 269 passed; `pnpm test:db` PASS; `pnpm secrets:scan` no leaks; e2e personal-detail, removal, report and owner publishing journeys 5 passed (`--no-deps`), admin pages at 1440 and 390 3 passed; 0027 re-applied from the file on the local database |
| Review | Three rounds, two axes. Round 1 highs fixed: a value named under "other" stayed in the public email or phone; the restore promise could not be kept. Mediums fixed over rounds 1–3: the specificity and business-word guards (any place, aliases, specialties), town only on hidden listings, a durable mark and minimal audit evidence, FR-052.7 and docs/05, claims and suggestions scrubbed, the restore procedure into a new branch, narrower policies. No critical or high open. |
| Landed | By `but land t92-other-data --yes` after `but pull --check` |


## t37-duplicates

Content: ticket 37 (FR-022, FR-020, FR-049; TEST-SEAMS S2): migration 0028 (`duplicate_finder`); staff-only `duplicate_candidates` and `nomination_duplicates` with reasons (website host, name with a closing legal form set aside, 150 m or the same postal code, same country), never merging; the public form's `duplicate_hint` from `public_shops` only (name in the same place, website in the country, never proximity); the editor's "Possible duplicates" section; `lib/duplicates.ts` for the importer (52).

| Field | Value |
|---|---|
| Commits | `196c9d7` (build), `00adf79` (review fixes), `18c4cbb` (evidence) |
| Checks (2026-11-10, Claude, Node 24.14.1, on the workspace with lane t19 applied) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 418 passed, 1 failed in lane t19's file (fixed there, then 28/28); `pnpm test:integration` 278 passed; `tests/integration/duplicates.test.ts` 9 passed after the review fixes; `pnpm test:db` PASS; e2e add-shop and admin (with explore, filters, design-system, api, unified-search) at 1440 light, 390 light, 360 dark plus the WebKit and Firefox journeys: 131 passed, 51 skipped (projects without `@journey`), 1 failed (lane t19's WebKit journey, not this lane's); `pnpm secrets:scan` no leaks, **run right after landing, not before** (259 commits scanned) |
| Review | Two axes, no critical or high. Mediums fixed: dotted legal forms ("B.V.") missed; the nomination's candidates untested and the editor's row checked only by its heading. Proximity on the editor's page is written down as a limit (a nomination has no point or postal code). Lows fixed: volatility, one end-anchored legal-form list, shared hosts at any subdomain, user parts in hosts, the hint's name match in the same place, the step-up redirect, stale comments, the SSRF hand-off to ticket 64; the per-call scan carries a `ponytail:` note for ticket 52. |
| Landed | By `but land t37-duplicates --yes` after `but pull --check` (up to date); main `18c4cbb` |

## t19-unified-search

Content: ticket 19 (FR-006 AM-16, FR-037; TEST-SEAMS S1): one search box reads a place, specialties (exact EN labels, group labels and reviewed NL/FR aliases only) and name text; specialties become the same removable filters; `match=name` searches the words as a shop name; `/api/shops` reads `q` the same way; `GET /api/search/suggest`; the combobox (shadcn Command through the pinned CLI, cmdk 1.1.1, restyled, with the atlas's own accessible input); migration 0029 (`taxonomy_terms.aliases_reviewed`: NL/FR aliases stored for ticket 92's guard, searched only once reviewed, Q6); the Q6 blockers in `docs/review/TAXONOMY-OPEN-QUESTIONS.md`; D-060 (search chips as pills under the box, **pending the owner**).

| Field | Value |
|---|---|
| Commits | `e8b19e6`, `d73072a`, `30d5ae9` (build), `8919655` (review fixes), `0ee82a6` (hydration), `3cd04ce` (re-review fixes) |
| Checks (2026-11-10, Claude, Node 24.14.1) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 419 passed; `pnpm test:integration` 281 passed; `pnpm test:db` PASS; `pnpm secrets:scan` no leaks (before landing); e2e unified-search, explore, filters, design-system, seo and pages at 1440 light and dark, 390 light, 360 dark plus the WebKit and Firefox journeys: 147 passed, 66 skipped (once-per-run and journey-only tests), 3 failed in a new test step that did not wait for suggestions (the test fixed, then unified-search 12 passed, 4 skipped, on 1440, 390, WebKit and Firefox). Not run for this lane: 768 and 1280 wide (the wave's full regression) |
| Review | Two axes, twice. Round 1, three highs fixed: long text read without a cap (CPU); a 101-character `q` naming a place answered 200, not 400; `aria-expanded` always true (cmdk). Its mediums fixed (name match lost on Clear all, words consumed wrongly, suggestions dropping the place, keyboard, label and empty state, aliases no longer stored for D-059, Q6 not documented, acceptance tests without explicit activation). Round 2: the highs confirmed fixed, no critical or high; its mediums fixed (the Search button inside cmdk's keys, joining words next to a read part, a stuck loading state, the chips departure recorded as D-060). |
| Landed | By `but land t19-unified-search --yes` after `but pull --check`; main `3cd04ce` |
| Open | D-060 waits for the owner; NL/FR aliases and the screen-print and risograph searches wait for Q6, Q5 and D-035 approvals (no alias is reviewed, no definition approved) |

## t31-renames-merges

Content: ticket 31 (FR-019, FR-035; TEST-SEAMS S6 D16 and D20, S2 merge): migration 0030 (`shop_slugs`, `merged_into`, `archived_at`, `resolve_listing_slug`, `archive_listing`, `merge_listing`, `rename_listing` as `listing_curator`, `slug_resolver`; `change_listing_status` suppresses and restores closed listings; `staff_listings` with closed ones); proxy.ts answers 308 (`no-store`), 410 (the approved validation-set page, sent with the status) or the unknown slug's 404; admin close, merge and rename; fixtures D16, D20 once published, D20 merged into D01, past slugs; D-061 (never-public and merged addresses, **pending the owner**).

| Field | Value |
|---|---|
| Commits | `ccde325` (build), `95198ec` (review fixes), `30fe712` (re-review fixes), `63c79ae` (test cleanup), `ecb83b8` (status) |
| Checks (2026-11-10, Claude, Node 24.14.1, workspace with lane t51's work in progress applied) | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` 0; `pnpm test` 423 passed; `pnpm test:integration` 306 passed (one run first failed on a listing my own earlier failed run had left behind; deleted, the test fixed to keep its prefix); `pnpm test:db` PASS; 0030 applied from the file in a rolled-back transaction; `pnpm secrets:scan` no leaks; e2e: listing-history, admin, profile, seo, api at 1440 light and dark, 390 light, 360 dark, 768 light plus WebKit and Firefox journeys 61 passed (before the review fixes); after them, single worker: listing-history, admin, publishing and removal journeys 12 passed, 1 failed (admin: the proxy's 503 when a staff-session query timed out, load average about 11), the admin spec rerun alone 3 passed; the publishing project 10 passed (before the fixes). Two earlier runs failed on database timeouts during the build and the publishing journeys (`Query read timeout`), not on assertions. Not run for this lane: 1280 wide and the full e2e suite (the wave's full regression) |
| Review | Two axes, twice. Round 1: one high fixed (a merged duplicate of a suppressed listing answered 410, telling it apart from an unknown slug: it now answers as its canonical listing); mediums fixed (merge chains, removal requests on closed listings, restore republishing a closed shop, the approved 410 copy, cached 308s, a loopback fetch, session grants the curator did not need). Round 2: no critical or high; its medium fixed (a closed listing suppressed since could be kept in a merge) and most lows. |
| Landed | By `but land t31-renames-merges --yes` after `but pull --check`; main `ecb83b8` |
| Open | D-061 waits for the owner |

## t51-owner-capabilities

Content: ticket 51 (FR-026, FR-029, FR-015; spec §8 scenario 6; D-016): migration 0031 (`capability_keeper`, `capability_proposals`, `capability_checks`); owners propose per active process, product and finishing (never an evidence level); editors approve as "Owner reported" (dated when sent) or reject; only a check against a public evidence link, naming the provision seen, makes "Editor checked", and withdrawing it restores the row exactly; an owner's approved change ends a check; a check follows its row through a merge; an ended or moved ownership rejects the owner's pending updates (trigger); the personal-data export includes them; owner form and admin sections; fixture checks with records.

| Field | Value |
|---|---|
| Commits | `5dec07c` (build), `106fefd` (review fixes), `b9419c7` (re-review fixes), `96e0f90` (evidence) |
| Checks (2026-11-10, Claude, Node 24.14.1) | `pnpm check` 0 (423 unit, contrast); `pnpm test:integration` 311 passed; `pnpm test:db` PASS; 0031 applied from the file in a rolled-back transaction; `pnpm secrets:scan` no leaks (before landing); e2e capability journey, owner journey, dashboard, admin and profile at 1440 light and 390 dark plus the publishing project: 22 passed, 3 skipped (once-per-run tests), 0 failed. Earlier runs failed on two test bugs (the journey did not sign the owner out; the dashboard counted four review notes, now five), fixed. Not run for this lane: the other widths (the wave's full regression) |
| Review | Two axes, twice. Round 1: one high fixed (an ex-owner's pending update could be approved), mediums fixed (a replaced update kept its id; a check did not name the provision seen; checks stayed behind on a merged duplicate; the personal-data export missed the updates). Round 2: no critical or high; its medium fixed (an ended ownership left the update pending) and its lows. |
| Landed | By `but land t51-owner-capabilities --yes` after `but pull --check`; main `96e0f90` |

## t31-profile-404-test

Content: two ticket 31 follow-ups the wave's full regression found: `tests/e2e/shop-profile.spec.ts` still expected the unknown slug's 404 for the closed D16 and the merged D20, which now answer 410 and 308 as FR-019 requires (covered in `tests/e2e/listing-history.spec.ts`); a suppressed listing's past slug joins the identical-404 list. And the JS budget had no baseline for the new `/no-longer-listed` route (recorded with `pnpm budget --update`, other baselines kept).

| Field | Value |
|---|---|
| Commits | `b5f2456` (test), `8d0e115` (budget baseline) |
| Checks (2026-11-10, Claude, Node 24.14.1) | The full e2e suite on main `41fc7e8` plus this lane: 1200 passed, 0 failed, 833 skipped (once-per-run and journey-only guards); `pnpm budget` 0 after the baseline (41 routes); `pnpm secrets:scan` no leaks (272 commits) |
| Review | One reviewer: correct, no weakening (FR-019's identical-404 rule covers suppressed and unknown slugs, which stay; D16 and D20 keep their own tests). Two lows noted: never-published closed or merged listings are tested at resolver level only; the comment's first line is qualified by its second. |
| Landed | By `but land t31-profile-404-test --yes` after `but pull --check`; main `8d0e115` |

## alias-activation

Content: ticket 03's Q6 follow-up (owner ruling 2026-11-10, D-062): NL and FR aliases are activated one by one. A reviewer's sign-off in the taxonomy file lists the aliases it checked (`aliases_reviewed: { by, date, nl: [...], fr: [...] }`, or a list of these, one per reviewer); only those reach search, without a redeploy (the facet cache follows a sync in about an hour). Migration 0033 replaces 0029's whole-entry flag with `reviewed_aliases` (a check constraint keeps it within the entry's aliases; the dropped column held no reviewed alias, and its rollback is written). No alias is reviewed yet.

| Field | Value |
|---|---|
| Commits | `9fad49c` (build), `f8df26f` (review fixes), `aec9801` (re-review lows) |
| Checks (2026-11-10, Claude, Node 25.9: the shell's default, outside the supported ^22.12 or ^24) | `pnpm check` 0; `tests/integration/taxonomy-sync.test.ts` and `unified-search.test.ts` 22 passed; unit facet and query tests 47 passed; `pnpm test:db` PASS (67); 0033 applied from the file in a rolled-back transaction; `pnpm secrets:scan` no leaks (286 commits), run after landing |
| Review | Two axes, twice. Round 1: two highs fixed (nested lists were accepted; a sign-off without lists covered aliases added later), mediums and lows fixed (rollback note, the subset constraint, empty and repeated lists, the duplicated check). Round 2: no critical, high or medium; its lows fixed (a malformed review no longer throws; reviews count per language; a direct write outside the aliases is refused, tested). |
| Landed | By `but land alias-activation --yes` after `but pull --check`; main `aec9801` |

## taxonomy-rulings-1110

Content: the owner's rulings of 2026-11-10 (D-062, Q1–Q6; D-060 and D-061 approved). Content stays draft: nothing approved or activated. The Cutting group's label; laser, contour and kiss cutting worded per Q3; folding as finishing; mailing services; the Q5 proposals (foil, digital, large format, risograph and the rest); the approval document `docs/review/TAXONOMY-APPROVAL-2026-11-10.md` with every term's exact English wording; a group label after an unread word stays name text, so Cutting never stands in for a method; "stansen" is die cutting. COMPONENT-STATES records D-060's conditions, tested in e2e (chips below the box, keyboard removal, the notice).

| Field | Value |
|---|---|
| Commits | `536f830` (build), `b621b76` (review fixes), `a7acee9`, `10d672f` (re-review fixes), `9368a57` (docs follow the per-alias activation) |
| Checks (2026-11-10, Claude, Node 25.9: the shell's default, outside the supported ^22.12 or ^24) | `pnpm check` 0; unit query tests; `tests/integration/taxonomy-sync.test.ts` passed; e2e `unified-search.spec.ts` and `capabilities.spec.ts` at every width, light and dark, plus WebKit and Firefox journeys: one run failed only on the suggestions journey's race (typing before the `?q=` page's new box), fixed in lane t90-results-first and rerun green (28 passed); `pnpm secrets:scan` no leaks, run after landing |
| Review | Two axes, twice; the approval document checked by script against the files (one wording per term). Round 2's fixes are in `10d672f`. |
| Landed | By `but land taxonomy-rulings-1110 --yes` after `but pull --check`; main `9368a57` |
| Open | Every definition waits for the owner's approval (the approval document); NL/FR aliases wait for a native reviewer; ticket 03 stays open |

## t90-results-first

Content: ticket 90 (FR-005, D-025): once a place, text or filter search is active, Explore leads with the results on tablet and desktop: the eyebrow and lede give way (the h1 stays for screen readers); the results header keeps the count, the scope, the sort and the sort note (COPY §5: the place variant approved; the text, name and no-place variants are Claude's drafts). Following the map alone keeps the introduction, so the map never moves under the pointer. An empty scope sits beside the static plate, centred on the searched place's reference point (migration 0032 `place_point`, as ranking_reader; gazetteer data only). Phones keep the map-first shell (D-026).

| Field | Value |
|---|---|
| Commits | `0289233` (build), `71df531` (review fixes), `6b5b654` (re-review fix), `8a8b709` (journey wait) |
| Checks (2026-11-10, Claude, Node 25.9: the shell's default, outside the supported ^22.12 or ^24) | `pnpm check` 0; e2e `results-first`, `explore`, `unified-search`, `capabilities` at 360/390/768/1280/1440 light and dark plus WebKit and Firefox journeys: 173 passed with 2 failures (the suggestions race, then fixed), then `unified-search` + `results-first` 50 passed, then `unified-search` 28 passed, exit 0; `pnpm test:db` PASS (67, with 0032's row); `pnpm secrets:scan` no leaks, run after landing |
| Review | Two axes, three rounds. Round 1: one high fixed (the plate's crop could cut the mark off) and the lows (vacuous assertions, `mapFrame`, a view in "search active", the Firefox skip, a cursor page's lookup). Round 2: one high fixed (the sort note had moved after the cards, against COPY §5; it is back in the header). Round 3: no critical or high; its low fixed (the journey waits for each page by its count on every engine). |
| Landed | By `but land t90-results-first --yes` after `but pull --check`; main `8a8b709` |
| Open | Claude read "a map view" out of "search active" (recorded in the ticket, for the owner); COPY §5's phone ⓘ "How results are sorted" is not in ticket 28's shell yet |

## t52-import-preview

Content: ticket 52 (FR-036, FR-054.3, FR-022, D-052, D-059; TEST-SEAMS S10): `/admin/imports`, the CSV import's dry run for editors and admins with a stepped-up session. The source on record (docs/05; OpenStreetMap not offered, D-009); RFC 4180 parsing (commas or semicolons, 900 KB, 5,000 rows, 50 columns, UTF-8); columns from EN/NL/FR header names or the editor's mapping; per-row problems (a formula-like text cell refused and shown as text); migration 0034 (`import_check`, `catalogue_importer`): ticket 37's duplicate rules as joins over the batch (a GiST index on `shops.location`), the postal code and point as a shop write takes them, erased values and town-only points refused. Nothing is written. Fixtures `tests/fixtures/import/`.

| Field | Value |
|---|---|
| Commits | `12934e6` (build), `733081f` (review fixes), `69f99c7` (re-review fixes) |
| Checks (2026-11-10, Claude, Node 24.14.1) | Full e2e on main `8a8b709` plus this lane at `733081f`: 1211 passed, 1 failed (this lane's own count, moved by parallel specs), 870 skipped, 11 not run behind it (the publishing project). On `69f99c7` (the re-review fixes, `/admin/imports` only): `imports.spec.ts` at every width passed; the publishing project with `--no-deps` 11 passed; `pnpm check` 0 (438 unit, contrast); `pnpm test:integration` 318 passed (33 files); `pnpm test:db` PASS (67); `pnpm budget` 0 after recording `/admin/imports` (214.5 kB gzip, a new route); `pnpm secrets:scan` no leaks (289 commits); `pnpm audit:deps` 0 (one low, one moderate, unchanged). 0034 applied from the file after its undo; the batch at 5,000 rows against 5,000 extra listings: 257 ms (`docs/review/evidence/52-import/batch-scale.md`) |
| Review | Two axes, twice. Round 1: one high fixed (one `duplicate_candidates` call per row would not fit the 2-second statement limit; now set-based, with parity tests against `duplicate_candidates` and a shop write); mediums fixed (formula payloads with a sign before a digit, a column cap, zod for the form, the shared FormField, every mapped value shown, the file's SHA-256 for 57); lows fixed. Round 2: no critical or high; its medium fixed (a file of blank lines threw) and lows. Kept: the postal-code and point rules repeat `check_shop_place`, guarded by the parity test. |
| Landed | By `but land t52-import-preview --yes` after `but pull --check`; main `69f99c7` |
| Open | Ticket 57's decisions in its hand-off: duplicates per row, imported contact details (D-042) |

## records-1110-wave2

Content: LANE-LOG for alias-activation, taxonomy-rulings-1110, t90-results-first and t52-import-preview; tickets 52 and 90 done; STATUS for the wave; the Cloudflare permissions and resources for the tile Worker (MAP-TILES, no secrets); the public copy that still needs the owner (`docs/review/COPY-OWNER-APPROVAL-2026-11-10.md`, 58 rows).

| Field | Value |
|---|---|
| Commits | `25996ab`, `cf37fcb` (records), `239dae4` (review fixes) |
| Checks (2026-11-10, Claude, Node 25.9) | `python3 docs/review/tools/check-tickets.py` passes (94 tickets then; 54 MUST FRs covered by P0); `prettier --check` on the files 0 |
| Review | One reviewer for accuracy against the repository: no high; mediums fixed (each run names the tree it ran on; the CLI login covers tile steps 1 and 4–7 only); lows fixed (next P0 split into ready now and after blockers; the copy list counted as rows; the sort note's draft variants named; an erased value inside a description tested in lane t57). SHAs, migrations, P0 counts, code claims and the copy document's approved rows checked. |
| Landed | By `but land records-1110-wave2 --yes` after `but pull --check`; main `239dae4` |

## e2e-suggest-refill

Content: the suggestions journey (`tests/e2e/unified-search.spec.ts`) clears the box before typing the text it already holds: typing the same text changes nothing, so the list opened only when a focus event happened to (it failed once in a full run).

| Field | Value |
|---|---|
| Commits | `0994849` (fix), `1087697` (comment) |
| Checks (2026-11-10, Claude, Node 24.14.1) | `unified-search.spec.ts` on 1440x900-light, webkit-iphone-13 and firefox-1280x800: 10 passed |
| Review | One reviewer: sound, no weakening (Enter alone and the Search button still tested); its note on the mechanism fixed in the comment. |
| Landed | By `but land e2e-suggest-refill --yes` after `but pull --check`; main `1087697` |

## t57-import-apply

Content: ticket 57 (FR-036, FR-022, D-052, D-059, D-042): approving a checked CSV batch and rolling it back. Migration 0035: `import_batches`, `shops.import_batch_id`, the source's acquisition method and allowed-use assessment, four foreign-key indexes; `import_apply` (the checked file by its SHA-256; the source checked again; every row checked again and skipped with its reason; a possible duplicate only when the editor marks it; private drafts; capabilities as `imported` evidence of the source, dated when obtained; contact details hidden, D-042; audited without values); `import_rollback` (once, with a reason: untouched drafts deleted, ADR-0010 and D-063 for the owner; untouched published listings suppressed and audited as ticket 25 does; touched ones named); the batch calls get 30 seconds in their own transaction. `/admin/imports`: the per-row mark, Import as drafts, the result, the batches with their rollback behind a confirmation.

| Field | Value |
|---|---|
| Commits | `8b84530` (build), `4e10bb1` (review fixes), `27e64aa` (re-review fixes) |
| Checks (2026-11-10, Claude, Node 24.14.1) | A full e2e run on the first build (main `239dae4` plus this lane at `8b84530`): 1211 passed, 1 failed (the suggestions journey, fixed in lane e2e-suggest-refill), 870 skipped, 1 not run behind it (this lane's journey; a file filter limited the publishing project to it, while the width projects ran in full as its dependencies). After round 1: `pnpm check` 0; `pnpm test:integration` 324 passed (34 files); the dry run and admin pages at 1440 passed. On the final tree: the import tests 13 passed; `pnpm test:db` PASS; the journey in the publishing project at every width, light and dark, passed; `pnpm check` 0; `pnpm secrets:scan` no leaks (296 commits). Batch size: `docs/review/evidence/57-import/batch-scale.md` (apply 5,000 new rows 0.8 s idle, 1.8–2.1 s under load; rollback of 5,000 drafts 2.4 s under load) |
| Review | Two axes, twice. Round 1: two highs fixed (publishing bumps `updated_at`, so a rollback never suppressed a published listing, and the test had faked the publish; a quadratic jsonb append put 5,000 rows over the time limit); mediums fixed (the rollback policy pinned to suppression, error states without a preview, the deletion recorded as ADR-0010 and D-063, apply-side tests for erased values and town-only points, the slug loop's subtransactions, missing foreign-key indexes). Round 2: no critical or high; lows fixed; the standards medium (duplicates within one file) became ticket 95, P0, before gate 68. |
| Landed | By `but land t57-import-apply --yes` after `but pull --check`; main `27e64aa` |
| Open | D-063 (deleting never-public drafts) and the hidden imported contact details (D-042) for the owner; ticket 95 |

## t23-landing

Content: ticket 23 (FR-001, FR-003, FR-030; COPY §3; D-025): the landing replaces the stack-check page. The approved eyebrow, headline ("Find the right print shop, not just the nearest one."), subhead and search; the live preview of the atlas over the static plate (Belgium framed from 1024 px, the shops on phones), with "In this view" from 1280 px (D-028's city-level rule, the demo label, Show all); process and city chips from published data only (Belgium); a count line read from the database, never a fixed number; "How the atlas works"; the plate's caption and Explore link; the brand description is the subhead. No fabricated counts, verified shops, testimonials or nationwide claims.

| Field | Value |
|---|---|
| Commits | `aa7916c` (build), `6204fbe` (review fixes), `e905bca` (re-review fixes) |
| Checks (2026-11-12/13, Claude, Node 24.14.1) | Targeted e2e on the working tree: `landing`, `chrome`, `explore`, `design-system`, legal, press, add-shop, sign-in and removal specs at every width, 484 passed, 0 failed, 118 skipped (once-per-run guards); after the review fixes `landing`, `explore`, `places`, `map-results` and `phone-shell` at every width, 260 passed, 0 failed, 276 skipped. `pnpm check` 0; `pnpm budget` 0 after recording "/" at 216,017 bytes (was 191,986: the landing now loads the map leaf, dynamically, as Explore does). The full e2e runs: `docs/STATUS.md` |
| Review | Two axes, twice. Round 1: the hero clipped the search's suggestions (high, fixed: the size container wraps the eyebrow and headline only, and an e2e checks nothing covers a suggestion); mediums fixed (the headline size a brand utility, `t-h1-fit`; chips, places and count rendered with the page, tested without JavaScript; one shared `MapSlot` for the map's loading and failure states; one chip base; "In this view" from 1280 px; "Explore the map" covering no marker; the "How the atlas works" band); lows fixed (`placePath`, spoken counts, the count line unit-tested). Round 2 fixes: "In this view" counts a city-level shop as Explore does (D-028) and shows the demo label and Show all; Belgium framed from 1024 px; process counts cover Belgium, as the count line; no open critical or high |
| Landed | By `but land t23-landing --yes` after `but pull --check`; main `e905bca` |

## e2e-activity-isolation

Content: the admin activity test (`tests/e2e/admin.spec.ts`, ticket 44) empties the days the page reads back (1 to 13 days ago, never today) in the local database before seeding its counts, and matches the week-before figure exactly. Earlier local runs had left counts on those days (392 searches on one), so the day's row showed them instead of the seeded ones.

| Field | Value |
|---|---|
| Commits | `0a416a7` (two days), `6ab0ea1` (every day read back, exact match) |
| Checks (2026-11-13, Claude, Node 24.14.1) | `admin.spec.ts` and `claims.spec.ts` on 1440x900-light: 6 passed; `pnpm lint`, `pnpm typecheck`, `pnpm test` (445) 0 on the workspace |
| Review | One reviewer: the first commit cleared only the two seeded days while the week-before total sums days 7 to 13 (high, fixed in `6ab0ea1`; `/7 days before: 5$/` no longer passes for 52). The test only touches the local stack's synthetic counts |
| Landed | By `but land e2e-activity-isolation --yes` after `but pull --check`; main `6ab0ea1` |

## t95-import-decisions

Content: ticket 95 (FR-036, FR-022; the owner's rulings of 2026-11-12: D-063, D-064, D-065): a CSV batch checked against itself (a shared website or name, a similar spelling in the same place, 150 m), each possible duplicate decided by an editor (another location, a different business, or skipped by default) on what the preview showed, kept with the batch; an approval applied once (its key covers the check's time, the file, the columns, the decisions and the source; a tab sent again after a rollback is refused); D-063's rollback conditions (ADR-0010); no imported email or phone stored until D-064's conditions are built (the importer cannot write them).

| Field | Value |
|---|---|
| Commits | `a0b44f5` (build), `3348615` (review fixes), `7aa2757` (re-review fixes); migration 0036 |
| Checks (2026-11-13, Claude, Node 24.14.1) | `tests/integration/import-*.test.ts` 20 passed; `imports.spec.ts` (1440x900-light) and `imports-publishing.spec.ts` (publishing, `--no-deps`) passed on the final tree, with `claims.spec.ts`: 5 passed; `pnpm lint`, `pnpm typecheck` 0; `pnpm test` 447 passed; `pnpm test:db` with 0036: the new contact-column check passed, and the three allowlist checks listed only migration 0037's grants (uncommitted then; lane t50-media regenerates them, PASS 68). Scale: `docs/review/evidence/95-import/file-matches-scale.md` (5,000 rows sharing one website 116 ms; the remaining one-point ceiling recorded). 0035's rollback-record rewrite checked by hand in a rolled-back transaction |
| Review | Two axes, then a re-review. Spec: no critical or high. Standards: two highs fixed (the decisions as two fields per row could pass the 1 MB action limit, now one compact field with 16-hex `seen`; 0035's rollback records would break the batch list, now rewritten to ids); mediums fixed (the file-matches function staff only and capped, a window for shared keys; the rollback locks its listings before reading; an explicit skip honoured; `staff_import_batches` uses the key index). Re-review: no high; a decision could carry over to a new check (medium, fixed: rows keyed by the check); lows fixed (the columns kept after "changed", D-064 help text, comments, a multi-item hash test, a pgTAP check) |
| Landed | By `but land t95-import-decisions --yes` after `but pull --check`; main `7aa2757` |
| Open | D-064's contact storage (its own lane); D-066 was recorded on this lane (one decision row, ticket 90's) |

## copy-accuracy-1113

Content: the owner's 2026-11-12 instruction to fix demonstrably inaccurate copy at once, conservatively: the stale "forms are being built" sentence deleted; About, Methodology and the press kit describe the import workflow as built and say no licensed data has been imported yet (capabilities, not listings, name their source and date); the claim form's news consent removed (no news mailing exists; PR-9, for the owner to confirm); the nomination hint no longer says anonymous; the removal mails and the owner's and editor's messages say what the system does (a removed detail is refused if proposed again for that listing; an approved removal keeps the record and promises no more). `docs/review/COPY-OWNER-APPROVAL-2026-11-10.md` "Update 2026-11-13" lists each before and after and every decision left to the owner.

| Field | Value |
|---|---|
| Commits | `a4e53a3` (fixes), `52f8f6e` (review fixes) |
| Checks (2026-11-13, Claude, Node 24.14.1) | `claims.spec.ts` (1440x900-light) 3 passed, with the import specs; `pnpm test` (mail templates, content lint, chrome copy among them) passed; prettier 0 on the changed files |
| Review | One reviewer against the code: no critical or high. Mediums fixed: the removal mail promised the listing stays out of public view while an editor can still restore it; "none imported yet" is fixed text (ticket 66's launch check removes it at the first batch); PR-9's removal was credited to the owner (now to Claude, for the owner to confirm); the "still yours" list was incomplete. Lows fixed (sources named per capability, the editor's message, the privacy notice's word "proposes", a stale comment, the approval list's attribution of F-1/S-1). Kept: the claim's `news` field in the database and `lib/claims.ts` (always false now; no migration) |
| Landed | By `but land copy-accuracy-1113 --yes` after `but pull --check`; main `52f8f6e` |

## t50-media

Content: ticket 50 (FR-016, FR-034, FR-051; scenario 11; TEST-SEAMS S5, S9; D-052; the owner's instructions of 2026-11-12): owners and editors add logos and photos with their rights, private until an editor approves them. Migration 0037 (`media_assets` with RLS, its NOLOGIN owner `media_keeper`, the upload check, add, list, queue, file, decide, withdraw and purge functions; the personal-data export lists an account's images). `lib/media`: the bytes name the type (JPEG, PNG, WebP, a still GIF made PNG; no SVG), 4 MB, 64 to 8,000 px, 40 MP, animations refused, re-encoded by sharp 0.35.5 (now a pinned direct dependency) without EXIF, GPS or other metadata; a local store only (`MEDIA_DIR`; no production store, D-067; the tile bucket untouched); each file move inside its record's transaction. Uploads through Route Handlers (same origin, size read before the body); the owner's media page, the editor's form on a listing's admin page, the `/admin/media` queue; private files for staff and owners only, uncached and sandboxed; the retention job deletes unapproved images and their files 30 days after upload.

| Field | Value |
|---|---|
| Commits | `93ad34d` (build), `23635cb` (e2e isolation), `43ade74` (review fixes), `c9f7c71` (re-review fixes); migration 0037 |
| Checks (2026-11-13, Claude, Node 24.14.1) | `tests/integration/media.test.ts` 20, with `privacy-export` and `retention`: 35 passed; `pnpm test:db` PASS (68; allowlists with media_keeper, data_exporter and the new functions); `pnpm lint`, `pnpm typecheck`, `pnpm format:check` 0; `pnpm test` 447 passed; e2e `media.spec.ts` at every width and theme, WebKit and Firefox, with `retention.spec.ts`: 14 passed, 18 skipped (once-per-run guards); earlier on the lane with `admin`, `dashboard`, `privacy-export`: 51 passed; `pnpm budget` 0 after recording the two new routes (`/dashboard/shops/[id]/media` 207.8 kB, `/admin/media` 200.1 kB gzip). The full e2e runs: `docs/STATUS.md` |
| Review | Two axes, then a re-review. Round 1: no critical or high; mediums fixed (an import rollback could delete a draft with images and orphan the files: drafts now take none; the export lacked images; an erasure after upload could reach an approval: re-checked; a failed media purge hid the job's cache refresh; the hourly limit counted live rows after decoding: now the trail, asked first, locked); lows fixed (the 5 MB Server Action limit for every action replaced by Route Handlers; publish undone on a failed commit; a short approval reason crashed; the form kept a sent file; copy; pgTAP coverage; animated WebP and APNG tests). Re-review: one high fixed (the export wrapper's new owner needed CREATE on the schema for a non-superuser migrator); the request boundary, concurrency and failed-purge paths tested; Proxy buffering capped at 5 MB |
| Landed | By `but land t50-media --yes` after `but pull --check`; main `c9f7c71` |
| Open | Ticket 54 (profile display and the production store, the owner's approval); an erasure does not yet rewrite a stored image's text (approval re-checks; ticket 54's render must too); the CSV import form's pre-hydration GET (a hand-off in ticket 64) |

## e2e-forward-poll

Content: the panning journey (`tests/e2e/map-results.spec.ts`) waits, after Forward, for the count line to read "in this view" and then polls the cards: the URL changes first and the list once its answer arrives, and the full run of 2026-11-13 caught Firefox between the two. The exact card list is still required.

| Field | Value |
|---|---|
| Commits | `e1894cd` |
| Checks (2026-11-13, Claude, Node 24.14.1) | `map-results.spec.ts` with `--repeat-each=4` on firefox-1280x800 and 1440x900-light: 60 passed |
| Review | One reviewer: no finding above low; not weaker (the exact list is kept and the count line is checked too); it hides no product bug (a list that never follows, or follows wrongly, still fails) |
| Landed | By `but land e2e-forward-poll --yes` after `but pull --check`; main `e1894cd` |

## t50-followup

Content: from the full integration run after ticket 50 landed: `lib/db/types.ts` lists `media_kind` and `media_status` (the enum check failed without them) and `lib/media` reads them from there; the media test no longer deletes the fixture admin's MFA factor (a parallel staff-MFA test lost it, and another test then wrote its placeholder in its place). The local fixture was restored as `scripts/db.ts` seeds it.

| Field | Value |
|---|---|
| Commits | `da5b437` |
| Checks (2026-11-13, Claude, Node 24.14.1) | `pnpm test:integration` 351 passed (35 files); `pnpm test:db` PASS; `pnpm test` 447 passed; lint, typecheck, format 0 |
| Review | One reviewer: no finding above low (the staff-session helper still writes a placeholder factor when the fixture admin's row is missing and moves its `registered_at`, which nothing reads; noted, unchanged) |
| Landed | By `but land t50-followup --yes` after `but pull --check`; main `da5b437` |

## t50-queue-widths

Content: the media queue's e2e (`tests/e2e/media.spec.ts`, an editor approves a waiting photo) runs in every Chrome width and theme project, as COMPONENT-STATES asks of every screen; it ran at 1440 light only. Each project makes its own editor and image.

| Field | Value |
|---|---|
| Commits | `2a952c6` |
| Checks (2026-11-13, Claude, Node 24.14.1) | `media.spec.ts`: 22 passed (the owner's journey on every project, the queue on the ten width projects) |
| Review | One reviewer: no finding above low; no interference between projects (each finds, approves and deletes only its own image). Lows left for a follow-up: assert the file is absent from the public area before approval (the integration test does), set up inside the `try`, the comment's "(Chrome)" |
| Landed | By `but land t50-queue-widths --yes` after `but pull --check`; main `2a952c6` |

## test-isolation

Content: the owner's ruling of 2026-11-13: tests never modify the seeded admin's MFA factor or any seeded account's security fixtures. `tests/support/staff-session.ts`: `staffSession` refuses a step-up for a seeded id (`c0000000-…`) and never takes over a factor other than a test's own; `staffUser`, `staffAccount` and `removeStaffAccounts` give each file accounts of its own (swept after a day if a run dies); `runPrefix`. Sixteen files moved to their own accounts (staff MFA with its own editor, stranger and admin; authorization with a never-used id for refused writes; proxy-unavailable). Regression test `tests/integration/test-fixtures.test.ts`.

| Field | Value |
|---|---|
| Commits | `7dd48b6`, `f44fee9`, `5021e5a` |
| Checks (2026-11-13, Claude, Node 24.14.1) | `pnpm test:integration` passed after each round (364 passed, 37 files, with D-068 on top); `pnpm test:db` PASS; `pnpm test` 447 passed; lint, typecheck, format 0 |
| Review | Two rounds; fixed: staff-mfa's admin with its own sealed factor, proxy-unavailable's cleanup in a finally. Noted, not changed: local databases keep leftovers from runs before the fix (sessions and step-ups on the seeded admin and stranger), reported to the owner; one intermittent staff-mfa "code works once" failure seen before this lane (clock skew suspected) |
| Landed | By `but land test-isolation --yes` after `but pull --check`; main `5021e5a` |

## privacy-removal-lock

Content: D-068 (owner, 2026-11-13): an approved privacy removal is not restorable by an ordinary restore. Migration 0038: `privacy_removals` (kept apart from the request), `privacy_lock`, the status change, merge, report decision and import wrappers that respect it, `review_republication` (an admin's documented review, 20–1000 characters, never naming an erased value), `listing_privacy_state`; the admin listing page's lock notice and review form; FR-052.8, docs/05, TEST-SEAMS and RETENTION updated.

| Field | Value |
|---|---|
| Commits | `377eddb`, `2293123`, `6618377`, `686d3df` |
| Checks (2026-11-14, Claude, Node 24.14.1) | `pnpm test:integration` 364 passed (37 files); `privacy-lock.test.ts` 9 passed; `pnpm test:db` PASS; `pnpm test` 447 passed; lint, typecheck, format 0; e2e `removal-publishing.spec.ts` passed |
| Review | Two rounds, every critical and high fixed (removals kept beyond a forgotten owner, merges into or from a locked listing refused, a review's reason scrubbed if a value is erased later). Open for the owner: nominations and import rows marked "a different business" can bring a removed business back without the admin's review (M1/L-a); `release_membership` still auto-rejects a pending removal request (L5, older) |
| Landed | By `but land privacy-removal-lock --yes` after `but pull --check`; main `686d3df` |

## t34-landscape

Content: ticket 34 (FR-005, D-031; COMPONENT-STATES §3a): the landscape side panel as the validated prototype (panel `clamp(248px, 34vw, 320px)` plus the inset, the live map ≥ 60%, the search row heading the panel, Filters with its count badge and Map | List on the map, compact cards, the full views when the panel or the map is cramped, measured as the prototype; the same map across rotation, its controls placed again; safe-area insets as variables), the `sheet:`/`land:` variants, and the shell hooks the landing uses (ticket 35, stacked above).

| Field | Value |
|---|---|
| Commits | `f2566c6`, `6cb6bd7`, `5f7539a`, `eb96c36`, `2a12c6b` |
| Checks (2026-11-14/15, Claude, Node 24.14.1) | Full e2e on the workspace with every lane applied: 1310 passed, 2 failed (a route handler outliving its test in map.spec, fixed in `e2e-route-cleanup`; this lane's 844×340 wheel check under load, made to wait for the panel and to say what took the wheel), 1106 skipped by the projects' own guards, 14 not run (the publishing project waits for a clean run; run apart below). Targeted reruns: landscape, landing, phone-shell, explore, chrome, filters, map-results, unified-search, results-first passed at 2 workers (1 failure after the run: database timeouts at load ~20–30 from another project's containers, "Something went wrong on our side"). `pnpm test:integration` 376 passed (40 files); `pnpm test:db` PASS; `pnpm test` 448 passed; lint, typecheck, format 0; build 0; budget ok |
| Review | Two-axis review: 6 high, 6 medium, 7 low, all high fixed (the `sheet:` shorthand losing its second query; the hidden panel in the keyboard order; the search row covering the notice band; controls placed for landscape after a rotation; applied filters invisible; a visually hidden label); re-review: 1 high (the band over the suggestions), fixed, 2 medium fixed or recorded (ticket-35 hooks on this lane: the two lanes are stacked and land together). One medium not changed with reason: the panel appears once the page runs (CSS-first broke the no-JS and pre-hydration layouts). Open, recorded in the ticket: the 844×340 wheel check failed twice under full-suite load (12 of 12 alone) |
| Landed | By `but land t34-landscape --yes` after `but pull --check`; main `2a12c6b` |

## t35-landing-phone

Content: ticket 35 (FR-005, D-026, D-031; COMPONENT-STATES §3a): the landing opens map-first on phones in Explore's shells: portrait with the compact H1, one search row (inline "Search" label below 375 px or 700 px tall, icon submit, Filters) above the live map and the sheet at half; landscape with the side panel (search row, compact H1, results); the count, cards and markers from one read before the page is sent; Show all {n} past the first page; the empty state; without JavaScript the plate first, then the cards; desktop keeps ticket 23's layout (the plate sticks again from lg).

| Field | Value |
|---|---|
| Commits | `2712933`, `73c7b77` |
| Checks (2026-11-14/15, Claude, Node 24.14.1) | `landing.spec.ts` at every width, theme and WebKit (portrait 390/360, short 375×560 and 320×568, landscape 844×390, 667×375, 740×360, sticky plate at 1280, no-JS at 390); with the shell specs: see t34's row; screenshots `docs/review/evidence/35-landing-phone/` |
| Review | Two-axis review: 2 high (sticky plate lost from lg; short phones losing the first title at half), 6 medium, all fixed (M6: Filters and the empty state added; the in-view count recorded as a departure for the owner); re-check of the fixes: each fix confirmed; lows recorded (the landing's empty state reuses Explore's body, landscape without JavaScript shows the cards before the plate, no e2e for Show all or the empty state with the seed) |
| Landed | By `but land t35-landing-phone --yes` after `but pull --check`; main `73c7b77` |

## t36-add-a-shop-entry-points

Content: ticket 36 (FR-006, FR-020; COPY §3, §5): the invitations to add a shop existed (Explore's zero results, the landing's coverage line); e2e added: both open `/add-shop` by keyboard and without JavaScript, the zero-results state with axe.

| Field | Value |
|---|---|
| Commits | `a5c5f10` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `add-shop.spec.ts` at every width and theme, WebKit and Firefox (one Firefox page set-up timeout under load, passed on rerun) |
| Review | No finding above low (keyboard check by focus rather than Tab; no-JS at one width; the ticket's demo URL names a term that does not exist, the test uses a real one) |
| Landed | By `but land t36-add-a-shop-entry-points --yes` after `but pull --check`; main `a5c5f10` |

## t54-profile-media

Content: ticket 54 (FR-016; TEST-SEAMS D23, S6): approved logos and photos on profiles with alt text and credit, only where their rights allow the profile (migration 0039: `public_shop_media`, `public_media_file`, `media_take_down`; atlas_public executes only the two read functions); WebP derivatives made at approval; `/media/[file]` serves only those, asking the database on every request; an editor's audited takedown; ADR-0011 (proposed): Cloudflare R2 private bucket behind the app's media route, the R2 driver blocked on the authorised account.

| Field | Value |
|---|---|
| Commits | `9a14551`, `2664d02`, `a74233a` |
| Checks (2026-11-14/15, Claude, Node 24.14.1) | `tests/integration/media.test.ts` 24 passed; `pnpm test:integration` 376 passed (40 files); `pnpm test:db` PASS; publishing e2e `media-publishing.spec.ts` (approval, the profile with credit at 360/390/768/1280/1440 light and dark with axe, takedown) passed; `media.spec.ts` at every width (server errors under load on reruns only) |
| Review | Two-axis: no critical or high; 5 medium fixed (credit-line hint, stale owner lede, ADR-0011 claims, widths and themes, a distinct audited takedown); lows fixed or recorded in the ticket |
| Landed | By `but land t54-profile-media --yes` after `but pull --check`; main `a74233a`. ADR-0011's delivery path awaits the owner; nothing is provisioned |

## t21-profile-mini-map

Content: ticket 21 (FR-014; ADR-0005; D-028): the profile's mini-map shows a listing only as precisely as allowed (migration 0040 `shop_marker`: an exact listing's published point, a city-level listing's town reference point, a hidden listing nothing), as a locator: the same dynamic map leaf, inert, the credit kept, framed from the server so the dashed marker always shows; COMPONENT-STATES §4 corrected to ADR-0005's no-circle rule.

| Field | Value |
|---|---|
| Commits | `2be6aec`, `90d4251` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `tests/integration/shop-marker.test.ts` 4 passed; `profile.spec.ts` (pins, the dashed marker visible through a wheel, a click and a rotation, no stored point, map failure) passed at 1440, 390, 360, 1280 dark, WebKit and Firefox; publishing `profile-map-publishing.spec.ts` (hidden listing: no map, no coordinate) passed on rerun (a page-load timeout under load first); pgTAP PASS |
| Review | Two-axis: no critical or high; 2 medium fixed (the dashed marker could be hidden; the hidden-listing test read one coordinate order); lows fixed or recorded |
| Landed | By `but land t21-profile-mini-map --yes` right after t54 (`but pull --check` was run before t54; main had moved only by t54 since); main `90d4251` |

## t58-admin-report

Content: ticket 58 (FR-038, FR-034, FR-052): `/admin/report` for stepped-up staff (migration 0041, `atlas_reporter` reading only the columns it needs): listings by status, published unclaimed, moderation latency per queue over 90 days, provenance coverage, removal and privacy requests against their deadlines, and the records past `docs/operations/FRESHNESS.md`'s thresholds (Claude's defaults); no engagement figure.

| Field | Value |
|---|---|
| Commits | `173c077`, `fa3283a`, `be02274` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `tests/integration/admin-report.test.ts` 3 passed (figures counted independently in the test); `pnpm test:integration` 376 passed before the review fixes; pgTAP PASS; `admin-report.spec.ts` at every width and theme passed (after the scroll-region names were made distinct) |
| Review | Two-axis: no critical or high; 3 medium (listings could never leave the queue, fixed; the ground truth copied SQL, fixed; ticket 57's kept-listing hand-off, recorded); lows recorded in the ticket |
| Landed | By `but land t58-admin-report --yes` right after t21 (`but pull --check` was run before t54; main had moved only by t54 and t21 since); main `be02274` |

## t27-use-my-location

Content: ticket 27 (FR-012; COPY §5; COMPONENT-STATES §3a; docs/05): "Use my location" sits with the zoom on Explore and the landing (under it in the right-hand column, beside it in the switch row on compact phones); the browser is asked only on a press; the position is rounded to 2 decimals in the page and only a view around it, every edge in 2 decimals, reaches the link and the server; a refusal shows a message (Claude's draft) and focuses the search box; markers are framed left of the whole control column.

| Field | Value |
|---|---|
| Commits | `0c2dc5aa`, `8b89a9f8`, `dfd98cb2`, `53dc40c4`, `40d4da0a` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `locate.spec.ts` (journeys: no call on load, the 2-decimal link and requests from a distance-sorted search, the refusal on Chromium and WebKit); `tests/integration/locate-logs.test.ts` (real gazetteer and facets, the search fails after receiving the 2-decimal view, nothing of it logged); map-related specs at every width 511 passed, then phone widths and WebKit 113 passed after the compact framing fix |
| Review | Two-axis: no critical or high; 2 medium fixed (sort and selection after locating; a logger test that proved nothing); lows fixed or recorded (outside-Belgium visitors, access logs hold the 2-decimal view, "near me anchor" built as a view) |
| Landed | By `but land t27-use-my-location --yes` after `but pull --check`; main `40d4da0` |

## e2e-route-cleanup

Content: tests that fail the MapLibre chunk through a route remove it at their end, so a late chunk never fetches after the test ended (`map.spec` failed once in a full run with "route.fetch: Test ended").

| Field | Value |
|---|---|
| Commits | `926cc1e2` |
| Checks (2026-11-15, Claude, Node 24.14.1) | the map specs at every width before landing; the full run below |
| Review | Two-axis: no critical or high; one low (a fixture-level `unrouteAll` would cover every spec), recorded |
| Landed | By `but land e2e-route-cleanup --yes` after `but pull --check`; main `926cc1e2` |

## Wave of 2026-11-15 (afternoon): full regression, then the lanes below

**Full E2E (Node 24.14.1, 1 worker, the workspace with every lane of the wave applied):** 1413 passed, 7 failed, 1132 skipped by the projects' own guards, 14 not run (the publishing project, which depends on a clean run); exit 1. Of the 7: 6 were the database's 2-second statement timeouts in bursts ("Something went wrong on our side": map-results ×3, map-select, explore without JavaScript, add-shop), on a machine with an orphaned PREPTA ghostscript process using a core (left alone, as the owner instructed); 1 was the 844×340 wheel check (ticket 97). The publishing project afterwards: 14 of 14. **Not a clean full regression**; after it, the changed areas were rerun (below), not the whole suite.

**`but pull --check` for the lanes below:** run before the first land of the wave ("Up to date"), and again before the records stack and the d068/t53 stack; the target is local (`gb-local/main`, no forge remote), so between those checks main moved only by these lands, each reconciled onto it by `but land`.

## copy-promises-1115

Content: D-073 copy: no completion time is promised to a removal or privacy requester (receipt page and mail, the removal page); the copy review with exact before/after (`docs/review/COPY-REVIEW-2026-11-15.md`); stating the GDPR Art. 12(3) limit is counsel's (L-1).

| Field | Value |
|---|---|
| Commits | `5b82775f`, `77dc753a` |
| Checks (2026-11-15, Claude) | `removal.spec.ts` at every project passed; `pnpm check` exit 0 |
| Review | Two-axis: 1 high fixed ("within a month" was itself a completion-time promise); lows fixed (COPY.md notes, the PREPTA line, PR-1 superseded) |
| Landed | By `but land copy-promises-1115 --yes` after `but pull --check`; main `77dc753a` |

## t35-counts-test

Content: D-072: the landing keeps its stable total and its headline and lede still when the map moves; the desktop panel's count is the view's own, labelled. Ticket 96 (needs triage) recorded: the panel counts the first 50 published shops only.

| Field | Value |
|---|---|
| Commits | `f797f6c9`, `fdafaada` |
| Checks (2026-11-15, Claude) | `landing.spec.ts` at every project passed (the new test runs at 390 and 1440) |
| Review | Two-axis: 2 medium fixed (the test could pass without the map moving; the desktop branch checked neither the total nor that the count follows the view); 1 medium in existing code recorded as ticket 96 |
| Landed | By `but land t35-counts-test --yes`; main `fdafaada` |

## t27-near-me

Content: D-071: `near=1` marks a view made by Use my location; Explore labels its scope ("Near you: a view about {km} km across…") with Widen the search; filters and Clear all keep it.

| Field | Value |
|---|---|
| Commits | `2a0e38fc`, `0585fb36`, `5a6123c1`, `34184e93` |
| Checks (2026-11-15, Claude) | unit 450 passed; `locate.spec.ts` at every project passed after the Clear all step was fixed (it read the link before navigation) |
| Review | Two-axis: 1 medium fixed (filters lost the label); lows fixed or recorded (ticket 27) |
| Landed | By `but land t27-near-me --yes`; main `34184e93` |

## budget-admin-report

Content: the first-load JS baseline for `/admin/report` (ticket 58 landed without one); `pnpm budget --update` records only routes without a baseline.

| Field | Value |
|---|---|
| Commits | `fcb9e1f9` |
| Checks (2026-11-15, Claude) | `pnpm budget` exit 0 after it, on the build of the workspace with every lane applied (every route within its limit) |
| Review | Two-axis: clean (only the new value; three keys reordered by the script) |
| Landed | By `but land budget-admin-report --yes`; main `fcb9e1f9` |

## t42-og-city-capability and t63-share-media (one stack)

Content: ticket 42 (city and capability link previews, counts from the pages' own queries) and ticket 63 (licensed logos and photos in share images and the spotlight, migration 0044). See the tickets' Comments.

| Field | Value |
|---|---|
| Commits | `5725a568`, `70599077`, `6c5cba5f`, `297cbae5`, `332eace3`, `421bf20c` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `pnpm test:integration` 396 then 402 passed; pgTAP PASS; `pnpm check` exit 0; `og.spec`, `places`, `capabilities`, `seo`, `admin`, `share-images`, `share-kit`, `share` at every project passed; `pnpm budget` exit 0 |
| Review | Two-axis: ticket 42 two medium fixed (long titles, the demo stamp); ticket 63 one high fixed (the credit was cut to one line) and one medium (negative tests for `public_share_media`) |
| Landed | By `but land t63-share-media --whole-stack --yes`. **Incident:** a first attempt, right after t27 landed, left both lanes empty and off main; GitButler's reconcile appears to have taken their records commits for the one just landed, which had the same title. The commits were intact (reflog) and were picked back with `but pick`, the trees checked equal to the old tips plus main's new commits; record commits now have unique titles. Main `421bf20c` |

## records-1114-rulings, records-1115-rulings and adr-0011-no-store (one stack)

Content: the owner's rulings of 2026-11-13 and 2026-11-15 (D-069 to D-073), FRESHNESS, the taxonomy approval table, the records review's fixes; D-070: `/media/[file]` answers `private, no-store`, the profile reads its images on every request, ADR-0011 accepted with the correction.

| Field | Value |
|---|---|
| Commits | `ff1e1eeb` … `bacb5536`, `9176840f`, `2a36fa76`, `a2933a3a` |
| Checks (2026-11-15, Claude) | `tests/integration/media.test.ts` (old URLs after a takedown answer 404, `private, no-store`), `media-publishing.spec.ts` in the publishing project (14 of 14) |
| Review | Records: two reviews; 2 high fixed (docs/05's D-052 line said "at once" and "up to an hour" together; D-070 implied permission once an account exists), mediums fixed in the records of this wave. Code: no critical or high; lows fixed (ADR tense, ticket 54's superseded line) |
| Landed | By `but land adr-0011-no-store --whole-stack --yes` after `but pull --check`; main `a2933a3a` |

## Not landed

- `e2e-landscape-wheel`: a two-frame wait before the 844×340 wheel. Repeated 15 times per theme it still failed 2 of 15 in dark (light 15 of 15), so it is not a fix; ticket 97 (needs triage) holds the evidence. (Later the same day its commit was moved into `t97-landscape-investigation` and landed there, with the fix that removed the wait again; see the evening wave.)

## d068-gate and t53-claim-documents (one stack)

Content: D-069 (the D-068 safeguards, migration 0042: one gate at publication, restore, the rename of a published listing and the approval of a correction, owner's edit or erasure; narrow matches; an admin's documented clearance per pair and per reason; erased values never return) and ticket 53 (private claim evidence documents, migration 0043). The lanes were first `d068-safeguards` and `t53-claim-evidence`; GitButler's reconcile after another land left them unapplied and partial, and they were rebuilt with `but pick` under these names, the trees checked equal (see the t42/t63 incident).

| Field | Value |
|---|---|
| Commits | `eb1dbbdd`, `8e5e8eef`, `e6007983`, `cf51ce03`, `5641785a`, `c518a5ec`, `9d1e997e`, `1c7002f7`, `42b9d129` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `pnpm test:integration` 402 passed (privacy-reintroduction 13, claim-documents 6); pgTAP PASS; `pnpm check` exit 0; E2E: `claims.spec` at every project, `report`, `removal`, `admin`, `admin-report` 89 passed; publishing project 14 of 14 |
| Review | D-069: a two-axis review (1 high: an editor's replacement text hid the applied value; mediums), then a verification review of the fixes (1 high: an owner's paired email or phone bypassed the erased check; 2 medium: fixes refused because of what a listing already shows, prospective matches; lows: lock order with a rejection, a stale suggested value), all fixed or recorded; the first test run exposed missing grants, fixed. Ticket 53: no critical or high; mediums fixed (the file was read before the database checked the caller; files left by cascades; duplicated helpers; the e2e) |
| Landed | By `but land t53-claim-documents --whole-stack --yes` after `but pull --check`; main `42b9d129` |

## Wave of 2026-11-15 (evening): security hardening, R2 adapter, readiness

**Reconciliation first (owner's request):** main `5e67a0ec` held every landed change of the afternoon. The abandoned
`d068-safeguards` and `t53-claim-evidence` hold nothing unique: `d068-safeguards`' files equal main's equivalents
(differences are later lanes' additions), and `t53-claim-evidence`'s one commit (ticket 53's comment) is on main.
`e2e-landscape-wheel`'s one commit was later moved into `t97-landscape-investigation` (`but move`) and landed there; the empty lane was then removed as integrated (`but pull`). **GitButler safeguard:** the earlier incident's
cause (lanes emptied by a land) is not established; the suspected trigger is commits with the same title as one just
landed, though the d068/t53 case shows no title clash; since then every commit title is
unique, and before and after every `but land` each lane's commit count against main is checked, which detects any recurrence
whatever its cause (it held for every land of this wave).

**Full E2E of 18:20–18:47 UTC (Node 24.14.1, 1 worker; the workspace before these lanes' last review fixes and before ticket 97's fix; not the final run, which is at the end of this wave):** 1437 passed,
0 failed, 1159 skipped by the projects' own guards; exit 0; publishing project 14 of 14. During it, with slow-statement
(> 200 ms) and lock-wait logging on, no slow statement and no lock wait was logged, with host load up to about 21 (the
earlier statement timeouts were environment stalls, not query cost: warm queries take about 1 ms). After the last review
fixes, the affected specs only: `og`, `security-headers`, `design-system`, `places`, `capabilities`, `seo`: 156 passed,
0 failed; `pnpm budget` exit 0. `pnpm check` exit 0 (465 unit); `pnpm test:integration` 414 passed; pgTAP PASS.

## t98-pdf-evidence-safety and t99-r2-adapter (one stack)

Content: ticket 98 (claim evidence PDF safety: structural check, ClamAV in its own container, fail closed, PDFs off by
default per D-076, claim-bound audited opening, migration 0045) and ticket 99 (the R2 adapter through the S3 API,
separate private buckets, commit-then-delete with an orphan sweep, migration 0046).

| Field | Value |
|---|---|
| Commits | `ca637cb2`, `55c064e2`, `90b73bd6`, `40e6a170`, `0b952308` |
| Checks (2026-11-15, Claude, Node 24.14.1) | unit `pdf-check` 9; integration `claim-documents` 8 (ClamAV), `r2-store` 8 (local MinIO), `media` and `share-media`; pgTAP PASS; the full E2E of 18:20 UTC, and the final one on main `c930880d` (`claims.spec` 3 passed, 27 skipped by its guards) |
| Review | Ticket 98: 1 high (the structural check bypassed: PDFs off by default, hardened), mediums and lows fixed. Ticket 99: no critical or high; 4 mediums fixed (hidden retries, a store outage as a silent 404, revocation waiting on storage, the hosted gate), lows fixed |
| Landed | By `but land t99-r2-adapter --whole-stack --yes` after `but pull --check`; main `0b952308` |

## t64-security-headers, t66-readiness, t42-og-design

| Lane | Commits | Checks | Review | Landed |
|---|---|---|---|---|
| `t64-security-headers` (ticket 64: site-wide headers; the threat-to-test matrix) | `14b72efa`, `d8f4209d` | `security-headers.spec` (it runs once; the other projects skip it); in the final full E2E on main `c930880d`: 1 passed, 9 skipped | 1 medium fixed (claim review pages lost the page policy), lows fixed | By `but land t64-security-headers --yes` after `but pull --check`; main `d8f4209d` |
| `t66-readiness` (ticket 66: deployment env check, monitoring adapter with redaction, runbook, launch checklist, local restore drill) | `41b5646e`, `a6633a4e` | unit `deployment-env` 2, `monitoring` 4 (in `pnpm check`, exit 0); the drill (counts, policies, functions, pgTAP 68 equal) | 4 mediums fixed (redaction gaps, docs contradicting the lane, the lane's order, wiring stated honestly) | By `but land t66-readiness --yes` after `but pull --check`; main `a6633a4e` |
| `t42-og-design` (ticket 42 follow-up: the approved og-city's plate, eyebrow, second figure, demo line, credit) | `fe4ec7b7`, `9c831cf7`, `4670d0f6` | integration `og` 7; in the final full E2E on main `c930880d`: `og` 5 passed (45 skipped), `places` 23 (27), `capabilities` 14 (36), `seo` 3 (27) | 1 medium fixed (markers beyond the plate), lows fixed (honest comparison) | By `but land t42-og-design --yes` after `but pull --check`; main `4670d0f6` |

## t65-design-system-gate and t97-landscape-investigation

| Lane | Commits | Checks (2026-11-15, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `t65-design-system-gate` (ticket 65: `/design-system` answers 404 in any build whose site URL is not local) | `1c605a67` | unit `demo-mode` (the gate); `design-system` spec in the final full E2E on main `c930880d` (local build): 110 passed; `pnpm check` exit 0 (466 unit) | No critical or high; lows fixed in the records lane (ticket 65 now says gated, not removed; the evidence named) | By `but land t65-design-system-gate --yes` after `but pull --check`; main `1c605a67` |
| `t97-landscape-investigation` (ticket 97: the cause of the 844×340 wheel failure; the fix in the test's setup) | `4d440029` (the two-frame wait, moved from `e2e-landscape-wheel`), `bf475ea6`, `aa18b0ca`, `c930880d` | `--repeat-each=30` of the 844×340 test on `1440x900-light` and `-dark`: 60 passed, exit 0 (three times; the last on the final tree); the landscape spec: 33 passed, 117 skipped by its guards, exit 0; commands in `docs/review/evidence/97-landscape-wheel/e2e-runs-2026-11-15.md`; the probes' results in the same folder (Google Chrome with Playwright's `setViewportSize` 18 of 100 failed vs a real window resize 0 of 100, run by run on one build); `pnpm check` exit 0 | Standards: 1 high fixed (the ticket was marked done before the lane landed and before its gates ran: now `ready-for-human`), mediums fixed (commands and exit codes recorded; the first criterion's rewording reverted and left to the owner as a deviation); lows fixed (the repeated size in the test title, the results' provenance) or accepted (the probes copy the fixtures' routing). Spec: mediums fixed (thin controls: the interleaved comparison, Firefox, WebKit and bundled Chromium on the failing path; claims sized to synthetic wheels; no mechanism found) | By `but land t97-landscape-investigation --yes` after `but pull --check`; main `c930880d` |

Both lands: `but pull --check` ok before each; the other lanes' commit counts against main unchanged after each.

**Final full E2E on main `c930880d` with this records lane (Node 24.14.1, 1 worker, 19:34–20:02 UTC):** 1421 passed,
2 failed, 1159 skipped by the projects' guards, 14 did not run (the publishing project waits for every project to pass);
exit 1. Both failures (`390x844-light`: `explore.spec.ts:19` and `pages.spec.ts:176`) showed no cards: the server log has
`Scope counts failed: Connection terminated due to connection timeout` and `Search failed: Query read timeout`, and the
database log four statement-timeout cancels at 19:53:17 UTC on four freshly opened backends (their first search
statements), with the 15-minute host load near 30. Same class as the earlier timeouts; no timeout changed. Rerun of the
two on the same tree, `--repeat-each=5`: 10 passed, exit 0. Publishing project alone (`--no-deps`): 14 passed, exit 0.
These reruns are not counted as passes of the full run.

## t98-pdf-deploy-lock

Content: the records review found that "PDFs off in production until ticket 100" (D-076) was policy only; a deployment
with a scanner would have taken PDFs. Now any deployment build or server refuses `CLAIM_PDF_EVIDENCE=on`, scanner or
not; local builds keep the scanner flow. Ticket 100 lifts the lock and puts back "`on` needs `CLAMD_URL`". Docs (README,
`.env.example`, RUNBOOK, LAUNCH-CHECKLIST E, architecture, threat model) say so.

| Field | Value |
|---|---|
| Commits | `3ad88b37`, `4154edb4`, `a10f57e7` |
| Checks (2026-11-15, Claude, Node 24.14.1) | `vitest run tests/unit/deployment-env.test.ts tests/unit/env-example.test.ts` 6 passed; `pnpm check` exit 0 (466 unit); `pnpm build` exit 0; `python3 docs/review/tools/check-tickets.py` exit 0 |
| Review | Two-axis: no critical or high. Lows fixed (README, `.env.example`, RUNBOOK wording; a local-build case in the test; ticket 100 puts back the narrower check); accepted: the `"on"` literal also in `lib/claim-documents.ts`, the lock acts at build and start only (an env change needs a redeploy) |
| Landed | By `but land t98-pdf-deploy-lock --yes` after `but pull --check`; main `a10f57e7`; `records-1115-evening`'s commit count unchanged |

Pre-land checks of `t64-security-headers` and `t42-og-design` (before their land): the affected specs `og`,
`security-headers`, `design-system`, `places`, `capabilities`, `seo`: 156 passed, 0 failed (see the 18:20 UTC paragraph
above); their per-spec counts in the table come from the final full E2E, which ran after the land.

## Wave of 2026-11-18: OG decisions, tickets 64–66, the Next.js patch

Owner's instruction of 2026-11-18 ("Final OG decisions and continued release hardening"). Every lane below landed
with `but land <lane> --yes` (the stack with `--whole-stack`) after `but pull --check` (0 new upstream commits). Every
other lane's commit count against main was checked before and after each land and changed only for the lane landed.
After the last land, the working tree's committed files equal main's (`git diff gb-local/main` shows only GitButler
index artefacts; the one file it names has the same blob hash on disk and on main).

| Lane | Commits (main) | Checks (2026-11-18, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `t42-og-owner-decisions` (ticket 42: the owner's OG decisions) | `cfcd2ef6`, `8becb41f`, `227dfdc7` | integration `og` 8; `social`, `share-images` 7; evidence renders and Chrome thumbnail sheets (`docs/review/evidence/42-og/qa/`) | Standards and spec: no critical or high; mediums fixed (S1 pin size, the env stubs, a structured eyebrow, the long-name overflow, the in-house figure counting imported claims, the social evidence not re-rendered, claims sized to the evidence); a verification review: two mediums fixed (an ellipsis cut at a character claimed as never mid-word; the Foil definition cut without an ellipsis) | main `227dfdc7` |
| `t64-gap-tests` (ticket 64: G1–G11, F2, F3, the CSP) | `09704905`, `8475928c`, `1843e28b`, `6c5d897e`, `91040212` | unit `egress`, `route-inventory`, `client-ip`, `env-example`; integration G2, G3, G7, G9; e2e G1, G6, G8, G10, G11 and the CSP fixture on every page | Standards and spec: no critical or high; mediums fixed (G3, G5, G10 could not fail; the R-CSP record missing; the nonce decision unrecorded; CSP coverage overclaimed; F2's single-proxy assumption; tile hosts); a verification review: one medium fixed (docs pointed at the wrong checklist step), lows fixed | main `91040212` |
| `t65-audit` (ticket 65: J5–J9, the map's focus ring) | `6ebf447f`, `b323849d`, `94ed018e` | `audit.spec`: 234 passed, 0 failed across the projects | Two-axis: 1 high fixed (an audited claim route was a 404), mediums fixed (J5's chain, the focus-ring check, J8's visibility, J9's sheet) | main `94ed018e` |
| `deps-next-16-4-5` + `t66-smtp-monitoring` (one stack; the Next.js security patch, ticket 66) | `e5180f1b`; `e0978a61`, `3bc00c5c`, `1328e95b`, `6628659e`, `3f22ee93` | unit 475 passed; integration `sign-in` (SMTP against Mailpit), `db-monitoring`; the full integration suite 424 passed | Deps: no critical or high. t66, standards and spec: no critical or high; mediums fixed (error messages in reports, statement timing missed transactions and Better Auth, no send deadline, docs); a verification review: 1 high fixed (two unit files did not load: the `server-only` alias), one medium fixed (request errors carried their message) | main `3f22ee93` |

**Before landing (combined tree):** `pnpm check` exit 0 (52 files, 475 unit tests); `pnpm test:integration` exit 0
(45 files, 424 tests) after one run with 2 failures was fixed (the STARTTLS test's host; a report left by an earlier
timed-out admin test, removed with its 6 sibling rows after a backup); `pnpm test:db` PASS (68); a full E2E with two
workers on the combined tree: 1,626 passed, 3 failed (two axe sweeps over their time limit under load, both pass alone;
J9 fixed), 1,213 skipped, 14 did not run. `pnpm secrets:scan` exit 0 after allow-listing G9's made-up key in
`.gitleaksignore`; `pnpm audit:deps` exit 1 (picomatch high, no fixed release; owner decision N-4).

**Final full E2E on main `3f22ee93`** (one worker, 17:01–17:30 UTC, host load 3.2–6.8, slow-statement and lock-wait
logging on): **1,670 passed, 3 failed, 1,213 skipped** by the projects' guards; exit 1. No database timeout, slow
statement or lock wait. The 3 failures are all in the publishing project: a second change to one listing, seconds after
the first, did not show on the profile (ticket 102, P0). They pass alone (14 of 14; repeated 5 times, 15 of 15).

**Second full E2E on main `3f22ee93`** (one worker, 2026-11-19 09:07–09:36 UTC, host load 2.6–10.3, the same
logging): **1,673 passed, 0 failed, 1,213 skipped**, exit 0, the publishing project included. No slow statement, lock
wait or cancellation; 1,919 new connections. It does not make run 1 a pass: ticket 102 stays open. The database
logging settings were reset to their defaults afterwards.

## Wave of 2026-11-19: ticket 102 (P0), ticket 101, N-1 to N-8

Owner's instruction of 2026-11-19 ("Fix P0 correctness and mobile performance before staging"). Every lane landed with
`but land <lane> --yes` after `but pull --check` (0 new upstream commits); before and after each land, main's commit
count rose by exactly the lane's commits and every other lane's count against main stayed the same. Main went
`0771b556` → `69fac5c6` (ticket 102, 3 commits, 433 → 436) → `c192e4d7` (six lanes, 16 commits, 436 → 452; main's tree
equals the landed lanes', the working tree differs only by the records below and GitButler index artefacts with
identical blob hashes).

| Lane | Commits (main) | Checks (2026-11-19, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `t102-profile-freshness` (ticket 102, P0) | `dfa1c278`, `3176ec73`, `69fac5c6` | Red: the publishing project on a server with `Date.now` 20 s behind, 6 of 14 failed; the three tests of run 1 at −1.5 s, 3 failed at run 1's exact assertions. Green: the publishing project with the new spec, three runs from fresh builds, 18 passed each, then 19 passed after review; the new tests on the old loader, all failed (6 of 6; the editor-then-owner test, 1 of 1). `pnpm check` exit 0 (477 unit); integration `og`, `share-images` 19 passed | Two-axis: no critical or high on standards; on spec, the cause criterion unticked (trigger unproven) and the ticket's own criteria restored; mediums fixed (fixture rules for the second context, a whole-profile reader, the late answer awaited, an editor-then-owner test, the preview on both servers, the erasure checked in the database, D-078, ADR markers). Re-review: lows only on standards; on spec one medium (no editor-then-owner test; the owner spec runs owner then editor), fixed with a new test that fails on the old loader | `69fac5c6` |
| `t101-phone-shell-cls` (ticket 101) | `c4ca7199`, `e9c35dfc`, `91519b61`, `3eea1065`, `16e9e9db` | Lighthouse mobile, three runs each, before/after on matching builds: Explore CLS 0.735 → 0.000, performance 77 → 100, LCP 0.92 s; landing CLS 0.198 → 0.000, performance 91 → 100, LCP 1.06 s; every layout shift in a browser at 360–430 px, light and dark, Explore 0, landing ≤ 0.011; targeted e2e (seven specs, every project) 523 passed, 9 failed on the first commit (7 the claim-evidence race, fixed by its own lane; 2 passed alone) | Two-axis: spec high (landscape worse at 844×390, ticket 103 not launch-blocking) → ticket 103 made P0; mediums fixed (the hydration fallback for browsers without the `scripting` feature, a `view=list` link near-full from the server, the measuring flag, the band and strip constants tested, the evidence's figures from the kept reports, D-079 for the owner) | `c192e4d7` stack |
| `build-cache-off` | `002e8da0` | A cached `next build` served the previous `app/globals.css` twice (2026-11-18, 2026-11-19); a cold build takes about 6 s | Reviewed with the wave: justified, a workaround of a Turbopack cache fault | yes |
| `claim-evidence-signin-redirect` (ticket 105) | `d4bb0c53`, `14a42446` | claims and audit specs, every project: 238 passed, 0 failed; the no-JavaScript visitor lands on the sign-in step | Spec: outside the brief but a real defect, ticket 105 added; HEAD answered as GET | yes |
| `n1-csp-script-attr` (N-1) | `7035e579`, `8d43e065`, `18c29519` | security-headers, explore, shop-profile, sign-in specs at every width: 243 passed, 0 policy violations; the injected `onerror` handler refused (`script-src-attr`) | Test reads the violation event and fails with a reason | yes |
| `n3-og-content-cache` (N-3) | `29114129`, `2ab6b396` | integration `og-render` 3 passed (repeat, change, eviction, a burst of 10 draws once); the shop preview 65 → 5 ms, a burst of 50 0.80 s → 65 ms | Key and drawing from one argument; in-flight draws shared; LAUNCH-CHECKLIST J lists the image routes | yes |
| `n7-demo-preview-titles` (N-7) | `770d7da7`, `fce294bf`, `c192e4d7` | integration `og` 10 passed; `og.spec` 5 passed; six evidence previews re-rendered, the rest byte-identical | The link's own `og:title` says Demo too; the name rule shared and from messages | yes |

**Before landing the six lanes (combined tree):** `pnpm check` exit 0 (53 files, 478 unit tests); `pnpm test:integration`
417 passed, the PDF file failing at its start (our ClamAV container answered "unexpected version"); after a restart
(clamd started 13:08:45 by its log) the PDF file passed, 9 of 9 (that output was not kept; superseded by the run on
main below); `pnpm test:db` PASS (68);
`pnpm audit:deps` exit 0 (the withdrawn picomatch advisory gone; one moderate dev-only minimatch advisory left);
`pnpm secrets:scan` no leaks.

**Final regression on main `c192e4d7`** (owner's section 7; Node 24.14.1, one worker, each run from a fresh build,
host load sampled every 30 s, a JSON report per run classified by skip reason):

| Run (UTC) | Result |
|---|---|
| 1 (13:25–13:54), 2 (13:54–14:24) | exit 0: 1,684 passed, 0 failed, 1,237 skipped each |
| 3 (14:24–14:53) | exit 1: 2 failed at 768 (Explore without JavaScript; the share kit's sign-in), 19 not run, 1,663 passed |
| 4 (14:56–15:25) | exit 1: 1 failed at 390 dark (the add-shop duplicate hint), 19 not run, 1,664 passed |
| 5 (15:25–15:55), 6 (15:55–16:26), 7 (16:26–16:56) | exit 0: 1,684 passed, 0 failed, 1,237 skipped each; the publishing project 19 of 19 in each |

Runs 3 and 4: each failure follows a database stall logged by the app (`db_slow` at the 2 s budget; "Connection
terminated due to connection timeout" before run 3's Explore failure; "timeout exceeded when trying to connect" later
in run 4, while tests passed); the database log shows a 21-row indexed lookup and the duplicate check cancelled at
the 2 s statement timeout. What stalled the database is not established: other work shared the machine, but load does
not predict it (the 1-minute average peaked at 10.9 and 36.2 in runs 3 and 4, at 9.0–30.0 in the clean runs; run 7
passed with most samples above 8). The app answered with its failure messages. A test gap seen there: in run 4 the J6
audit's "/explore: answers 200, no violation" passed while the server logged that page's failed search; the page is
streamed, so its status goes out before the list, and the check cannot see a list that failed to load. The 19 not run
are the publishing project, which waits for every other project; right after run 3 it passed alone, 19 of 19, and run
3's two failed tests passed 10 of 10 (`--repeat-each=5`). Every skip has its reason stated (29 reasons; all but one a
test kept to the projects it is for; one an engine limit: Firefox under automation never answers a refused location
prompt).

**After the runs, main `c192e4d7`:** `pnpm test:integration` exit 0, 46 files, 429 tests, after restarting our ClamAV
container a second time (its log shows no self-check after 15:08:59; the run before the restart failed only the PDF
file's start);
`pnpm check` exit 0 (53 files, 478 unit tests). The ticket checker (`check-tickets.py`) had failed on main since this
wave's ticket edits (statuses and priorities with notes in them, tickets 103–105 without the required sections, 103
missing from the launch gate's blockers); fixed in `records-1119`.

## records-1119

Content: STATUS for the wave; this log's wave section; ticket 105 done, 101 ready-for-human (O-3), 102's criteria
from the final regression, 103–105 in the checker's format, 104 new (P0, the owner's N-5), 103 and 104 added to the
launch gate (68), comments on 64–66; spec.md regenerated; `OWNER-DECISIONS-2026-11-19.md` (O-1 to O-7),
`STAGING-DECISIONS-2026-11-19.md` (S-1 to S-13),
`SECURITY-N1-N4-2026-11-19.md`; the RUNBOOK's Tiles row.

| Field | Value |
|---|---|
| Commits | One commit; main's head once landed |
| Checks (2026-11-19, Claude, Node 24.14.1) | `python3 docs/review/tools/check-tickets.py` passes (105 tickets; P0 90, P1 7, P2 8; 54 MUST FRs covered by P0); `pnpm format:check` exit 0; `pnpm check` exit 0 and `pnpm test:integration` exit 0 on main `c192e4d7` (above) |
| Review | One reviewer for accuracy against the repository and the run logs. High, fixed: integration claimed on the final tree from a run made before the last three commits (rerun on main: 46 files, 429 tests); "ticket 103 blocks launch, not staging" narrowed the owner's instruction (now "not ready", O-7 for the owner). Medium, fixed: the timeouts put down to host load (now: the database stalled, cause not established); 101 done while D-079 awaits the owner (now ready-for-human, O-3); 104 made P1 against the owner's N-5 without asking (now P0). Lows fixed (projects that run a spec, which log says what, the J6 gap recorded, wording). Re-review: all fixed, nothing new at high or medium; its three lows fixed |
| Landed | By `but land records-1119 --yes` after `but pull --check` |

## Wave of 2026-11-20: tickets 103 and 104, the owner's rulings O-1 to O-7, sections 11 and 12

Owner's instruction of 2026-11-19 ("Owner decisions O-1/O-3–O-7 and final pre-staging hardening"). Every lane landed
with `but land <lane> --yes` after `but pull --check` (0 new upstream commits); before and after each land, main's
commit count rose by exactly the lane's commits and the two unapplied lanes (`d068-safeguards` 3, `t53-claim-evidence`
1) kept theirs. Main `4b5b79ea` (453) → `3b16232f` (477) for the six lanes, then `73f0f95b` (478) and `b378cc00` (479) with the records review's two wording lanes. The working tree's code equals main's; only the records below
and the two `yline-mockup` images (unrelated, untouched) differ.

| Lane | Commits (main) | Checks (2026-11-19 and 20, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `t103-landscape-first-paint` (ticket 103, P0) | `316e0e22`, `fc137ff3`, `ac7e4a50`, `79267a81`, `f326a8af`, `e1e9cbcb`, `e51ed697`, `8c44997d`, `017e6b70` | Red: the landscape loading test, 7 of 7 failed before. Every layout shift (`land.mjs`): 240 cases at 0 after, on the lane and again on the final tree (ten sizes, three pages, light and dark, demo and production chrome, with and without a 21px bottom inset); Lighthouse landscape before and after alternating: performance 63–84 → 99–100, CLS 0.32–0.80 → 0. E2E: the landscape, landing, map, map-select, map-results and basemap specs on every project 282 passed, 0 failed (last run, 11:12 UTC) | Two-axis: standards no hard violation (duplicated selectors, thresholds copying the page's sums, ribbon: fixed); spec two high (a taller head, safe-area insets) fixed by laying the map under the panel. Re-reviews: a high (popovers under the panel) and mediums (failure note, loading credit, the cover never reaching the map as a calc() text, markers hidden on the desktop landing) fixed with tests; lows recorded (camera after Map → both, a 180° rotation, the gesture message) | `017e6b70` |
| `t104-tile-failure-count` (ticket 104, P0) | `ddc7ca92`, `e6504401`, `f7f1da72`, `4b4d1552` | Unit 6, integration (red before migration 0047, then green), pgTAP 6 (74 in all, PASS), e2e 5 in basemap.spec | Two-axis: mediums fixed (counted once per visit, not per map; docs/04's dictionary; the abort test proves cancellations; typed dimensions); lows recorded (a provider's own style is not counted) | yes |
| `o6-image-drawing-bound` (O-6) | `39cadcb2`, `e1cfd5f9` | Unit (order, bound, wait, a failure frees its place, the refusal logged once), integration (a full bound answers 503, not kept); a burst of 20 story images on a fresh process: without +263/+283 MB, with +162/+180 MB, 2 of 20 refused in about 44 ms | Spec high fixed (a licensed image's preparation now inside the bound); standards mediums fixed (one PNG answer, refusals logged) | yes |
| `streamed-page-checks` (section 11) | `222b2ec8`, `7cf8a1bb`, `54ab2feb`, `ce8f869e` | Every e2e test fails on an error page (fixture `errorPagesShown`); J6 checks each route's data; a third server with an unreachable database: the landing and Explore fail into the error boundary, profile, place and capability pages into Proxy's outage page, now an accessible page (it was a bare text line); integration 8 incl. escaping | Spec mediums fixed (the guard shown to fire; Proxy's page); the comment says which pages Proxy answers first | yes |
| `db-stall-diagnostics` (section 12) | `94d80049`, `74631271` | Unit (pool, connect, statement stages), integration (pool counts on `db_slow`) | Spec medium fixed (pool full told from a connection not opened) | yes |
| `o4-csp-risk-record` (O-4) | `e4413aa8`, `c4d9d96f`, `3b16232f` | Unit guard: no HTML from data but the three JSON-LD blocks (app, components, lib, proxy.ts, instrumentation.ts) | Standards medium fixed (the escape stated correctly); spec lows fixed (what the guard cannot see, tile origins, WebRTC, Turnstile per route, Proxy's page listed); the record stays **not accepted** | yes |
| `t104-caveat-once-per-visit` (ticket 104, after the records review) | `73f0f95b` | `pnpm check` exit 0 (56 files, 488 unit tests); `admin.spec.ts` and `basemap.spec.ts` on every project from a fresh build of the final tree: 30 passed, 72 skipped (other layouts), 0 failed | The records review (high) found the staff caveat and the GROWTH dictionary saying "once per map" where the code and its e2e test count once per visit; a three-line wording change, reviewed by Claude against `atlas-map.tsx` and `basemap.spec.ts` (no separate two-axis review: no code path changed) | yes |
| `t104-comment-once-per-visit` (same) | `b378cc00` | `pnpm check` exit 0 (56 files, 488 unit tests) | The same wording in `lib/activity-events.ts`'s comment, found when checking the fix; a comment only | yes |

**Before landing (the workspace with all six):** `pnpm check` exit 0 (56 files, 488 unit tests; a first run failed the
copy check on SystemPage's new `kind` prop, fixed); `pnpm test:integration` exit 0 (46 files, 432 tests, after
restarting our ClamAV container, whose clamd had stopped answering after 2026-11-19 17:38 UTC: the second time this
wave); `pnpm test:db` PASS (74); `but pull --check` up to date.

**Database stalls (section 12), seen this wave:** a targeted e2e run at three workers (09:3x–09:4x UTC) had DB
timeouts on the main server while another project's containers on the same Docker VM used most of its CPU
(`ella_dagster_daemon` 330%, `ella_postgres` 91% of a 9-CPU VM, host load 21): not ours, not touched; the run was
stopped and repeated once that load had passed (0 `db_slow`). The new `timeoutStage` showed both `connect` and
`statement` timeouts there: a stalled database, not a full pool.

**Final regression on main `3b16232f`:** two full runs in a row, Node 24.14.1, one worker, each from a fresh build, 3121 tests (ten Chrome projects, the WebKit and Firefox journeys, the publishing project). **Run 1** (10:17–11:22 UTC): 1698 passed, **3 failed**, 19 did not run, 1401 skipped. The three failures (`audit.spec.ts` /methodology, `explore.spec.ts` without JavaScript, `landscape.spec.ts` 568×270 loading, all 1440x900-light) are "Test timeout of 30000ms exceeded" after 15.0, 15.0 and 2.8 minutes of wall time: the Mac went to idle sleep three times during the run (power log, UTC: 10:19:10–10:34:11, 10:35:51–10:50:52, 10:52:41–10:55:27), and each failed test spans one of those periods; the 19 not run are the publishing project, which waits for every other project. Recorded, not erased; not a code failure. **Run 2** (11:22–11:55 UTC, sleep prevented with `caffeinate`): **1720 passed, 0 failed**, 1401 skipped. Every skip in both runs states its reason (30 reasons, the layouts and engines a test does not apply to; the largest "server checks run once", 806). No `db_slow` line and no database timeout in either run's server output.

## records-1120

Content: STATUS for the wave; this log's wave section; tickets 101, 102, 103 and 104 closed or updated (101 and 102
after the owner's O-3 and O-1), 64–66 commented; spec.md regenerated; D-078 and D-079 marked with the owner's rulings,
D-080; docs/02 rule 9's note approved; `OWNER-DECISIONS-2026-11-19.md` with the rulings; `STAGING-DECISIONS-2026-11-20.md`
(corrected: the existing Neon project's branch, Vercel's plan terms); `SECURITY-O5-O6-2026-11-20.md`; the RUNBOOK's
Tiles and database rows; LAUNCH-CHECKLIST (O-4, R-103 and staging in the open decisions, the image rule); the 102 evidence's qualified cause; ticket 103's evidence measured again on the final tree (`final-tree/`; `lh-sum.mjs` now reads a single series); R-103 for the owner.

| Field | Value |
|---|---|
| Commits | One commit; main's head once landed |
| Checks (2026-11-20, Claude, Node 24.14.1) | `python3 docs/review/tools/check-tickets.py` passes (105 tickets; P0 90, P1 7, P2 8; 54 MUST FRs covered by P0); `pnpm format:check` exit 0 |
| Review | One reviewer for accuracy against the repository, the run logs and the owner's constraints (read-only). High, fixed: the staff caveat, the GROWTH dictionary, the RUNBOOK and the O-5 record said a tile failure counts "once per map" (the code: once per visit; lane `t104-caveat-once-per-visit`); ticket 101 called screenshots a test (no test compares them: for a person to judge); ticket 103 closed with a 0.30 case "recorded for the owner" but not listed as a decision (now R-103 in OWNER-DECISIONS, LAUNCH-CHECKLIST section 5 and STATUS, not accepted on the owner's behalf); ticket 103's 240 cases and Lighthouse were measured before the lane's last four commits (both measured again on the final tree: all 0, 18 runs at 100). Medium, fixed: O-7 called met before the final runs (now after them); "the four job routes" (there is one, `/api/cron/retention`; LAUNCH-CHECKLIST I, not G); the before range without the near-me view (0.64–1.09). Low, fixed: Lighthouse 100 vs 99–100; the re-review count; "per process" without the module-instance caveat; the decision rows' missing fifth cell and D-077 without the O-4 ruling; ticket 104's filing-time wording; the staging pack's proposals read as done; ticket 102 without the hosted cache check (S-13). Verified correct: the code constants, timeout stages, test and commit counts, P0 79 of 90, O-1's confirmed/not-confirmed split, O-4 not accepted, the Neon project, ticket 62 and 67 pending, runs 3 and 4 of 2026-11-19 kept. |
| Landed | By `but land records-1120 --yes` after `but pull --check` |


## Wave of 2026-11-22: R-103 and protected staging preparation

Owner's instruction of 2026-11-22 ("Final staging preparation"). Each lane landed with `but land <lane> --yes` after
`but pull --check` (up to date); main's count rose by exactly each lane's commits; `d068-safeguards` (3) and
`t53-claim-evidence` (1) kept theirs. Main `9c934bd8` (480) → `60e52437` (482) → `17103e82` (484).

| Lane | Commits (main) | Checks (2026-11-22, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `r103-view-per-visit` (R-103, D-081) | `4bbcffcd`, `60e52437` | Red: the new landscape and portrait tests failed before (List kept, then the shift). `r103.mjs` before/after (0.27–0.43 and 0.17–0.21 → 0); Lighthouse 30 runs; focused e2e 324 passed, 1 transient failure not reproduced (5 repeats, then 156 passed); WebKit and Firefox journeys passed; `pnpm check` exit 0 | Two-axis. Standards: no hard violation; medium fixed (the shift check only where the browser reports shifts), lows fixed (the module memory in `lib/map/shell.ts`, the hard-coded `/explore`, comments). Spec: no high; medium fixed (PRODUCT-SPEC FR-005); lows fixed (the landing's search keeps the view, a profile then Back, stale text, a real before run) | yes |
| `staging-prep` | `394f71b5`, `17103e82` | Neon `staging` migrated (47), passwords set, `data:guard` passes, policy plan no changes, pgTAP on staging (every fixture-free test passes); `pnpm test:db` 74 PASS; `auth:verify` 13/13 locally and the bypass header on 13 of 13 requests; `pnpm check` exit 0 | Two-axis. Standards: no high; mediums fixed (`--target=staging` for the installed CLI, `fra1` also binds production per DP-28, the bypass variable in RUNBOOK, LAUNCH-CHECKLIST and AUTH), lows fixed (`Headers`, https only, the workers.dev rate rule). Spec: no high; mediums fixed (the uptime and alert proposal, the Firewall rules for J), lows fixed (G and H status, testers' seats, one R2 token superseding S-4, PREPTA wording, evidence) | yes |

## records-1122

Content: STATUS for the wave; this log; D-081 (R-103), D-080 and D-077's cells (the owner's O-4 ruling for staging);
OWNER-DECISIONS R-103 resolved; CSP-RISK status; LAUNCH-CHECKLIST §5; tickets 103 and 91 commented.

| Field | |
|---|---|
| Commits | One commit; main's head once landed |
| Checks (2026-11-22, Claude, Node 24.14.1) | `python3 docs/review/tools/check-tickets.py` passes (105 tickets; P0 90, P1 7, P2 8; 54 MUST FRs covered by P0); `pnpm format:check` exit 0 |
| Landed | By `but land records-1122 --yes` after `but pull --check` |

## Final verification and staging isolation, 2026-11-22 (later)

| Lane | Commits (main) | Checks (2026-11-22, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `guard-operator-pin` | the lane's one commit | `tests/unit/deployment-env.test.ts` passes with the new row; `pnpm check` exit 0 (488 unit) | A test row only; it passes because the guard already refuses the variable | yes |
| `records-1122b` | the lane's one commit | `check-tickets.py` passes; `pnpm format:check` exit 0 | The reviewer agent stopped on a network error (ENOTFOUND) before reporting. Checked by script instead: the five definitions equal the YAML and the 2026-11-15 table, counts and exclusions too (one paraphrase fixed); no staging secret value in either lane's diff; each figure against the run logs | yes |

Before landing, on the tree of main `c2808589`: full e2e 1724 passed, 0 failed (3135 tests, one worker); the
suggestion test 10 of 10; integration 432 of 432 after our ClamAV container's restart; pgTAP 74 PASS; secrets scan
clean; audit exit 0 (one moderate); a deployment-mode build of main against staging's database passes the guard.

## Hobby set-up and the staging test data, 2026-11-28

The first lanes landed on GitHub `origin/main` (GitButler's push remote set to `origin`, the owner's repository), after
`git.deploymentEnabled: false` reached it first. The Vercel project `printmaps` showed no deployment after either push.

| Lane | Commits (main) | Checks (2026-11-28, Claude, Node 24.14.1) | Review | Landed |
|---|---|---|---|---|
| `hobby-vercel-config` | `b8544392` | `pnpm format:check`, `typecheck`, `lint` exit 0; unit 491 passed (the new `vercel-config.test.ts` pins Git off, `fra1`, the Schedule and no Cron Jobs) | Self-reviewed: a config change; the Schedule's path target and `CRON_SECRET` from Vercel's Schedules guide, `git.deploymentEnabled` from Vercel's Git configuration docs | yes, alone, so the head of `main` carried it |
| `hosting-cost-review` | `d71b084a` | `pnpm format:check` exit 0 | Provider facts from three research agents, each quoting official pages; a note records D-082's supersession | yes |
| `staging-test-seed` | the lane's one commit | format, typecheck, lint exit 0; unit 493 passed; integration 438 passed (6 new, the commands themselves among them); pgTAP 74 PASS; the seed and `data:guard` run by hand against the local database, then removed | Independent reviewer agent: no critical or high. Fixed on the lane: the seed's arguments are matched exactly (a typo or a stray `--` fell through to the fixtures' hint); the commands and the guard's failure decision (`guardFailures`) are now tested; an empty host name never excuses the test data; the test places have postal codes 0901–0903 (a shop's code must be its place's); RUNBOOK and STAGING-CONFIG name `--staging-test-on` for staging's check | yes |
| `records-1128` | the lane's one commit | `pnpm format:check` exit 0; `check-tickets.py` passes | Docs only | yes |

## Vercel set-up, Node 26 and CI, 2026-11-29

| Lane | Checks (Claude) | Review | Landed |
|---|---|---|---|
| `node-26` | On Node 26.13.1: `pnpm install --frozen-lockfile` clean; `pnpm check` exit 0 (unit 493); integration 438; pgTAP PASS; e2e in parallel 1704 passed, 1 failed (claims; intermittent on 24 too), 19 not run: the same as on Node 24 | Self-reviewed: version files and docs; every pinned dependency's `engines` read | yes |
| `e2e-timing-races` | The three tests repeated on Node 26 (90 of 90 for the two latter) | Self-reviewed: test-only; each fix pins what the test means (the document, a page without listing links, the marker read) | yes |
| `ci-check-local-site` | Reproduced in a clean export: `pnpm check` exit 1 without the site URL, 0 with it | Self-reviewed: one step's environment | yes |
| `records-1129` | `pnpm format:check` exit 0 | Docs only | yes |
| `history-shas` | `pnpm format:check` exit 0; every changed token is a hash, and every new hash is a commit on `main`; gitleaks on `main` (as CI): 494 commits, no leaks | Self-reviewed: a mechanical mapping through filter-repo's commit-map (a token is replaced only if it is a unique prefix of one old commit); the owner's identity rewrite in STATUS | yes |
| `seaweedfs-storage` | SeaweedFS probed with aws4fetch (auth, conditional put, copy, list pages, delete); `r2-store` and `privacy-export` 13 passed; gitleaks on the lane: no leaks | Self-reviewed: one compose service; the owner chose SeaweedFS | yes |
| `owner-answers-1129` | `pnpm format:check` exit 0 | Docs only: the owner's answers, the domain's spelling (checked in WHOIS and DNS), Resend's records as found | yes |
| `ci-offline-build-db` | `pnpm check` exit 0; the bridge carried a query to the local database over two hops; in a Linux network namespace (Docker, privileged): direct refused, bridged answered, internet `EAI_AGAIN` | Self-reviewed: CI only; the namespace stays, one port is let in | yes |
| `brand-print-shop-map` | `pnpm format:check` exit 0 | Docs only: the owner's brand answer; the Cloudflare names from the domain | yes |
| `mail-vars-1129` | `pnpm format:check` exit 0 | Docs only: the mail variables set in Vercel | yes |
| `cloudflare-prod-1129` | `pnpm format:check` exit 0 | Docs only: the owner's Cloudflare set-up (one production set, EU jurisdiction for the app buckets), CI's first complete run | yes |
| `tiles-workflow` | `pnpm check` exit 0 (unit 493; env-example names the four `TILES_R2_*`); the upload logic probed by hand against R2 first (multipart, sizes) | Self-reviewed: a manual workflow (dispatch only, inputs validated through env, checksum-pinned pmtiles, the tile bucket's own token from repository secrets); owner 2026-11-29: Europe and the Americas, ~$1.20/month, never over the owner's mobile connection | yes |
| `tiles-make-room` | `pnpm format:check` exit 0; the dry run on GitHub (run 46287261805): 85 GB free, Europe and the Americas 44 GB at zoom 14, 90 GB at 15 | Self-reviewed: one workflow step removes unused toolchains before the extract; sizes only in a dry run | yes |
| `production-1129` | `pnpm format:check` exit 0 | Docs only: D-083, STAGING-CONFIG's production note, STATUS (the deployment, the two-minute exposure and its fix, the rotated password) | yes |
| `retention-cold-start` | Test first (`db-pool.test.ts` red, then green); `pnpm check` exit 0 (unit 495) | Self-reviewed: a separate atlas_app pool for scheduled jobs, 10 s to connect, statements still 2 s; visitors' pools unchanged (ADR-0007 §4). Found in production: the retention Schedule's runs at 18:20 and 18:50 timed out connecting to a cold Neon compute | yes |
| `geo-scope-adr` | `pnpm format:check` exit 0; `check-tickets.py` passes (atlas-v1 unchanged) | Drafted by a research agent, reviewed by Claude (structure, cited sources, no instructions in the text); Proposed, for the owner | yes |
| `tiles-live-1129` | `pnpm format:check` exit 0 | Docs only: the tile upload and the retention runs, verified | yes |
| `taxonomy-five-approved` | `pnpm check` exit 0 (unit 495); integration taxonomy-sync, capability-updates, list-pages 33 passed; `content:sync` with DEMO_MODE=false against the local database: exit 0, the five active terms accepted | Owner decision recorded (D-084 §12): five definitions approved, die cutting's exclusion revised (kiss cutting is a depth, both may be held); no alias approved, no production sync | yes |
| `adr-0012-accepted` | `pnpm format:check` on the changed files; `check-tickets.py` passes | The owner's ruling applied by the drafting agent, reviewed by Claude (spec diff read; one reconciliation corrected: synthetic shops never in production, `test` publication only off production) | yes |
| `starter-listings-plan` | Docs only (prettier ignores docs/*.md) | Written by a research agent from primary sources, reviewed by Claude (structure, cited sources, no instructions in the text); owner decisions O-1–O-13 and counsel questions open, no data acquired | yes |
| `validation-designs-globe-explore` | Docs and design prototypes only (no app code); 54 screenshots from live MapLibre 6.15 renders, both capture runs exit 0 | Built by a design agent, reviewed by Claude (screenshots checked for brand, no starfield/glow/flags, synthetic labels, no paid placement); owner's visual approval pending | yes |
| `capabilities-e2e-approved` | e2e capabilities spec passed (with filters, backend-failure, unified-search: 98 passed) | Claude's own regression from `taxonomy-five-approved` (e2e not run there); the robots assertion corrected for the site-wide pre-launch noindex | yes |
| `serves-the-trade-filter` (ticket 62) | `pnpm check` exit 0 (unit 505); pgTAP 81; integration discovery, og, taxonomy-sync, share-images, social, unified-search, list-pages 95; e2e filters, capabilities, backend-failure, unified-search 98 passed | Two-axis review, fixes, re-review, fixes (three rounds); e2e found Explore's metadata losing its title with the database down (live trade check), fixed: a failed check offers no switch. Follow-up ticket 106 (recording a client type) | yes |
| `geo-01-country-rules` (geo ticket 01) | `pnpm check` exit 0 (unit 506); pgTAP 81; integration country-rules, listings, import-preview, gazetteer 52/52 (full run 47/48: claim-documents needs ClamAV); e2e admin, imports, report specs 68 passed; publishing specs passed on rerun | Two-axis review (2 hard: audit writer, untested lock ordering), fixes, re-review, final fixes. Migration 0049 with a dry-run rollback; not applied to Neon main yet | yes |
| `profile-legend-separator-test` | e2e profile.spec at 1440x900: 9 passed | The owner's em-dash PR (#1, 3b9418be) changed the legend separator to a hyphen without its test; the test follows it | yes |
| `geo-02-place-lookup` (geo ticket 02) | `pnpm check` exit 0 (unit 513); pgTAP 91; integration 48/49 files (claim-documents: ClamAV); place-lookup, gazetteer, taxonomy-sync, nominations 83; `pnpm build` + `pnpm budget` exit 0 (/explore 225.5 of 229.8 kB); e2e explore, backend-failure, filters 42 passed at 1440 and 390 | Two-axis review (1 hard: lookup_places definer, ADR-0007 §1), fixes, re-review, final fixes; 250,000-place benchmark in docs/review/evidence/geo-02-place-lookup/; migration 0050 not on Neon main yet | yes |
| `geo-03-same-named-places` (geo ticket 03) | `pnpm check` exit 0 (unit 518); pgTAP 94; integration 49/50 files (claim-documents: ClamAV), same-named-places, place-lookup, gazetteer 71; `pnpm build` + `pnpm budget` exit 0; e2e 10 specs at 1440 and 390: 103 passed (unified-search:103 intermittent, known) | Two-axis review (1 hard: country_at definer with a new ranking_reader read → own NOLOGIN geo_reader, ADR-0007 exception note and security-review addendum), fixes, re-review, final round (postal trigger now fails closed; the searched place's country wins in both orders). 9000AB recorded as a reviewed correction. Migration 0051 not on Neon main yet | yes |
| `geo-04-gazetteer-loader` (geo ticket 04) | `pnpm check` exit 0 (unit 542); pgTAP 118 (gazetteer_loader 24); integration 50/51 files, 538 passed (claim-documents: ClamAV); fixture demo: dry run writes nothing, apply, re-apply unchanged, rollbacks restore | Two-axis review (2 hard: the workflow's credential gate could be bypassed; routine password rotation touched the loader), fixes (border places listed not dropped, explicit use/distinct for existing same-label places, upsert by source_ref, reserved loader mark), re-review, final round (25 km limit needs an acknowledgement; rollback by country; full credit text). Migration 0052 not on Neon main; no production load (owner's approval) | yes |
| `gazetteer-download-diagnostics` | `pnpm format:check` exit 0; GitHub run 46433707392 named the failing source | Self-reviewed: one workflow step names each download and, for a non-ZIP answer, its URL, type and first printable bytes (public content only) | yes |
| `gazetteer-sources-fix` | `pnpm check` exit 0 (unit 542); gazetteer unit 21, integration 29; GitHub run 46435454773: every NL/LU download, ACT checksum match | Implementer's report checked against the diff: CBS filters on `WijkenEnBuurten` (342 rows, ha), ACT columns and m² verified and pinned; Belgium left for the owner (Statbel blocks data-centre clients) | yes |
| `gazetteer-nl-map-unit` | `pnpm check` exit 0 (unit 543); gazetteer unit 22, integration 20; GitHub run 46436379555 listed the candidates | Self-reviewed: the refusal lists candidate Natural Earth features; bounding boxes by a loop | yes |
| `gazetteer-nl-nlx` | `pnpm check` exit 0 (unit 543); gazetteer unit 22, integration 20; GitHub run 46436922999: NL LU dry run succeeds | Self-reviewed: NL map unit `GU_A3 = NLX` from the run's candidate list; fixture re-pinned | yes |
| `gazetteer-naming` | `pnpm check` exit 0 (unit 558); gazetteer unit 37, integration 29; GitHub run 46442404544 succeeds | Two-axis review (Standards: doc drift, `Stadt` over-strip, Unicode gaps; Spec: Greek-script English name, historic aliases lost, broad misleading-alias rule), fixes, re-review (1 blocker: namesake town by historic alternate moved name and point), fixed; the run still shows wrong official names, followed up on `gazetteer-official-names` | yes |
| `gazetteer-official-names` | `pnpm check` exit 0 (unit 565); gazetteer unit 44, integration 21; GitHub run 46448892748 succeeds | Two-axis review (2 blockers: other official languages lost; a permanent slug from an undecided English name), fixes, re-review (no blocker; minors: D-085 wrongly worded as an owner ruling, corrected by Claude, plus docstring and doc fixes) | yes |
| `gazetteer-nl-lu-decisions` | `pnpm check` exit 0 (unit 567); gazetteer unit 46, integration 21; GitHub run 46451028236: NL LU 0 decisions needed, 0 unmatched postal rows, 0 administrative words | Self-reviewed: 16 `nameEn` proposals (Claude's, for the owner's load approval), LU `postal.staleCodes` for the 2018 and 2023 mergers (evidence in lu.md), town alternates stripped when they name the municipality | yes |
| `geo-06-phone-numbers` (geo ticket 06) | `pnpm check` exit 0 (unit 625); pgTAP; integration 546 passed (claim-documents: ClamAV); e2e specs at 1440 and 390: 47 passed (one report-publishing run flaky while the map loaded, passed alone); `pnpm build` + `pnpm budget` exit 0 | Two-axis review (blocker: `min` metadata accepted unallocated numbers), fixes (`max`, erasure short numbers D-086, least privilege, redaction), combined re-review (Sonnet): no blocker; 5 minors open, privacy ones for the owner | yes |
| `geo-08-moderation-by-country` (geo ticket 08) | `pnpm check` exit 0 (unit 648); pgTAP; integration 555 passed (claim-documents: ClamAV); e2e 1440 and 390 and publishing specs passed (2 map-load races, passed alone); build + budget exit 0 | Two-axis review (Sonnet): no blocker; fixes (colour-only selected state, in-country lookup 0056, date at UTC+3, back links, tests); combined re-review: no blocker | yes |
| `geo-12-units-and-addresses` (geo ticket 12) | `pnpm check` exit 0; integration 563 passed (claim-documents: ClamAV); e2e 1440 and 390: 107 passed, publishing serially 22 passed; build + budget exit 0 | One combined review (Sonnet, D-087): no blocker; stale component-states line fixed; open minors in STATUS | yes |
| `social-test-timeout` | social integration 4/4 | Self-reviewed: test-only timeout (3.6–5 s on CI, 5 s default); assertions unchanged | yes |
| `ci-timeout-60` | CI run 46536648601 finished in 38 min within 60 | Self-reviewed: job limit only; run 46505597960 had been cancelled at 45 | yes |
| `ci-publishing-flows` | Verified on CI run 46621394424: the step ran and passed | Self-reviewed: runs the publishing project when a width project fails (it had been skipped, 22 tests) | yes |
| `geo-18-map-every-country` (geo ticket 18) | `pnpm check` exit 0 (unit 671); integration 564 (claim-documents: ClamAV); e2e 1440/390 light+dark 782 passed, other widths, WebKit, Firefox, publishing 22; build + budget exit 0 | Combined review (Sonnet): 1 blocker (a published shop outside the neighbourhood broke the landing framing below 1024 px), fixed with 2 minors; fix checked by Claude | yes |
| `geo-18-world-sheet-50m` | unit 671, typecheck, lint, format; e2e basemap/map/explore at 1440 and 390 (2 unrelated failures passed alone) | Self-reviewed: 1:50m files built by workflow run 46612283432 from pinned inputs; Honolulu test point ~3 km inland | yes |
| `geo-07-european-scripts` (geo ticket 07) | `pnpm check` exit 0; pgTAP; integration 587 passed (claim-documents: ClamAV), later text-search 85; e2e search/profile/OG 1440+390 (a no-JS explore failure passed alone); build + budget exit 0 | Two-axis review (Sonnet): no blocker; ѐ/ѝ slug fix (0058) and accent search tests; typeface proposal held on `geo-07-greek-cyrillic-fallback` (f5673f48, unapplied) | yes |
| `cross-spawn-audit` | `pnpm check` exit 0 (unit 672); build + budget exit 0; `pnpm audit:deps` exit 0 | Self-reviewed: override to cross-spawn 7.1.2 for GHSA-ghv9-86vm-4v8m (published 2026-12-01, failed CI run 46620434035); package diff read (same publisher and dependencies, Windows escaping only) | yes |
| `remove-mockups` (PR #2) | CI run 48517084486 passed (53 min); the branch rebased onto main 7b459664 first | Self-reviewed: deletes `issues.zip` and the two yline mockup PNGs that PR #1 had carried into main; no code | yes (merge d39c97cc, 2026-12-10) |
| `ci-parallel-e2e` (PR #3) | CI run 48527940247: static, six e2e groups and publishing in parallel jobs, 1818 e2e tests as before (per-project counts equal run 48340076004), longest job 10 min against 44 to 53; `checks` is the one result; publishing's `units-publishing.spec.ts` Portland test failed once (two visible copies of the widen link) and passed on a rerun and in 10 repeats (run 48530761697) | Self-reviewed: workflow only, no test or config change; each job has its own disposable database | yes (merge 49d244fa, 2026-12-10) |
