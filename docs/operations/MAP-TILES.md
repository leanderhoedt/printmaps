# Map tiles

Ticket 22 (FR-009 map quality, FR-047, DP-16). How the map gets its streets, in development and in production. The
choice and its evidence: `docs/review/evidence/22-basemap/TILE-OPTIONS.md`; licences, what the tile host receives and
what is logged: `MAP-LICENSES.md`. The owner approved the production design (D-057, 2026-11-09); its infrastructure is
not provisioned yet (below).

## How the map draws

- The map pans and zooms out to the whole flat world (no wrap at the antimeridian). A view wider than a search takes
  (`MAX_BOX_DEG2`, 25 square degrees) lists nothing and says so.
- Below zoom 5 (`DETAIL_ZOOM`): the world sheet (`/map/world*.geojson`, Natural Earth, built as in
  `docs/brand/validation/landing/data/README.md`) with ocean names, the countries with published shops as land in front
  and named. From zoom 5 the Belgian neighbourhood's finer layers add their detail and names.
- Below zoom 11 (`STREET_ZOOM`, `lib/map/atlas-style.ts`): the Natural Earth sheets only, served from `/map` (public
  domain), with HTML labels for countries and cities; six towns show their own name beneath the English one
  (Antwerpen, Gent, Brugge, Bruxelles - Brussel, Köln, Lëtzebuerg; `public/map/places.geojson`, evidence
  `docs/review/evidence/22-basemap/sheet-names-*.png`). The sheet's names are English with those own names: when the
  site gets Dutch or French pages they follow the page's language as the street tiles do. No tile is loaded.
- From zoom 11, when `NEXT_PUBLIC_MAP_TILES_URL` is set: the street tiles of the Protomaps basemap schema (v4, from
  OpenStreetMap, ODbL) draw land, water, parks, buildings (from zoom 14), roads by class and restrained names, all in
  the map tokens of DESIGN-TOKENS, light and dark. Towns are named in the page's language (English, Dutch or French)
  where OpenStreetMap has that name, with their own name beneath when it differs ("Ghent" over "Gent"), and by their
  own name alone otherwise; no name is translated by us (`townName`, owner ruling of 2026-11-09). Neighbourhoods (small
  capitals, from zoom 13) and streets (along the line, from zoom 14) keep their own names. The sheet's own roads, rivers, rail and towns give
  way there.
- Glyphs: Noto Sans Regular and Medium, Latin ranges only, served from `/map/fonts` (SIL OFL, `public/map/fonts/OFL.txt`,
  from protomaps/basemaps-assets). No sprite.
- Credit: "© OpenStreetMap" (linked to its copyright page) shows beside the sheet's credit whenever street tiles draw.
- Outage: a failing street tile or TileJSON leaves the sheet underneath (it is drawn at every zoom; the tiles' opaque
  land covers it where they draw), with its own place names back; the map stays ready, the list unchanged, and the
  first failure is logged once (`console.warn`) for operations (`tests/e2e/basemap.spec.ts`).
- Fonts: street labels use Noto Sans (kept by the owner, D-057); the HTML names of the sheet keep Plex Sans.
- A provider's own complete style (for example MapTiler) can replace all this through `NEXT_PUBLIC_MAP_STYLE_URL`; not
  recommended (TILE-OPTIONS.md).

## Development

