# Social and preview assets: screenshot review

**Source:** `docs/brand/validation/social/social.html`. One file. `?asset=ig-cover|ig-feature|story|story-guides|og-home|og-city|og-shop|preview-board`; with no parameter it shows a scaled board.
**Status:** ILLUSTRATIVE · DEMO DATA. Fictional `Demo …` fixtures, city-level, no contact data. Every number carries "Counts from demo fixtures".
**Tokens:** `docs/brand/DESIGN-TOKENS.md`. No shared `atlas.css` existed when this was built, so the values are inlined. Copy templates follow `docs/brand/COPY.md` §10.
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
- catalogue numbers (S5), seeded contour field (S6, `ghent` / `foil` seeds);
- halftone density from real fixture counts per plate square (S7, cover).

## Contrast (computed)
| Pair | Ratio | Use |
|---|---|---|
| paper / `#C2381F` | 4.93:1 | all text on the Vermilion field |
| ink / `#C2381F` | 3.01:1 | display only (the 262px "?") |
| paper / ink | 14.86:1 | Ink plate text |
| `#BAC5CB` / ink | 9.28:1 | secondary text on Ink plate |
| `#EC5037` / ink | 4.48:1 | display only (≥ 66px headlines) |
| muted / panel | 6.09:1 | OG shop card secondary text |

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

## Limitations (honest)
- These are HTML prototypes, not the production renderer. FR-040/041 require server-generated image bytes (Satori/`ImageResponse` with embedded TTF), and that pipeline is not built yet.
- The basemap is the fictional illustration from Concept A. Production uses licensed tiles or a style with real attribution, and must check that tile terms allow social reuse.
- Halftone counts derive from demo marker positions on the illustrative plate.
- Instagram safe areas (250px) and Reddit/chat crop behaviour are working conventions that change by client. The crop board assumes centre crops.
- Fixture 05's owner-reported foil has no date in the shared fixtures, so the feature shows "Owner reported" without a date rather than inventing one.
- Not tested: real Instagram upload compression, colour-profile handling (sRGB assumed), or a user test of scroll-stopping impact.
