import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Ticket 22 (FR-009, D-030): the Ghent OpenStreetMap extract is a style reference for the validation prototype only.
// No production code path or served file may use it, nor any public OpenStreetMap tile server (docs/05).
const root = new URL("../../", import.meta.url)
const files = ["app", "components", "lib", "public", "proxy.ts", "next.config.ts"].flatMap(
  (entry) =>
    entry.includes(".")
      ? [entry]
      : (readdirSync(new URL(`${entry}/`, root), { recursive: true }) as string[])
          .filter((f) => /\.(ts|tsx|css|json|geojson|mjs|js|html|md)$/.test(f))
          .map((f) => `${entry}/${f}`),
)

describe("the production base map", () => {
  it("never reads the prototype OSM extract or a public OSM tile server", () => {
    expect(files.length).toBeGreaterThan(100)
    for (const file of files) {
      const text = readFileSync(new URL(file, root), "utf8")
      expect(text, file).not.toMatch(/osm-ghent|validation\/landing\/data\/osm/)
      expect(text, file).not.toMatch(/tile\.openstreetmap\.org|tile\.osm\.org/)
    }
  })
})
