# Social, share and preview assets: screenshot review

**Source:** `docs/brand/validation/social/social.html`. One file. `?asset=<name>`; with no parameter it shows a scaled board.
**Status:** ILLUSTRATIVE · DEMO DATA. Fictional `Demo …` fixtures: positions are synthetic demo points, no street addresses, no contact data.
**Map:** the landing's street-level `plate-ghent.svg` (OpenStreetMap data, © OpenStreetMap contributors, ODbL 1.0). It is copied in with the Ghent fixtures from `landing/data/shops-demo.geojson` by `sync-plate.mjs`, so the social assets show the same geography and demo positions as the landing. Every asset that shows the plate prints "© OpenStreetMap contributors".
**Tokens:**
- Values come from `docs/brand/DESIGN-TOKENS.md`, inlined. Dark plates use the dark `--map-*` and dark marker tokens.
- Space Grotesk 500/700 only.
- S6 and S7 come from `docs/brand/system/signatures.js`.
- Copy follows `docs/brand/COPY.md` §10.
**Rendered:** 2026-10-30, installed Google Chrome via Playwright 1.56.1.

## Re-shoot (run from the repo root; needs network for fonts)
```sh
node docs/brand/validation/social/sync-plate.mjs            # re-copy plate-ghent.svg + Ghent fixtures from the landing
F="file://$PWD/docs/brand/validation/social/social.html"; O="$PWD/docs/brand/screenshots/social"
cd "$(mktemp -d)"                                            # keeps npx files out of the repo
pw(){ npx -y playwright@1.56.1 screenshot --channel=chrome "$@" --wait-for-timeout=2500; }
for a in ig-cover:1080,1350 ig-feature:1080,1350 story:1080,1920 story-guides:1080,1920 \
         share-d01-4x5:1080,1350 share-d01-story:1080,1920 share-d01-story-guides:1080,1920 \
         share-d10-4x5:1080,1350 share-d10-story:1080,1920 og-home:1200,630 og-city:1200,630 og-shop:1200,630; do
  n=${a%%:*}; v=${a##*:}; pw --viewport-size=$v "$F?asset=$n" "$O/$n-${v/,/x}.png"; done
pw --full-page --viewport-size=1700,900 "$F?asset=preview-board" "$O/preview-crop-board.png"
python3 -c "import struct,glob,re;[print(f,struct.unpack('>II',open(f,'rb').read(24)[16:24]),'ok' if not re.search(r'(\d+)x(\d+)\.png$',f) or struct.unpack('>II',open(f,'rb').read(24)[16:24])==tuple(map(int,re.search(r'(\d+)x(\d+)\.png$',f).groups())) else 'SIZE MISMATCH') for f in sorted(glob.glob('$O/*.png'))]"
```

## Screenshots (exact sizes, verified)
| File | What | Size |
|---|---|---|
| `ig-cover-1080x1350.png` | The Print Map No. 01, Vermilion field | 1080×1350 |
| `ig-feature-1080x1350.png` | Finishing Finder: Foil, Ink plate | 1080×1350 |
| `story-1080x1920.png`, `story-guides-…` | Ghent story / Reel cover (+ safe areas and 4:5 grid crop) | 1080×1920 |
| `share-d01-4x5-1080x1350.png` | **Shop share, D01 (exact)**: "Listed on Print Shop Atlas" | 1080×1350 |
| `share-d01-story-1080x1920.png`, `share-d01-story-guides-…` | D01 share story (+ safe areas and **sticker zone**) | 1080×1920 |
| `share-d10-4x5-1080x1350.png` | **Shop share, D10 (city-level)** | 1080×1350 |
| `share-d10-story-1080x1920.png` | D10 share story | 1080×1920 |
| `og-home-1200x630.png`, `og-city-…`, `og-shop-…` | Open Graph cards | 1200×630 |
| `preview-crop-board.png` | each OG at full size, 4:3 and 1:1 centre crops | 1700×1326 |

## What this round (D-025 P1) changed
- **Shop share templates** ("Listed on Print Shop Atlas", 4:5 and 9:16):
  - The shop name is the hero, with city and capabilities.
  - Evidence labels are truthful and dated (Editor checked · 03 Sep 2026, Owner reported · 12 Oct 2026).
  - D01 shows its separate "Owner claimed · since 14 Aug 2026" and "Capabilities reviewed: 1 of 5" lines (FR-029).
  - **D10 is city-level:** "Ghent · exact location not public". It shows only the system's **dashed approximate marker** (atlas.css `.marker--approx`: dashed outline, no notch) at the Ghent reference point (3.725, 51.054). The inset is at city scale, so it implies no street position. **No pin and no area circle** (ADR-0005 revised: a circle's size would imply precision we don't have). Its only capability is Digital, *Not confirmed* (imported 01 Aug 2026).
  - Story **sticker zone** at y 1340–1486 is kept empty in the clean file and marked in the guides file.
  - Attribution is small ("A project by PREPTA").
