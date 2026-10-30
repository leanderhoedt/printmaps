# Visual Quality Review — Direction A (for the owner's D-025 decision)

**Date:** 2026-10-30 · **Status:** Review only. **D-025 is not approved.** Nothing proceeds to `/to-tickets` until the owner has reviewed this.

**Board:** `docs/brand/review/index.html`.
- 63 fresh Chrome renders at 1440/390/375 in light and dark, 46 PREPTA-occurrence crops, and a WORKING / SIMULATED / NOT BUILT table.
- Rebuild with `node docs/brand/review/capture.mjs`.
- Preview: `python3 -m http.server 8765 -d docs/brand` → `/review/`.

**Sources of critique:**
1. An **independent reviewer** with no stake in the designs, who drove the live pages with touch emulation at 375/390/768/1280/1440.
2. Claude's own pass over the 375px renders.

Where they agree, the finding is marked ●●.

## Verdict
The **identity** (palette, type, Mark 1, editorial voice, social look) is coherent, distinctive and close to sign-off.
The **map-first phone execution**, the surface that matters most, is not yet at the "dedicated consumer mapping app" bar:
- the map gets about a third of the phone screen;
- the city-zoom basemap is blank;
- sheet gestures aren't native;
- zooming can produce a false empty state.

**Recommendation:** fix the P1 items below, re-shoot, then decide D-025. Alternatively, approve the identity now and hold only the map-first execution.

## Findings by the owner's criteria

| # | Criterion | Verdict | Most important weaknesses → concrete improvement |
|---|---|---|---|
| 1 | Brand distinctiveness | Adequate | ●● Explore drops the atlas signatures (crop marks, grid refs, plate caption) and reads as a generic beige map + white cards → add grid-ref rulers on map edges, a plate-caption chip and crop corners to explore. ●● City zoom is a blank basemap (Natural Earth has no streets), and all street-level images are illustrative SVGs → render Ghent at z12–15 from a street-level vector source styled with the map tokens (needs your licence choice, see Q2). Cobalt clusters out-shout the vermilion accent → ink clusters. Card evidence lines in mono capitals are noisy → sentence case (resolve the BRAND-DECISION vs COMPONENT-STATES conflict). |
| 2 | Map-first | **Weak** | ●● Map is 263/812px at 375 (32%) under 213px of header/search/filters → collapse search + Filters into one row and drop the validation ribbon in product. ●● +/− zoom centres on the part of the map hidden under the sheet; two taps show "0 shops match in Ghent / No perfect match" with no filters → `map.setPadding()` for the sheet, "in this view" wording, a viewport empty state ("Zoom out · Show all 10"). The phone **landing** shows hero text first and the map at y≈468, but D-026 says phones "open directly on the interactive map" → full-screen map with a compact H1 + search overlay. Chip rows cut off silently at 768/1280/1440 → wrap, or "More" with a fade. |
| 3 | Mobile 375/390 | **Weak** | At half height no card is fully visible (the 58px sort footnote) → put the footnote behind ⓘ. ●● No Map/List switch in the map-first view; "Show map" at half is ambiguous → persistent `Map | List` segmented control. Sheet drag doesn't snap; no arrow keys. One-finger map drag shows a "use two fingers" overlay that collides with the sheet → fixed `100dvh` shell, one-finger pan outside the sheet, velocity snaps. Near-full sheet covers zoom/locate/attribution (breaks D-026) → controls ride above the sheet edge. ●● Search placeholder truncates ("Add a sho"), the field grows to 92px with a chip, nested scrolling on the landing → one-line field, shorter placeholder with chips. Markers 28×22 and 22px card links → 44px hit areas, whole card tappable. Menu doesn't close on Esc; no safe-area padding. |
| 4 | Social virality | Adequate | Well crafted and feed-readable, but **nothing is about the shop**, and the share kit letterboxes a 1200×630 image on Instagram → per-shop 4:5 and 9:16 "Listed on Print Shop Atlas" templates (shop name as hero, in-house capabilities, sticker-safe zone). The city cover highlights one shop as a vermilion "01", which reads as **"#1 in Ghent", a neutrality problem** → identical markers on promotional assets. Copy is clunky ("3 print offset or digital in-house"); disclosures render at about 6.6px at feed width → ≥ 26px. |
| 5 | Logo | Adequate | Criterion met (16/32/64/full, light/dark). At 1× the 16px crop ticks are specks, so it reads as "square with a dot" → test in a real tab strip at 1/1.25/1.5× (see Q3 for the trade-off with your "ticks at 16px" requirement). The vermilion point on ink is 3.01:1, the weakest element small → a thin paper keyline was tried and rejected (reads as a REC dot), so keep it under review. |
| 6 | PREPTA attribution | Adequate | Desktop balance is right (13px muted hero line). On phones it only appears far down (y≈932 explore, y≈1505 landing) → add it to the sheet footnote. On og-shop the tracked-caps attribution is as wide as the wordmark and reads as co-branding → larger wordmark, sentence-case attribution. The owner-panel label should keep "· optional". |
| 7 | Accessibility & polish | Adequate | axe/contrast pass on every page (18 product pages × 7 views; boards at desktop). Automated checks miss cut-off chips, target sizes, the gesture overlay collision, covered controls and safe areas → add element-level overflow + target-size checks to the harness. |

