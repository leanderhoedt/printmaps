import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"
import { afterAll, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const { ogFonts } = await import("../../lib/og/image")
const { getPublishedShop } = await import("../../lib/shops/profile")
const { shareCard, shareCardText, SIZES } = await import("../../lib/social/cards")
const { shopMarker } = await import("../../lib/social/data")
const { testDb } = await import("../support/db")

// Ticket 45 (FR-018, FR-040, FR-041; TEST-SEAMS S5): a shop's share image is a PNG at its exact size with no metadata
// beyond the image and its pixel density, and its map position is the public one: the published point of an exact listing, its
// place's reference point (marked approximate) for a city-level one, whatever point it stores. SOCIAL_EVIDENCE writes the
// PNGs for the visual review (docs/review/evidence/45-share).
const db = testDb()
afterAll(() => db.end())

/** Each chunk type of a PNG, in order. */
function chunks(png: Buffer) {
  const types: string[] = []
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at)
    types.push(png.toString("ascii", at + 4, at + 8))
    at += 12 + length
  }
  return types
}

describe("share images (S5)", () => {
  it("place a city-level listing at its place's reference point, never its stored point, and an exact one at its point", async () => {
    const [d10, d01, d14] = await Promise.all(
      ["demo-quick-print-10", "demo-print-house-01", "demo-home-studio-14"].map(
        async (slug) => (await getPublishedShop(slug))!,
      ),
    )
    const [ghent] = await db.asAdmin<{ lng: number; lat: number }>(
      `select extensions.st_x(reference_point::extensions.geometry) as lng,
              extensions.st_y(reference_point::extensions.geometry) as lat
       from public.places where slug = 'ghent'`,
    )
    const city = (await shopMarker(d10))!
    expect(city.approximate).toBe(true)
    expect(city.lng).toBeCloseTo(ghent!.lng, 6)
    expect(city.lat).toBeCloseTo(ghent!.lat, 6)
    expect((await shopMarker(d01))!.approximate).toBe(false)
    // D14 is city-level with a private stored point (3.730, 51.052): the image gets Ghent's reference point, never it.
    const private_ = (await shopMarker(d14))!
    expect(private_).toEqual({ lng: city.lng, lat: city.lat, approximate: true })
    expect(private_.lng).not.toBeCloseTo(3.73, 3)
  })

  it("says what the published record says: in-house capabilities with their labels, the signals, the place", async () => {
    const d01 = shareCardText((await getPublishedShop("demo-print-house-01"))!)
    const inHouse = await db.asPublic<{ label: string }>(
      `select c.label from public.public_shop_capabilities c join public.public_shops s on s.id = c.shop_id
       where s.slug = 'demo-print-house-01' and c.provision = 'in_house' order by c.kind, c.sort`,
    )
    expect(d01.heading).toBe("Prints in-house")
    expect(d01.rows.map((r) => r.label)).toEqual(inHouse.slice(0, 3).map((c) => c.label))
    expect(d01.rows.every((r) => r.provision === "In-house" && r.evidence !== "")).toBe(true)
    expect(d01.where).toBe("Ghent · 9000")
    expect(d01.signals).toEqual([
      "Owner claimed · since 14 Aug 2026",
      "Capabilities reviewed: 1 of 5",
    ])
    // No in-house capability: every one listed, "Not confirmed" said as such, and the exact location kept out.
    const d10 = shareCardText((await getPublishedShop("demo-quick-print-10"))!)
    expect(d10).toMatchObject({
      heading: "Capabilities listed",
      where: "Ghent · exact location not public",
      signals: [],
    })
    expect(d10.rows).toEqual([
      expect.objectContaining({ label: "Digital", provision: "Not confirmed" }),
    ])
  })

  it("draws a post and a story at their exact sizes, with no metadata chunk", async () => {
    const out = process.env.SOCIAL_EVIDENCE
    if (out) await mkdir(out, { recursive: true })
    for (const slug of ["demo-print-house-01", "demo-quick-print-10"])
      for (const size of ["post", "story"] as const) {
        const shop = (await getPublishedShop(slug))!
        const image = new ImageResponse(await shareCard(shop, await shopMarker(shop), size), {
          ...SIZES[size],
          fonts: await ogFonts(),
        })
        const png = Buffer.from(await image.arrayBuffer())
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
          SIZES[size].width,
          SIZES[size].height,
        ])
        // The image and its pixel density only: no text, time or EXIF chunk that could carry anything else.
        expect(chunks(png).filter((t) => !["IHDR", "pHYs", "IDAT", "IEND"].includes(t))).toEqual([])
        if (out) await writeFile(join(out, `${slug}-${size}.png`), png)
      }
    // A long record keeps its shape (each row on one line, the plate on the sheet): for the visual review.
    const long = (await getPublishedShop("demo-quick-print-10"))!
    const stretched = {
      ...long,
      name: "Drukkerij en Grafisch Atelier Vandenbroucke-Vermeersch",
      capabilities: long.capabilities.map((c) => ({
        ...c,
        label: "Offset printing on uncoated and recycled papers",
        sourceName: "A very long imported source name for a regional printers' directory",
      })),
    }
    for (const size of ["post", "story"] as const) {
      const image = new ImageResponse(await shareCard(stretched, await shopMarker(long), size), {
        ...SIZES[size],
        fonts: await ogFonts(),
      })
      const png = Buffer.from(await image.arrayBuffer())
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
        SIZES[size].width,
        SIZES[size].height,
      ])
      if (out) await writeFile(join(out, `synthetic-long-${size}.png`), png)
    }
  })
})
