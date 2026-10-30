# Social and preview assets: screenshot review

**Source:** `docs/brand/validation/social/social.html`. One file. `?asset=ig-cover|ig-feature|story|story-guides|og-home|og-city|og-shop|preview-board`; with no parameter it shows a scaled board.
**Status:** ILLUSTRATIVE · DEMO DATA. Fictional `Demo …` fixtures, city-level, no contact data. Every number carries "Counts from demo fixtures".
**Tokens:** `docs/brand/DESIGN-TOKENS.md`. The values are inlined because `atlas.css` did not exist at build time. Only token colours are used, including the dark `--map-*` and dark marker tokens on dark plates. Space Grotesk uses 500 and 700 only. **S6/S7** come from the shared `docs/brand/system/signatures.js`, with no local generator. Copy templates follow `docs/brand/COPY.md` §10.
**Rendered:** 2026-10-29, installed Google Chrome via Playwright 1.56.1.

## Reproduce
```sh
cd <scratch dir>
F="file://$REPO/docs/brand/validation/social/social.html"; O="$REPO/docs/brand/screenshots/social"
pw(){ npx -y playwright@1.56.1 screenshot --channel=chrome "$@" --wait-for-timeout=2200; }
pw --viewport-size=1080,1350 "$F?asset=ig-cover"     "$O/ig-cover-1080x1350.png"
pw --viewport-size=1080,1350 "$F?asset=ig-feature"   "$O/ig-feature-1080x1350.png"
pw --viewport-size=1080,1920 "$F?asset=story"        "$O/story-1080x1920.png"
pw --viewport-size=1080,1920 "$F?asset=story-guides" "$O/story-guides-1080x1920.png"
pw --viewport-size=1200,630  "$F?asset=og-home"      "$O/og-home-1200x630.png"
pw --viewport-size=1200,630  "$F?asset=og-city"      "$O/og-city-1200x630.png"
pw --viewport-size=1200,630  "$F?asset=og-shop"      "$O/og-shop-1200x630.png"
pw --full-page --viewport-size=1700,900 "$F?asset=preview-board" "$O/preview-crop-board.png"
```

## Screenshots (signature and IHDR size checked by script; all exact)
| File | Palette | Size |
|---|---|---|
| `ig-cover-1080x1350.png` | Vermilion field | 1080×1350 |
| `ig-feature-1080x1350.png` | Ink plate | 1080×1350 |
| `story-1080x1920.png` | Ink plate | 1080×1920 |
| `story-guides-1080x1920.png` | same + 250px safe bands + 1080×1350 grid crop | 1080×1920 |
| `og-home-1200x630.png` | Vermilion card on a dark map | 1200×630 |
| `og-city-1200x630.png` | Ink card on a paper map | 1200×630 |
| `og-shop-1200x630.png` | Paper card on a dark map | 1200×630 |
| `preview-crop-board.png` | each OG at full size, 4:3 and 1:1 centre crops | 1700×1326 |

## Recognisable without the logo
Every asset carries the signatures from DESIGN-TOKENS §5:
- crop-mark frame (S2), numbered label markers (S1), plate caption (S3), grid references (S4);
- catalogue numbers (S5);
- S6 contour field via `psaSignatures.contour('ghent', {width, height})` on the cover, feature and story. This is the same call convention as the landing (`atlas-map.js`), so Ghent keeps one fingerprint. The spec says 1px paper at 12%; it is drawn 2px because the artboards export at 2× display scale.
- S7 halftone via `psaSignatures.halftone()` with the spec defaults (8px pitch, radius 0.6–2.2). It is fed by the 10 demo fixture points, laid out in a 150×96 UI-px panel and shown at 1.27× on the cover ("Shop density · demo"). Literal 1:1 dots would vanish at Instagram display scale.

