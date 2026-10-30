# Logo validation: screenshot review

**Sources:**
- `docs/brand/logo/logo-board.html`: construction, responsive ladder, colourways, lockups, contexts, misread check, don'ts.
- `favicon-compare.html` + `favicon-compare.mjs`: tickless vs ticked in simulated tabs.
- `favicon-test.html`: the real browser tab.
- `export-png.mjs`: the PNG set.

**Spec:** `docs/brand/logo/LOGO-SPEC.md`.
**Rendered:** 2026-10-30, installed Google Chrome via Playwright 1.56.1 / playwright-core.

## Re-shoot (run from the repo root; PW_DIR = a folder with node_modules/playwright-core)
```sh
PW_DIR=<dir> node docs/brand/logo/export-png.mjs        # 21 PNGs: size, colour type, corner alpha verified; exit 1 on failure
PW_DIR=<dir> node docs/brand/logo/favicon-compare.mjs   # 24 icon captures (16/20/24/32 device px, light/dark) + strips + board; verifies sizes
L="file://$PWD/docs/brand/logo/logo-board.html"; O="$PWD/docs/brand/screenshots/logo"; cd "$(mktemp -d)"
pw(){ npx -y playwright@1.56.1 screenshot --channel=chrome "$@"; }
pw --full-page --viewport-size=1440,900 --wait-for-timeout=3000 "$L"              "$O/board-1440.png"
pw --full-page --viewport-size=1440,900 --wait-for-timeout=3000 "$L?theme=dark"   "$O/board-1440-dark.png"
pw             --viewport-size=1440,144 --wait-for-timeout=2000 "$L?view=nav1440" "$O/nav-1440.png"
pw --full-page --viewport-size=390,300  --wait-for-timeout=2000 "$L?view=nav390"  "$O/nav-390.png"
pw --full-page --viewport-size=1100,620 --wait-for-timeout=2200 "$L?view=favicon" "$O/favicon-tabs-zoom.png"
pw --full-page --viewport-size=1280,900 --wait-for-timeout=2500 "file://$OLDPWD/docs/brand/logo/favicon-test.html" "$O/favicon-test-page.png"
```
The board embeds `screenshots/social/ig-cover-1080x1350.png`, so re-shoot the board after the social assets.

## Screenshots (signature and size checked)
| File | Size |
|---|---|
| `board-1440.png`, `board-1440-dark.png` | 1440×5669 |
| `favicon-compare-board.png` | 1500×1948 |
| `compare/icon-{ticked,tickless,png}-{light,dark}-{1,1.25,1.5,2}x.png` (24 files) | 16 / 20 / 24 / 32 device px, verified by the script |
| `compare/strip-{light,dark}-{1,1.25,1.5,2}x.png` | simulated tab strips at 1:1 device pixels |
| `favicon-test-page.png` | 1280×1301 |
| `favicon-tabs-zoom.png` · `nav-1440.png` · `nav-390.png` | 1100×620 · 1440×144 · 390×362 |

## D-025 round: "Tickless at ≤ 24px" (owner choice)
1. **Candidates rendered at real DPRs.** Four tickless options were drawn at 16 CSS px with DPR 1/1.25/1.5/2 in light and dark:
   - square point;
   - round point, full-bleed sheet;
   - round point, inset sheet;
   - pixel disc.

   **Chosen: full-bleed sheet + round point at master proportions.**
   - The sheet edges sit on whole pixels at every ratio, so they stay crisp.
   - The round point still reads as "location".
   - The inset version went grey at 1.25×/1.5×. The pixel disc read as a "+". The square point read as square-in-square.
2. **Comparison board.** Ticked 16 (superseded) vs tickless `favicon.svg` vs PNG fallback, at 16/20/24/32 device px, light and dark. Each icon is drawn isolated at the origin, so layout half-pixels don't fake blur, on the active-tab colour.
   - Under an emulated dark colour scheme, `favicon.svg`'s own media query switched the sheet to paper; the point stayed `#C2381F`.
   - Verdict: tickless is clearer at 16/20/24, and the two are equal at 32.
3. **Files.**
   - New: `psa-mark-small.svg`, `-small-24.svg`, `-small-reversed.svg`, hinted `psa-mark-48.svg`.
   - `favicon.svg` is now the small mark.
   - The PNG set keeps the paths other pages already link to (`psa-favicon-tile-16/32`, `psa-app-icon-180/192/512`) and adds `psa-favicon-tile-48.png` and `psa-social-avatar-512.png`.
   - The ticked 16 files moved to `superseded/`, for the comparison only.
4. **Board updates:**
   - responsive ladder (16/24 small → 32/48 hinted → master);
   - tab mocks, the map brand chip and the 13px lockup use the small mark;
   - a second misread row tests the small mark against a notification badge, a generic app icon, a flag-like symbol and a "stop" square.
5. **Board view fix:** the content is now wrapped in `<main>` (an outside a11y edit), so the single-view CSS was updated to work with that structure.

## Fix, 2026-10-30: after the independent D-025 re-review
- **Dark tabs kept the ink square.** `favicon.svg` used to flip the sheet to paper under a dark colour scheme, so the ink square was lost (owner requirement 3). Under dark it now shows the paper-tile composition of the PNG fallbacks: paper tile, ink sheet inset 2px, point. Light UI keeps the full-bleed sheet.
- **No ticks in the tab at 2×.** `psa-favicon-tile-32.png` had crop marks, and browsers use it for the 16 CSS px tab at 2×. It is now the 16 tile at 2× (tickless 24-grid sheet, inset 4px). `psa-favicon-tile-48.png` keeps its ticks.
- Re-run: `export-png.mjs` exit 0 (only `psa-favicon-tile-32.png` changed) and `favicon-compare.mjs` exit 0 (24 captures size-verified, board re-composed).

## Earlier rounds
- 2026-10-29 first validation: halo ring rejected, 16B chosen, point moved inside, pixel-disc 32, tile fallbacks.
- 2026-10-30 fix pass: point literal `#C2381F`, token-only labels, brand chip 700.

## Limitations (honest)
- **Headless Chrome can't capture the browser's native tab UI.** The tab strips are Chrome-like simulations that render the real icon files at real device-pixel ratios. `favicon-test.html` is the real-tab check for the owner: serve it over HTTP, switch the OS theme and scaling, and use its buttons to swap variants live.
- **The misread checks (board §6, both rows) are Claude's design analysis of schematic silhouettes, not a user test.** A 5-second test with print buyers is recommended before launch.
- PNG fallbacks at 1.25×/1.5× are downscaled 32px tiles, which blur, as any PNG favicon does. SVG-capable browsers use `favicon.svg`.
- No trademark or similarity search was done (Gate C, counsel).
