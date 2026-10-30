# Logo validation: screenshot review

**Board:** `docs/brand/logo/logo-board.html` · **Spec:** `docs/brand/logo/LOGO-SPEC.md` · **Rendered:** 2026-10-29 with installed Google Chrome via Playwright 1.56.1.

## Reproduce
```sh
cd <scratch dir>   # keeps npx output out of the repo
L="file://$REPO/docs/brand/logo/logo-board.html"; O="$REPO/docs/brand/screenshots/logo"
pw(){ npx -y playwright@1.56.1 screenshot --channel=chrome "$@"; }
pw --full-page --viewport-size=1440,900  --wait-for-timeout=3000 "$L"                "$O/board-1440.png"
pw --full-page --viewport-size=1440,900  --wait-for-timeout=3000 "$L?theme=dark"     "$O/board-1440-dark.png"
pw             --viewport-size=1440,144  --wait-for-timeout=2000 "$L?view=nav1440"   "$O/nav-1440.png"
pw --full-page --viewport-size=390,300   --wait-for-timeout=2000 "$L?view=nav390"    "$O/nav-390.png"
pw             --viewport-size=1100,620  --wait-for-timeout=2200 "$L?view=favicon"   "$O/favicon-tabs-zoom.png"
# Transparent PNG exports (verifies size, colour type, corner alpha; exit 1 on failure):
PW_DIR=<dir with node_modules/playwright-core> node docs/brand/logo/export-png.mjs
```

## Screenshots (signature and IHDR size checked by script)
| File | Viewport | Size |
|---|---|---|
| `board-1440.png` | 1440×900, full page | 1440×5156 |
| `board-1440-dark.png` | same, `?theme=dark` | 1440×5156 |
| `nav-1440.png` | 1440×144 | 1440×144 |
| `nav-390.png` | 390, full page | 390×362 |
| `favicon-tabs-zoom.png` | 1100×620 | 1100×620 |

Exports: 18 PNGs in `docs/brand/logo/png/`. `export-png.mjs` exit 0:
- marks are RGBA with a transparent corner;
- tiles and app icons are opaque;
- every size is exact.

## Iterations (issue in render → fix)
1. A paper halo ring around the point read as a REC button or target → plain point.
2. The 16px candidate with an 8px sheet was too light for a tab → 10px sheet (16B).
3. A point near the top-right corner read as a notification badge → moved inside to (0.625, 0.406).
4. The 32px point rendered as an antialiased blob → 5 × 5 pixel disc.
5. The 16px point sat at a symmetric 2/2 corner margin → (8, 6), giving a 3px top and 2px right margin, matching the master's proportions.
6. Construction labels overlapped the mark and the clear-space box was too tight → leader-line callouts; clear space = one tick length.
7. The "corner point" don't-tile showed a stray knockout → explicit geometry.
8. The map-corner marker collided with the brand chip → moved.
9. The social-asset iframe stayed blank in full-page capture (lazy, file://) → the exported IG cover PNG is used instead.
10. Dark theme: labels on paper tiles were faint → explicit label colours.
11. The `nav390` view overflowed by its padding → no padding; phones stacked.
12. Nav lockups used the downscaled master (soft 1.5px ticks) → the hinted 32px file.
13. Transparent ink PNGs vanish on dark browser tabs → added the opaque `psa-favicon-tile-{16,32}.png` fallbacks.

**Fix pass, 2026-10-30 (after the two-axis review):**

14. The logo point is now a literal `#C2381F` in the board (`--point`), never the theme-switching `--vermillion-ink`. A grep confirms every coloured SVG file uses `#C2381F`; `favicon.svg`'s dark media query recolours only the sheet and ticks.
15. Token-only labels: the ink-tile label is `#BAC5CB` and the vermilion-tile label `#F7F4ED` (was `#E6E2D8`). The map brand chip is Space Grotesk 700 (was 600).
16. The browser-tab mock keeps Chrome's UI greys on purpose, so the favicon shows in its real context. A comment in the CSS marks them as non-brand.
17. LOGO-SPEC states the point colour rule once (§1) and names `psa-mark-32` as the navigation file (§5).
18. Boards were re-shot in light and dark. `export-png.mjs` was re-run: exit 0, 18/18 verified. Geometry and colours are unchanged.

## Limitations (honest)
- The board is a validation sheet, not production code. Fonts load from Google Fonts for the preview; production self-hosts them.
- Dark-tab favicon behaviour is simulated by drawing the paper variant. Real behaviour depends on the browser's SVG favicon and media-query support.
- No trademark or similarity search was done (Gate C, counsel).
- **The misread check (board §6) is Claude's design analysis, not a user test.** It compares the mark against schematic silhouettes we drew ourselves. Recognisability and the "not a PDF tool or editor" verdict are judged by render and reasoning only. A 5-second test with print buyers is recommended before launch.
