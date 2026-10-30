# Visual Quality Review — Direction A (for the owner's D-025 decision)

**Updated:** 2026-10-30, round 2 · **Status:** **D-025 approved by the owner on 2026-10-30**, after this review (DECISIONS, ADR-0003). D-028 and the landscape pattern (D-031) were decided at the same time; see "Decisions for you" below. The remaining weaknesses become implementation tickets.

**Board:** `docs/brand/review/index.html`. It opens with "P1 round · before / after", then every render.
- Rebuild: `node docs/brand/review/capture.mjs`.
- Preview: `python3 -m http.server 8765 -d docs/brand`, then open `/review/`.
- Before renders: `docs/brand/review/before/`, unchanged since round 1.

## Round 2: the P1 round, before and after

> Owner, 2026-10-30 (excerpt): "Proceed with Option 1 — Fix all six P1 issues, then re-review D-025. … Update the Markdown review documentation, re-render the complete validation board and provide a critical before/after assessment."

**How it was assessed**
1. Builders fixed the six P1 items, plus the Ghent basemap (D-030) and the small-size mark (D-029).
2. An independent reviewer with no stake in the designs drove the live pages with touch emulation and compared them with `review/before/`. Sizes: 320×568, 375×812, 390×844, 430×932, 375×560, 844×390, 768, 1280 and 1440, light and dark.
3. A fix pass addressed that review. The reviewer then re-checked the fixes, and a final small pass fixed what the re-check found.
4. Claude re-ran every automated check (below) and re-captured the board.

### Verdict
- **Identity:** intact. Palette, type and Mark 1 are unchanged; the small mark (D-029) is added. It still reads as premium and distinctive.
- **Portrait phones, 375–430:** the map now leads.
  - At half, the map band is 47–56% of the screen, up from 26–32%.
  - The Ghent basemap is real geography.
  - The sheet has three snaps that respond to drag, flick, tap and keys.
  - `Map | List` keeps the place, filters, selection and camera.
- **Small and short phones, 320×568 and 375×560:** the map band went from 31–39% to 42–44%. Usable, but tight.
- **Not yet at the "dedicated consumer mapping app" bar:**
  - landscape was not built (it was built after the approval: see Remaining weaknesses);
  - a selected card has no actions;
  - there are no street names;
  - gestures are untested on real phones.
- **Recommendation:** decide the landscape pattern (question 3 below), then approve D-025 for the identity and the portrait map-first execution. Landscape and the P2 list then go into implementation tickets (SL2/SL3). If you want to see landscape before freezing the design, hold D-025 for one small round. Your call.

### The six P1 items
| # | P1 item | Before (round 1) | After | Verdict |
|---|---|---|---|---|
| 1 | Realistic basemap | Blank beige city zoom: Natural Earth has no streets | OpenStreetMap extract of Ghent (D-030), styled with the map tokens: streets, water, parks, rail. District names from z10, neighbourhoods at street zoom. OSM credit with the /copyright link at every width. | **Fixed for Ghent.** No street names (no glyph server). The extract edge shows at peek and on wide desktop. Short phones show water, parks and major roads without names. |
| 2 | Map-dominant phone shell | Map 32% of the screen on explore and about 26% on the landing (hero text first); no Map/List switch | Full-bleed live map on both pages. One row with Search + Filters, a floating `Map \| List` switch, the sort note behind ⓘ. One full card at half from 375. | **Fixed in portrait.** Landscape not built. |
| 3 | Sheet, padding, count, controls | Zooming hid the map under the sheet, giving a false "0 shops". The near-full sheet covered zoom, locate and attribution. | Padding and the "in this view" count use the unobstructed map. "No shops in this view · Zoom out / Show all". Controls stay above the sheet at every snap and clear of markers. Drag, flick, tap and arrow keys. | **Fixed** |
| 4 | D-028 in the prototype | D10 (city-level) ranked first in Ghent | Mean-distance rule: D10 is 8th at "≈ 4.7 km · approximate (city-level location)", with no area circle. The ⓘ note names the anchor. Once the visible map covers less than 25% of Ghent (on a 375px phone, about one zoom step in from the city view), a note row replaces D10 (proposed rule). | **Fixed.** The formula and the street-zoom rule await your confirmation. |
| 5 | Atlas signatures, ink clusters | Explore read as a generic beige map; cobalt clusters out-shouted the selection | Rulers, crop corners and the plate chip on explore, phones included; ink clusters | **Fixed** |
| 6 | Shop-owned social, neutrality | Nothing about the shop. A vermilion "01" read as "#1 in Ghent". Disclosures were about 6.6px at feed size. | "Listed on Print Shop Atlas" 4:5 and 9:16 for an exact shop (D01) and a city-level shop (D10). Identical unnumbered markers, no rank-like numbers. Disclosures are 26px on 1080-wide artboards and 20px on 1200×630 OG cards (shown at about 0.42×, a similar size in practice). The PREPTA credit is not a disclosure: its cap height stays ≤ 40% of the wordmark's (fixed after the code review; it had grown to 26px mono caps). | **Fixed as artboards.** Not wired into the share kit. |

