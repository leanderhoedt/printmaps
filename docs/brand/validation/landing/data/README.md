# Map data: landing and /explore validation designs

**Status:** validation-design data only. **Not production data.** Production uses licensed map tiles. This folder uses no tile server and no glyph server.

**Used by the app (ticket 11, 2026-11-07):** byte-identical copies of the Natural Earth layers `countries`, `borders`, `rivers`, `urban`, `roads`, `rail` and `places` are served from `public/map/` as the **development** base map of `/explore` (`lib/map/atlas-style.ts`) and its static plate. The OpenStreetMap Ghent extract (`osm-ghent/`, D-030) and the demo shops are not copied: they stay validation-only. Production tiles replace this base map (ticket 22).

## Base geography: Natural Earth v5.1.2 (public domain)

- **Source:** Natural Earth 1:10m vector data, release **v5.1.2**. Taken from the GitHub mirror `nvkelso/natural-earth-vector` at tag `v5.1.2`, folder `geojson/`. The URL pattern is `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/<file>`.
- **Downloaded:** 2026-10-30. The files went into an empty scratch directory outside the repo and were treated as untrusted data. Nothing in it was executed. The build scripts live here and read the files by path, with `python3 -I`.
- **Licence:** public domain. See [naturalearthdata.com/about/terms-of-use](https://www.naturalearthdata.com/about/terms-of-use/) and the repo’s `LICENSE.md` (SHA-256 below). Attribution is not required, but the map credits “Natural Earth (public domain)” anyway, in the attribution control and the plate caption.

| Input file | Bytes | SHA-256 |
|---|---:|---|
| `ne_10m_admin_0_countries.geojson` | 13,287,234 | `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` |
| `ne_10m_admin_0_boundary_lines_land.geojson` | 2,284,669 | `74d9c16229c095fde65943a9919e337682f044bcebccb120764f38edf3b70f4a` |
| `ne_10m_rivers_lake_centerlines.geojson` | 7,307,743 | `bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a` |
| `ne_10m_rivers_europe.geojson` | 2,534,505 | `90712202ac46985812e90840df9acd5101599a9c649868d5bc55ee96c2fedd4c` |
| `ne_10m_urban_areas.geojson` | 27,943,663 | `5136ffd816a9b28c0f295e6797b4c03eaa421be80d78b90f542db4a932dd4497` |
| `ne_10m_roads.geojson` | 50,474,096 | `66a0c7b438e92fd124822cc5921cfa11042f48c294ade5e0f03f2c6640fd0248` |
| `ne_10m_railroads.geojson` | 39,598,080 | `a0962d7866060ae3e24df255f6d662389ac9ba7e0df40cf329c2281190b861e6` |
| `ne_10m_populated_places_simple.geojson` | 4,932,147 | `fd3fa867a320cbd5c5b6bb5bc550afeec2939fb2cef688e508007282a55ac42f` |
| `LICENSE.md` (repo root) | 4,636 | `2631b5b39b6d1acc56de75235109b5af2dbb4b0ac5a127b6f06185977247fd4b` |

## Processing (`build-geo.py`, standard library only)

```sh
python3 -I docs/brand/validation/landing/data/build-geo.py <dir-with-the-NE-geojson> docs/brand/validation/landing/data
```

The script clips every layer to a box and simplifies it with Douglas–Peucker (a closed-ring variant for polygons). It rounds coordinates to 4 decimals (about 11 m).

- **Data box:** `DATA_BBOX` −2.5, 47.2 → 10.5, 54.8 (the live map pans beyond it, over the world sheet below).
- **Near box:** `NEAR_BBOX` 1.6, 49.2 → 7.1, 52.2. The detail layers are clipped to it.

| Output | From | Filter, tolerance | Features | Size |
|---|---|---|---:|---:|
| `countries.geojson` | admin 0 countries | BEL, NLD, LUX, FRA, DEU, GBR · DATA_BBOX · 0.0025° (BEL), 0.004° (others) | 6 | 45 KB |
| `borders.geojson` | boundary lines (land) | lines touching those countries · DATA_BBOX · 0.002° | 15 | 23 KB |
| `rivers.geojson` | river centrelines + Europe rivers | `featurecla = River` · DATA_BBOX · 0.0015° | 60 | 83 KB |
| `urban.geojson` | urban areas | ≥ 2 km² · NEAR_BBOX · 0.0015° | 148 | 99 KB |
| `roads.geojson` | roads | Europe, Major/Secondary Highway · NEAR_BBOX · 0.0015° | 198 | 50 KB |
| `rail.geojson` | railroads | Europe, scalerank ≤ 10 · NEAR_BBOX · 0.0015° | 368 | 86 KB |
| `places.geojson` | populated places (simple) | 19 curated places with English labels, a rank (1–3) and a label side | 19 | 3 KB |

## The world sheet (geo-expansion ticket 18, 2026-12-01)

The layers under the neighbourhood's, for every country in scope. Built straight into `public/map/` (no copy here):

```sh
python3 -I docs/brand/validation/landing/data/build-geo.py --world <110m|50m> <dir-with-the-NE-geojson> public/map
```

- **Source:** Natural Earth v5.1.2, public domain, from `nvkelso/natural-earth-vector` at commit `f1890d9f152c896d250a77557a5751a93d494776` (the commit `scripts/gazetteer/sources.json` pins): `admin_0_countries_lakes` (lakes cut out, so they show as water) and `admin_0_boundary_lines_land`.
- **Processing:** `BEL NLD LUX FRA DEU GBR` and every border line are cut out of `DATA_BBOX`, where the finer layers draw them (the land, not the lines, reaches 0.05° back in under the finer layer; both are painted the same opaque colour, so no seam shows). Coordinates are rounded to 2 decimals (about 1 km; 4 where that would collapse a small country); at 50m also simplified at 0.02°. Each country carries `cc`, its ISO 3166-1 alpha-2 code, and gets one label point (Natural Earth's `LABEL_X`/`LABEL_Y`).
- **Committed: the 1:110m build** (downloaded 2026-12-01 into an empty scratch folder, run with `python3 -I`):

| Input file | Bytes | git blob SHA-1 |
|---|---:|---|
| `ne_110m_admin_0_countries_lakes.geojson` | 841,474 | `abefef91898abaccdf7ef5841b94ca65734e79d8` |
| `ne_110m_admin_0_boundary_lines_land.geojson` | 340,010 | `7242ec1f6c8b9bbe46cd4982877d7af8afa2c1e0` |

| Output | Features | Size | gzip -9 |
|---|---:|---:|---:|
| `world.geojson` | 174 | 170,703 B | 52,005 B |
| `world-borders.geojson` | 1 | 42,361 B | 15,189 B |
| `world-labels.geojson` | 175 | 17,550 B | 2,003 B |

- **1:110m omits most small states and islands** (Andorra, Malta, most of the Caribbean among them). The 1:50m build has them: the manual workflow `.github/workflows/world-sheet.yml` downloads the pinned 50m files on GitHub's network, builds, prints the sizes and uploads the three files to replace these. Run 46612283432 (2026-12-01) built the 1:50m sheet now committed: world 799,728 bytes (248,051 gzipped), borders 120,007 (40,688), labels 23,796 (2,627).
- **Known limits:** territories Natural Earth draws inside their sovereign (GF, GP, MQ, BQ among them) are marked only with it. Where the cut crosses a bay, the rectangle clipper leaves a zero-width edge that can show as a 1 px line (off east Scotland).

## Generated here (not Natural Earth)

```sh
node docs/brand/validation/landing/data/build-plate.mjs
```

- **`plate-belgium.svg`** is the static atlas plate (CONSISTENCY-AUDIT K-04). It is rendered from the layers above plus the demo shops, in the same framing as the live map (`view.json`). The script splices it, with the server-rendered list, into `../index.html` and `../explore.html` between the `plate:` and `list:` markers.
- **`contours.geojson`** is the S6 contour field, seeded with the slug `belgium`. It is decoration, not elevation data.
- **`view.json`** is hand-set: framing, `maxBounds`, label positions and city aliases.

## Demo shops: `shops-demo.geojson`

**ILLUSTRATIVE · DEMO DATA.** These are 13 fictional fixtures, D01–D13 (`docs/review/TEST-SEAMS.md` §2). Ten sit in Ghent, and one each in Antwerp, Brussels and Liège.

- `precision: "exact"` shops have **synthetic demo positions**, not addresses. The UI says “demo position”.
- **D10 is `precision: "city"`** (FR-014). It publishes no exact point: its only coordinate is the Ghent centroid from `view.json`. The map draws it as the approximate marker (dashed label, no area circle, ADR-0005), and the card and popover say “Shown at city level. The exact address isn’t public.” Its distance is the D-028 mean distance (Ghent land area 156 km²): “≈ 4.7 km · approximate (city-level location)” from the Ghent centroid. D14 (also `city`) is not part of this demo.
- **D01 and D09 were moved** so the exact shops keep the TEST-SEAMS distance order from the Ghent centroid: D01 1.96 km < D07 2.21 km < D09 2.69 km < D03 4.35 km.
- Names are visibly fake (“Demo …”). Websites use the reserved `.example` domain.
- Capabilities, provenance (`owner`, `imported`, `editor`) and dates are invented, to exercise the UI states.

Never present them as real businesses. Never ship them to production.

## Shared code

`../atlas-shared.mjs` holds what the live map (`../atlas-map.js`) and the static build (`build-plate.mjs`) must agree on: provision and evidence labels (COPY §6), escaping, dates, distance, FR-011 ranking and the result-card template.
