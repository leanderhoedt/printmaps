# Globe: static validation design (ticket 09)

**Status:** design for the owner's visual approval (D-084 §10). Not app code: nothing in `app/`, `components/`, `lib/` or
`db/` changed. Ticket 09 implements whatever the owner approves.
**Every count on these screens is synthetic.** The screens say so in the top bar ("Synthetic counts for design review ·
not real data") and on each count line. No real shop, listing or position is shown.

The page is the Explore screen zoomed out: the same header, search row, results panel (bottom sheet on phones, side
panel in landscape) and map as the live app, with the map drawn as a globe in the Printed Atlas style. It is a real
MapLibre GL JS 6.15 map (`projection` "vertical-perspective", easing into Mercator), not a picture.

## Look at it

```sh
node docs/brand/validation/globe/capture.mjs --serve
# open http://127.0.0.1:8797/docs/brand/validation/globe/index.html?view=world
#   views: world · region · country · transition     theme: add &theme=dark (default: the system setting)
node docs/brand/validation/globe/capture.mjs          # rewrites the 24 screenshots in shots/
```

The capture uses the installed Chrome through Playwright (as `pnpm test:e2e` does), WebGL through SwiftShader,
`prefers-reduced-motion: reduce`, device scale 1. It serves only `docs/brand/`, `app/fonts/` and MapLibre's `dist/`
folder on 127.0.0.1 (`../explore-panel/serve.mjs`), and makes no other request. The last run wrote 24 screenshots and
exited 0, with no page or console error.

## Screenshots (`shots/`, named view-viewport-theme)

Each view exists at `1440x900` (desktop), `390x844` (phone portrait) and `844x390` (phone landscape), in `light` and
`dark`: 24 files.

| View | What it shows | §10 items |
|---|---|---|
| `world-*` | The whole globe. Country totals as tags (ink count block + name) on the Americas. On desktop and landscape, Europe's crowded countries as a column of callouts with hairline leaders beside the globe; on phone portrait, Europe as one regional total ("Europe · 9 countries", 114). **Keyboard focus** on Belgium's total (desktop, landscape) or on the Europe total (phone), with Belgium's row highlighted in the panel's list. Panel: "The world", 195 print shops in 14 countries (total), the note "This view is too wide to list shops", and every country total as a button list. Hairline neatline on the globe's limb, 15° graticule, paper around the globe. | World globe · world-level country counts · region aggregate where useful · keyboard-accessible equivalent (the list) · focus state · no starfield, no atmosphere, no flags · light/dark · 3 viewports |
| `region-*` | Western Europe on the globe (zoom 3.5–3.8), with the filter **Foil** applied. Each tag reads filtered / total ("14 /38 Belgium"); Ireland's empty block reads 0 /3. Desktop: the pointer rests on Belgium's total, its outline is inked and an ink tooltip says "Open Belgium · 14 of 38 with Foil". Phone and landscape: Belgium's total just tapped (vermilion block). Panel: breadcrumb World › Europe, the neutral heading "In this view", a ledger with the filtered count (Filtered) above the unfiltered total (Total), a legend for the tags, and the countries in view as a list. | Intermediate regional view · filtered vs total counts · a clicked country count · multi-country viewport · too-broad view (totals, no shop list) |
| `country-*` | Belgium after its total was chosen: the flat map (Mercator), Belgium outlined, city clusters (ink circles with real counts, merged where they would touch, as the live map clusters) and single shop markers (S1); the neighbours' totals at the edges (Netherlands 21, France 12, Luxembourg 4, Germany 9 on desktop). Panel: breadcrumb World › Europe › Belgium, "Belgium", 38 in total and all 38 in view, Belgium's three regions as totals, then the start of the shop list sorted by name. | Country view · country/region aggregates · individual markers · the click's result · map/list kept in step (numbers on markers = list positions) |
| `transition-*` | A board of five live stills from one continuous zoom: 01 World (globe), 02 Europe (globe), 03 Benelux (globe easing to flat, zoom 4.5–6.5), 04 Belgium (flat, clusters), 05 Ghent (flat, single markers, below the street-tile zoom). Under them the notes: choosing a total (one camera move, about 1.2 s), **reduced motion** (jumps, no flight, no easing of the projection, never an idle spin), what loads (the world sheet only below zoom 11; street tiles from zoom 11), keyboard. Phones show the reduced-motion note; landscape shows the first two notes. | Transition to the existing flat map · reduced-motion note · street tiles not requested below their zoom |

## §10 checklist

| §10 item | Where |
|---|---|
| Ivory/ink/vermilion identity, Sheet Point icon, brand type and cartography | All screens: tokens from `../../system/atlas.css` only, the 32px Sheet Point lockup, Space Grotesk / IBM Plex from the app's own font files, the existing map tokens and dotted borders. |
| Light and dark | Every view, both themes (`*-light`, `*-dark`). |
| No starfield, no glowing atmosphere, no flag pills, no StartupMap clone | MapLibre's atmosphere is off (`sky: { "atmosphere-blend": 0 }`); the space around the globe is the page's paper; totals are text tags in the marker family, never flags. |
| World-level country counts | `world-*` (14 countries on desktop and landscape; Americas + Europe's total on phone portrait). |
| Country/region-level aggregates where useful | `world-390x844-*` (Europe), `country-*` (city clusters, Belgium's regions in the panel). |
| Individual shop markers at suitable zoom levels | `country-*` (single markers), `transition-*` frame 05. |
| Smooth globe-to-flat transition | `transition-*` as stills and timings. **Not an animation:** a screenshot cannot show motion; the board states the projection range and the timing. |
| Clicking a country count to explore that country | `region-*` (Belgium's total under the pointer or just tapped, with what it does) → `country-*`. |
| Keyboard-accessible equivalent navigation | `world-*` focus ring; every total is a button on the map and a row in the panel's list; the breadcrumb goes back up. |
| Reduced-motion behaviour | `transition-*` note (a design statement; the screenshots are taken with reduced motion on). |
| Stable map/list synchronisation | `world-*` (focused tag ↔ highlighted row), `region-*` (Belgium ↔ its row), `country-*` (marker numbers = list positions). |
| Filtered vs total counts | `region-*` tags and ledger. |
| Desktop, mobile portrait, mobile landscape | Every view at 1440×900, 390×844, 844×390. |
| Clearly labelled synthetic counts | Top bar on every screen, "· synthetic" on the count lines. |

**Not shown, and why:** the antimeridian, Alaska and Hawaii, polar areas and countries outside the tile region are
behaviours (where the camera may go, what loads), not separate visual states in §10's "Show" list; they look like the
world view turned elsewhere. Say if you want a still of any of them. The country view's street detail (zoom 11 and
over) is the existing approved flat map and is not redrawn here.

## Data, sources and licences

| Data | Source | Licence |
|---|---|---|
| `data/world-countries.geojson` (178 KB, 177 countries) and `data/world-borders.geojson` (71 KB, 331 lines) | Natural Earth **1:110m**, release **v5.1.2**, from the GitHub mirror `nvkelso/natural-earth-vector` at tag `v5.1.2`, folder `geojson/` (`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/<file>`), downloaded 2026-11-30 into an empty scratch folder outside the repository, treated as untrusted data, processed with `data/build-world.py` (standard library, `python3 -I`): keeps ISO code, English name and label point; rounds to 2 decimals. | Public domain ([terms](https://www.naturalearthdata.com/about/terms-of-use/)). Credited anyway: "Natural Earth (public domain)". |
| Benelux detail from zoom 5 (`../landing/data/countries`, `borders`, `rivers`, `urban`) | Already in the repository: Natural Earth 1:10m v5.1.2 (`../landing/data/README.md`). | Public domain |
| Counts, city totals, the Foil filter, shop names in the panel | Invented for this review ("Demo …"). | — |
| Fonts | `app/fonts/` (Space Grotesk, IBM Plex Sans and Mono). | SIL OFL 1.1 |
| MapLibre GL JS 6.15.0 | `node_modules/maplibre-gl/dist/` (the repository's pinned copy). | BSD-3-Clause |

Downloaded inputs (1.18 MB in total; nothing else was fetched):

| File | Bytes | SHA-256 |
|---|---:|---|
| `ne_110m_admin_0_countries.geojson` | 838,726 | `6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f` |
| `ne_110m_admin_0_boundary_lines_land.geojson` | 340,010 | `d42479fd79552cca4eec7f85fcdca717a790d29ff06be7676f1af0568c6d3f7c` |
| `LICENSE.md` (repository root) | 4,636 | `2631b5b39b6d1acc56de75235109b5af2dbb4b0ac5a127b6f06185977247fd4b` (same as `../landing/data/README.md`) |

```sh
python3 -I docs/brand/validation/globe/data/build-world.py <dir-with-the-two-files> docs/brand/validation/globe/data
```

No tile server, no glyph server, no production tile Worker: country, city and sea names are HTML labels, as in the live
map. Street tiles are never requested (every globe view is below zoom 11).

## Files

`index.html` · `globe.css` · `globe.js` (data, style, tag placement, views) · `capture.mjs` · `data/` · `shots/`.
Shared with the Explore panel design: `../explore-panel/shell.css`, `shell.js` (chrome, tokens, MapLibre import) and
`serve.mjs` (loopback server and screenshot runner).

## Design proposals in these screens (Claude's, for the owner to accept or change)

- **Country total tag:** an ink count block and the country's name in a 1.5px ink frame, on a dot at the country's label
  point. It belongs to the marker family (S1) but differs from a shop marker (notched label) and a city cluster (circle).
- **Filtered tag:** "14 /38": the filtered count in the ink block, the total after a slash in muted mono; a country with
  no match empties its block ("0 /3"). The panel repeats both, labelled Filtered and Total.
- **Projection:** globe until zoom 4.5, flat by 6.5, so the country view is the existing flat map and markers never sit
  on a curved surface. MapLibre's own default keeps the globe until zoom 10–12.
- **Countries without published shops** are a quieter land (30% towards the water); countries with shops are full land.
- **Breadcrumb** World › Europe › Belgium above the heading: the way back up, by pointer or keyboard.
- **Region heading:** three or more countries in view give the neutral "In this view" (the same rule as ticket 10's
  heading board), with the breadcrumb naming the continent.

## Questions for the owner

1. Wide screens: Europe's countries as **callouts with leader lines** beside the globe (desktop, landscape), or one
   **"Europe" total** that opens the regional view (as on phone portrait)? Or callouts everywhere there is room?
2. Do you approve the **country total tag** (ink count block + name) and its filtered form ("14 /38")?
3. **When should the globe flatten?** Zoom 4.5–6.5 as shown, or later (MapLibre's default, about 10–12)?
4. The **neatline** on the globe's limb and the 15° **graticule**: keep both?
5. Motion: one camera move of about **1.2 s** when a total is chosen, and **never** an idle rotation (even without
   reduced motion). Agree?
6. Phone portrait: the globe sits partly behind the zoom buttons, as markers do on the live phone map. Acceptable, or
   should the globe shrink to clear them?
7. The neighbours' totals at the country view's edges (Netherlands 21, France 12…): useful, or clutter?
8. The designs keep today's lockup **"Print Shop Atlas"**: the Print Shop Map rename is still an inventory only. Confirm
   that approval of these designs carries over to the renamed wordmark.
