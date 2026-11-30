# Production basemap: Protomaps (self-hosted) or MapTiler Cloud

Research for ticket 22, 2026-11-09, by a research subagent for Claude; every source read that day. Each number is
**[measured]** (run here), **[source]** (vendor or licence text) or **[estimate]** (arithmetic on the two). No account
was created, nothing was paid, and no public OSM tile server was used. Repo context: maplibre-gl 6.15.0, the Natural
Earth development sheet (`lib/map/atlas-style.ts`), `NEXT_PUBLIC_MAP_STYLE_URL` in `components/discovery/atlas-map.tsx`.

## Recommendation

**Protomaps, self-hosted:** a Belgium extract of the daily Protomaps planet build (measured below at z0–15; production
takes z11–15, D-057), stored in Cloudflare R2 and served as TileJSON plus z/x/y tiles by a Worker on a tiles subdomain
(the atlas's own, `workers/tiles`, after the Protomaps Worker's design); Benelux when NL/LU launch.

- **Cost:** about $5/month at 1k, 10k and 100k map sessions: Protomaps' Cloudflare deployment typically needs the
  Workers Paid plan ($5/month) from the start (**owner correction of 2026-11-09**; this page first said $0 up to 10k).
  MapTiler: $30 at 1k and 10k, about $705 at 100k. [estimate]
- **Terms:** Protomaps describes its tiles as an ODbL produced work (one visible OSM credit; a legal check, MAP-LICENSES.md); styles CC0, code BSD-3. MapTiler Free
  is non-commercial only (Terms §1.2), shows a logo and pauses at its limit; server-side caching is forbidden (§7.2).
  [source]
- **Stack:** the Worker serves TileJSON and z/x/y, so MapLibre 6.15 takes a plain `vector` source; no new client
  package. MapTiler bills per tile request with plain MapLibre ("Switching to sessions is not technically possible");
  per-session billing needs `@maptiler/sdk` 4.2.1, which depends on maplibre-gl 5.24: a downgrade and a second map
  library, against ADR-0006. [source]
- **Brand:** the full Protomaps v4 schema (roads with names, places, water, landuse, buildings, POIs), so the Printed
  Atlas style is written against it with map tokens only, in light and dark.
- **Costs of the choice:** a monthly or quarterly re-extract, a Cloudflare zone for the tiles domain (the domain is an
  owner blocker already), self-hosted glyphs, heavy low-zoom tiles (mitigation below).

Choose MapTiler only if no operations work at all is worth ≥ $30/month.

## Measurements (Protomaps)

