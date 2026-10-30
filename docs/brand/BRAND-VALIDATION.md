# Brand Validation — Direction A "Printed Atlas"

**Status: AWAITING OWNER APPROVAL (D-025).** Prepared 2026-10-30 by Claude. This is the validation set the owner asked for before implementation (ADR-0003 §6). Approving it, plus D-023…D-027 below, unblocks `/to-tickets`.
Everything shown is **ILLUSTRATIVE · DEMO DATA**: fictional `Demo …` shops, city-level locations, `.example` domains.

## 1. How to review

```sh
python3 -m http.server 8765 -d docs/brand     # pages that use the icon sprite need http
```

| Design | Open | Screenshots |
|---|---|---|
| Desktop landing, **live interactive map** | `http://localhost:8765/validation/landing/` | `screenshots/landing/landing-1440.png`, `-ghent-selected`, `-1280`, `-768`, `-1440-dark`, `-nojs`, `-map-failure` |
| Mobile landing | same page at phone width | `screenshots/landing/landing-390.png`, `-360` |
| Phone `/explore` options (D-026) | `…/validation/landing/d026-board.html` | `screenshots/landing/d026-board.png` |
| Print shop detail | `…/validation/profile/profile-claimed.html`, `profile-unclaimed.html` | `screenshots/profile/*` (1440, 390, 360, dark) |
| Instagram 4:5 editorial feature | `…/validation/social/social.html` | `screenshots/social/ig-cover-1080x1350.png`, `ig-feature-1080x1350.png` |
| Instagram 9:16 story / Reel cover | same | `screenshots/social/story-1080x1920.png`, `story-guides-1080x1920.png` |
| Open Graph card + Reddit/thumbnail crops | same | `screenshots/social/og-{home,city,shop}-1200x630.png`, `preview-crop-board.png` |
| Claim-your-shop flow (10 states) + owner dashboard | `…/validation/claim/claim.html?step=entry` … `dashboard` | `screenshots/claim/*` |
| Logo validation (Mark 1) | `…/logo/logo-board.html` | `screenshots/logo/*`; spec `logo/LOGO-SPEC.md`; files `logo/*.svg`, `logo/png/*` |
| Shared design system | `…/system/components.html` (`?theme=dark`) | `screenshots/system/*` |

## 2. Verification (commands actually run)

| Check | Result |
|---|---|
| `node docs/brand/tools/landing-interaction-check.mjs` (live map: canvas, cluster zoom, marker → popover + list `aria-current`, Tab/Enter, no-JS, CDN blocked, attribution 390/1440, both phone modes, axe on the live map) | **exit 0, 17/17**. Re-run independently by Claude. |
| `node docs/brand/tools/axe-check.mjs …` landing (index/explore/board) | exit 0, 48/48 |
| same, profile + claim (12 pages × 16 views, light + dark) | **exit 0, 192/192**. Re-run by Claude after removing the page-local CSS patches now covered by `atlas.css`. |
| same, `system/components.html` light + dark | exit 0 (builder run) |
| `node docs/brand/tools/contrast.mjs` (all approved light/dark/social pairs) | exit 0 |
| `logo/export-png.mjs` (18 PNGs; alpha checked on transparent exports) | exit 0 |
| PNG signature + dimension script on every screenshot | all valid. IG 1080×1350, story 1080×1920, OG 1200×630 exact. |

## 3. Evaluation against the owner's criteria

Claude's assessment (1–5), informed by the renders, not copied from the builders' self-scores.

| Area | Originality | Consistency | Readability | Accessibility | Memorability | Print-industry relevance |
|---|---|---|---|---|---|---|
| Landing (live map) | 4 | 5 | 4 | 4 | 4 | 4 |
| Shop profile | 4 | 5 | 5 | 5 | 4 | 5 |
| Claim flow + dashboard | 3 | 5 | 5 | 5 | 3 | 4 |
| Social (IG 4:5, 9:16, OG) | 5 | 4 | 4 | 4 | 5 | 4 |
| Logo (Mark 1) | 3 | 5 | 4 | 4 | 4 | 4 |
| Design system + icons | 4 | 5 | 4 | 5 | 4 | 5 |

Why, in brief:

- **Landing.**
  - The map really is the hero: real public-domain Belgium geography, a plate frame with grid references, numbered labels and a city-specific plate caption.
  - The H1, search and city links state the action in one scan. The provenance lines in the result cards prove the "right shop, not nearest" promise.
  - Weaknesses:
    - The city zoom is sparse; Natural Earth has no streets, so production tiles are needed.
    - The canvas can't be axe-checked.
    - LCP is not measured yet.
- **Profile.**
  - The strongest page. It reads like a specimen sheet, with evidence per capability and two separate status signals.
  - The approximate-area plate protects privacy and still looks designed.
  - The share card is the real OG render. Removal requests are one click away (FR-052).
