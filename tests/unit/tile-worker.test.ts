import { readFileSync } from "node:fs"

import { afterEach, describe, expect, it, vi } from "vitest"

import { handle, type Bucket, type Env } from "../../workers/tiles/index"

// D-057 (ticket 22): the tile Worker against a one-tile Protomaps extract of central Ghent (tests/fixtures/tiles,
// OpenStreetMap, ODbL), through a stand-in for its R2 bucket (ranged reads with an ETag precondition, as R2 answers them)
// and for the edge cache.
const ARCHIVE = readFileSync(new URL("../fixtures/tiles/ghent-z12.pmtiles", import.meta.url))
const SITE = "https://atlas.example"
const BASE = "https://tiles.example"
const TILE = "/ghent-z12/12/2090/1370.mvt" // the fixture's one tile

function setup() {
  const reads: { offset: number; length: number }[] = []
  const state = { etag: "v1", fail: false }
  const bucket: Bucket = {
    async head(key) {
      if (state.fail) throw new Error("R2 unavailable")
      return key === "ghent-z12.pmtiles" ? { etag: state.etag } : null // gitleaks:allow (an R2 object name)
    },
    async get(key, { range, onlyIf }) {
      if (state.fail) throw new Error("R2 unavailable")
      if (key !== "ghent-z12.pmtiles") return null
      reads.push(range)
      if (onlyIf && onlyIf.etagMatches !== state.etag) return { etag: state.etag }
      const bytes = ARCHIVE.subarray(range.offset, range.offset + range.length)
      return { etag: state.etag, arrayBuffer: async () => new Uint8Array(bytes).buffer }
    },
  }
  const stored = new Map<string, Response>()
  const cache = {
    match: async (request: Request) => stored.get(request.url)?.clone(),
    put: async (request: Request, response: Response) => void stored.set(request.url, response),
  } as unknown as Cache
  const pending: Promise<unknown>[] = []
  const env: Env = { TILES: bucket, ALLOWED_ORIGINS: `${SITE}, http://localhost:3000` }
  const get = async (path: string, init: RequestInit = { headers: { origin: SITE } }) => {
    const response = await handle(new Request(`${BASE}${path}`, init), env, cache, (work) =>
      pending.push(work),
    )
    await Promise.all(pending)
    return response
  }
  return { get, reads, state, stored }
}

afterEach(() => vi.restoreAllMocks())

describe("the tile Worker (D-057)", () => {
  it("answers TileJSON for an archive, from the edge cache the second time", async () => {
    const { get, reads } = setup()
    const first = await get("/ghent-z12.json")
    expect(first.status).toBe(200)
    expect(first.headers.get("cache-control")).toBe("public, max-age=31536000, immutable")
    expect(first.headers.get("access-control-allow-origin")).toBe(SITE)
    expect(first.headers.get("x-tile-cache")).toBe("miss")
    const tileJson = await first.json()
    expect(tileJson).toMatchObject({
      tiles: [`${BASE}/ghent-z12/{z}/{x}/{y}.mvt`],
      minzoom: 12,
      maxzoom: 12,
      attribution: expect.stringContaining("OpenStreetMap"),
    })
    const count = reads.length
    const second = await get("/ghent-z12.json")
    expect(second.headers.get("x-tile-cache")).toBe("hit")
    expect(await second.json()).toEqual(tileJson)
    expect(reads.length).toBe(count)
  })

  it("serves a tile decompressed, from ranged reads only, and an empty answer where the extract has none", async () => {
    const { get, reads } = setup()
    const tile = await get(TILE)
    expect(tile.status).toBe(200)
    expect(tile.headers.get("content-type")).toBe("application/x-protobuf")
    const bytes = new Uint8Array(await tile.arrayBuffer())
    expect(bytes.length).toBeGreaterThan(1000)
    expect([bytes[0], bytes[1]]).not.toEqual([0x1f, 0x8b]) // not gzip: the edge compresses for the browser
    expect(bytes[0]).toBe(0x1a) // a vector tile's first layer
    for (const range of reads) expect(range.length).toBeLessThan(ARCHIVE.length)
    expect((await get("/ghent-z12/12/0/0.mvt")).status).toBe(204)
    expect((await get("/ghent-z12/3/9/0.mvt")).status).toBe(404) // no such tile at zoom 3
    expect((await get("/belgium-19990101.json")).status).toBe(404)
    expect((await get("/../secret.pmtiles")).status).toBe(404)
    expect((await get("/ghent-z12/012/2090/1370.mvt")).status).toBe(404) // one address per tile
    const head = await get(TILE, { method: "HEAD", headers: { origin: SITE } })
    expect(head.status).toBe(200)
  })

  it("draws only on the atlas's own origins", async () => {
    const { get } = setup()
    expect((await get(TILE, { headers: { origin: "https://other.example" } })).status).toBe(403)
    expect((await get(TILE, { headers: { origin: "null" } })).status).toBe(403) // a sandboxed or file page
    const direct = await get(TILE, {})
    expect(direct.status).toBe(200) // no Origin: not a page of another site
    expect(direct.headers.get("access-control-allow-origin")).toBeNull()
    const local = await get(TILE, { headers: { origin: "http://localhost:3000" } })
    expect(local.headers.get("access-control-allow-origin")).toBe("http://localhost:3000")
    const preflight = await get(TILE, { method: "OPTIONS", headers: { origin: SITE } })
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get("access-control-allow-methods")).toBe("GET, HEAD")
    expect((await get(TILE, { method: "POST", headers: { origin: SITE } })).status).toBe(405)
  })

  it("ignores a query string: it neither bypasses the cache nor reaches it", async () => {
    const { get, stored } = setup()
    await get("/ghent-z12.json?q=private+search")
    expect((await get("/ghent-z12.json?other=1")).headers.get("x-tile-cache")).toBe("hit")
    expect([...stored.keys()]).toEqual([`${BASE}/ghent-z12.json`])
  })

  it("rereads an archive replaced under the same name, and fails closed with a 503 that is never cached", async () => {
    const { get, state, reads } = setup()
    expect((await get("/ghent-z12.json")).status).toBe(200)
    state.etag = "v2" // the object changed since its header was read
    const before = reads.length
    expect((await get(TILE)).status).toBe(200)
    expect(reads.slice(before).some((r) => r.offset === 0)).toBe(true) // its header read again
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    const broken = setup()
    broken.state.etag = "v2"
    broken.state.fail = true
    const down = await broken.get(TILE)
    expect(down.status).toBe(503)
    expect(down.headers.get("cache-control")).toBe("no-store")
    expect(broken.stored.size).toBe(0)
    // The log names the archive and the tile, never the visitor.
    expect(error).toHaveBeenCalledWith(
      "Tiles unavailable",
      "ghent-z12",
      "12/2090/1370",
      expect.any(String),
    )
  })

  it("answers a health check from the bucket itself, never from the cache", async () => {
    const { get, state, stored } = setup()
    expect((await get("/ghent-z12/health", {})).status).toBe(200)
    expect((await get("/belgium-19990101/health", {})).status).toBe(404)
    vi.spyOn(console, "error").mockImplementation(() => {})
    state.fail = true
    expect((await get("/ghent-z12/health", {})).status).toBe(503)
    expect(stored.size).toBe(0)
  })
})