1. Install the go-pmtiles CLI (github.com/protomaps/go-pmtiles releases; verify the asset's SHA-256 digest).
2. Extract Belgium (about 2 minutes, about 1.3 GB; retry on a network timeout):

   ```sh
   pmtiles extract https://build.protomaps.com/<YYYYMMDD>.pmtiles tiles/belgium-<YYYYMMDD>.pmtiles \
     --bbox=2.5,49.45,6.45,51.55 --minzoom=11 --maxzoom=15
   ```

   From zoom 11 only: the map draws no tile lower, and the build's lower zooms carry ESA WorldCover (CC BY 4.0) that the
   atlas then never serves (MAP-LICENSES.md).

   Keep `tiles/` outside the repository (the archive is never committed).
3. Serve it: `pmtiles serve tiles --port 8081 --cors "*" --public-url http://localhost:8081`.
4. Build with `NEXT_PUBLIC_MAP_TILES_URL=http://localhost:8081/belgium-<YYYYMMDD>.json` (read at build time), then `pnpm start`.

The e2e build points at `/e2e-tiles/streets.json`, which `tests/e2e/fixtures.ts` answers with empty tiles, so no test
depends on map data. To run the map suites against real tiles, serve the extract (step 3) and run
`NEXT_PUBLIC_MAP_TILES_URL=http://localhost:8081/belgium.json pnpm exec playwright test tests/e2e/basemap.spec.ts
tests/e2e/map.spec.ts tests/e2e/map-select.spec.ts tests/e2e/map-results.spec.ts tests/e2e/phone-shell.spec.ts` (the
outage test then cuts the real tile server). The evidence screenshots in `docs/review/evidence/22-basemap/` come from
`node docs/review/evidence/22-basemap/shots.mjs` against the real extract (build 20261109, tiles v4.15.2).

A deployment's build needs an https tile source (`lib/map/basemap-config.ts`, run by `next.config.ts`), so no
deployment ships a map that is blank at street zoom.

## Production (approved by the owner, D-057; not provisioned)

### The tile Worker

`workers/tiles/index.ts` (tests `tests/unit/tile-worker.test.ts`; its deployment settings in "Provisioning" below):

- `GET /<archive>.json`: TileJSON for `<archive>.pmtiles` in the bucket (tiles URL, zooms, bounds, layers, the
  OpenStreetMap credit). `GET /<archive>/<z>/<x>/<y>.mvt`: one tile, decompressed (the edge compresses it for the
  browser); 204 where the extract has no tile, 404 for an unknown archive or an impossible tile (numbers without
  leading zeros, so a tile has one address). `GET /<archive>/health`: 200 when the bucket answers for the archive,
  read live and never cached, for an uptime check.
- **Ranged reads:** each answer reads only the archive's header, directories and the one tile from R2, with the ETag
  of the archive it first read as a precondition; a replaced object is read afresh. Headers and directories stay in
  memory per isolate.
- **Caching and versions:** the archive's name carries its build date (`belgium-20261109`), so every answer is
  immutable (`public, max-age=31536000, immutable`) and the edge caches it (Cache API, on the tiles domain only; not
  on workers.dev). The cache key is the path alone: a query string never bypasses or reaches the cache.
- **CORS:** browsers may use the tiles only from `ALLOWED_ORIGINS` (the site's origins); another site's page gets 403.
  A request without an Origin (a health check, a server) is served; the rate-limiting rule (Provisioning, step 5)
  bounds those.
- **Failure:** a storage error answers 503 with `no-store` and `retry-after`, logs the archive and tile only, and is
  never cached. The map keeps its sheet and the list (ticket 22's outage path).
- **Privacy:** no per-request logs (Workers Logs off); nothing about a visitor is cached (MAP-LICENSES.md).

Verified so far: the unit tests against a one-tile ODbL extract of central Ghent (`tests/fixtures/tiles`), through
stand-ins for R2 and the edge cache. **Not verified yet:** the Worker in workerd and at Cloudflare's edge (cache hits,
latency, compression): `cf dev` needs a Vite or Wrangler dev server, which the project does not add, and the edge needs
the account (below).

### Provisioning (blocked: the account)

The only Cloudflare login on this machine belongs to another organisation; nothing was created there or anywhere
(owner condition: dedicated Print Shop Atlas resources only, ownership verified before any change). Once the owner
signs the CLI in to the Print Shop Atlas account (`! cf auth login`, then `cf auth whoami` names it) or provides a
scoped API token for it:

1. Check the account's name, and that no `printshopmap-tiles` bucket or Worker exists; never reuse or overwrite one.
2. The account stays on **Workers Free** (owner 2026-11-28, D-082): no Workers Paid unless step 6's measurements
   show it is needed and the owner approves it. R2 free tier: set a budget alert at $1 (R2 bills usage above the free
   tier and has no cap). Expected total: $0 (below).
3. Create the bucket `printshopmap-tiles`; upload `belgium-<YYYYMMDD>.pmtiles` (about 1.3 GB: a multipart upload
   through R2's S3 API, since `cf r2 objects put` stops at 300 MB).
4. Create the Worker's configuration with the cf CLI (`cloudflare.config.ts` in `workers/tiles`, `cf` as a pinned dev
   dependency then; the repository does not carry them before an account exists): name `printshopmap-tiles`,
   entrypoint `index.ts`, compatibility date 2026-10-26 (or the date it is deployed), the R2 binding `TILES` to the
   bucket, the text binding `ALLOWED_ORIGINS` (the site's origins; without it every page is refused), Workers Logs off.
   Deploy on workers.dev. The domain `printshopmap.com` keeps its DNS at Porkbun (owner 2026-11-28, D-082), and a
   Worker route or custom domain needs a Cloudflare zone, so the Worker stays on workers.dev; moving the nameservers
   needs the owner's decision.
5. Not on workers.dev (a rule needs a zone): Workers Free's 100,000 requests a day are the cap instead; beyond them
   the Worker answers error 1027 and the map loses its tiles while the list keeps working. With a tiles zone later:
   a rate-limiting rule per client IP for the Worker's routes (the plan's smallest period, 10
   seconds on the free plan, at a rate far above a person panning a map), so one client cannot run up requests. It
   limits each client, not the total: nothing caps the bill, and the billing notifications only warn; the owner's limit
   ($10/month) is watched there. Keep bot-protection features that set cookies off for the tiles hostname.
6. Verify on workers.dev: p50 and p95 of a modelled session, cold and warm; the map at zoom 12–16 in both themes.
   The edge cache does nothing on workers.dev (Protomaps: "the worker must be assigned a zone on your own domain"), so
   every tile runs the Worker and reads R2; browsers keep each tile a year. **The CPU gate (owner 2026-11-28):** after
   a modelled session load and a day of testing, read the Worker's CPU time (dashboard: Workers & Pages → the Worker →
   Metrics; or the GraphQL Analytics API, `workersInvocationsAdaptive`, the `cpuTime` quantiles) and its errors.
   It passes when p99 and the maximum stay under Workers Free's 10 ms and no request ended for exceeding CPU.
   Otherwise report the numbers to the owner: Workers Paid only with the owner's approval. Record the numbers in
   TILE-OPTIONS.md.
7. Watch: an uptime check of `/<archive>/health` (a live read from the bucket, never cached); the Worker's 5xx and
   CPU time in its metrics; R2 operations against the free allowance.

**What the account must grant (no secret is needed in this repository or in chat).** The CLI login (`cf auth login`)
on the Print Shop Atlas account covers steps 1 and 4–7; step 3's upload needs separate R2 credentials for the one
bucket (the CLI stops at 300 MB), and step 2 is the owner's. If the owner prefers an API token to the login, it is a
custom token scoped to that one account (and, for steps 4–5, to the one atlas zone), with only these permissions; names as
Cloudflare's token editor shows them, to be checked there when it is made:

| Step | Scope | Permission | Why |
|---|---|---|---|
| 1 | Account | Account Settings: Read | `cf auth whoami` and the account check |
| 1, 3 | Account | Workers R2 Storage: Edit | list buckets, create `printshopmap-tiles` |
| 1, 4 | Account | Workers Scripts: Edit | list Workers, deploy `printshopmap-tiles` |
| 3 | The bucket only | R2 API token, Object Read & Write | the multipart upload through R2's S3 API (separate R2 credentials; the CLI's 300 MB limit) |
| 4 | The atlas zone only | Workers Routes: Edit, DNS: Edit | the custom domain `tiles.<domain>`; only once the domain is decided and the owner approves production DNS |
| 5 | The atlas zone only | Zone WAF: Edit | the rate-limiting rule |
| 7 | Account | Account Analytics: Read | the Worker's metrics and R2 operations |

