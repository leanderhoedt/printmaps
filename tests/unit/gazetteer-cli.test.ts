import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { creditProblems } from "../../lib/gazetteer-source"
import { manifestCreditProblems, takeFlag } from "../../scripts/gazetteer/load"
import type { Manifest } from "../../scripts/gazetteer/plan"

// The production load's gates that need no database: the credits the methodology page must carry before any place
// loads (ADR-0012 §3, D-084 §5), and a flag whose value is missing.
const production = JSON.parse(readFileSync("scripts/gazetteer/sources.json", "utf8")) as Manifest
const page = readFileSync("content/pages/methodology.md", "utf8")
const credit = (key: string) => production.sources[key]!.attribution

describe("pnpm gazetteer credits: the sources a load uses are credited on the methodology page", () => {
  it("passes for NL and LU with the page as it is: the manifest's words are on it", () => {
    expect(manifestCreditProblems(production, ["NL", "LU"], page)).toEqual([])
  })

  it("fails closed when a source's attribution is not on the page word for word", () => {
    const without = page.replace(credit("cbs"), "CBS")
    expect(manifestCreditProblems(production, ["NL", "LU"], without)).toEqual([
      `source "${production.sources.cbs!.name}": its attribution is not on content/pages/methodology.md: "${credit("cbs")}"`,
    ])
    expect(manifestCreditProblems(production, ["NL", "LU"], "")).toHaveLength(3) // GeoNames, CBS, ACT
  })

  it("reads the page as the data guard does: whitespace flattened", () => {
    const wrapped = page.replace(credit("geonames"), credit("geonames").replace(/, /g, ",\n  "))
    expect(manifestCreditProblems(production, ["NL", "LU"], wrapped)).toEqual([])
  })

  it("asks no credit of a public-domain source, and none of a source no requested country uses", () => {
    const without = page.replace(credit("naturalEarth"), "").replace(credit("statbel"), "")
    expect(manifestCreditProblems(production, ["NL", "LU"], without)).toEqual([])
    // Belgium uses Statbel, whose credit is not on the page yet.
    expect(manifestCreditProblems(production, ["BE"], page)).toEqual([
      `source "${production.sources.statbel!.name}": its attribution is not on content/pages/methodology.md: "${credit("statbel")}"`,
    ])
  })

  it("fails for a CC BY attribution that does not say the data was changed, and for none at all", () => {
    const unchanged = structuredClone(production)
    unchanged.sources.cbs!.attribution = "Source: CBS (Statistics Netherlands), CC BY 4.0"
    expect(
      manifestCreditProblems(unchanged, ["NL"], `${page}\n${unchanged.sources.cbs!.attribution}`),
    ).toEqual([
      `source "${production.sources.cbs!.name}": its attribution does not say the data was changed`,
    ])
    unchanged.sources.act!.attribution = " "
    expect(manifestCreditProblems(unchanged, ["LU"], page)).toEqual([
      `source "${production.sources.act!.name}" has no attribution`,
    ])
  })

  it("refuses a country the manifest does not know, and an empty list", () => {
    expect(() => manifestCreditProblems(production, ["NL", "ZZ"], page)).toThrow(
      "No country config in the manifest for: ZZ.",
    )
    expect(() => manifestCreditProblems(production, [], page)).toThrow("(none given)")
  })

  it("is the rule the data guard applies to the loaded sources (creditProblems)", () => {
    expect(
      creditProblems(
        [
          { name: "A", license: "Public domain", attribution: null },
          { name: "B", license: "CC0 1.0", attribution: "Source: B, CC0" },
        ],
        "Source:  B,\nCC0",
      ),
    ).toEqual([])
  })
})

describe("takeFlag", () => {
  it("takes a flag and its value out of the arguments, wherever the flag stands", () => {
    const args = ["NL", "--dir", "sources", "LU"]
    expect(takeFlag(args, "--dir")).toBe("sources")
    expect(args).toEqual(["NL", "LU"])
    expect(takeFlag(args, "--out")).toBeUndefined()
  })

  it("throws when the value is missing or is another flag, rather than reading a country as the value", () => {
    expect(() => takeFlag(["NL", "--dir"], "--dir")).toThrow("--dir needs a value.")
    expect(() => takeFlag(["--dir", "--out", "x"], "--dir")).toThrow("--dir needs a value.")
    expect(() => takeFlag(["--expect-checksums", "--"], "--expect-checksums")).toThrow(
      "--expect-checksums needs a value.",
    )
  })
})
