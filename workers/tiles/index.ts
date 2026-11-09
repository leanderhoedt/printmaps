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
 */

/** The R2 bucket as this Worker uses it (the Workers runtime's R2Bucket.get with a range and a precondition). */
export type Bucket = {
  get(
    key: string,
    options: { range: { offset: number; length: number }; onlyIf?: { etagMatches: string } },
  ): Promise<{ etag: string; arrayBuffer?: () => Promise<ArrayBuffer> } | null>
}
export type Env = {
  TILES: Bucket
  /** The atlas's origins, comma-separated (https://example.org,http://localhost:3000). */
  ALLOWED_ORIGINS: string
}

const IMMUTABLE = "public, max-age=31536000, immutable"
const PATH = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\.json|\/(\d{1,2})\/(\d{1,8})\/(\d{1,8})\.mvt)$/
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

async function fromArchive(env: Env, origin: string, path: RegExpExecArray): Promise<Response> {
  const [, name, z, x, y] = path
  const archive = new PMTiles(new R2Source(env.TILES, `${name}.pmtiles`), directories)
  try {
    if (z === undefined) {
      const tileJson = await archive.getTileJson(`${origin}/${name}`)
      return Response.json(tileJson, { headers: { "cache-control": IMMUTABLE } })
    }
    const [zoom, column, row] = [Number(z), Number(x), Number(y)]
    if (zoom > 26 || column >= 2 ** zoom || row >= 2 ** zoom) return empty(404)
    const tile = await archive.getZxy(zoom, column, row)
    // No tile there (beyond the extract or its zooms): an empty tile, which the map draws as nothing.
    if (!tile) return new Response(null, { status: 204, headers: { "cache-control": IMMUTABLE } })
    if ((await archive.getHeader()).tileType !== TileType.Mvt) throw new Error("not vector tiles")
    return new Response(tile.data, {
      headers: { "content-type": "application/x-protobuf", "cache-control": IMMUTABLE },
    })
  } catch (error) {
    if (error instanceof MissingArchive) return empty(404)
    console.error("Tiles unavailable", name, z ?? "tilejson", x ?? "", y ?? "", String(error))
    return empty(503, { "retry-after": "60" })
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
  const allowed = env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
  if (origin !== null && !allowed.includes(origin)) return empty(403)
  const cors = (response: Response, status: "hit" | "miss" | null) => {
    const headers = new Headers(response.headers)
    headers.set("vary", "origin")
    if (origin) headers.set("access-control-allow-origin", origin)
    if (status) headers.set("x-tile-cache", status)
    return new Response(response.body, { status: response.status, headers })
  }
  if (request.method === "OPTIONS")
    return cors(
      empty(204, {
        "access-control-allow-methods": "GET, HEAD",
        "access-control-max-age": "86400",
      }),
      null,
    )
  if (request.method !== "GET" && request.method !== "HEAD")
    return empty(405, { allow: "GET, HEAD, OPTIONS" })
  const url = new URL(request.url)
  const path = PATH.exec(url.pathname)
  if (!path) return cors(empty(404), null)
  const key = new Request(`${url.origin}${url.pathname}`)
  const cached = await cache.match(key)
  if (cached) return cors(cached, "hit")
  const response = await fromArchive(env, url.origin, path)
  if (response.headers.get("cache-control") === IMMUTABLE) later(cache.put(key, response.clone()))
  return cors(response, "miss")
}

export default {
  fetch: (request: Request, env: Env, ctx: { waitUntil(work: Promise<unknown>): void }) =>
    handle(request, env, (caches as unknown as { default: Cache }).default, (work) =>
      ctx.waitUntil(work),
    ),
}
