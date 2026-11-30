import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const { finishingFinder, headlineAllowed, printMap } = await import("../../lib/social/data")
const { readSocialQuery, socialImage } = await import("../../lib/social/image")
const { SIZES, TEMPLATE_SIZES } = await import("../../lib/social/cards")
const { testDb } = await import("../support/db")

// Ticket 43 (FR-040, FR-041; TEST-SEAMS S5): every template draws a PNG at its exact sizes, and every number on it is
// the database's own count, read as a visitor reads (published listings only). SOCIAL_EVIDENCE writes the PNGs to that
// folder for the visual review (docs/review/evidence/43-social).
const db = testDb()
afterAll(() => db.end())

/** A PNG's width and height, from its IHDR chunk. */
const dimensions = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) })

describe("social images (S5)", () => {
  it("Ghent's Print Map counts what the database counts: published shops, and those printing digital in-house", async () => {
    const data = (await printMap("ghent", "digital"))!
    const [{ shops }] = (await db.asPublic<{ shops: number }>(
      "select count(*)::int as shops from public.public_shops where place_slug = 'ghent'",
    )) as [{ shops: number }]
    const [{ inHouse }] = (await db.asPublic<{ inHouse: number }>(
      `select count(distinct c.shop_id)::int as "inHouse"
       from public.public_shop_capabilities c join public.public_shops s on s.id = c.shop_id
       where s.place_slug = 'ghent' and c.term_id = 'digital' and c.provision = 'in_house'`,
    )) as [{ inHouse: number }]
    expect(data).toMatchObject({ place: "Ghent", shops, inHouse, process: "Digital" })
    // A hidden listing has no position; every other one has its public one.
    const [{ placed }] = (await db.asPublic<{ placed: number }>(
      `select count(*)::int as placed from public.public_shops
       where place_slug = 'ghent' and location_precision <> 'hidden'`,
    )) as [{ placed: number }]
    expect(data.markers).toHaveLength(placed)
  })

  it("Finishing Finder lists the shops that report it with their evidence labels, and its total", async () => {
    const data = (await finishingFinder("foil", null))!
    const [{ total }] = (await db.asPublic<{ total: number }>(
      "select count(distinct shop_id)::int as total from public.public_shop_capabilities where term_id = 'foil'",
    )) as [{ total: number }]
    expect(data.total).toBe(total)
    expect(data.shops.length).toBe(Math.min(total, 3))
    for (const shop of data.shops) expect(shop.evidence).not.toBe("")
  })

  it("refuses a size a template does not come in, a missing subject and the words the brand never says", () => {
    expect(readSocialQuery({ template: "finishing", size: "story", finishing: "foil" })).toEqual({
      error: "invalid",
    })
    expect(readSocialQuery({ template: "printMap", size: "post" })).toEqual({ error: "invalid" })
    expect(headlineAllowed("The best printers in Ghent")).toBe(false)
    expect(headlineAllowed("500 print shops in Ghent")).toBe(false) // a figure the database did not count
    expect(headlineAllowed("Ghent's #one printer")).toBe(false)
    expect(headlineAllowed("Where Ghent prints posters")).toBe(true)
    // A spotlight only with the shop's permission (methodology).
    expect(
      readSocialQuery({ template: "spotlight", size: "post", shop: "demo-print-house-01" }),
    ).toEqual({ error: "agreed" })
    expect(
      readSocialQuery({
        template: "printMap",
        size: "post",
        place: "ghent",
        headline: "Verified quality",
      }),
    ).toEqual({ error: "headline" })
    expect(
      readSocialQuery({ template: "printMap", size: "post", place: "nowhere-at-all" }),
    ).toMatchObject({
      query: { place: "nowhere-at-all" },
    })
  })

  it("draws every template at its exact sizes, and nothing for a place without published shops", async () => {
    const out = process.env.SOCIAL_EVIDENCE
    if (out) await mkdir(out, { recursive: true })
    const subjects = {
      printMap: { place: "ghent" },
      finishing: { finishing: "foil" },
      spotlight: { shop: "demo-print-house-01", agreed: "1" },
    }
    for (const [template, sizes] of Object.entries(TEMPLATE_SIZES))
      for (const size of sizes) {
        const read = readSocialQuery({
          template,
          size,
          ...subjects[template as keyof typeof subjects],
        })
        if (!("query" in read)) throw new Error(`${template} ${size}: ${read.error}`)
        const image = await socialImage(read.query)
        if (typeof image === "string") throw new Error(`${template} ${size}: ${image}`)
        const png = Buffer.from(await image.arrayBuffer())
        expect(dimensions(png), `${template} ${size}`).toEqual(SIZES[size])
        if (out) await writeFile(join(out, `${template}-${size}.png`), png)
      }
    // The longest headline allowed keeps every layout inside its sheet (two lines at most).
    const headline = "Where people in this city print their posters and books"
    for (const [template, sizes] of Object.entries(TEMPLATE_SIZES))
      for (const size of sizes) {
        const read = readSocialQuery({
          template,
          size,
          headline,
          ...subjects[template as keyof typeof subjects],
        })
        if (!("query" in read)) throw new Error(`${template} ${size}: ${read.error}`)
        const image = await socialImage(read.query)
        if (typeof image === "string") throw new Error(`${template} ${size}: ${image}`)
        const png = Buffer.from(await image.arrayBuffer())
        expect(dimensions(png)).toEqual(SIZES[size])
        if (out) await writeFile(join(out, `${template}-${size}-headline.png`), png)
      }
    const empty = readSocialQuery({ template: "printMap", size: "post", place: "rotterdam" })
    expect("query" in empty && (await socialImage(empty.query))).toBe("empty")
  }, 20_000) // every template drawn: 3.6-5 s on CI runners, close to the 5 s default
})