### Map share at half (% of the screen: map band / unobstructed)
- **Band:** the map below the search overlay and above the sheet.
- **Unobstructed:** the band minus the switch, the controls and the attribution.
- **Method:** measured in the browser by sampling which element is on top every 4px.
- **"—":** not measured. Round 1 measured 375×812 only.

| Size | Landing: round 1 → P1 build → final | Explore: round 1 → P1 build → final |
|---|---|---|
| 375×812 | ≈ 26 (hero first) → 46.7 / 38.3 → 46.7 / 38.1 | 32 → 49.3 / 40.8 → 49.3 / 40.8 |
| 390×844 | — → — → 48.5 / 40.6 | — → 51.2 / 43.3 → 51.2 / 43.5 |
| 430×932 | — → — → 52.8 / 46.5 | — → 55.8 / 49.4 → 55.8 / 49.5 |
| 320×568 | — → 32.4 / 18.2 → 44.0 / 34.3 | — → 39.4 / 25.2 → 44.0 / 33.2 |
| 375×560 | — → 31.2 / 19.2 → 42.3 / 31.9 | — → — → 43.9 / 33.3 |
| 844×390 landscape | — → 0 (no map on the first screen) → not built | — → 19.6 (tablet layout) → not built |

P1-build numbers are the reviewer's. Final numbers are the builder's, taken with the reviewer's method. The reviewer re-measured them independently and got the same values. Short screens sit at the 44% floor, just under the 45% target set for 375×812.

### Found by the re-review and fixed in the same round
- **Controls covered markers.** Framing and the count now use the unobstructed box. Controls stack on the right edge, or join the switch row on narrow or short screens.
- **Small and short screens.** Map band 31–39% → 42–44%. The landing uses the inline "Search" label there, and peek and half scale with the screen.
- **Labels.** There were none at the default zoom, and they collided at z12.5. District names now show from z10, with a greedy collision pass.
- **City-level marker at street zoom.** It sat on one block (implying a location) and was result 01 in any old-town view. Proposed rule (ADR-0005 §5): the shop is shown and counted only while the visible map covers ≥ 25% of its municipality; otherwise a note row with Zoom out.
- **Small fixes:**
  - clusters were announced as "Map marker"; they are now named after `addTo`;
  - the Filters button was 42px wide; it is now 44px;
  - "Show all 13" with the Ghent chip now reads "Show all 10";
  - the ⓘ note names the anchor.
- **"A list drag from the bottom ~90px scrolls the page."** The builder traced this to the test harness: headless Chrome stops touch input about 88px above the emulated viewport bottom. It reproduced on a plain page, and with a taller window the list scrolls. The real gap behind it is fixed with a touchmove guard: drags on parts of the sheet that can't scroll (empty states, notice, short list) used to scroll the page. The reviewer reproduced the artefact on a plain page and retracted the finding. With a corrected harness the reviewer confirmed: the list scrolls everywhere, and a one-card list, the empty states, the notice and the note row never scroll the page.
- **Round-3 re-verification found five more defects; all are fixed:**
  - Short phones opened at z9, below the OSM layers, so the blank basemap came back. City framing now stops at z9.5: water, parks and major roads always draw. One outlying shop starts outside the view, and the count says so.
  - Markers tucked under the switch at z10–12. The unobstructed box now keeps 28px for the marker body.
  - The note's Zoom out needed several taps and stacked with the empty state's button. Now one tap and one button.
  - City zoom showed peripheral homonym hamlets ("Bijloke", "Kouter"). Below z11.5 only names within 3.5 km of the centre show.
  - The ⓘ note was clipped on short screens. The sheet now rises when needed.
  - The touch guard now runs only while the list can't scroll, so list scrolling stays on the compositor.
