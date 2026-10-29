# Final Consistency Audit — before `/to-tickets`

**Date:** 2026-10-29 · **Trigger:** owner approved DP-AM and asked for one final cross-document consistency pass before ticket generation, with seven focus areas.
**Scope:** `docs/01`–`06`, `GLOSSARY.md`, ADR-0001–0003, `docs/review/*`, `docs/brand/DESIGN-TOKENS.md`, `COPY.md`.
**Rule used:** contradictions that change **behaviour** are flagged for the owner. Terminology/doc-sync fixes that don't change behaviour are applied and recorded (`docs/DECISIONS.md`).

## 1. Outcome

| Result | Count |
|---|---|
| Behaviour-changing contradictions needing an owner decision | **0** |
| Tensions resolved by documented interpretation (owner may veto) | 4 (K-01, K-02, K-03, K-04) |
| Terminology/doc-sync fixes applied | 10 (K-05 … K-14) |
| New FRs with independently testable acceptance criteria | FR-051, FR-052, FR-053, FR-054 (§3) |

Tickets can be generated once the validation designs are approved (ADR-0003 §6).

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
- **K-02 (interpretation).** Scenario 1 says "selects `offset`", but the taxonomy has `offset_sheetfed` and `offset_web`. The search alias **"offset" expands to both** (OR within the facet, per A-01). The filter UI lists both under an "Offset" group header.
- Public labels: AM-07 / COPY §6 ("Editor checked · date", "Owner reported · date", "Imported from source · date", In-house / Outsourced / Not confirmed). The validation designs use exactly these.

### 2.3 GDPR-conscious retention, correction, removal
- FR-021 (corrections), FR-028 (owner unclaim/delete) and the new FR-051 (retention) and FR-052 (removal/privacy/access requests) now cover 05 §Data subject rights end to end. Audit records survive erasure as pseudonymous rows (FR-028 + FR-051).
- **Backups:** purged data persists in backups until rotation. The retention doc must state the backup window (Gate C, counsel).

### 2.4 Secure administrator authentication
- FR-024 (magic link) and the new FR-053 (MFA) are consistent: magic link first factor, TOTP second factor, required server-side for editor/admin capabilities. Role grants have no UI or API path.

### 2.5 Geographic data quality and authoritative taxonomy
- The new FR-054 (gazetteer) backs FR-006/007/039 and import validation.
- AM-10 makes `content/taxonomy/*.yaml` authoritative and synced to the DB. Activation needs an approved definition (spec §3 "activates only those represented and correctly understood").
- **K-10 (applied).** Sync fails if a taxonomy alias collides with a place alias (e.g. a token that is both a process and a town), so the parser stays unambiguous.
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
- **K-04 (interpretation).** "The interactive map is the hero" (ADR-0003) meets FR-045 (useful HTML without JS), FR-010 (list without tiles) and the LCP ≤ 2.5s budget (03). Resolution:
  - The landing renders a server-side **static atlas plate** (SVG) as the LCP element.
  - The live MapLibre map hydrates on idle or interaction.
  - Tiles-down and no-JS keep the static plate plus the search form and city links.
  - Mobile `/explore` opens **map-first with a results sheet at half height**. The list is one swipe or tap away and comes first in focus order, so the map stays the hero and 05's "list is an equivalent path" still holds.
- **K-14 (applied, doc sync).** SPEC-AUDIT gap items whose behaviour another canonical doc already required are folded into the FR text:
  - G-07 location precision → FR-014 (05 §Data subject rights; 03 "geography visibility");
  - G-09 `/contact` → FR-002 (footer "contact");
  - G-10 media `allowed_uses` → FR-016 (02 §Visual assets rights; FR-018 "licensed shop logos only");
  - G-16 demo guard → FR-050 (03 §Config "DEMO_MODE … must fail production build");
  - G-06 slug history → FR-019 via AM-04;
  - G-15 NL/FR aliases → AM-10 + FR-054.
  G-12 rate-limit numbers stay implementation defaults in TEST-SEAMS. G-11 (Art. 14 notice) stays with counsel.
