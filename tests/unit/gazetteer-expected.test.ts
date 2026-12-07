import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import {
  planCounts,
  samePlan,
  verifyFiles,
  type Expected,
  type LoadReport,
} from "../../scripts/gazetteer/load"
import type { Manifest } from "../../scripts/gazetteer/plan"

// The production load applies the files its reviewed dry run downloaded, not a fresh download (GeoNames regenerates its
// files daily): files the manifest does not pin are accepted only when `--expect-checksums <report.json>` lists them
// with their sha256 (docs/GAZETTEER.md "Production load"). Pinned files keep their pins.
const DIR = "tests/fixtures/gazetteer"
const pinned = JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8")) as Manifest
const unpinned = structuredClone(pinned)
for (const source of Object.values(unpinned.sources))
  for (const file of source.files) file.checksum = null
const COUNTRIES = ["NL", "LU"]
const reviewed: Expected = verifyFiles(unpinned, DIR, COUNTRIES).files.map((f) => ({
  path: f.path,
  sha256: f.sha256,
}))
const states = (manifest: Manifest, expected?: Expected) =>
  Object.fromEntries(
    verifyFiles(manifest, DIR, COUNTRIES, expected).files.map((f) => [f.path, f.state]),
  )

describe("--expect-checksums: files the manifest does not pin", () => {
  it("are unpinned without the flag, as before", () => {
    expect(new Set(Object.values(states(unpinned)))).toEqual(new Set(["unpinned"]))
  })

  it("match: every file listed, with its sha256", () => {
    expect(reviewed.length).toBeGreaterThan(5)
    expect(new Set(Object.values(states(unpinned, reviewed)))).toEqual(new Set(["expected"]))
  })

  it("mismatch: a file whose bytes differ from the listed sha256 is changed", () => {
    const wrong = reviewed.map((e, i) => (i === 0 ? { ...e, sha256: "0".repeat(64) } : e))
    const result = states(unpinned, wrong)
    expect(result[reviewed[0]!.path]).toBe("changed")
    expect(Object.values(result).filter((s) => s === "changed")).toHaveLength(1)
  })

  it("missing entry: a file the load needs but the report does not list refuses the load", () => {
    expect(() => states(unpinned, reviewed.slice(1))).toThrow(`not listed: ${reviewed[0]!.path}`)
    expect(() => states(unpinned, [])).toThrow("not listed:")
  })

  it("extra file: a listed file the load does not use refuses the load", () => {
    const extra = { path: "geonames/BE.txt", sha256: "1".repeat(64) }
    expect(() => states(unpinned, [...reviewed, extra])).toThrow(
      "listed but not used by this load: geonames/BE.txt",
    )
  })

  it("a file listed twice refuses the load", () => {
    expect(() => states(unpinned, [...reviewed, reviewed[0]!])).toThrow(
      `listed twice: ${reviewed[0]!.path}`,
    )
  })
})

describe("--expect-checksums: files the manifest pins", () => {
  it("keep their pins: a match stays a match, and the pin still catches a changed file", () => {
    expect(new Set(Object.values(states(pinned, reviewed)))).toEqual(new Set(["match"]))
    const repinned = structuredClone(pinned)
    repinned.sources.geonames!.files.find((f) => f.path === "geonames/NL.txt")!.checksum =
      `sha256:${"0".repeat(64)}`
    expect(states(repinned, reviewed)["geonames/NL.txt"]).toBe("changed")
  })

  it("also have to match the report", () => {
    const wrong = reviewed.map((e) =>
      e.path === "geonames/NL.txt" ? { ...e, sha256: "0".repeat(64) } : e,
    )
    expect(states(pinned, wrong)["geonames/NL.txt"]).toBe("changed")
  })
})

describe("the production dry run must plan what the reviewed dry run planned", () => {
  const country = (insert: number, update: number, unchanged: number, leftOut: number) =>
    ({
      insert: Array.from({ length: insert }, (_, i) => `p${i}`),
      update: Array.from({ length: update }, (_, i) => `u${i}`),
      unchanged,
      plan: { leftOut: Array.from({ length: leftOut }, () => ({})) },
    }) as unknown as LoadReport["countries"][string]
  const report = (countries: LoadReport["countries"], refused: string[] = []) =>
    ({ refused, countries }) as unknown as LoadReport
  const base = () => report({ NL: country(342, 0, 0, 1), LU: country(100, 0, 0, 0) })

  it("counts new, changed, unchanged and left out places per country, and the refusals", () => {
    expect(planCounts(base())).toEqual({
      refused: 0,
      countries: {
        LU: { new: 100, changed: 0, unchanged: 0, leftOut: 0 },
        NL: { new: 342, changed: 0, unchanged: 0, leftOut: 1 },
      },
    })
  })

  it("accepts an identical plan, whatever else the reports hold", () => {
    expect(samePlan(base(), { ...base(), at: "later" } as LoadReport)).toBe(true)
  })

  it("refuses any difference in a count, a missing country, or a refusal", () => {
    expect(samePlan(base(), report({ NL: country(342, 0, 0, 1), LU: country(99, 0, 1, 0) }))).toBe(
      false,
    )
    expect(samePlan(base(), report({ NL: country(342, 1, 0, 1), LU: country(100, 0, 0, 0) }))).toBe(
      false,
    )
    expect(samePlan(base(), report({ NL: country(342, 0, 0, 1) }))).toBe(false)
    expect(
      samePlan(report({}, ["NL: no countries row"]), report({}, ["NL: no countries row"])),
    ).toBe(false)
  })
})
