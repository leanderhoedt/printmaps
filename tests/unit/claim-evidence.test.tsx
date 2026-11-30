import { readFileSync } from "node:fs"

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { MarkdownBody } from "../../components/editorial/markdown"
import { parseEvidenceGuidance, readEvidenceGuidance } from "../../lib/claim-evidence"

// Geo-expansion ticket 08 (ADR-0012 §10): each Wave 1 country's guidance on the evidence that links a person to a
// business, as the claim page shows it (docs/operations/CLAIM-EVIDENCE.md), and the review-capacity record the
// publication runbook cites.
describe("claim evidence guidance", () => {
  it("reads the general section and each country's, by the code in its heading", () => {
    const guidance = parseEvidenceGuidance(
      "# T\n\nLede.\n\n## Every country\n\n- all\n\n## Testland (TL)\n\n- one\n\n## Notes\n\n- other\n",
    )
    expect(renderToStaticMarkup(<MarkdownBody tokens={guidance.general} />)).toContain(">all<")
    expect([...guidance.countries.keys()]).toEqual(["TL"])
    const testland = renderToStaticMarkup(<MarkdownBody tokens={guidance.countries.get("TL")!} />)
    expect(testland).toContain(">one<")
    expect(testland).not.toContain("other")
  })

  it("has BE, NL and LU, each citing its official register's pages", () => {
    const guidance = readEvidenceGuidance()
    expect(guidance.general.length).toBeGreaterThan(0)
    for (const [code, page] of [
      ["BE", "https://kbopub.economie.fgov.be/"],
      ["NL", "https://www.kvk.nl/"],
      ["LU", "https://guichet.public.lu/"],
    ] as const) {
      const html = renderToStaticMarkup(<MarkdownBody tokens={guidance.countries.get(code)!} />)
      expect(html, code).toContain(`href="${page}`)
    }
  })
})

describe("what the guidance says", () => {
  const html = (tokens: Parameters<typeof MarkdownBody>[0]["tokens"]) =>
    renderToStaticMarkup(<MarkdownBody tokens={tokens} />)
  const guidance = readEvidenceGuidance()

  it("says how a Belgian sole trader is evidenced, citing the FPS Economy's statement", () => {
    const belgium = html(guidance.countries.get("BE")!)
    expect(belgium).toContain("sole trader")
    expect(belgium).toContain('href="https://economie.fgov.be/en/crossroads-bank-enterprises-0"')
  })

  it("rules out personal identification numbers, not a business's numbers", () => {
    expect(html(guidance.general)).toContain("personal identification numbers")
  })

  it("states what a KVK document costs only beside the page that says so", () => {
    const items = html(guidance.countries.get("NL")!).split("<li>")
    for (const item of items.filter((i) => i.includes("costs money")))
      expect(item).toContain("what-information-does-the-dutch-business-register-contain")
  })
})

describe("the review-capacity record", () => {
  const doc = (name: string) => readFileSync(`docs/operations/${name}`, "utf8")

  it("has one row per Wave 1 country and five areas, and the runbook cites it before `public`", () => {
    const record = doc("REVIEW-CAPACITY.md")
    for (const country of ["Belgium (BE)", "Netherlands (NL)", "Luxembourg (LU)"]) {
      const row = record.split("\n").find((line) => line.startsWith(`| ${country} |`))
      expect(row?.split("|").length, country).toBe(8) // the country and the five areas
    }
    expect(record).toContain("not ready")
    expect(doc("RUNBOOK.md")).toContain("REVIEW-CAPACITY.md")
  })
})
