# Final Consistency Audit — before `/to-tickets`

**Date:** 2026-10-29 · **Trigger:** owner approved DP-AM and asked for one final cross-document consistency pass before ticket generation, with seven focus areas.
**Scope:** `docs/01`–`06`, `GLOSSARY.md`, ADR-0001–0003, `docs/review/*`, `docs/brand/DESIGN-TOKENS.md`, `COPY.md`.
**Rule used:** contradictions that change **behaviour** are flagged for the owner. Terminology/doc-sync fixes that don't change behaviour are applied and recorded (`docs/DECISIONS.md`).

## 1. Outcome

| Result | Count |
|---|---|
| Behaviour-affecting items that **need an owner decision** | **3**, presented with the validation designs: K-04 mobile default (map-first vs list-first), AM-16 search parser, AM-17 nomination URL |
| Tensions resolved by documented interpretation (owner may veto) | 4 (K-01, K-02, K-03, K-15) |
| Terminology/doc-sync fixes applied | 10 (K-05 … K-14) |
| New FRs with independently testable acceptance criteria | FR-051, FR-052, FR-053, FR-054 (§3) |

Tickets can be generated once the validation designs are approved. The owner set this order on 2026-10-29: "Once the specifications are consistent and the remaining brand/landing approvals are completed, use the Matt Pocock skills workflow to generate dependency-ordered implementation tickets."

## 2. Findings by focus area

### 2.1 Neutral, reproducible organic ranking
- **Consistent:**
  - FR-011 + AM-02 formula.
  - 05 neutrality rules.
  - 03 cursor keys.
  - COPY sort note.
  - TEST-SEAMS S1 invariance tests.
- **Reproducible:** the order depends only on URL state (query, facets, anchor/bbox rounded per A-04) and DB content. Ties end in `id`.
- **K-01 (interpretation).** Distance-to-anchor ordering favours shops near a city centre. This is neutral, geography-based and disclosed, so it is acceptable under FR-011. The `Name A–Z` sort stays available.
- **K-06 (applied).** Code-level guard: the ranking SQL function reads only a projection view without claim, media, completeness or commercial columns. TEST-SEAMS S1 asserts the view's column list, so it is enforced by structure, not by convention.
- **K-07 (applied).** 05 also forbids PREPTA preference in "editorial spotlight selection". FR-043 now requires the methodology page to state the spotlight rules: editor choice, shop opt-in, commercial relationship never considered.

### 2.2 Verified, self-reported, outsourced and unknown capabilities
- **K-05 (applied, terminology).** The capability field `claim_source` collides with the domain term **Claim** (ownership request, GLOSSARY). It is renamed **`evidence_level`** ∈ `imported | owner_declared | editor_verified` in spec §3/§6, AM-07 and 03. Behaviour is unchanged.
- **K-08 (applied).** Spec §3's "data quality hierarchy" used non-canonical names (`editor_verified_with_evidence`, `source_reported`, `unknown`). It is aligned to `editor_verified > owner_declared > imported`. "Unknown" belongs to **provision**, not evidence.
- **K-09 (applied).** Approved owner edits to a capability set `evidence_level=owner_declared`. Only an editor evidence check sets `editor_verified` (added to FR-026, matching R-08 and TEST-SEAMS S3).
- **K-02 (interpretation).** Scenario 1 says "selects `offset`", but the taxonomy has `offset_sheetfed` and `offset_web`. The filter UI groups both under **"Offset"**; selecting the group selects both (OR within the facet, per A-01). This needs no search parser, so it is independent of AM-16.
- Public labels: AM-07 / COPY §6 ("Editor checked · date", "Owner reported · date", "Imported from source · date", In-house / Outsourced / Not confirmed). The validation designs use exactly these.

### 2.3 GDPR-conscious retention, correction, removal
- FR-021 (corrections), FR-028 (owner unclaim/delete) and the new FR-051 (retention) and FR-052 (removal/privacy/access requests) now cover 05 §Data subject rights end to end. Audit records survive erasure as pseudonymous rows (FR-028 + FR-051).
- **Backups:** purged data persists in backups until rotation. The retention doc must state the backup window (Gate C, counsel).

