import { afterAll, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const { capabilityCardText, placeCardText, shopCardText, titleFit } =
  await import("../../lib/og/image")
const { activeCapability } = await import("../../lib/capabilities")
const { capabilityShops, placeShops } = await import("../../lib/discovery/search")
const { getPublishedShop } = await import("../../lib/shops/profile")
const { testDb } = await import("../support/db")

// Ticket 29 (FR-017, FR-049, ADR-0009): every word of a shop's link preview comes from its published record, and none
// of its contact data does. The record is read here straight from the published projections, as the public role.
const db = testDb()
afterAll(() => db.end())

describe("a shop's link preview", () => {
  it("says the record's place, name and known capabilities, in the taxonomy's order, and nothing else", async () => {
    const shop = (await getPublishedShop("demo-print-house-01"))!
    const [record] = await db.asPublic<{
      id: string
      name: string
      place_name: string
      is_demo: boolean
    }>(
      "select id, name, place_name, is_demo from public.public_shops where slug = 'demo-print-house-01'",
    )
    const capabilities = await db.asPublic<{ label: string }>(
      `select label from public.public_shop_capabilities
       where shop_id = $1 and provision <> 'unknown' order by kind, sort limit 3`,
      [record!.id],
    )
    const text = shopCardText(shop)
    expect(text).toMatchObject({
      place: record!.place_name,
      name: record!.name,
      demo: record!.is_demo,
    })
    expect(text.capabilities.map((c) => c.label)).toEqual(capabilities.map((c) => c.label))
    expect(Object.keys(text).sort()).toEqual(["capabilities", "demo", "name", "place"])
    // No contact data reaches the image, whatever the record holds.
    const said = JSON.stringify(text)
    for (const value of [shop.website, shop.publicEmail, shop.publicPhone, shop.postalCode])
      if (value) expect(said).not.toContain(value)
  })

  it("leaves out capabilities whose provision is unknown: a city-level demo shop shows its name and place", async () => {
    const text = shopCardText((await getPublishedShop("demo-quick-print-10"))!)
    expect(text.capabilities).toEqual([])
    expect(text.place).toBe("Ghent")
  })
})

// Ticket 42 (FR-040): a city or capability page's preview counts with its page's own query (placeShops,
// capabilityShops), and that count is the published shops the public projections hold.
describe("a city's and a capability's link preview", () => {
  it("counts a city's published shops as its page does", async () => {
    const { total } = await placeShops("ghent")
    const [row] = await db.asPublic<{ n: number }>(
      "select count(*)::int as n from public.public_shops where place_slug = 'ghent'",
    )
    expect(total).toBe(row!.n)
    expect(total).toBeGreaterThan(1)
    expect(placeCardText("Ghent", total)).toMatchObject({
      eyebrow: "Places",
      title: "Print shops in Ghent",
      count: `${total} print shops listed in Ghent`,
    })
    expect(placeCardText("Ghent", 1).count).toBe("1 print shop listed in Ghent")
  })

  it("counts a capability's shops as its page does, and says so when there are none", async () => {
    const term = (await activeCapability("digital"))!
    const { total } = await capabilityShops(term)
    const [row] = await db.asPublic<{ n: number }>(
      "select count(distinct shop_id)::int as n from public.public_shop_capabilities where term_id = 'digital'",
    )
    expect(total).toBe(row!.n)
    expect(capabilityCardText(term, total)).toMatchObject({
      eyebrow: "Process",
      title: "Digital print shops",
      count: `${total} shops listed with it`,
    })
    expect(capabilityCardText(term, 0).count).toBe("No published shop is listed with it yet.")
  })
})

describe("a list preview's title", () => {
  it("takes the largest size at which it fits two lines", () => {
    const lines = (title: string, size: number) =>
      Math.ceil(title.length / Math.floor(516 / (0.55 * size)))
    for (const title of [
      "Print shops in Ghent",
      "Saddle stitching print shops",
      "Print shops in Sint-Martens-Latem",
      "Print shops in Sint-Lievens-Houtem-Vlierzele-Bambrugge",
    ]) {
      const size = titleFit(title)
      expect(size === 40 || lines(title, size) <= 2, title).toBe(true)
    }
    expect(titleFit("Print shops in Ghent")).toBe(74)
    expect(titleFit("Saddle stitching print shops")).toBeLessThan(74)
  })
})
