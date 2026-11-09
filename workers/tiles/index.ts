import { PMTiles, ResolvedValueCache, EtagMismatch, TileType, type Source } from "pmtiles"

/*
 * D-057 (ticket 22, docs/operations/MAP-TILES.md): the atlas's street tiles, served by a Cloudflare Worker from a
 * Protomaps basemap extract (OpenStreetMap, ODbL) in an R2 bucket. `/<archive>.json` is its TileJSON and
 * `/<archive>/<z>/<x>/<y>.mvt` a tile, where `<archive>` names `<archive>.pmtiles` in the bucket. An archive's name
 * carries its date (belgium-20261109), so a new extract is a new name: every answer is immutable and the edge caches it
 * for a year; the atlas switches by rebuilding with the new TileJSON URL. Each tile is read from the archive with
 * ranged reads; its header and directories stay in memory per isolate. Only the atlas's own origins may draw the tiles
 * in a browser (another site's page gets 403); a query string is ignored, so it can neither carry anything to the
 * cache nor bypass it. Nothing about a visitor is logged: a failure logs the archive and the tile, then answers 503.
 * `/<archive>/health` reads the bucket live (never cached), for an uptime check. Its deployment settings (name, bucket,
 * origins, logs off) are in MAP-TILES.md "Provisioning".
 */

/** The R2 bucket as this Worker uses it (the Workers runtime's R2Bucket.get with a range and a precondition). */
export type Bucket = {
  head(key: string): Promise<object | null>
  get(
    key: string,
    options: { range: { offset: number; length: number }; onlyIf?: { etagMatches: string } },
  ): Promise<{ etag: string; arrayBuffer?: () => Promise<ArrayBuffer> } | null>
}
export type Env = {
  TILES: Bucket
  /** The atlas's origins, comma-separated (https://example.org,http://localhost:3000). */
  ALLOWED_ORIGINS?: string
}

const IMMUTABLE = "public, max-age=31536000, immutable"
// An archive's name, then its TileJSON, a tile (numbers without leading zeros, so one tile has one address) or its
// health check.
const PATH =
  /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\.json|\/health|\/(0|[1-9]\d?)\/(0|[1-9]\d{0,7})\/(0|[1-9]\d{0,7})\.mvt)$/
/** Headers and directories of the archives, shared by the requests an isolate serves. */
const directories = new ResolvedValueCache(50)

class MissingArchive extends Error {}

/** An archive in the bucket, read in ranges; a changed archive (another ETag) is read afresh by PMTiles. */
class R2Source implements Source {
  bucket: Bucket
  key: string
  constructor(bucket: Bucket, key: string) {
    this.bucket = bucket
    this.key = key
  }
  getKey = () => this.key
  async getBytes(offset: number, length: number, _signal?: AbortSignal, etag?: string) {
    const object = await this.bucket.get(this.key, {
      range: { offset, length },
      ...(etag && { onlyIf: { etagMatches: etag } }),
    })
    if (!object) throw new MissingArchive()
    if (!object.arrayBuffer) throw new EtagMismatch() // replaced since its header was read
    return { data: await object.arrayBuffer(), etag: object.etag }
  }
}

const empty = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers: { "cache-control": "no-store", ...headers } })

/** What a path asks for: an archive's TileJSON, one of its tiles, or whether the bucket answers for it. */
type Asked = { archive: string; tile?: [number, number, number]; health?: true }

function read(pathname: string): Asked | null {
  const match = PATH.exec(pathname)
  if (!match) return null
  const [, archive, z, x, y] = match
  if (pathname.endsWith("/health")) return { archive: archive!, health: true }
  return { archive: archive!, ...(z !== undefined && { tile: [Number(z), Number(x), Number(y)] }) }
}

/** The answer from the archive, and whether the edge may keep it (map data under a dated name: yes, failures: no). */
async function fromArchive(env: Env, origin: string, asked: Asked) {
  const keep = (response: Response) => ({ response, keep: true })
  const fail = (response: Response) => ({ response, keep: false })
  const key = `${asked.archive}.pmtiles`
  try {
    // For monitoring: a live read from the bucket, never from a cache.
    if (asked.health) return fail(empty((await env.TILES.head(key)) ? 200 : 404))
    const archive = new PMTiles(new R2Source(env.TILES, key), directories)
    if (!asked.tile) {
      const tileJson = await archive.getTileJson(`${origin}/${asked.archive}`)
      return keep(Response.json(tileJson, { headers: { "cache-control": IMMUTABLE } }))
    }
    const [z, x, y] = asked.tile
    if (z > 26 || x >= 2 ** z || y >= 2 ** z) return fail(empty(404))
    if ((await archive.getHeader()).tileType !== TileType.Mvt) throw new Error("not vector tiles")
    const tile = await archive.getZxy(z, x, y)
    // No tile there (beyond the extract or its zooms): an empty tile, which the map draws as nothing.
    if (!tile)
      return keep(new Response(null, { status: 204, headers: { "cache-control": IMMUTABLE } }))
    return keep(
      new Response(tile.data, {
        headers: { "content-type": "application/x-protobuf", "cache-control": IMMUTABLE },
      }),
    )
  } catch (error) {
    if (error instanceof MissingArchive) return fail(empty(404))
    console.error(
      "Tiles unavailable",
      asked.archive,
      asked.tile?.join("/") ?? "tilejson",
      String(error),
    )
    return fail(empty(503, { "retry-after": "60" }))
  }
}

/** One request; `cache` is the edge cache (caches.default), `later` keeps a cache write alive after the answer. */
export async function handle(
  request: Request,
  env: Env,
  cache: Cache,
  later: (work: Promise<unknown>) => void,
): Promise<Response> {
  const origin = request.headers.get("origin")
  // Without the setting no page may use the tiles (fail closed).
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean)
  if (origin !== null && !allowed.includes(origin)) return empty(403)
  // The answer for this origin: CORS for an allowed page, and whether it came from the edge cache. Neither is kept in
  // the shared cache.
  const forOrigin = (response: Response, cacheState?: "hit" | "miss") => {
    const headers = new Headers(response.headers)
    headers.set("vary", "origin")
    if (origin) headers.set("access-control-allow-origin", origin)
    if (cacheState) headers.set("x-tile-cache", cacheState)
    return new Response(response.body, { status: response.status, headers })
  }
  if (request.method === "OPTIONS")
    return forOrigin(
      empty(204, {
        "access-control-allow-methods": "GET, HEAD",
        "access-control-max-age": "86400",
      }),
    )
  if (request.method !== "GET" && request.method !== "HEAD")
    return empty(405, { allow: "GET, HEAD, OPTIONS" })
  const url = new URL(request.url)
  const asked = read(url.pathname)
  if (!asked) return forOrigin(empty(404))
  const key = new Request(`${url.origin}${url.pathname}`)
  const cached = asked.health ? undefined : await cache.match(key)
  if (cached) return forOrigin(cached, "hit")
  const { response, keep } = await fromArchive(env, url.origin, asked)
  if (keep) later(cache.put(key, response.clone()))
  return forOrigin(response, asked.health ? undefined : "miss")
}

const worker = {
  fetch: (request: Request, env: Env, ctx: { waitUntil(work: Promise<unknown>): void }) =>
    handle(request, env, (caches as unknown as { default: Cache }).default, (work) =>
      ctx.waitUntil(work),
    ),
}
export default worker