### 2.4 Secure administrator authentication
- FR-024 (magic link) and the new FR-053 (MFA) are consistent: magic link first factor, TOTP second factor, required server-side for editor/admin capabilities. Role grants have no UI or API path.

### 2.5 Geographic data quality and authoritative taxonomy
- The new FR-054 (gazetteer) backs FR-006/007/039 and import validation.
- AM-10 makes `content/taxonomy/*.yaml` authoritative and synced to the DB. Activation needs an approved definition (spec §3 "activates only those represented and correctly understood").
- **K-10 (applied, conditional).** **If AM-16 is approved** (taxonomy aliases used in search parsing), sync fails when a taxonomy alias collides with a place alias, so the parser stays unambiguous. Without AM-16 the check isn't needed.
- Local fixtures use Natural Earth populated places (public domain) for city centroids. The production gazetteer source licence is still to be verified (D-009/DP-15).

### 2.6 Redirect, 404 and 410
- AM-04 is consistent with FR-019/048/049, 03 §Search semantics ("permanent redirects after merge") and 04 §SEO ("suppression invalidates").
- **K-11 (applied).** Suppressed and never-existing slugs, IDs and `sel=` parameters return **identical** responses (status, body template, headers), so nothing leaks via enumeration. Privacy-driven erasure returns 404, never 410.

### 2.7 Separation of Print Shop Atlas and PREPTA's commercial interests
- FR-030–033 + AM-08/09 + ADR-0003 + COPY §9 are consistent. "A project by PREPTA" is the canonical attribution (FR-030 "approved equivalent").
- **K-03 (interpretation).** The owner wants PSA to *feel* independent, while the spec forbids claiming independent ownership. Independence is expressed through behaviour (neutral ranking, no PREPTA in search, map or profiles), and copy never says "independent" (COPY §12).
- **K-12 (applied).** FR-033: outbound PREPTA links may carry only static, documented UTM parameters, with no user or shop identifiers. S9 asserts the `href`.
- **K-13 (applied, doc sync).** Attribution strings in 02 (brand architecture, footer example) and 04 (disclosure line, Instagram caption) are updated to "A project by PREPTA". The Reddit post's first-person disclosure is unchanged.

### 2.8 Brand ↔ spec tensions
- **K-04 (needs owner decision, behaviour-affecting).** "The interactive map is the hero" (ADR-0003) meets FR-045 (useful HTML without JS), FR-010 (list without tiles) and the LCP ≤ 2.5s budget (03). The proposal below changes the phone default on `/explore` from **list-first** (CONCEPT-A §10; SPEC-AUDIT FR-005 row) to **map-first with a results sheet**. That is a behaviour change, so it is shown in the validation designs for an explicit decision. List-first stays in force until then. Proposal:
  - The landing renders a server-side **static atlas plate** (SVG) as the LCP element.
  - The live MapLibre map hydrates on idle or interaction.
  - Tiles-down and no-JS keep the static plate plus the search form and city links.
  - *(proposed)* Mobile `/explore` opens **map-first with a results sheet at half height**. The list is one swipe or tap away and comes first in focus order, so the map stays the hero and 05's "list is an equivalent path" still holds.
- **K-14 (applied, doc sync).** SPEC-AUDIT gap items whose behaviour another canonical doc already required are folded into the FR text:
  - G-07 location precision → FR-014 (05 §Data subject rights; 03 "geography visibility");
  - G-09 `/contact` → FR-002 (footer "contact");
  - G-10 media `allowed_uses` → FR-016 (02 §Visual assets rights; FR-018 "licensed shop logos only");
  - G-16 demo guard → FR-050 (03 §Config "DEMO_MODE … must fail production build");
  - G-06 slug history → FR-019 via AM-04;
  - G-15 NL/FR aliases → AM-10 + FR-054.
  - `coordinates_source` → spec §3 (03 §Compliance "maintain license provenance" applied to coordinates);
  - media alt text required → FR-016 (02 §Visual assets "only display media with rights recorded and alt text").
  G-12 rate-limit numbers stay implementation defaults in TEST-SEAMS. G-11 (Art. 14 notice) stays with counsel.