## Contrast (computed)
| Pair | Ratio | Use |
|---|---|---|
| paper / `#C2381F` | 4.93:1 | all text on the Vermilion field |
| ink / `#C2381F` | 3.01:1 | display only (the 262px "?") |
| paper / ink | 14.86:1 | Ink plate text |
| `#BAC5CB` / ink | 9.28:1 | secondary text on Ink plate |
| `#EC5037` / ink | 4.48:1 | display only (≥ 66px headlines) |
| muted / panel | 6.09:1 | OG shop card secondary text |
| `#151A1D` / `#FF7A60` | 6.85:1 | dark-plate selected marker numeral (dark marker tokens) |
| `#151A1D` / `#F7F4ED` | 15.97:1 | dark-plate marker numeral |
| `#151A1D` / `#89A2FF` | 7.25:1 | dark-plate cluster count |
| `#FF7A60` / `#1C2226` | 6.28:1 | dark-plate selected marker vs map land (graphic) |

## Iterations (issue in render → fix)
1. `<use href="#basemap">` without width/height scaled to the cropped viewBox, so the plates rendered partial or empty → explicit 1600 × 1100 geometry.
2. Cover: the halftone caption collided with the footer → caption above the dots; tighter vertical rhythm.
3. Feature: the mini-plate crop marks ran into the list → shorter plate.
4. Cover and story: the plate caption hit the bottom-left crop tick → shorter marks (22px, gap 12) and offset captions.
5. Feature: the top label repeated the headline → geographic scope "Ghent — No. 01".
6. Feature: the footnote crowded the footer → shortened.
7. OG shop: the selected marker painted over the card text → card raised above the map; map reframed so marker 01 sits beside the card.
8. OG home: the ink card disappeared into the dark map → vermilion card. City: ink card on a paper map. Shop: paper card on a dark map.
9. OG mono text at 13–14px was illegible at feed scale → 15–17px.
10. Story: the lockup crossed the profile-grid crop line → moved up 18px. Key text now sits inside 285–1635.

**Fix pass, 2026-10-30 (after the two-axis review):**

11. **Tokens only.**
    - Dark plates use the dark `--map-*` tokens (water `#1F3044`, parks `#22302A`, casing `#4A5458`, labels `#BAC5CB`).
    - Dark markers use the dark marker tokens: `#F7F4ED` with a `#151A1D` numeral; selected `#FF7A60` with a `#151A1D` numeral; cluster `#89A2FF` with `#151A1D`.
    - The board background is paper. Space Grotesk 600 was removed (500 and 700 only).
12. **Shared signatures.**
    - Local contour and halftone code was deleted.
    - S6 and S7 now come from `signatures.js`.
    - The feature seed changed from `foil` to the city slug `ghent`.
    - The cover's per-square dot matrix was replaced by the spec halftone. The plate caption was shortened to make room.
13. **Labels.**
    - All three OG cards carry the boxed `ILLUSTRATIVE · DEMO DATA` flag.
    - The shop card's evidence labels are dated ("Editor checked · 03 Sep 2026", "Owner reported · 12 Oct 2026") on two-line rows.
    - "city-level location" became "demo data", because D01 is now an exact-precision demo shop.
14. All 8 social screenshots were re-shot and re-verified at exact sizes.

## Limitations (honest)
- These are HTML prototypes, not the production renderer. FR-040/041 require server-generated image bytes (Satori/`ImageResponse` with embedded TTF), and that pipeline is not built yet.
- The basemap is the fictional illustration from Concept A. Production uses licensed tiles or a style with real attribution, and must check that tile terms allow social reuse.
- The halftone density derives from demo marker positions on the illustrative plate; the generator bandwidth is 11 UI px.
- Instagram safe areas (250px) and Reddit/chat crop behaviour are working conventions that change by client. The crop board assumes centre crops.
- Fixture 05's owner-reported foil has no date in the shared fixtures, so the feature shows "Owner reported" without a date rather than inventing one.
- Not tested: real Instagram upload compression, colour-profile handling (sRGB assumed), or a user test of scroll-stopping impact.
