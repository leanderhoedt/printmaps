# Brand Validation — Direction A "Printed Atlas"

**Status: APPROVED (D-025, 2026-10-30).** Prepared 2026-10-30 by Claude and revised the same day after the owner-approved P1 round (D-025 Option 1, D-029 logo, D-030 basemap). This is the validation set the owner asked for before implementation (ADR-0003 §6). The before/after assessment is in `VISUAL-REVIEW.md`. Section 9 lists the implementation baselines.
Everything shown is **ILLUSTRATIVE · DEMO DATA**: fictional `Demo …` shops, city-level locations, `.example` domains.

## 1. How to review

```sh
python3 -m http.server 8765 -d docs/brand     # pages that use the icon sprite need http
```

| Design | Open | Screenshots |
|---|---|---|
| Desktop landing, **live interactive map** | `http://localhost:8765/validation/landing/` | `review/shots/landing-1440-initial.png`, `landing-1440-ghent-d01`, `landing-1440-ghent-d10`, `landing-1440-d10-card` |
| Mobile landing (map-first, D-026) | same page at phone width | `review/shots/landing-{320,375,390,430}-initial.png`, `landing-375x560-initial`, `landing-375-sheet-{peek,full}`, `landing-375-marker-selected`, `landing-390-dark` |
| Phone `/explore` (map-first, D-026) | `…/validation/landing/explore.html` | `review/shots/explore-*` (snaps, `Map \| List` switch, selection, zoom, empty states, filters, map unavailable) |
| Ghent basemap (OSM extract, D-030) | `…/validation/landing/explore.html` | `review/shots/explore-1440-default.png`; source and licence: `validation/landing/data/osm-ghent/README.md` |
| Phone `/explore` options board (history: D-026 decided map-first) | `…/validation/landing/d026-board.html` | `screenshots/landing/d026-board.png` |
| Print shop detail | `…/validation/profile/profile-claimed.html`, `profile-unclaimed.html` | `screenshots/profile/*` (1440, 390, 360, dark) |
| Instagram 4:5 editorial feature | `…/validation/social/social.html` | `screenshots/social/ig-cover-1080x1350.png`, `ig-feature-1080x1350.png` |
| Instagram 9:16 story / Reel cover | same | `screenshots/social/story-1080x1920.png`, `story-guides-1080x1920.png` |
| Open Graph card + Reddit/thumbnail crops | same | `screenshots/social/og-{home,city,shop}-1200x630.png`, `preview-crop-board.png` |
| Shop-owned share templates, "Listed on Print Shop Atlas" (exact and city-level shop) | same | `screenshots/social/share-d01-{4x5,story,story-guides}-*.png`, `share-d10-{4x5,story}-*.png` |
| Claim-your-shop flow (10 states) + owner dashboard | `…/validation/claim/claim.html?step=entry` … `dashboard` | `screenshots/claim/*` |
| Logo validation (Mark 1) | `…/logo/logo-board.html` | `screenshots/logo/*`; spec `logo/LOGO-SPEC.md`; files `logo/*.svg`, `logo/png/*` |
| Small-size mark (D-029): tickless 16/24 vs ticked, 1×/1.25×/1.5×/2×, light/dark | `…/logo/favicon-compare.html`, `…/logo/favicon-test.html` (sets the real favicon, so your own tab shows it) | `screenshots/logo/compare/*`, `favicon-compare-board.png` |
| Shared design system | `…/system/components.html` (`?theme=dark`) | `screenshots/system/*` |

## 2. Verification (commands actually run)

