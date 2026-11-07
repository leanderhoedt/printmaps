import { afterAll, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const { shopCardText } = await import("../../lib/og/image")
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