- **Favicons.** The dark `favicon.svg` lost the ink square, and the 32px PNG showed crop marks in the 2× tab. Dark tabs and every PNG that fills the tab now use one tickless paper-tile composition.
- **Social.**
  - "No. 001 · Ghent" read as a rank and is now "Print shop · Ghent".
  - The D10 card's negative line is removed.
  - The OSM credit is 26px, or 20px on OG.

### Remaining weaknesses (honest)
| Pri | Weakness | Proposed handling |
|---|---|---|
| P2 | **Landscape (D-031):** after the approval the side panel was built and rendered at 844×390, 667×375 and 740×360. The map takes 66%, 63% and 66% of the width, the panel scrolls on its own, and rotation keeps state. After the lane review: compact cards that keep evidence labels and city-level notes, full map/list views at browser-chrome heights, safe areas checked through an emulation hook (`?insets=`). 73 interaction checks. Real devices are untested. | SL2, SL14 |
| P2 | On phones a selected card leads nowhere: the profile, website and directions links are simulated | SL3 |
| P2 | No street or water names (no glyph server). The extract edge shows at peek and on wide desktop. | Production tiles (DP-16) |
| P2 | Not tested on real phones: gestures, momentum, dynamic toolbars, notches, scroll smoothness with the touch guard. Software WebGL only. No screen-reader pass. | SL2 / SL14 |
| P2 | Short phones (z9.5 city view) show water, parks and major roads, but no names: they fall under the central cluster | Production tiles (DP-16), label tuning in SL2 |
| P2 | Markers outside the unobstructed box (under the switch strip or beside the controls) are drawn without numbers ("··") and are not listed | SL2 |
| P2 | The D10 share card is sparse, with one unconfirmed capability | SL9. Claude's proposal, for the owner to decide: offer the share kit once ≥ 1 capability is confirmed |
| P2 | The favicon in real tabs at 1×/1.25×/1.5×/2× is simulated, because headless Chrome has no tab strip | You: open `logo/favicon-test.html` |
| P3 | Small inconsistencies: <br>• plate numbering differs (explore 02, profile and social 01); <br>• marker numbers mean list rank on explore but shop numbers elsewhere; <br>• a `select=` link drops filters from the URL; <br>• the camera is not in the URL; <br>• the search placeholder truncates next to a chip; <br>• `explore.html` is 293 KB, plus 1.15 MB of GeoJSON | SL1–SL3 |

### Reality check, round 2
| Status | Features |
|---|---|
| **WORKING** | <ul><li>Portrait phone shell and one-finger pan.</li><li>Landscape side panel (D-031, added after the approval): Map \| List split, list and map states; rotation keeps state.</li><li>Three snaps: drag with velocity, handle tap, arrows/Enter/Space; instant under reduced motion.</li><li>List scrolling never pans the map.</li><li>Marker ↔ card sync with `aria-current` and 44px targets.</li><li>`Map \| List` keeps place, filters, selection and camera, with the view kept in the URL and the session.</li><li>"In this view" count, padding and the viewport empty state.</li><li>OSM basemap with labels.</li><li>D-028 ranking and labels, plus the proposed street-zoom rule.</li><li>Loading plate, map-failure banner and bad-parameter notice.</li><li>Bottom safe area.</li><li>Esc closes the menu, suggestions and filter sheet, and returns focus.</li><li>Focus order: search → Filters → switch → list → map.</li><li>Social artboards rendered from fixtures.</li></ul> |
| **SIMULATED** | The shops (fixtures); search (places and shop names only); card and "View profile" links; chip counts; social and OG PNG exports and share-kit downloads; the whole claim flow; favicon tab strips |
| **NOT BUILT** | Back/forward; camera in the URL; street names; street detail outside Ghent; AM-16 specialty search; location-denied city input; selected-card actions; templates in the share kit; production tiles (DP-16) |

Nowhere is there genuine product functionality yet: search backend, ranking service, auth, moderation and exports are implementation slices SL0–SL14.

