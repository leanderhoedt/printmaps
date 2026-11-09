import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const { placeIndexable } = await import("../../lib/place-intros")
const { parseApprovedText: parsePlaceIntro } = await import("../../lib/approved-text")

// Ticket 40 (FR-039, ADR-0004): a place intro counts as approved only with who approved it and when, and a place page
// is for search engines only with an approved intro and at least 3 published shops.
describe("place intros", () => {
  const intro = (by: string, on: string) =>
    `---\napproved_by: ${by}\napproved_on: ${on}\n---\nThe intro.\n`

  it("reads the text and whether it is approved", () => {
    expect(parsePlaceIntro(intro("The owner", "2026-11-10"))).toEqual({
      text: "The intro.",
      approved: true,
    })
    expect(parsePlaceIntro(intro("", ""))).toEqual({ text: "The intro.", approved: false })
    expect(parsePlaceIntro(intro("The owner", "soon")).approved).toBe(false)
  })

  it("tolerates a byte-order mark and Windows line endings", () => {
    expect(
      parsePlaceIntro(`\uFEFF${intro("The owner", "2026-11-10").replace(/\n/g, "\r\n")}`),
    ).toEqual({
      text: "The intro.",
      approved: true,
    })
  })

  it("reads every intro in content/places", () => {
    const root = join(process.cwd(), "content/places")
    for (const country of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()))
      for (const file of readdirSync(join(root, country.name)).filter((f) => f.endsWith(".md")))
        expect(
          () => parsePlaceIntro(readFileSync(join(root, country.name, file), "utf8")),
          file,
        ).not.toThrow()
  })

  it("refuses a file without its frontmatter or without text", () => {
    expect(() => parsePlaceIntro("Just text")).toThrow()
    expect(() => parsePlaceIntro("---\napproved_by:\napproved_on:\n---\n\n")).toThrow()
  })

  it("makes a place indexable only with an approved intro and 3 shops or more", () => {
    const approved = { text: "x", approved: true }
    expect(placeIndexable(approved, 3)).toBe(true)
    expect(placeIndexable(approved, 2)).toBe(false) // a suppression below the threshold flips it
    expect(placeIndexable({ text: "x", approved: false }, 14)).toBe(false)
    expect(placeIndexable(null, 14)).toBe(false)
  })
})