- **Identical markers on city/promo assets.** No vermilion "01" highlight anywhere. The cover, story and city/home OG markers are also **unnumbered**: numbers are list positions, and without a list they read as ranks. The feature keeps "05"/"01" because they key its list rows. The shop OG shows only that shop's own marker.
- **Disclosures ≥ 26px** on 1080-wide artboards: ILLUSTRATIVE · DEMO DATA, "Counts from demo fixtures", the OSM credit. OG cards (1200-wide, shown at about 0.4×) use 18–20px, up from 14–17px. (This round first set "A project by PREPTA" at the disclosure size too; the code review caught it, see below.)
- **Copy:** "3 shops print offset or digital in-house"; "10 demo shops listed" (9 pins + 1 city-level approximate marker, so "mapped" would overstate it).
- **Street-level map:**
  - All Ghent plates use the OSM plate with Web Mercator positions from the landing fixtures.
  - Cover and story views are fitted so **every exact shop is visible**. The cover plate became near-square (546×528) beside a data column.
  - OSM labels are hidden in close insets and OG backgrounds, where they would scale up to about 40px.
  - OG views are capped at the plate width (no empty map edges).

## Fix, 2026-10-30: ADR-0005 revised (flagged by the profile builder)
The dashed 2 km "city-level area" circle was removed from **every** asset that drew it. That was the D10 share 4:5 and story, but also the cover, story, story-guides and the home/city OG cards, which had drawn it for D10 too.
- They now show only the dashed approximate marker at the Ghent reference point.
- Captions read "Dashed marker: a shop shown at city level, not its address" (cover) and "dashed marker: city level" (story). The alt text was updated.
- The `.area` CSS and `AREA_R` were deleted.
- Re-shot at exact sizes: `share-d10-4x5`, `share-d10-story`, `ig-cover`, `story`, `story-guides`, `og-home`, `og-city`, `preview-crop-board`, plus the logo boards that embed the cover.

## Fix, 2026-10-30: after the independent D-025 re-review
- **No rank-like numbers on shop assets.** "No. 001 · Ghent" read as "#1 in Ghent", so the share templates now say "Print shop · Ghent" and the shop OG says "Ghent · demo data". Catalogue numbers stay on profiles. The series titles ("The Print Map — No. 01") are issue numbers and stay.
- **D10 share card:** the negative line "No in-house capability confirmed yet" is gone. The capability row already says *Not confirmed* with its evidence label.
- **Disclosure sizes:** the OSM credit and the precision line in share insets are 26px (were 20–22), the story credit is 26px (was 22), and the OG map credit is 20px (was 16).
- "Find us on / Print Shop Atlas" breaks before the product name instead of leaving "Atlas" alone.
- `social.html` was re-synced from the rebuilt `plate-ghent.svg` (`sync-plate.mjs`). All 12 artboards and the crop board were re-shot at exact sizes.

## Fix, 2026-10-30: code review (PREPTA credit hierarchy)
- **Problem:** the P1 round set "A project by PREPTA" at the 26px disclosure size in uppercase mono, about 80–90% of the wordmark's cap height. BRAND-DECISION §6 and DESIGN-TOKENS §6 allow ≤ 40%, after the product name.
- **Fix:** `credit()` now sets the credit in Plex Sans, sentence case, at `floor(0.4 × wordmark size)`, right of or below the wordmark. Wordmarks grew where the credit would otherwise fall under 12px:

  | Artboard | Wordmark | Credit |
  |---|---|---|
  | IG cover and feature | 56 | 22px |
  | Story | 36, inside the profile-grid crop | 14px |
  | Share cards ("Find us on Print Shop Atlas") | 56 | 22px |
  | OG home | 44 | 17px |
  | OG city and shop | 30 | 12px |

- **Layout:**
  - On og-shop the ILLUSTRATIVE flag moved beside the eyebrow.
  - On og-city the counts note and the flag moved under the stats line.
  - Dead cobalt `.cl` CSS and the unused `SHARE.note` branches were removed.
- **Re-shot:** all 12 artboards and the crop board, at exact sizes.

## Earlier rounds
- Fix pass 2026-10-30: tokens only; shared S6/S7; dated OG labels; D01 wording.
- First build 2026-10-29: crop marks, palette rebalancing, crop-safe OG cards.

## Contrast (all pairs already listed for `contrast.mjs`; nothing new this round)
| Pair | Ratio | Use |
|---|---|---|
| paper / `#C2381F` | 4.93:1 | "Listed on Print Shop Atlas" band, Vermilion field text |
| ink / paper · muted / paper | 14.86 · 5.59:1 | share templates |
| white / `#2B52CE` | 6.56:1 | sticker-zone label (guides file only) |
| `#151A1D` on `#F7F4ED` / `#FF7A60` / `#89A2FF` | 15.97 / 6.85 / 7.25:1 | dark-plate marker numerals and counts |

## Limitations (honest)
- These are HTML prototypes, not the production renderer. FR-040/041 need server image bytes (Satori/`ImageResponse` with embedded TTF), which are not built yet.
- Demo positions are synthetic points on real OSM geography (labelled ILLUSTRATIVE · DEMO DATA). The plate is a synced copy: re-run `sync-plate.mjs` whenever the landing rebuilds it.
- Halftone density uses the 9 exact shops only. D10 has no exact point.
- Instagram safe areas, sticker sizes and Reddit/chat crop behaviour are working conventions that change by client.
- No user test of scroll-stopping impact or share uptake.