- **Claim flow.**
  - Calm and trustworthy. The "what claiming is not" panel, truthful failure states, the unticked optional news box, and the proposal diff that says owner edits show as "Owner reported" are all there.
  - Forms are inherently conventional, which is why it scores lower on originality and memorability, and that's appropriate.
- **Social.**
  - The vermilion-field cover and ink-plate OG bring B's punch into A's palette and are recognisable without the logo.
  - The crop board shows the names, cities, capabilities and attribution survive 4:3 and 1:1 crops.
  - Built from the tokens directly rather than `atlas.css`, so they'll be reconciled in the server renderer (SL9).
- **Logo.**
  - Crisp in nav at 1440 and 390, and pixel-hinted at 16/32/64.
  - The misread check passes: it reads as a solid sheet with separate ticks and an off-centre point, not a crop tool, viewfinder or document.
  - Weaknesses: a square-with-dot is simple, so trademark clearance matters. At 16px it reads as "a framed square" to non-print viewers.
- **System.**
  - 57 original symbols. The process pictograms are drawn from press mechanics, not stock.
  - Every page uses the same `atlas.css`, and the dark mode passes.
  - Weakness: the Digital and Large-format icons look too similar at 16–24px. Fix them in SL3.

## 4. Recognisable without the logo

| Signature | Seen in |
|---|---|
| S1 numbered label markers (vermilion selected, cobalt clusters) | landing, explore, profile share card, IG cover, OG |
| S2 crop-mark frame | landing plate, profile masthead and plate, IG, story, OG |
| S3 plate caption / S4 grid refs | landing ("Plate 01 — Belgium", "Plate 02 — Ghent"), profile, IG |
| S6 contour field | landing hero, empty states, claim screens, social grounds |
| S7 halftone density (from data) | IG cover "shops per square" |
| S8 sample stripe | footers, social |
| S9 process pictograms | chips, capability sheet, profile specimen strip |

## 5. Three-second test

Above the fold, the landing shows the eyebrow "A field guide to print shops — starting in Belgium", the H1, a labelled search with a primary button, popular-process chips, city links and the live map. A visitor can tell within one glance that they can find print shops by place and process, for free.
**Recommended before launch:** a moderated 5-second test with 5 print buyers or designers. It needs no tracking, so no consent issue. This checks the proposed H1 (D-027) against the editorial line.

## 6. PREPTA relationship

- "A project by PREPTA" appears in the landing hero line, every footer, the social and OG corners, and the owner dashboard.
- Contextual discovery appears **only** in the owner dashboard panel labelled "Provided by PREPTA". It is optional and renders nothing when not configured.
- The bounded educational sidebar is LATER, with Stories (COPY §9).
- Nothing PREPTA appears in search, map, markers, result cards or the profile's main content. No copy says "independent".

## 7. Known weaknesses and follow-ups (honest)

| Item | Where it gets fixed |
|---|---|
| City zoom is sparse (no streets in Natural Earth) | Production tile provider (DP-16, Gate C) |
| LCP not measured; canvas contrast not machine-checkable; only headless Chrome with software WebGL tested | SL2/SL14 (Lighthouse, real devices) |
| Digital vs Large-format pictograms too similar | SL3 |
| Social assets use tokens, not `atlas.css`; share-kit thumbnails are HTML stand-ins | SL9 (server renderer, real PNG exports) |
| Logo 16px reads as "framed square" to non-print viewers; trademark clearance | Mark sign-off (D-025) + Gate C |
| Sheet handle cycles peek/half/full on tap, no drag | SL2 |
| Compact `/explore` search uses a visually hidden label + placeholder + search icon. The landing keeps the visible label. | Accepted as a routine design choice (COMPONENT-STATES §2) |

## 8. Decisions needed from the owner

| ID | Decision | Recommendation |
|---|---|---|
| **D-025** | Approve this validation set, including the **Mark 1 refinements**: point moved inward to (0.625, 0.406) so it doesn't read as a notification badge; 32px point drawn as a pixel disc | Approve |
| **D-026** | Phone default on `/explore`: map-first with a results sheet (proposed) vs list-first (current) | **Map-first**. It honours "the map is the hero" while the list stays first in focus order and one tap away. |
| **D-027** | Landing H1 "Find the right print shop, not just the nearest one." + long attribution sentence (COPY §2–3) | Approve, then validate with the 5-second test before launch |
| **D-023** | AM-16 search parser: typed processes and finishing (e.g. "risograph", "foil") become chips; NL/FR aliases | Approve. Without it, the search label must drop "specialty". |
| **D-024** | AM-17 nomination: public URL **or** a note on how you know the shop | Approve, because small shops often have no website |

After approval:
1. Claude records the ADR/decision updates.
2. The owner runs `/to-tickets` on spec v1.1 + `IMPLEMENTATION-PATH.md` + `CONSISTENCY-AUDIT.md` §4.
3. Implementation proceeds lane by lane under the landing policy.
