# Brand Decision — Gate A

**Status: APPROVED 2026-10-29: Direction A (Printed Atlas) + Mark 1 (Sheet Point), with conditions (ADR-0003).** The mark is subject to final visual validation. The validation designs need owner approval before `/to-tickets`. This is not a public launch approval (Gate C).
**Date prepared:** 2026-10-29 · **Prepared by:** Claude (brand/engineering lead role). This is a recommendation, not a decision.

## 1. How to review

| What | Concept A — Printed Atlas | Concept B — Workshop Index |
|---|---|---|
| Spec (tokens, type, motifs, states, mobile, rights) | `CONCEPT-A-PRINTED-ATLAS.md` | `CONCEPT-B-WORKSHOP-INDEX.md` |
| Live prototype (open in a browser; fonts need network) | `prototypes/concept-a-printed-atlas.html` | `prototypes/concept-b-workshop-index.html` |
| Screenshots (15 each, dimensions verified) | `screenshots/concept-a/` | `screenshots/concept-b/` |
| Render log, reproduction commands, a11y notes | `screenshots/concept-a/REVIEW.md` | `screenshots/concept-b/REVIEW.md` |

Prototype views: append `?comp=home|explore|profile|states|ig`, `&state=map` (phone map state) or `&theme=dark`. With no parameter you get the full stacked board.
Mark explorations: `marks/index.html` → `screenshots/marks-board-1440.png`.

Everything shown is **ILLUSTRATIVE CONCEPT · DEMO DATA**. All 10 shops are fictional `Demo …` fixtures with `.example` websites and city-level locations. Both concepts use the same data, so the comparison is fair.

## 2. Side by side

| | Concept A — Printed Atlas | Concept B — Workshop Index |
|---|---|---|
| Home | ![A home](screenshots/concept-a/home-1440.png) | ![B home](screenshots/concept-b/home-1440.png) |
| Explore | ![A explore](screenshots/concept-a/explore-1440.png) | ![B explore](screenshots/concept-b/explore-1440.png) |
| Phone map | ![A phone map](screenshots/concept-a/explore-map-390.png) | ![B phone map](screenshots/concept-b/explore-map-390.png) |
| Profile | ![A profile](screenshots/concept-a/profile-1440.png) | ![B profile](screenshots/concept-b/profile-1440.png) |
| Instagram 4:5 | ![A IG](screenshots/concept-a/ig-cover-1080x1350.png) | ![B IG](screenshots/concept-b/ig-cover-1080x1350.png) |

**In one line each:**
- **A** is a calm, editorial field guide. The shop and its evidence are the hero; typography, plates and catalogue numbers do the branding.
- **B** is a loud, systematic production index. Codes, a carbon rail and one signal yellow make it unmistakable, and its Instagram cover is the most scroll-stopping piece in the set.

## 3. Evaluation

These scores are judgment (1–5), weighted by the spec's priorities. Measured evidence is cited where it exists.

