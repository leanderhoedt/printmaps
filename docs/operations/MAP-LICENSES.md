# Map data, fonts and icons: licences, provenance, caching and logging

D-057 (owner ruling of 2026-11-09). Claude's record of what the code uses and does, 2026-11-09. **The legal wording here
and in the privacy notice is pending legal review (D-010)**; nothing here is a legal opinion.

## What the map and the site use

| Part | Source and provenance | Licence | What it asks of us, and how we do it |
|---|---|---|---|
| Street tiles (zoom 11–15) | Protomaps basemap v4 (tiles 4.15.x): a daily build of OpenStreetMap by Protomaps (`build.protomaps.com/<YYYYMMDD>.pmtiles`), extracted for Belgium with go-pmtiles from zoom 11. The archive's name carries the build date; its metadata names the OpenStreetMap replication time. | Open Database License 1.0 (Protomaps calls the tiles a produced work; legal check below) | A visible credit wherever the tiles draw: "© OpenStreetMap" linked to openstreetmap.org/copyright (`STREET_ATTRIBUTION`, `tests/e2e/basemap.spec.ts`). Shop data stays in its own source and is never merged into the archive, so no derivative database is published. |
| Lower zooms of the Protomaps build | Natural Earth and ESA WorldCover (the `landcover` layer, zoom 0–7) | public domain; CC BY 4.0 | Not served: the extract starts at zoom 11 (`--minzoom=11`, MAP-TILES.md), where the map switches from the development sheet to the street tiles. |
| The sheet below zoom 11, and its HTML names | Natural Earth 1:10m, built by `docs/brand/validation/landing/data/build-geo.py`, served from `/map`; six towns' own names beneath the English ones (Antwerpen, Gent, Brugge, Bruxelles - Brussel, Köln, Lëtzebuerg) as OpenStreetMap names them | public domain; the names are facts | Credited anyway: "Base map: Natural Earth (public domain)". |
| Place names, points and postal codes | GeoNames: the country, alternate-name and postal-code files and admin1 codes, loaded by `pnpm gazetteer` (docs/GAZETTEER.md, per country `docs/gazetteer/<cc>.md`); not in production until a load the owner approves | CC BY 4.0 | Credit GeoNames with a link and say the data was changed (selected, mapped, combined): the `sources` row's attribution, and, word for word, on the methodology page before the first production load (the words need the owner, ticket 05). `pnpm data:guard` fails for a place source without licence or attribution (`placeSourceProblems`) and, while the loader's places exist, for a source whose attribution, with its "changed" note, is not on `content/pages/methodology.md` (`gazetteerCreditProblems`). |
| Coverage polygons | Natural Earth Admin 0 1:10m, 5.1.2 (countries; map units for the European Netherlands), pinned by its git blob at tag v5.1.2 | public domain | Credited anyway ("Made with Natural Earth"); the methodology page says the borders are not a legal boundary determination (ADR-0012 §4). |
| Municipality land areas | Belgium: Statbel (CC BY 4.0); the Netherlands: CBS 86165NED (CC BY 4.0); Luxembourg: ACT on data.public.lu (CC0 1.0). Each per country in `docs/gazetteer/<cc>.md` | as listed | "Source: Statbel" and "Source: CBS" with the licence link and the change noted, in `sources.attribution` and on the methodology page; ACT credited though CC0 asks for nothing. |
| Map label glyphs | Noto Sans Regular and Medium, as PBF glyph ranges from protomaps/basemaps-assets, served from `/map/fonts` | SIL Open Font License 1.1 (`public/map/fonts/OFL.txt`) | The licence travels with the files. |
| Site typefaces | Space Grotesk, IBM Plex Sans and IBM Plex Mono, self-hosted (`app/fonts`) | SIL Open Font License 1.1 (`app/fonts/OFL-*.txt`) | The licence travels with the files. IBM Plex may be used commercially, the atlas included. |
| Interface icons | Lucide (`lucide-react` 1.64.0) | ISC | The logo and the map's marks are the atlas's own SVG. |
| Map software | MapLibre GL JS 6.15 (browser); pmtiles 4.5.0 (tile Worker) | BSD-3-Clause | Notices kept in their packages. |
| Test fixture | `tests/fixtures/tiles/ghent-z12.pmtiles`: one z12 tile of central Ghent from the same Protomaps build, for the Worker's tests only | Open Database License 1.0 | Its README carries the credit; never served. |

Map labels use Noto Sans rather than the site's Plex Sans (the owner kept Noto, 2026-11-09): MapLibre draws labels from
glyph files, and ready-made Noto glyph ranges exist. Plex glyph ranges could be generated from the OFL files later; the
OFL's Reserved Font Name ("Plex") then means a modified version is published under another name, if converting counts
as modifying (legal check).

## Who receives what when the map draws

- **The tile host** is Cloudflare: the archive in an R2 bucket, served by the atlas's Worker (`workers/tiles`) on the
  tiles domain. Not provisioned yet (D-057: the owner's Cloudflare account and the domain). Until then a deployment
  cannot build (`lib/map/basemap-config.ts`) and development uses a local server.
- **The requests:** a browser asks for the TileJSON once, then the tiles of the area on screen, from zoom 11: about 50
  per session (TILE-OPTIONS.md). Each request carries the visitor's IP address (from which Cloudflare derives an
  approximate location), the browser's user agent (its name, version and operating system) and preferred languages,
  the atlas's origin, and the tile's coordinates, which show the area and zoom being looked at.
- **Never sent:** the page's path, its search text or filters. The site sends other sites its origin at most
  (`Referrer-Policy: strict-origin-when-cross-origin`, `next.config.ts`); tile URLs hold only the archive name and the
  tile; the Worker ignores a query string and keeps it out of its cache.
- **Cookies:** the atlas sets none for the map. Cloudflare features that set their own (bot protection) stay off on
  the tiles hostname (MAP-TILES.md, step 5); checked once it exists.

## Caching, logging and retention

- **Cached:** the tiles and the TileJSON, at Cloudflare's edge and in browsers, for up to a year. They are public map
  data, immutable under the archive's dated name. Nothing about a visitor is cached.
- **Logged by the atlas's code:** nothing per request. The Worker's Workers Logs are off; a failure logs the archive and
  the tile coordinates, never a visitor. Monitoring uses Cloudflare's aggregate Worker metrics (requests, errors, status
  codes) and an uptime check of `/<archive>/health` (MAP-TILES.md). The atlas's Cloudflare account can still show
  per-request analytics and security events for the tiles domain, which Cloudflare keeps under its own retention.
- **Kept by Cloudflare:** its own operational and security data, under its terms and data processing addendum. **The
  retention and the agreement are for legal review before launch** (D-010).
- **The archive** holds OpenStreetMap's public map data only (no data about atlas visitors). An old archive is deleted
  after the switch to its successor (MAP-TILES.md).

## Before launch (legal and owner)

1. Legal review of the privacy notice's map section and of this page's wording (D-010).
2. Cloudflare's data processing addendum accepted for the atlas's account; its retention recorded here.
3. The OpenStreetMap credit's form ("© OpenStreetMap", linked) checked against the OSMF attribution guidelines.
4. Whether the served vector tiles are a produced work (as Protomaps states) or a derivative database under the ODbL,
   and what either asks of the atlas.
