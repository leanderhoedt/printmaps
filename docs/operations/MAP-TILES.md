# Map tiles

Ticket 22 (FR-009 map quality, FR-047, DP-16). How the map gets its streets, in development and in production. The
choice and its evidence: `docs/review/evidence/22-basemap/TILE-OPTIONS.md`. The production host waits for the owner
(D-057).

## How the map draws

- Below zoom 11 (`STREET_ZOOM`, `lib/map/atlas-style.ts`): the Natural Earth sheet only, served from `/map` (public
  domain), with HTML labels for countries and cities. No tile is loaded.
- From zoom 11, when `NEXT_PUBLIC_MAP_TILES_URL` is set: the street tiles of the Protomaps basemap schema (v4, from
  OpenStreetMap, ODbL) draw land, water, parks, buildings (from zoom 14), roads by class and restrained names (towns in
  English where OpenStreetMap has it, neighbourhoods in small capitals from zoom 13, street names along the line from
  zoom 14), all in the map tokens of DESIGN-TOKENS, light and dark. The sheet's own roads, rivers, rail and towns give
  way there.
- Glyphs: Noto Sans Regular and Medium, Latin ranges only, served from `/map/fonts` (SIL OFL, `public/map/fonts/OFL.txt`,
  from protomaps/basemaps-assets). No sprite.
- Credit: "© OpenStreetMap" (linked to its copyright page) shows beside the sheet's credit whenever street tiles draw.
- Outage: a failing street tile or TileJSON leaves the sheet underneath (it is drawn at every zoom; the tiles' opaque
  land covers it where they draw), with its own place names back; the map stays ready, the list unchanged, and the
  first failure is logged once (`console.warn`) for operations (`tests/e2e/basemap.spec.ts`).
- Fonts: street labels use Noto Sans, not the brand's Plex Sans (D-057 explains; the HTML names of the sheet keep Plex).
- A provider's own complete style (for example MapTiler) can replace all this through `NEXT_PUBLIC_MAP_STYLE_URL`; not
  recommended (TILE-OPTIONS.md).

## Development

1. Install the go-pmtiles CLI (github.com/protomaps/go-pmtiles releases; verify the asset's SHA-256 digest).
2. Extract Belgium (about 2 minutes, 1.3 GB; retry on a network timeout):

   ```sh
   pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles tiles/belgium.pmtiles \
     --bbox=2.5,49.45,6.45,51.55 --maxzoom=15
   ```

   Keep `tiles/` outside the repository (the archive is never committed).
3. Serve it: `pmtiles serve tiles --port 8081 --cors "*" --public-url http://localhost:8081`.
4. Build with `NEXT_PUBLIC_MAP_TILES_URL=http://localhost:8081/belgium.json` (read at build time), then `pnpm start`.

The e2e build points at `/e2e-tiles/streets.json`, which `tests/e2e/fixtures.ts` answers with empty tiles, so no test
depends on map data. To run the map suites against real tiles, serve the extract (step 3) and run
`NEXT_PUBLIC_MAP_TILES_URL=http://localhost:8081/belgium.json pnpm exec playwright test tests/e2e/basemap.spec.ts
tests/e2e/map.spec.ts tests/e2e/map-select.spec.ts tests/e2e/map-results.spec.ts tests/e2e/phone-shell.spec.ts` (the
outage test then cuts the real tile server). The evidence screenshots in `docs/review/evidence/22-basemap/` come from
`node docs/review/evidence/22-basemap/shots.mjs` against the real extract (build 20261109, tiles v4.15.2).

A deployment's build needs an https tile source (`lib/map/basemap-config.ts`, run by `next.config.ts`), so no
deployment ships a map that is blank at street zoom.

## Production (recommended; needs the owner's approval, D-057)

- Storage: the extract in a Cloudflare R2 bucket under a dated name (`belgium-<date>.pmtiles`; Benelux when NL and LU
  launch).
- Serving: the Protomaps Cloudflare Worker (`protomaps/PMTiles/serverless/cloudflare`) on a tiles subdomain of the
  atlas's domain, with `ALLOWED_ORIGINS` set to the site, a long `CACHE_CONTROL`, and a rate-limit rule. It answers
  TileJSON and z/x/y tiles: `NEXT_PUBLIC_MAP_TILES_URL=https://tiles.<domain>/belgium-<date>.json`.
- Cost (estimate): $0/month up to about 2,000 map sessions a day on Workers Free; the $5/month Workers Paid plan from
  launch, so a busy day cannot pause the tiles.
- Refresh: monthly or quarterly, re-extract, upload under a new dated name, rebuild with the new URL, delete the old
  archive after the cache TTL. Pin tiles v4 (the next breaking release renames road kinds).
- Privacy: tile requests carry the visitor's IP to Cloudflare, which already serves Turnstile (D-037). The privacy
  notice today says no map provider receives the address: it must name the tiles host before launch (D-057 release
  blocker, D-010).
