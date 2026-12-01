import { ImageResponse } from "next/og"
import { createElement } from "react"
import sharp from "sharp"
import { afterAll, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const { OG_SIZE, ogFonts, shopCard } = await import("../../lib/og/image")
const { getPublishedShop } = await import("../../lib/shops/profile")
const { testDb } = await import("../support/db")

// Geo-expansion ticket 07: a shop's link preview with a name beyond Latin-1. The record is a demo shop's, renamed.
const db = testDb()
afterAll(() => db.end())

const draw = async (element: React.ReactElement, fonts: Awaited<ReturnType<typeof ogFonts>>) =>
  Buffer.from(await new ImageResponse(element, { ...OG_SIZE, fonts }).arrayBuffer())
const preview = async (name: string) =>
  draw(
    await shopCard({ ...(await getPublishedShop("demo-print-house-01"))!, name }),
    await ogFonts(),
  )

/** The card (600×514 at 300,58) and its 42px side padding, as lib/og/image.tsx lays them out. */
const CARD = { left: 300, top: 58, right: 900, bottom: 572, pad: 42 }

/** The pixels outside the card, and the card's two side margins: what no name may touch. */
async function margins(png: Buffer) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const kept: number[] = []
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const inside = y >= CARD.top && y < CARD.bottom && x >= CARD.left && x < CARD.right
      const margin = inside && (x < CARD.left + CARD.pad - 2 || x >= CARD.right - CARD.pad + 2)
      if (!inside || margin) kept.push(data.readUIntBE((y * info.width + x) * 3, 3))
    }
  return Buffer.from(new Uint32Array(kept).buffer)
}

describe("a link preview of a name beyond Latin-1", () => {
  it.each([
    "Llanfairpwllgwyngyll",
    "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch",
    "Τυπογραφείοθεσσαλονίκηςκαιπεριχώρων",
    "Печатницаблагоевградскаиподножието",
  ])("keeps %s inside the plate", async (name) => {
    const [long, short] = await Promise.all([preview(name), preview("Demo")])
    expect((await margins(long)).equals(await margins(short))).toBe(true)
  })

  it("draws the whole of Llanfairpwllgwyngyll, its last letter too", async () => {
    const [whole, short] = await Promise.all([
      preview("Llanfairpwllgwyngyll"),
      preview("Llanfairpwllgwyngyl"),
    ])
    expect(whole.equals(short)).toBe(false)
  })

  it("draws the demo names from the bundled faces, with nothing fetched", async () => {
    const fetched = vi.spyOn(globalThis, "fetch")
    for (const name of [
      "Drukarnia Łódź",
      "Tipografia Brașov",
      "Τυπογραφείο Θεσσαλονίκης",
      "Печатница Пловдив",
      "Ħaż-Żebbuġ Őrült Đurđevac",
    ])
      await preview(name)
    expect(
      fetched.mock.calls.map(([url]) => String(url)).filter((u) => /^https?:/.test(u)),
    ).toEqual([])
    fetched.mockRestore()
  })

  it("draws extended Latin in Space Grotesk, not in the text face", async () => {
    const fonts = await ogFonts()
    const word = createElement(
      "div",
      { style: { display: "flex", fontFamily: "Space Grotesk", fontWeight: 700, fontSize: 120 } },
      "ŁĄŻŘȘ",
    )
    const brand = await draw(word, fonts)
    const withoutExtended = await draw(
      word,
      fonts.filter((f) => f.name !== "Space Grotesk Ext"),
    )
    expect(brand.equals(withoutExtended)).toBe(false)
  })
})
