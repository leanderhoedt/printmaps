import { afterEach, describe, expect, it, vi } from "vitest"

import { isActivity, reportTileFailure } from "@/lib/activity"
import { tileFailure } from "@/lib/map/tile-failure"

// Ticket 104 (owner's N-5): a street-tile failure in a visitor's browser is counted once per visit with its kind, and
// logged for alerting at most once a minute per server process. These are the classification, the event list and the
// log's bound; the browser's single beacon is tests/e2e/basemap.spec.ts.

/** As MapLibre's AJAXError: an HTTP status (0 when nothing answered) on an Error. */
const ajax = (status: number) =>
  Object.assign(new Error(`AJAXError: (${status}): https://tiles.example/14/1/2.mvt`), { status })

describe("tileFailure", () => {
  it("an error status from the tile host is http", () => {
    expect(tileFailure(ajax(404))).toBe("http")
    expect(tileFailure(ajax(503))).toBe("http")
  })
  it("no answer at all (offline, refused, blocked) is network", () => {
    expect(tileFailure(ajax(0))).toBe("network")
  })
  it("a tile the map could not use is other", () => {
    expect(tileFailure(new Error("Unimplemented type: 4"))).toBe("other")
  })
  it("an aborted request, or something that is not an error, is not a failure", () => {
    expect(tileFailure(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBeNull()
    expect(tileFailure(undefined)).toBeNull()
  })
})

describe("the map_tiles_failed event", () => {
  it("carries only its kind", () => {
    for (const kind of ["http", "network", "other"])
      expect(isActivity("map_tiles_failed", kind)).toBe(true)
    expect(isActivity("map_tiles_failed", "")).toBe(false)
    expect(isActivity("map_tiles_failed", "https://tiles.example/14/1/2.mvt")).toBe(false)
  })
})

describe("reportTileFailure", () => {
  afterEach(() => vi.restoreAllMocks())
  it("logs the first at once, then at most one line a minute with the counts since the last", () => {
    const lines: string[] = []
    vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line))
    const start = 1_800_000_000_000
    reportTileFailure("http", start)
    reportTileFailure("http", start + 1_000)
    reportTileFailure("network", start + 30_000)
    expect(lines).toHaveLength(1)
    reportTileFailure("http", start + 61_000)
    expect(lines).toHaveLength(2)
    expect(JSON.parse(lines[0]!)).toMatchObject({ event: "map_tiles_failed", counts: { http: 1 } })
    expect(JSON.parse(lines[1]!)).toMatchObject({ counts: { http: 2, network: 1 } })
  })
})