- **K-15 (interpretation).** FR-039 slug rule: canonical slugs use the English exonym where established, and NL/FR aliases 308 to it. This is consistent with English-first UI (§0.4) and FR-054. The owner may veto.
- The spec §7 "example hero" ("Great print starts with the right people.") is an example, not binding. For the 3-second test, COPY uses the spec's primary promise as H1 and keeps the editorial line as secondary.

## 3. New requirements: acceptance criteria

**Canonical location:** `docs/01-PRODUCT-SPEC.md` §4.10. They moved there after review so the binding criteria live in the canonical spec, not in this audit.
Review fixes made at the same time:
- FR-051 defines the inactivity-notice trigger.
- FR-053 uses a DB-privilege test instead of an unprovable "no API path" claim.
- FR-054 uses a coverage-country polygon check instead of a Belgium bounding box, which wrongly included Lille, Maastricht, Aachen and Luxembourg and would block NL/LU expansion.

## 4. Traceability: FR → slice → seam → scenario

Slices (SL0–SL14) are from `IMPLEMENTATION-PATH.md`, seams (S1–S11) from `TEST-SEAMS.md`, scenarios from spec §8.

| FR | Slice | Seam | Scenario |
|---|---|---|---|
| 001 | SL3 | S6, S7 | — |
| 002 | SL3 | S7 | — |
| 003 | SL3 | S6, S8 | — |
| 004 | SL3, SL14 | S7 | 10 |
| 005 | SL2 | S7 | 2 |
| 006 | SL1 | S1, S7 | 1 |
| 007 | SL1 | S1 | 1, 2 |
| 008 | SL1 | S1, S7 | 2 |
| 009 | SL2 | S1, S7 | — |
| 010 | SL1 | S7 | 9 |
| 011 | SL1 | S1 | 1 |
| 012 | SL2 | S7, S9 | — |
| 013 | SL0, SL1, SL5 | S2, S7 | 1 |
| 014 | SL0, SL2, SL6, SL9 | S6, S7 | 1 |
| 015 | SL0 | S6 | — |
| 016 | SL8 | S5 | 11 |
| 017 | SL9 | S5, S6 | 8 |
| 018 | SL9 | S5 | 8 |
| 019 | SL7 | S6 | 7 |
| 020 | SL5 | S2 | 3 |
| 021 | SL5 | S2 | 4 |
| 022 | SL5 | S2 | 3 |
| 023 | SL5 | S2, S9 | — |
| 024 | SL4 | S3, S4, S11 | 5, 6 |
| 025 | SL6 | S3 | 6 |
| 026 | SL6 | S3, S4 | 5, 6 |
| 027 | SL6, SL9 | S5 | — |
| 028 | SL6 | S3, S9 | — |
| 029 | SL6 | S6 | 6 |
| 030 | SL3, SL11 | S8 | — |
| 031 | SL11 | S3, S8 | 12 |
| 032 | SL1, SL11 | S1, S9 | — |
| 033 | SL11 | S9 | 12 |
| 034 | SL5, SL8, SL13 | S2 | 11 |
| 035 | SL5, SL7 | S2 | 4 |
| 036 | SL12 | S10 | — |
| 037 | SL0 | S8 | — |
| 038 | SL13 | S2 | — |
| 039 | SL10 | S6 | — |
| 040 | SL9 | S5 | 8 |
| 041 | SL9 | S5 | 8 |
| 042 | SL7, SL10 | S6 | — |
| 043 | SL11 | S8 | — |
| 044 | SL11 | S8 | — |
| 045 | SL1, SL14 | S7 | 9 |
| 046 | SL1 | S1 | — |
| 047 | SL2 | S7 | 9 |
| 048 | SL7 | S6 | 7 |
| 049 | SL0, SL4, SL7 | S4, S6 | 4, 5, 7 |
| 050 | SL0, SL14 | S8 | 13 |
| 051 | SL13 | S9 | 14 |
| 052 | SL5, SL13 | S2, S6 | 15 |
| 053 | SL4 | S4, S8 | 5, 16 |
| 054 | SL0 | S1, S8, S10 | 1, 17 |

Every FR-001–054 maps to at least one slice and one seam.

## 5. Not changed

Stack, MUST scope, non-goals, Belgium pilot and English-first UI. The owner has not reopened any of them. The defaults in DECISION-PACK §C stay in effect as **defaults, not approvals**. Each can be reopened by ADR.