| Criterion (weight) | A | B | Evidence / reasoning |
|---|---|---|---|
| Fit to the brand contract: "printed field guide crossed with an atlas" (spec §7, 02) **×3** | 5 | 3 | A implements the contract almost literally. B is the secondary territory 02 asked to explore. |
| Trust and neutrality: must not read as an ad directory (spec §1, 05) **×3** | 5 | 2 | Yellow + black + "directory" evokes **Yellow Pages / Gouden Gids**, a paid-listings category. B's own render review reached the same finding independently. |
| Distinctiveness vs generic map directories (CLAUDE.md UI rules) **×3** | 4 | 5 | B is unmistakable. A is distinct through plates, grid refs and numbered labels, but warm ivory + grotesk is a fashionable look. |
| Audience fit: buyers and designers first, owners and production second (02 strategy) **×3** | 5 | 3 | B's codes, uppercase and density favour production managers. A reads naturally to everyone. |
| Provenance and capability legibility (FR-014/015/029) **×2** | 5 | 4 | Both always pair a glyph/box with words. A's mixed-case evidence lines ("Owner reported · 12 Oct 2026") read faster for non-specialists. |
| Social shareability (04 Instagram) **×2** | 3 | 5 | B's yellow cover wins in a feed. A's cover is elegant but quieter. |
| Accessibility evidence (FR-004) **×2** | 5 | 4 | Both pass `contrast.mjs` and have no overflow at 360–1440. axe-core 4.10.2, same harness, 13 views each: **both 0 violations** at the parity check (A's builder had already fixed 5 axe findings during its own iterations; B needed a markup-only fix after the first parity run). Reproduce with `docs/brand/tools/axe-check.mjs`. B scores lower for the readability cost of dense condensed uppercase, which automated checks don't measure. |
| Scales to owner/admin and long-form pages (02 pages 5–6) **×2** | 5 | 3 | Condensed uppercase gets tiring in forms, dashboards and the methodology page. |
| Localisation: long NL/FR words **×1** | 5 | 3 | B needed hyphenation for ZEEFDRUKKERIJ / GROOTFORMAATDRUK. |
| Implementation risk **×1** | 4 | 4 | A: three static OFL families, but the warm palette needs a custom tile style. B: variable-font static instances for the OG renderer; square geometry is easy. |
| Dark mode **×1** | 4 | 4 | Both implemented (`explore-1440-dark.png`). |
| **Weighted total (max 115)** | **106** | **82** | |

## 4. Recommendation

**Choose Concept A — The Printed Atlas, with Mark 1 (Sheet Point).**

Why:
1. It is the direction the product's promise needs. "Find the right print shop" is a trust and evidence problem, and A makes evidence (provision, source, date, claimed vs reviewed) the visual hero.
2. B's most memorable trait, the yellow-and-black directory look, is also its biggest liability. It invites the "paid listings" reading that PSA's neutrality policy exists to avoid.
3. A carries over to owner, admin and methodology screens without fighting itself.

What you give up: B's louder social artwork and its strong production-floor voice. If A is approved, the remedies stay **inside** A (the spec forbids mixing directions):
- **Social:** design an "ink" cover variant (dark ground, paper type, vermilion accent) for more feed contrast. Validate with real data later.
- **Map:** build the production MapLibre style in A's map tokens, and confirm the tile provider allows style customisation with attribution kept (Gate C).
- **Tokens:** adopt `--vermillion-ink #C2381F` and the map tokens (SPEC-AUDIT AM-14). axe flagged the original "ink on `#EC5037`" marker, and the concept doc is corrected.
- **Marker numbering:** keep **list position** on markers and cards (the spec motif; the fastest map↔list lookup). Use a stable **catalogue number** (`No. 001`) only on profiles and social. B's prototype showed the stable-number alternative; it's a small, reversible implementation detail.

If you prefer B, it is production-viable. The table in DECISION-PACK §D lists what changes, and the Yellow Pages risk should be tested with 5 to 10 real print buyers before launch.

## 5. Wordmark and mark options

Board: `marks/index.html`, rendered at `screenshots/marks-board-1440.png`. All three are original SVG in `marks/`, work in one colour and inverted, and were rasterised at 16 and 32px.

| Option | Idea | Small sizes | Risk | Fits |
|---|---|---|---|---|
| **Mark 1 — Sheet Point** *(recommended)* | Press sheet (also a map tile) inside crop marks, with one located shop | Crop marks drop below 24px. The favicon variant (ink square + vermilion point) is crisp at 16px. | A square-with-dot is simple, so trademark clearance must confirm it's distinct | A (B with a yellow point) |
| Mark 2 — Quadrant Register | Registration target; the filled quadrant reads as a grid reference | Crosshair muddies at 16px | **Reads as a gun-sight / targeting reticle**, an unwanted connotation | A or B |
| Mark 3 — Ruled Index | Index rail, ruler ticks, boxed shop square (B's selected marker) | Ticks blur at 16px; reads as bar + square | Can read as a text-alignment/list UI icon | B |
| Text-only wordmark | "Print Shop Atlas" set in the concept display face | — | Weakest favicon and social avatar | Either |

Wordmark: "Print Shop Atlas" in Space Grotesk 700, tracking −0.02em, mixed case (A). Or "PRINT SHOP ATLAS" in Archivo 68% width, weight 850, word-spacing 0.16em (B). Both are working names; trademark and domain clearance happen at Gate C (D-001).

## 6. PREPTA maker credit: how it appears

Implemented identically in both prototypes. No PREPTA logo exists in this repo and none was invented.

| Rule | Spec |
|---|---|
| Long form | Proposed in `COPY.md` §2 (D-027): "Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation." |
| Short lockup | **"A project by PREPTA"** (owner-approved 2026-10-29, ADR-0003). Plex Sans 13–14px, muted. *(The Gate A prototypes predate this and say "built by PREPTA".)* |
| Placements | Footer (long form). Home hero, under the search (one line). About, methodology and **privacy policy** (paragraph; spec §0.2). Press page. Owner area "Provided by PREPTA" label on the optional panel. Social lockup "Print Shop Atlas · A project by PREPTA". |
| Hierarchy | Always subordinate. Credit cap height ≤ 40% of the wordmark's. Never above or before the product name. |
| Never | On map markers, in search results, inside ranking, as a sponsor badge, as a persistent trial CTA, or as a hidden UTM capture |
| Link | Only when `NEXT_PUBLIC_PREPTA_URL` is configured (unset in both prototypes, with a visible note). Plain labelled outbound link. |
| Logo | Text only until PREPTA supplies official assets with permission (D-008). Never recreate PREPTA's identity. |

## 7. What approval unlocks

On approval, Claude will:
1. Write **ADR-0003** (brand direction + mark).
2. Create `DESIGN-TOKENS.md`, `COMPONENT-STATES.md` and `COPY.md` for the chosen concept (02 deliverables).
3. Start the SL3 brand-foundation slice after `/to-tickets` (`docs/review/IMPLEMENTATION-PATH.md`).

The 02 deliverables (DESIGN-TOKENS, COMPONENT-STATES, COPY) are direction-specific. They are written for the chosen concept right after approval, not for both concepts, which would be speculative work. Modal, pagination and file-upload states are specified there.

Rejected-concept files stay in the repo as a record.

## 8. Approval record (filled in by a human)

- Direction: ☑ A — Printed Atlas  ☐ B — Workshop Index  ☐ Revise
- Mark: ☑ 1 Sheet Point (subject to final visual validation)  ☐ 2  ☐ 3  ☐ Text-only
- Approved by: project owner (in-session answer) · Date: 2026-10-29
- Notes:
  - accent `#C2381F`;
  - premium, distinctive, contemporary, credible (not vintage, catalogue or SaaS);
  - keep B's social ambition inside A;
  - the interactive map is the hero, and the landing must pass a 3-second test;
  - attribution "A project by PREPTA";
  - validation designs required before implementation.
  Full text: ADR-0003.

**Current status: APPROVED WITH CONDITIONS. Validation designs pending.**
