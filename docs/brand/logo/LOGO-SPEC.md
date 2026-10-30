# Logo Spec: Mark 1 "Sheet Point"

**Status:** Preferred logo direction approved by the owner on 2026-10-29, "subject to final visual validation". This file and `logo-board.html` are that validation evidence. The final sign-off is still the owner's. The name is a working name, not trademark-cleared (Gate C).
**Board:** `logo-board.html` (append `?theme=dark` for dark; `?view=nav1440|nav390|favicon` for single views) → screenshots in `docs/brand/screenshots/logo/`.

## 1. Idea
An ink **press sheet** with true **crop marks**: separate ticks that sit on the sheet's edge lines, outside the trim, and never touch it. The sheet doubles as a **map tile**. One **location point** marks the shop. Print × place, with no stock pin, no printer clip-art and no Lucide glyph.

**Point colour rule:** the point is **always `#C2381F`**. That covers light and dark themes; paper, ink and vermilion grounds; favicons; and every export. It is a fixed brand colour (owner instruction, DESIGN-TOKENS §6), not the theme-switching `--vermillion-ink` token, which becomes `#FF7A60` in dark UI. The only exception is the one-colour (mono) variants, where the point is knocked out rather than recoloured, for single-colour reproduction. Every file in this folder follows the rule (checked 2026-10-30).

## 2. Construction (master, 64-unit grid)
| Element | Geometry |
|---|---|
| Sheet | 32 × 32 at (16, 16), half the canvas |
| Crop marks | 8 ticks, each 10 × 3, flush with the sheet's edge lines, 4 units outside the trim |
| Point | Circle r 5 (31% of the sheet) centred at (36, 29), which is (0.625, 0.406) of the sheet: inside, off-centre, away from the corner |
| Clear space | ≥ one tick length (10 units) beyond the tick ends |
| Colour | Sheet and ticks `#192126` (ink); point per the point colour rule (§1) |

The point position is deliberate. Centred, it reads as a camera "REC" dot. On the corner, it reads as an app-notification badge (see the board's misread check and don'ts).

## 3. Pixel-hinted variants
| Size | File | Geometry |
|---|---|---|
| ≥ 64px | `psa-mark.svg` | master (integer geometry, so pixel-exact at 64px) |
| 32px | `psa-mark-32.svg` | sheet 16 at (8, 8); ticks 5 × 2; gap 2; point = 5 × 5 pixel disc at (16–20, 12–16); `crispEdges` |
| 16px | `psa-mark-16.svg` | sheet 10 at (3, 3); ticks 2 × 1; gap 1; point 3 × 3 px at (8, 6); `crispEdges` |
| Tab icon | `favicon.svg` | 16px geometry. Paper sheet and ticks under `prefers-color-scheme: dark`; the point does not change (§1). |

**16px choice.** Two candidates were rendered:
- 16A: 8px sheet, 2px ticks, 2px point.
- 16B: 10px sheet, 2px ticks, 3px point.

16A was too light to hold a browser tab. **16B was chosen**: the sheet has weight, the ticks stay readable as separate ticks, and the point is visible on ink. A paper "halo" ring around the point was also tried and **rejected**, because it reads as a REC button or target.

Never downscale the master below 64px when a hinted file exists.

## 4. Colourways and files
| Colourway | Use | Files |
|---|---|---|
| Full colour | Default on paper and light grounds | `psa-mark.svg`, `png/psa-mark-{16,32,48,64,180,192,512}.png` (transparent RGBA) |
| Mono ink | One-colour print, embossing, fax | `psa-mark-mono-ink.svg`, `png/psa-mark-mono-ink-512.png` (point knocked out) |
| Mono paper | One colour on dark grounds | `psa-mark-mono-paper.svg` |
| Reversed | Ink and vermilion grounds: paper sheet and ticks (point per §1) | `psa-mark-reversed.svg`, `png/psa-mark-reversed-{64,512}.png` |
| Favicon fallback | Browsers without SVG favicons; visible on light and dark tabs | `png/psa-favicon-tile-{16,32}.png` (hinted mark on an opaque paper tile) |
| App icons | iOS/Android fill transparency with black, so these are opaque paper tiles | `png/psa-app-icon-{180,192,512}.png` |
| Lockups | Horizontal, reversed, stacked (with attribution) | `png/psa-lockup-horizontal.png`, `-horizontal-reversed.png`, `-stacked.png` |