- The spec §7 "example hero" ("Great print starts with the right people.") is an example, not binding. For the 3-second test, COPY uses the spec's primary promise as H1 and keeps the editorial line as secondary.

## 3. New requirements: independently testable acceptance criteria

**FR-051 MUST — Data retention and purge**
1. `docs/operations/RETENTION.md` lists every personal-data class with a period. Defaults:
   - pending claim evidence: 90 days after decision;
   - rejected submissions: 180 days;
   - abuse fingerprints (salted HMAC): 24 hours;
   - notify-emails: 30 days after the last notice;
   - media drafts not approved: 30 days;
   - inactive owner accounts: 24 months after notice;
   - audit events: kept, pseudonymised.
2. `purge(now)` removes or pseudonymises **exactly** the expired items, DB rows **and** storage objects. Test with an injected clock: items at `period − 1s` survive and items at `period + 1s` are gone.
3. `purge` is idempotent: a second run changes nothing.
4. Audit events remain with the actor replaced by a stable pseudonym. A test shows no email or IP remains in purged rows.
5. Each run writes a count-only log (no PII). The scheduled job definition is in the repo.

**FR-052 MUST — Public correction, removal and privacy requests**
1. From every published profile, "Report a problem or request removal" is ≤ 2 interactions away. It is also linked from footer/contact. No account is needed.
2. Request types are `correction`, `report_problem` and `removal_privacy`. `removal_privacy` enters a **priority queue** with a visible due date (default: one month from receipt, the GDPR Art. 12(3) baseline; internal target 7 days).
3. An editor can apply **temporary suppression** in one action. The listing then behaves as suppressed (404, gone from search/sitemap/OG) until a decision (FR-019/049).
4. The requester (if they gave an email) gets an acknowledgement and a decision notice that never contains internal notes.
5. Every decision records the reason and an audit event.
6. **Access requests:** an admin action produces a JSON export of all personal data linked to an email (account, claims, submissions, consents). The test asserts it includes that person's rows and nothing about others.

**FR-053 MUST — Administrator and editor account security**
1. `editor`/`admin` roles can be granted or revoked **only** by a documented CLI/SQL procedure. A test proves no API route or server action can change roles, including via user metadata.
2. Every editor/admin page, server action and RLS-protected admin RPC requires an MFA-verified session (TOTP; assurance level checked server-side). Test: editor without a second factor gets 403 on moderation; with it, the action is allowed.
3. A TOTP enrolment and challenge flow exists. Lost-factor recovery is a documented admin procedure, never an email-only reset.
4. Admin sessions expire after ≤ 12 hours.
5. Sign-ins, factor changes and role changes create audit events.
6. Local and CI tests use a fixture TOTP secret (no external service).

**FR-054 MUST — Authoritative place gazetteer**
1. A `places` table carries: country, region, province, municipality, official names (nl/fr/de as applicable), English exonym, aliases, postal codes, centroid (`geography(Point,4326)`) and canonical slug. It is seeded from a source whose licence, version and attribution are stored in `sources`.
2. **Slug rule:** English exonym where established, otherwise the official name. Aliases 308 to the canonical place URL (FR-039).
3. The parser resolves names, aliases and postal codes. Table test: `Gent`/`Gand`/`Ghent`/`9000` → `ghent`; `Bruxelles`/`Brussel`/`Brussels`/`1000` → `brussels`; ambiguous input → no auto-match, suggestions shown.
4. Shop writes and imports must reference a gazetteer place. Validation rejects:
   - a postal code that doesn't match the place;
   - coordinates outside Belgium's bounding box;
   - swapped lat/lng (with a clear message).
5. A taxonomy/place alias collision fails `content:sync` (K-10).
6. A documented, versioned update procedure exists. Fixtures use a small public-domain city set (Natural Earth) labelled as fixtures.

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