Tool: go-pmtiles v1.31.2 (darwin arm64; its SHA-256 matches GitHub's asset digest `40528f7f…80f3d`). Source:
`https://build.protomaps.com/20261109.pmtiles` (139.4 GB, tiles v4.15.2, planetiler 0.10.2, OSM 2026-11-09T04:00Z;
attribution metadata "© OpenStreetMap"). [measured]

| Extract | bbox | max z | Time | Size | Tiles |
|---|---|---|---|---|---|
| Belgium | 2.5,49.45,6.45,51.55 | 15 | 133.7 s | 1,311,204,410 B | 145,839 (141,384 unique) |
| Belgium | same | 14 | dry run | 577 MB | - |
| Benelux | 2.5,49.4,7.25,53.6 | 15 | 311.4 s (first attempt: network timeout at 87%) | 2,739,634,478 B | 356,250 |
| The app's pan bounds | -2.5,47.2,10.5,54.8 | 15 | dry run | 8.9 GB | 1,742,240 |

Both archives pass `pmtiles verify`. [measured]

Belgium per zoom: z0–9 under 11 MB in all; z10 15.6 MB; z11 36.2; z12 80.0; z13 144.6; z14 290.4; z15 734.1 (56% of
the archive; with a z14 cap MapLibre overzooms to z17). City-centre tiles are 65–130 KB gzip each at z12/14/15 in Ghent,
Brussels and Antwerp (3×3 blocks 0.42–0.98 MB). [measured]

**Session model** (scripted: Belgium fit, fly-in at z9.5/10.5/11.5, city z12.2, neighbourhood z14.2, street z15.2 with
three pans, back to z13.2; cold cache; real tile sizes): desktop 1440×900 about 66 tiles and 7.4 MB, phone 390×844 about
29 tiles and 3.2 MB. 60% of desktop bytes are z7–11. **Mitigation:** keep the Natural Earth sheet below z10–11 and set
the Protomaps source `minzoom` there: z12–15 alone is 39 tiles and 3.0 MB. Glyphs add about 100–300 KB per session,
cached. Cost inputs: about 50 requests and 5 MB per session (40% desktop, 60% phone). [measured / estimate]

## Monthly cost (USD, excl. VAT) [estimate from [source] prices]

R2: $0.015/GB-month (10 GB free), class B $0.36/M (10M free), egress free. Workers Free: 100k requests/day; Paid $5
with 10M requests included. A cached tile still runs the Worker.

| Sessions/month | Protomaps (R2 + Worker) | MapTiler (Flex, plain MapLibre) |
|---|---|---|
| 1,000 | $5 (Workers Paid) | $30 (Free fits the quota but is non-commercial) |
| 10,000 | $5 | $30 |
| 100,000 | ≈ $5 | ≈ $705 ($30 + 4.5M × $0.15/1k) |

Other ways to serve Protomaps, not recommended: direct `pmtiles://` range reads from R2 ($0 but no edge cache, ≥ 500 ms
cold reads, a 5–8 KB client package); Vercel Blob (Hobby is non-commercial; about $70/month at 100k); a Next.js Route
Handler range-reading the archive (about $75/month at 100k).

## Licensing and attribution

- **Protomaps tiles:** "Open Database License Produced Work (OpenStreetMap attribution required)"; coastlines (ODbL),
  Natural Earth (public domain), ESA WorldCover (CC-BY 4.0, only with the landcover layer). Styles CC0, code BSD-3; a
  fork must not use the Protomaps name. Required credit:
  `© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>` (Protomaps credit optional), visible without
  interaction; the current non-compact attribution control complies.
- **Glyphs:** Noto Sans (SIL OFL 1.1) from protomaps/basemaps-assets; Latin ranges suffice for Benelux. IBM Plex Sans is
  under the SIL OFL 1.1 too and may be used commercially; Noto is kept because its glyph ranges are ready-made (owner,
  2026-11-09). Licences in full: `docs/operations/MAP-LICENSES.md`.
- **Share-alike:** shop data stays in its own source, never merged into the OSM archive.
- **MapTiler:** `© MapTiler © OpenStreetMap contributors` on every plan, plus the logo on Free; removing the MapTiler
  credit needs written permission (§5.4).

## Operations (Protomaps)

1. Refresh monthly or quarterly: `pmtiles extract https://build.protomaps.com/<date>.pmtiles belgium-<date>.pmtiles
   --bbox=… --maxzoom=15` (2–5 minutes; retry on a timeout), upload under a new dated name, repoint, delete the old file
   after the cache TTL.
2. Pin tiles v4 and styles 5.x (the next breaking tiles release renames road kinds).
3. Cloudflare: an R2 bucket, the Worker from `protomaps/PMTiles/serverless/cloudflare` with `ALLOWED_ORIGINS` and a
   long `CACHE_CONTROL`, a custom domain on the owner's zone, a rate-limit rule.
4. Glyphs hosted with the site.

## Not verified

MapTiler tile sizes, max zoom and real request counts (needs an account); whether sprites bill on MapTiler; the Flex
annual price; R2 latency and Worker CPU in production; Vercel's limit on large files in `public/`. Session figures are
modelled from measured tiles, not from real users.

## Sources (accessed 2026-11-09)

docs.protomaps.com (basemaps/downloads, basemaps/maplibre, deploy/cloudflare, pmtiles/cloud-storage, pmtiles/maplibre);
build-metadata.protomaps.dev/builds.json; github.com/protomaps/basemaps (README, LICENSE_DATA.md, CHANGELOG.md),
basemaps-assets, PMTiles, go-pmtiles v1.31.2; github.com/maplibre/font-maker; github.com/IBM/plex LICENSE.txt;
registry.npmjs.org (pmtiles, @protomaps/basemaps, @maptiler/sdk, maplibre-gl); developers.cloudflare.com (r2/pricing,
workers/platform/pricing, r2/buckets/public-buckets, cache default behaviour); vercel.com/docs (blob pricing, hobby,
pricing, fra1); maptiler.com (cloud/pricing, terms/cloud), docs.maptiler.com (sessions-vs-requests, attribution, schema);
osmfoundation.org/wiki/Licence/Attribution_Guidelines.