### Checks run by Claude after the fix pass
| Check | Result |
|---|---|
| `landing-interaction-check.mjs` | exit 0, **54/54** (24 in round 1) |
| `axe-check.mjs` over http: 17 pages × 7 views, plus the social and logo boards × 3 | exit 0, **125/125**, 0 violations, no horizontal overflow |
| `axe-check.mjs` on the board (1440, 1280, 1440 dark) | exit 0, 3/3, 0 violations |
| `contrast.mjs` | exit 0 |
| `check-fr-coverage.py` | 54/54, exit 0 |
| `expected-distance.py` | self-check ok |
| `logo/export-png.mjs` | exit 0, 21 PNGs verified |
| `logo/favicon-compare.mjs` | exit 0, 24 captures size-verified |
| `review/capture.mjs` | exit 0: 80 shots + 43 PREPTA crops = 123 PNGs, 8.07 MB, after the final pass |
| PNG signature + size check on every PNG under `docs/brand` | 392 valid; IG 1080×1350, story 1080×1920, OG 1200×630 exact |
| After the D-031 landscape pass and its review fixes (lane `d031-landscape-validation`) | interaction exit 0, **73/73**; axe 125/125 and board 3/3, 0 violations; `capture.mjs` exit 0, 128 PNGs (8.75 MB); 397 PNGs valid |

### Decisions for you (answered 2026-10-30)
- **D-025:** approved. The identity, portrait map-first interaction, responsive logo variants and the Ghent basemap prototype are implementation baselines.
- **D-028:** formula and 25% viewport rule approved, with six clarifications (ADR-0005).
- **Landscape:** side panel (D-031), with ten refinements (COMPONENT-STATES §3a).

The questions as asked:
1. **D-025:** approve the revised validation set: identity, portrait map-first, D-029 small mark, D-030 basemap? See the recommendation above.
2. **D-028:** confirm the mean-distance formula (ADR-0005 §2) and the proposed street-zoom inclusion rule (§5)? If yes, spec FR-011 and TEST-SEAMS S1 take the inclusion change.
3. **Landscape phones:** COMPONENT-STATES §3a says "still a bottom sheet at half". At 390px tall, a sheet plus the header and search leaves little map. Round 1's plan proposed a side sheet in landscape, as consumer map apps do. Keep the bottom sheet, or use a side panel? Recommendation: a side panel.

## Round 1 (2026-10-30): the first critical review

**Sources of critique:**
1. An **independent reviewer** with no stake in the designs, who drove the live pages with touch emulation at 375/390/768/1280/1440.
2. Claude's own pass over the 375px renders.

Where they agree, the finding is marked ●●. The round-1 board had 63 renders; the current board replaces it.

### Verdict
The **identity** (palette, type, Mark 1, editorial voice, social look) is coherent, distinctive and close to sign-off.
The **map-first phone execution**, the surface that matters most, is not yet at the "dedicated consumer mapping app" bar:
- the map gets about a third of the phone screen;
- the city-zoom basemap is blank;
- sheet gestures aren't native;
- zooming can produce a false empty state.

**Recommendation:** fix the P1 items below, re-shoot, then decide D-025. Alternatively, approve the identity now and hold only the map-first execution.

### Findings by the owner's criteria

