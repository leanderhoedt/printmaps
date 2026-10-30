# ADR 0003 — Brand direction: Printed Atlas (Concept A) + Mark 1 "Sheet Point"

**Status:** Accepted with conditions. Project owner, 2026-10-29, in response to the Gate A approval question. The mark was approved "subject to final visual validation". **The validation set was approved on 2026-10-30 (D-025, see the last section), so the conditions are met.**
**Date:** 2026-10-29
**Supersedes:** none. Records D-002 and D-015.

## Context
Gate A required two differentiated directions with real compositions (spec §10, `docs/02` §Two visual territories). Both were rendered, screenshot-verified and axe-checked (`docs/brand/BRAND-DECISION.md`, `docs/brand/SCREEN-REVIEW.md`). The recommendation was A + Mark 1 (weighted 106/115 vs 82/115). B's main risk was its Yellow Pages / paid-directory association.

## Decision (owner's words, condensed; phrases in quotes are verbatim)
1. **Direction A, "Printed Atlas"**: ivory / ink / vermilion, including the `#C2381F` accent.
   - It must feel premium, distinctive, contemporary and credible: not a vintage newspaper, traditional print catalogue or generic SaaS dashboard.
   - "Printed Atlas" names the visual direction only. The working product name stays **Print Shop Atlas**.
2. **Visual impact:** keep B's social ambition inside A's language.
   - Striking, high-contrast assets for Instagram, Reddit previews and Open Graph.
   - Recognisable without the logo.
   - A distinctive cartographic language: markers, geographic patterns, typography, iconography, print-inspired details.
3. **Product experience:**
   - The interactive map is the hero.
   - The landing page communicates what visitors can do within three seconds.
   - Exceptional desktop and mobile usability.
   - Shop profiles good enough that owners want to share them.
   - Map controls, search, filters, loading states and navigation consistent with the brand system.
4. **PREPTA:**
   - Print Shop Atlas must feel like an independent, trustworthy industry resource.
   - Tasteful, transparent **"A project by PREPTA"** attribution.
   - No aggressive advertising or PREPTA visual takeover.
   - "Design opportunities for contextual PREPTA discovery without sacrificing the atlas's credibility." The proposed surfaces are listed in `COPY.md` §9.
5. **Mark 1 "Sheet Point"**, preferred, subject to final visual validation:
   - contemporary, premium and distinctive;
   - crop marks and point recognisable at 16/32/64px;
   - works without the wordmark (favicon, avatar, map branding);
   - full-colour, mono, reversed and transparent variants;
   - optically balanced, and not mistaken for a PDF crop tool or document editor;
   - accent `#C2381F`;
   - wordmark + symbol tested in desktop nav, mobile nav and social assets;
   - browser-rendered light and dark previews;
   - custom, not Lucide or stock, not over-complicated.
6. **Validation before implementation.** Representative designs for:
   - desktop landing with interactive map, and mobile landing;
   - shop detail page;
   - Instagram 4:5 feature and Instagram 9:16 story/Reel cover;
   - Open Graph card;
   - claim-your-shop interface.
   Each is evaluated for originality, consistency, readability, accessibility, memorability and print-industry relevance.
7. **Documentation:** this ADR plus final `DESIGN-TOKENS.md`, `COMPONENT-STATES.md` and `COPY.md`. Brand approval is **not** permission to rush implementation.

## Interpretation notes (flagged, not silently resolved)
- **"Feel independent" vs. transparency.** The spec forbids claiming independent *ownership* (FR-043; §0.2 "not described as independent of PREPTA in corporate ownership"). Resolution: independence is expressed through **editorial neutrality and restraint** (no PREPTA in search, map, ranking or profiles; neutral methodology). Copy never says "independent". The wording rule is in `COPY.md` §9.
- **Attribution wording.** "A project by PREPTA" (owner-approved) replaces "built by PREPTA" as the canonical short form. It is an "approved equivalent" under FR-030. The long footer/About sentence in `COPY.md` §2 was **approved on 2026-10-30 (D-027)**.
- **Landing H1.** The owner required a 3-second comprehension test but did not approve specific wording. The H1 in `COPY.md` §3 was **approved on 2026-10-30 (D-027)**.
- **Order.** Owner, 2026-10-29: "Once the specifications are consistent and the remaining brand/landing approvals are completed, use the Matt Pocock skills workflow to generate dependency-ordered implementation tickets." So validation-design approval comes before `/to-tickets`.
- **Accent.** `#C2381F` (`--vermillion-ink`) is the brand accent for everything text-sized and for the logo point. `#EC5037` remains for graphics and display text ≥ 24px only (contrast evidence: `docs/brand/tools/contrast.mjs`).

## Alternatives considered
- Concept B (Workshop Index): rejected for now on trust and neutrality grounds (Yellow Pages association), audience fit and long-form readability. Its strengths (social impact, scannability) are carried as requirements into A, not as visual borrowings.
- Hybrid A+B: rejected. The spec says implement one concept consistently.

## Consequences
- Tokens: `docs/brand/DESIGN-TOKENS.md`. Shared implementation `docs/brand/system/atlas.css` and logo `docs/brand/logo/` arrive in the `brand-system-validation` lane.
- Validation designs live in `docs/brand/validation/`. The owner approves them before `/to-tickets`.
- The OG/social renderer embeds static TTF instances of Space Grotesk and IBM Plex. The production map style is built from the map tokens.

## Requirements affected
FR-001–004 (landing, nav, honest counts, accessibility), FR-005/009 (map), FR-014–018 (profile, share), FR-024–029 (claim flow), FR-030–031 (PREPTA attribution and panel), FR-040–041 (social/OG), FR-043–044.

## Approval and revisit
Approved 2026-10-29 by the project owner (conditions above). Revisit if validation designs fail the evaluation criteria, or if trademark clearance (Gate C) rejects the name or mark.

## Validation set approved (D-025, 2026-10-30)
> Owner (excerpt, verbatim): "I approve **D-025 — revised Direction A validation set**, based on the documented P1 improvements. The Printed Atlas identity, portrait map-first interaction, responsive logo variants and Ghent basemap prototype are approved as implementation baselines. … Treat the brand as approved. Do not reopen creative exploration without a demonstrable problem."

- The approved baselines are recorded in `docs/brand/BRAND-VALIDATION.md` §9. That section also says which prototype interactions were validated as working and which are prototype-only.
- The condition "subject to final visual validation" for Mark 1 is met. The small-size rule is D-029.
- The prototypes are standalone HTML validation designs, not production code. The production application is built in the approved stack.
