import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

// Geo-expansion ticket 02 (ADR-0012 §5, D-084 §5): no server instance loads the gazetteer. Places resolve through
// lookup_places (lib/gazetteer.ts, lib/place-pages.ts); the reads of public.places left are each of one place or
// joined to published shops, and a new one is reviewed here. Ticket 03: the region filter reads place_regions(), one
// index probe per region, instead of every place's region.
const files = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => path.join(dir, f))
const server = [...files("app"), ...files("lib"), ...files("components"), "proxy.ts"]
const read = (f: string) => readFileSync(f, "utf8")

describe("place reads (ticket 02)", () => {
  it("the whole-gazetteer read is gone", () => {
    expect(server.filter((f) => /readGazetteer|getGazetteer/.test(read(f)))).toEqual([])
  })

  it("reads public.places only where one place or published shops' places are read", () => {
    expect(server.filter((f) => /public\.places\b/.test(read(f))).sort()).toEqual([
      "lib/discovery/search.ts", // one place's land area, by slug, per result
      "lib/landing.ts", // joined to published shops
      "lib/shops/profile.ts", // one place's land area, by slug
      "lib/social/data.ts", // joined to published shops
    ])
  })
})