| # | Criterion | Verdict | Most important weaknesses → concrete improvement |
|---|---|---|---|
| 1 | Brand distinctiveness | Adequate | ●● Explore drops the atlas signatures (crop marks, grid refs, plate caption) and reads as a generic beige map + white cards → add grid-ref rulers on map edges, a plate-caption chip and crop corners to explore. ●● City zoom is a blank basemap (Natural Earth has no streets), and all street-level images are illustrative SVGs → render Ghent at z12–15 from a street-level vector source styled with the map tokens (needs your licence choice, see Q2). Cobalt clusters out-shout the vermilion accent → ink clusters. Card evidence lines in mono capitals are noisy → sentence case (resolve the BRAND-DECISION vs COMPONENT-STATES conflict). |
| 2 | Map-first | **Weak** | ●● Map is 263/812px at 375 (32%) under 213px of header/search/filters → collapse search + Filters into one row and drop the validation ribbon in product. ●● +/− zoom centres on the part of the map hidden under the sheet; two taps show "0 shops match in Ghent / No perfect match" with no filters → `map.setPadding()` for the sheet, "in this view" wording, a viewport empty state ("Zoom out · Show all 10"). The phone **landing** shows hero text first and the map at y≈468, but D-026 says phones "open directly on the interactive map" → full-screen map with a compact H1 + search overlay. Chip rows cut off silently at 768/1280/1440 → wrap, or "More" with a fade. |
| 3 | Mobile 375/390 | **Weak** | At half height no card is fully visible (the 58px sort footnote) → put the footnote behind ⓘ. ●● No Map/List switch in the map-first view; "Show map" at half is ambiguous → persistent `Map | List` segmented control. Sheet drag doesn't snap; no arrow keys. One-finger map drag shows a "use two fingers" overlay that collides with the sheet → fixed `100dvh` shell, one-finger pan outside the sheet, velocity snaps. Near-full sheet covers zoom/locate/attribution (breaks D-026) → controls ride above the sheet edge. ●● Search placeholder truncates ("Add a sho"), the field grows to 92px with a chip, nested scrolling on the landing → one-line field, shorter placeholder with chips. Markers 28×22 and 22px card links → 44px hit areas, whole card tappable. Menu doesn't close on Esc; no safe-area padding. |
| 4 | Social virality | Adequate | Well crafted and feed-readable, but **nothing is about the shop**, and the share kit letterboxes a 1200×630 image on Instagram → per-shop 4:5 and 9:16 "Listed on Print Shop Atlas" templates (shop name as hero, in-house capabilities, sticker-safe zone). The city cover highlights one shop as a vermilion "01", which reads as **"#1 in Ghent", a neutrality problem** → identical markers on promotional assets. Copy is clunky ("3 print offset or digital in-house"); disclosures render at about 6.6px at feed width → ≥ 26px. |
| 5 | Logo | Adequate | Criterion met (16/32/64/full, light/dark). At 1× the 16px crop ticks are specks, so it reads as "square with a dot" → test in a real tab strip at 1/1.25/1.5× (see Q3 for the trade-off with your "ticks at 16px" requirement). The vermilion point on ink is 3.01:1, the weakest element small → a thin paper keyline was tried and rejected (reads as a REC dot), so keep it under review. |
| 6 | PREPTA attribution | Adequate | Desktop balance is right (13px muted hero line). On phones it only appears far down (y≈932 explore, y≈1505 landing) → add it to the sheet footnote. On og-shop the tracked-caps attribution is as wide as the wordmark and reads as co-branding → larger wordmark, sentence-case attribution. The owner-panel label should keep "· optional". |
| 7 | Accessibility & polish | Adequate | axe/contrast pass on every page (18 product pages × 7 views; boards at desktop). Automated checks miss cut-off chips, target sizes, the gesture overlay collision, covered controls and safe areas → add element-level overflow + target-size checks to the harness. |

### Reality check: what actually works

| Status | Features |
|---|---|
| **WORKING** | Live MapLibre map (pan, zoom, clusters); marker ↔ card sync; list scrolling never pans the map; keyboard path to results and markers; place-name aliases EN/NL/FR + postal codes; process-chip filter + In-house switch on demo data; phone filter sheet; sheet snaps via buttons/handle click; no-JS + map-failure fallbacks; geolocation; dark mode; zero-result deep links |
| **SIMULATED** | Whole claim flow (magic link, uploads, validation, resend timer are static); "Copy link" / "Share…"; "Download share image" (one pre-rendered PNG); chip counts; card "View profile" (same page); "Add a shop" (no form); search without JS |
| **NOT BUILT** (spec'd) | AM-16 specialty search (typing "risograph" → no match); D-028 precision-aware ranking (D10 is result 01); swipe snaps + arrow keys; controls above the near-full sheet; one-finger pan; Map/List switch in map-first; Back through filter states; landscape/short-height layouts; phone chips above the map; map padding; safe areas; shop-owned social templates |

**Not genuine product functionality anywhere:** search backend, ranking, auth, moderation, exports. These are implementation slices SL0–SL14.

### Improvement plan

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

### Fixed during this review
- Zero-result deep link no longer shows the stale list (`lastList = null`).
- Footers no longer call the approved attribution a "proposal".
- Attribution removed from the phone menus (LOGO-SPEC §5).
- The interaction check now expects the D-026 map-first default: 24/24.
- Board reality table corrected (chip counts SIMULATED; count/zoom issue listed as a BUG).