| Check | Result |
|---|---|
| `node docs/brand/tools/landing-interaction-check.mjs` | **exit 0, 54/54** (Claude's run after the D-025 P1 round and its fix passes; 24/24 in round 1). Covers: live canvas with SRI; cluster zoom; marker → popover + list `aria-current`; Tab/Enter/Esc focus; malformed-link notice; in-house switch; map-first phone default; sheet snaps by drag, flick, tap and keys; touch containment; `Map \| List` state and URL/session; padding and the "in this view" count; viewport empty state; controls clear of markers; city-level street-zoom rule; map share at 320×568–430×932; no-JS; CDN blocked; attribution; axe on the live states. |
| `node docs/brand/tools/axe-check.mjs` over http, **17 product pages × 7 distinct views** (1440/1280/768/390/360 light + 1440/390 dark): landing, explore, D-026 board, components, 2 profiles, gone page, 10 claim states | **119/119 ok, 0 violations, no overflow** (Claude's run) |
| same, the social and logo review boards (fixed-size artboards; desktop views 1440/1280 light + 1440 dark) | 6/6 ok (Claude's run) |
| same, the review board `review/index.html` | 3/3 ok |
| `node docs/brand/tools/contrast.mjs` (all approved light/dark/social pairs) | exit 0 |
| `logo/export-png.mjs` (21 PNGs; alpha checked on transparent exports) and `logo/favicon-compare.mjs` (24 tab captures) | exit 0, exit 0 |
| PNG signature + dimension script on every PNG under `docs/brand` | 392 valid. IG 1080×1350, story 1080×1920, OG 1200×630 exact. |
| The same checks after the D-031 landscape pass and its review fixes | Interaction **exit 0, 73/73** (adds landscape layout, Map \| List in landscape, rotation, focus-ring contrast, safe-area hook, full views at browser-chrome heights, compact cards with evidence labels, map failure, no-JS). axe 125/125 + board 3/3. 397 PNGs valid. |

## 3. Evaluation against the owner's criteria

Claude's assessment (1–5) from the first validation pass, informed by the renders, not copied from the builders' self-scores. The P1 round's before/after assessment is in `VISUAL-REVIEW.md`.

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
    - Street detail exists only for Ghent (OpenStreetMap extract, prototype only, D-030). Other cities stay sparse until the production tiles (DP-16).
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
  - Misread check: in the builder's design analysis (**not a user test**), it reads as a solid sheet with separate ticks and an off-centre point, not a crop tool, viewfinder or document.
  - After review, the nav and favicons on every page use the validated mark. The point is fixed `#C2381F` in every theme.
  - Weaknesses: a square-with-dot is simple, so trademark clearance matters. At 16px the ticks were specks, so 16–24px now use the tickless small-size variant (D-029).
- **System.**
  - 57 original symbols. The process pictograms are drawn from press mechanics, not stock.
  - Every page uses the same `atlas.css`, and the dark mode passes.
  - Weakness: the Digital and Large-format icons look too similar at 16–24px. Fix them in SL3.

## 4. Recognisable without the logo

| Signature | Seen in |
|---|---|
| S1 numbered label markers (vermilion selected, ink clusters); identical unnumbered markers on promotional assets | landing, explore, profile share card; IG cover, OG, shop share templates |
| S2 crop-mark frame | landing plate, explore map corners, profile masthead and plate, IG, story, OG |
| S3 plate caption / S4 grid refs | landing ("Plate 01 — Belgium", "Plate 02 — Ghent"), explore (plate chip + rulers, also on phones), profile, IG |
| S6 contour field | landing hero, empty states, claim screens, social grounds |
| S7 halftone density (from data) | IG cover "shops per square" |
| S8 sample stripe | footers, social |
| S9 process pictograms | chips, capability sheet, profile specimen strip |

## 5. Three-second test

On phones the landing opens on the full-bleed live map with a compact H1 and the search over it (D-026). On desktop, above the fold, the landing shows the eyebrow "A field guide to print shops — starting in Belgium", the H1, a labelled search ("Search a city, postal code or print shop") with a primary button, popular-process chips, city links and the live map. It is **designed** so a visitor can tell at a glance that they can find print shops by place and process, for free. **It has not been tested with users yet.**
**Recommended before launch:** a moderated 5-second test with 5 print buyers or designers. It needs no tracking, so no consent issue. This checks the proposed H1 (D-027) against the editorial line.

## 6. PREPTA relationship

Every PREPTA mention (verified by grep after the review fixes):
- **Attribution:** "A project by PREPTA" in the landing hero line, every footer (COPY §2 long form, approved D-027), and the small credit inside share and social artwork (DESIGN-TOKENS §7: cap height ≤ 40% of the wordmark's, after it). It was removed from the phone menus (LOGO-SPEC §5).
- **Neutrality line** on the claim entry step: "You never need PREPTA to claim, edit or be listed." (FR-031).
- **Contextual discovery:** only the owner-dashboard panel labelled "Provided by PREPTA". It is optional and renders nothing when not configured. The bounded educational sidebar is LATER, with Stories.
- **Never in:** search, the results panel, map, markers, result cards or the profile's main content. These were removed from the results panel and unclaimed profile during review. No copy claims independence.

## 7. Known weaknesses and follow-ups (honest)

| Item | Where it gets fixed |
|---|---|
| Street detail only for Ghent (OSM extract, prototype only, D-030); street names are not drawn (no glyph server), only neighbourhood names; elsewhere the map stays sparse | Production tile provider (DP-16, Gate C) |
| LCP not measured; canvas contrast not machine-checkable; only headless Chrome with software WebGL tested, no real phones | SL2/SL14 (Lighthouse, real devices) |
| Phone landscape: the D-031 side panel is decided. Its prototype renders are in lane `d031-landscape-validation`; real-device checks are in SL14 | SL2, SL14 |
| Digital vs Large-format pictograms too similar | SL3 |
| Social assets use tokens, not `atlas.css`. The share kit shows the exported PNGs, but downloads are pre-rendered files, not generated per shop | SL9 (server renderer, real PNG exports) |
| Small-size mark (D-029): the 1×/1.25×/1.5×/2× tab captures are simulated, because headless Chrome can't capture the native tab strip. `logo/favicon-test.html` is the real-tab check. Trademark clearance. | Optional owner real-tab check + Gate C |
| The D-028 formula and the 25% viewport rule were confirmed on 2026-10-30, with six clarifications (ADR-0005). The prototype applies them: D10 is 8th of 10 in Ghent at "≈ 4.7 km · approximate (city-level location)" | Spec FR-011 v1.3, TEST-SEAMS S1 |
| Landing H1 uses `--fs-h1` capped to fit its 476px column at 1440 | SL3 layout |
| Review boards (social, logo) are desktop-only sheets with fixed-size artboards | By design; artboards verified as exact-size PNGs |

## 8. Owner decisions (all answered 2026-10-30: D-025 approved, D-028 confirmed with clarifications, D-031 landscape side panel)

| ID | Decision | Recommendation |
|---|---|---|
| **D-025** | Approve the revised validation set: the P1 round, the small-size mark (D-029) and the Ghent basemap (D-030), plus the earlier **Mark 1 refinements** (point moved inward to (0.625, 0.406); 32px point drawn as a pixel disc) | See the before/after assessment in `VISUAL-REVIEW.md` |
| **D-028 formula** | Confirm the mean-distance rule `R·f(d/R)` for city-level listings (ADR-0005), which the prototype now applies | Confirm. It is unbiased in expectation under the disc model and gives no free distance of 0. |

Decided on 2026-10-30: D-023 (AM-16), D-024 (AM-17), D-026 (map-first), D-027 (H1 + long attribution), the D-028 principle, the D-029 direction (tickless at ≤ 24px) and D-030 (OSM basemap for the Ghent prototype only).

After approval:
1. Claude records the ADR/decision updates.
2. The owner runs `/to-tickets` on spec v1.3 + `IMPLEMENTATION-PATH.md` + `CONSISTENCY-AUDIT.md` §4, once the stack clarification (ADR-0006) is recorded.
3. Implementation proceeds lane by lane under the landing policy.

## 9. Implementation baselines (D-025, approved 2026-10-30)

> Owner (excerpt, verbatim): "The Printed Atlas identity, portrait map-first interaction, responsive logo variants and Ghent basemap prototype are approved as implementation baselines. … Document which interactions were validated as working and which remain prototype-only."

**Approved baselines**

| Baseline | Source of truth |
|---|---|
| Identity: ivory/ink/vermilion palette, typography, editorial character | `DESIGN-TOKENS.md`, `COMPONENT-STATES.md`, `COPY.md` |
| Mark 1 "Sheet Point" with responsive variants (tickless at ≤ 24px) | `logo/LOGO-SPEC.md`, D-029 |
| PREPTA attribution policy | `COPY.md` §2, ADR-0003, §6 above |
| Portrait map-first interaction (sheet, switch, sync, padding, counts) | `COMPONENT-STATES.md` §3 and §3a, spec FR-005/FR-009 |
| Landscape side panel (D-031), validated in prototype renders at 844×390, 667×375 and 740×360 | D-031, `COMPONENT-STATES.md` §3a |
| Ghent basemap prototype (cartographic style reference, not production data) | D-030, `validation/landing/data/osm-ghent/README.md` |
| Precision-aware distance and the city-level viewport rule | D-028, ADR-0005, spec FR-011 |

**Validated as working in the prototype.** These behaved correctly in real Chrome renders: headless, with touch emulated, tab strips simulated and no real devices. The production build must match them. They were all re-implemented and checked in the standalone HTML prototype, which is not production code:
- portrait phone shell; three sheet snaps (drag, flick, tap, keys); list scroll that never pans the map;
- marker ↔ card sync with `aria-current` and 44px targets;
- `Map | List` switch that keeps place, filters, selection and camera, with the view in the URL and session;
- "in this view" count, map padding, viewport empty state, controls clear of markers;
- D-028 order, labels and the city-level note row;
- loading, map-failure and bad-parameter states; reduced motion; Esc and focus return; focus order;
- dark mode; social artboards; the favicon set.

The full list is in `VISUAL-REVIEW.md` → "Reality check, round 2" (WORKING / SIMULATED / NOT BUILT).

**Prototype-only.** Simulated or not built; these must be built for real:
- search backend and ranking service, AM-16 specialty search;
- auth, the claim flow and moderation;
- card and "View profile" links (the selected-shop journey is release-critical);
- share-kit downloads and per-shop image generation;
- Back/forward, camera in the URL, location-denied input; real devices for landscape (safe-area insets are only emulated, through `?insets=`);
- production tiles with street labels (DP-16);
- real-device testing.

The prototypes stay as standalone HTML design references. The production application is built in the approved stack.