PNGs are produced by `export-png.mjs` (Playwright + installed Chrome, `omitBackground`). The script verifies every file's size, colour type (6 = RGBA for transparent files) and corner alpha (0). The last run passed all 18 files.

## 5. Lockups
- **Wordmark:** "Print Shop Atlas", Space Grotesk 700, −0.02em, mixed case.
- **Horizontal:** symbol box = 1.62 × font size, so the sheet lines up with the cap height. The gap is 0.32 × font size.
- **Stacked:** symbol box = 2.4 × font size, centred above the wordmark.
- **Attribution:** "A project by PREPTA" sits under the wordmark only when the wordmark is ≥ 32px. That keeps the attribution ≥ 13px and its cap height ≤ 40% of the wordmark's. Text only, never before or above the product name, never a PREPTA logo.
- **In navigation:** always **`psa-mark-32`** (pixel-hinted, rendered at 32 × 32):
  - desktop: with a 20px wordmark;
  - mobile: with an 18px wordmark;
  - no attribution in the nav (the footer carries it);
  - never a downscaled master.
  See `screenshots/logo/nav-1440.png` and `nav-390.png`.
- **Minimum:** horizontal lockup ≥ 120px wide; symbol alone ≥ 16px using the 16px file.

## 6. Do / don't
**Do:** keep the ticks separate and collinear with the sheet's edges. Keep the point inside the sheet at its fixed position. Use the reversed version on ink and vermilion. On busy maps, use the paper brand chip, and never cover provider attribution.

**Don't:**
- join the ticks into corner brackets (it becomes a viewfinder);
- move the point to the corner (badge), centre it (REC), ring it (target), or recolour it;
- round the sheet (app tile) or outline it;
- rotate or skew it;
- add text lines or decoration (document icon);
- put it on map markers or replace a tile provider's credits.

## 7. Validation results (browser-rendered, 2026-10-29)
| Owner condition | Result | Evidence |
|---|---|---|
| Contemporary, premium, distinctive; not a generic printing logo | Flat geometry, no clip-art presses or pins, a single precise accent | `board-1440.png` §1, §4 |
| Crop marks and point recognisable at 16/32/64 | 16 and 32 hinted, 64 pixel-exact; 8× zooms show crisp separate ticks and a clear point | `favicon-tabs-zoom.png`, board §2 |
| Works without the wordmark (favicon, avatar, map branding) | Browser tabs (light and dark), circle avatars (paper/ink/vermilion), map corner chip | board §5 |
| Full colour, mono, reversed, transparent | All exported; transparency verified by script | board §3, `png/` |
| Optically balanced; not a PDF crop tool or editor | Point at (0.625, 0.406). Misread check against crop tool, viewfinder, document, REC and badge. This is Claude's design analysis, **not a user test**. | board §1, §6 |
| `#C2381F` accent | Point colour rule (§1) holds in every colourway and theme. Mono knocks the point out. | all files; `board-1440-dark.png` |
| Wordmark tested in desktop nav, mobile nav, social | `nav-1440.png`, `nav-390.png`, IG cover and OG cards (`docs/brand/screenshots/social/`) | board §5 |
| Real browser previews, light and dark | `board-1440.png`, `board-1440-dark.png` | — |

**Remaining weaknesses (honest):**
- "Square + dot" is a simple form. Its distinctiveness rests on the crop marks plus the fixed point position, and a trademark search has to confirm it (Gate C).
- At 16px the ticks are 2px. They read as "a framed square", and only print-literate viewers will name them as crop marks.
- `favicon.svg`'s dark adaptation depends on the browser supporting SVG favicons with media queries. The paper-tile PNGs are the fallback.
- Lockup SVGs with outlined text are not produced yet (the PNGs render live fonts). Generate them with fonttools when the brand ships.