## Reality check: what actually works

| Status | Features |
|---|---|
| **WORKING** | Live MapLibre map (pan, zoom, clusters); marker ↔ card sync; list scrolling never pans the map; keyboard path to results and markers; place-name aliases EN/NL/FR + postal codes; process-chip filter + In-house switch on demo data; phone filter sheet; sheet snaps via buttons/handle click; no-JS + map-failure fallbacks; geolocation; dark mode; zero-result deep links |
| **SIMULATED** | Whole claim flow (magic link, uploads, validation, resend timer are static); "Copy link" / "Share…"; "Download share image" (one pre-rendered PNG); chip counts; card "View profile" (same page); "Add a shop" (no form); search without JS |
| **NOT BUILT** (spec'd) | AM-16 specialty search (typing "risograph" → no match); D-028 precision-aware ranking (D10 is result 01); swipe snaps + arrow keys; controls above the near-full sheet; one-finger pan; Map/List switch in map-first; Back through filter states; landscape/short-height layouts; phone chips above the map; map padding; safe areas; shop-owned social templates |

**Not genuine product functionality anywhere:** search backend, ranking, auth, moderation, exports. These are implementation slices SL0–SL14.

## Improvement plan

| # | Pri | Effort | Change |
|---|---|---|---|
| 1 | P1 | M | Street-level Ghent basemap styled with map tokens. Re-shoot explore/profile/social at city zoom. *(Needs Q2.)* |
| 2 | P1 | M | Phone map-first shell: map ≥ 45% of the screen at half, one full card visible at 375. Search + Filters in one row, footnote behind ⓘ, persistent Map/List switch. Landing opens on the map with a compact H1 + search overlay. |
| 3 | P1 | S | `setPadding()` for the sheet; "in this view" count; viewport empty state; controls ride above the sheet at every snap. |
| 4 | P1 | S | D-028 ranking + "≈ km from the city centre" labels in the prototype. |
| 5 | P1 | S | Atlas signatures on explore (grid-ref rulers, plate-caption chip, crop corners); ink clusters. |
| 6 | P1 | M | Shop-owned 4:5 and 9:16 share templates; identical (non-ranked) markers on city assets; disclosures ≥ 26px; tighter copy. |
| 7 | P2 | L | Native gestures (drag/velocity snaps, one-finger pan), `100dvh`, Back/forward via `pushState`, safe areas, landscape side sheet (SL2). |
| 8 | P2 | M | 44px marker hit areas, whole-card tap, sentence-case evidence, one-line search field, Esc closes menu (SL3). |
| 9 | P2 | S | Chip-row overflow pattern; landing chips under search; AM-16 parser in prototype or label it (SL1). |
| 10 | P2 | S | Phone attribution in the sheet footnote; og-shop balance; harness checks for target size and element overflow. |

## Fixed during this review
- Zero-result deep link no longer shows the stale list (`lastList = null`).
- Footers no longer call the approved attribution a "proposal".
- Attribution removed from the phone menus (LOGO-SPEC §5).
- The interaction check now expects the D-026 map-first default: 24/24.
- Board reality table corrected (chip counts SIMULATED; count/zoom issue listed as a BUG).