Step 2 (Workers Paid, billing notifications) is the owner's, in the dashboard: no token gets billing rights. Resources
created: one R2 bucket, one Worker, later one custom domain and one rate-limiting rule; nothing else. The token or
login stays on the owner's machine or in the deployment platform's secret store, never in the repository.

Pointing the site's map at it (`NEXT_PUBLIC_MAP_TILES_URL=https://tiles.<domain>/belgium-<YYYYMMDD>.json`) is a
production configuration change and needs the owner's approval.

### Cost (USD a month, before VAT)

- Workers Free (owner 2026-11-28, D-082): **$0**. 100,000 requests a day and 10 ms of CPU per request. A modelled
  session is about 50 tiles, so about 2,000 map sessions a day fit. Protomaps prices its Cloudflare deployment with
  Workers Paid but never says Free fails; "Workers Paid is needed" (2026-11-09) was a cost assumption. Above the
  daily limit tiles stop until the next day: no charge.
- R2: the archive (about 1.3 GB) fits the 10 GB of free storage; on workers.dev every tile is a read (Class B, 10
  million a month free); egress is free. Above the free tier R2 bills without a cap: the $1 budget alert of step 2.
- CPU: a tile is a ranged read, the tile's gzip decompression (native) and a directory lookup (cached per isolate):
  plausibly well under 10 ms, not yet measured. Step 6's gate decides.
- Expected: **$0/month** for the pilot. Workers Paid ($5, 10 million requests) only if step 6 shows a need and the
  owner approves.

### Refresh

Monthly or quarterly: extract a new dated archive (zoom 11–15), upload it beside the old one, rebuild the site with the
new TileJSON URL, then delete the old archive once no deployed site names it. Pin tiles v4 (the next breaking release
renames road kinds).

### Privacy

Tile requests reach Cloudflare with the visitor's IP address and browser, and show which map area is looked at; never
the page or its search (MAP-LICENSES.md). The privacy notice names the host (a draft for legal review, D-010).
