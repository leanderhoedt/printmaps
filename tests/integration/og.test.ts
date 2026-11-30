import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

import { ImageResponse } from "next/og"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const {
  capabilityCardText,
  coordinates,
  demoShopName,
  homeCard,
  listCard,
  OG_SIZE,
  ogFonts,
  placeCardText,
  shopCard,
  shopCardText,
  titleFit,
} = await import("../../lib/og/image")
const { activeCapability } = await import("../../lib/capabilities")
const { capabilityShops, placeInHouseCount, placePoint, placeShops, plateMarkers } =
  await import("../../lib/discovery/search")
const { getPublishedShop } = await import("../../lib/shops/profile")
const { evidenceLog } = await import("../../lib/shops/signals")
const { testDb } = await import("../support/db")

// Ticket 29 (FR-017, FR-049, ADR-0009): every word of a shop's link preview comes from its published record, and none
// of its contact data does. The record is read here straight from the published projections, as the public role.
const db = testDb()
afterAll(() => db.end())
// Tests that word a deployment's preview stub DEMO_MODE off (.env.local sets it); restored even when one fails.
afterEach(() => vi.unstubAllEnvs())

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

// Ticket 62 (owner ruling 2026-11-29, OWNER-ADR-0012-APPROVAL §13): a client type is who a shop works for, not a
// capability. The profile record keeps it apart, so no preview, share image, social card or review signal (which all
// read `capabilities`) can show it with a provision or count it.
describe("a shop's client type", () => {
  it("is kept apart from its capabilities, with its evidence and no provision shown", async () => {
    const shop = (await getPublishedShop("demo-print-hub-09"))!
    expect(shop.capabilities.map((c) => c.kind)).not.toContain("client_type")
    expect(shop.capabilities.length).toBeGreaterThan(0)
    expect(shop.clientTypes).toMatchObject([
      { id: "trade", label: "Serves the trade", evidenceLevel: "owner_declared" },
    ])
    expect(shopCardText(shop).capabilities.map((c) => c.label)).not.toContain("Serves the trade")
    // Its evidence still dates the profile's "Sources & freshness" log, beside D09's other owner reports.
    expect(evidenceLog(shop).find((e) => e.date === "2026-10-10")).toMatchObject({
      kind: "Owner reported",
      body: expect.stringContaining("Serves the trade"),
    })
  })
})

// Ticket 42 (FR-040): a city or capability page's preview counts with its page's own query (placeShops,
// capabilityShops), and that count is the published shops the public projections hold.
describe("a city's and a capability's link preview", () => {
  it("counts a city's published shops as its page does", async () => {
    vi.stubEnv("DEMO_MODE", "false") // .env.local sets it; the wording below is a deployment's
    const { total } = await placeShops("ghent")
    const [row] = await db.asPublic<{ n: number }>(
      "select count(*)::int as n from public.public_shops where place_slug = 'ghent'",
    )
    expect(total).toBe(row!.n)
    expect(total).toBeGreaterThan(1)
    expect(placeCardText("Ghent", total)).toMatchObject({
      eyebrow: "Places",
      title: "Print shops in Ghent",
      count: `${total} shops listed`,
    })
    expect(placeCardText("Ghent", 1).count).toBe("1 shop listed")
  })

  it("says demo in the figure itself when a counted listing is a demo one (owner 2026-11-18), never as real coverage", () => {
    expect(placeCardText("Ghent", 14, true).count).toBe("14 demo shops listed")
    expect(placeCardText("Ghent", 1, true).count).toBe("1 demo shop listed")
    expect(placeCardText("Ghent", 14, true, { inHouse: 3 }).count).toBe(
      "14 demo shops listed · 3 shops report offset or digital printing in-house",
    )
    const term = { id: "digital", label: "Digital", kind: "process" } as Parameters<
      typeof capabilityCardText
    >[0]
    // No figure rather than "0 shops report…": none recorded is not the same as none.
    expect(placeCardText("Ghent", 14, true, { inHouse: 0 }).count).toBe("14 demo shops listed")
    expect(capabilityCardText(term, 6, true).count).toBe("6 demo shops listed with it")
    expect(capabilityCardText(term, 1, true).count).toBe("1 demo shop listed with it")
  })

  it("says demo in a demo shop's name where the name does not already (N-7)", () => {
    expect(demoShopName({ name: "Drukkerij Voorbeeld", isDemo: true })).toBe(
      "Demo: Drukkerij Voorbeeld",
    )
    expect(demoShopName({ name: "Demo Print House 01", isDemo: true })).toBe("Demo Print House 01")
    expect(demoShopName({ name: "Drukkerij Voorbeeld", isDemo: false })).toBe("Drukkerij Voorbeeld")
  })

  it("says demo in the title too, the one line a feed's thumbnail keeps (owner 2026-11-19, N-7)", () => {
    vi.stubEnv("DEMO_MODE", "false")
    const term = { id: "digital", label: "Digital", kind: "process" } as Parameters<
      typeof capabilityCardText
    >[0]
    expect(placeCardText("Ghent", 14, true).title).toBe("Demo: print shops in Ghent")
    expect(placeCardText("Ghent", 14, false).title).toBe("Print shops in Ghent")
    expect(capabilityCardText(term, 6, true).title).toBe("Demo: Digital print shops")
    expect(capabilityCardText(term, 6, false).title).toBe("Digital print shops")
  })

  it("counts a capability's shops as its page does, and says so when there are none", async () => {
    vi.stubEnv("DEMO_MODE", "false")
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

describe("the city preview's approved details (ticket 42 follow-up)", () => {
  it("names the place's reference point and the in-house figure the search counts, and plots public positions only", async () => {
    const { total, shops } = await placeShops("ghent")
    const [point, inHouse] = await Promise.all([placePoint("ghent"), placeInHouseCount("ghent")])
    const [row] = await db.asPublic<{ n: number }>(
      `select count(distinct c.shop_id)::int as n from public.public_shop_capabilities c
       join public.public_shops s on s.id = c.shop_id
       where s.place_slug = 'ghent' and c.term_id in ('offset_sheetfed', 'digital') and c.provision = 'in_house'
         and c.evidence_level in ('owner_declared', 'editor_verified')`,
    )
    // "Report" is a shop's own word or one an editor checked (owner 2026-11-18): an in-house provision imported from a
    // third-party source is not counted. The fixtures hold one such Ghent shop.
    expect(inHouse).toBe(row!.n)
    const [all] = await db.asPublic<{ n: number }>(
      `select count(distinct c.shop_id)::int as n from public.public_shop_capabilities c
       join public.public_shops s on s.id = c.shop_id
       where s.place_slug = 'ghent' and c.term_id in ('offset_sheetfed', 'digital') and c.provision = 'in_house'`,
    )
    expect(inHouse).toBeLessThan(all!.n)
    vi.stubEnv("DEMO_MODE", "false")
    const text = placeCardText("Ghent", total, false, {
      point,
      inHouse,
      markers: plateMarkers(shops),
    })
    // The eyebrow's coordinates are the gazetteer's reference point for the place (owner 2026-11-18), no plate number.
    const [gazetteer] = await db.asAdmin<{ lng: number; lat: number }>(
      `select extensions.st_x(reference_point::extensions.geometry) as lng,
              extensions.st_y(reference_point::extensions.geometry) as lat
       from public.places where slug = 'ghent'`,
    )
    expect(point).toEqual({ lng: gazetteer!.lng, lat: gazetteer!.lat })
    expect([text.eyebrow, text.point]).toEqual(["Ghent", coordinates(gazetteer!)])
    expect(text.point).toMatch(/^\d+\.\d{2}° N \d+\.\d{2}° E$/)
    expect(`${text.eyebrow} ${text.point}`).not.toMatch(/plate/i)
    expect(text.count).toBe(
      `${total} shops listed · ${inHouse} ${inHouse === 1 ? "shop reports" : "shops report"} offset or digital printing in-house`,
    )
    // Every plotted position is a published one: an exact listing's point or a city-level listing's place.
    expect(text.markers!.length).toBeLessThanOrEqual(total)
    for (const m of text.markers!) {
      const found = shops.find((s) => s.marker?.lng === m.lng && s.marker?.lat === m.lat)
      expect(found).toBeDefined()
    }
  })
})

// OG_EVIDENCE=<folder> writes the city and capability previews for the visual review (docs/review/evidence/42-og):
// the live ones, then the QA cases of the owner's 2026-11-18 review (long names, one shop, none, several approximate
// markers, demo against non-demo). The QA cases' text and positions are made up and named so; the live ones are the
// database's.
it("renders the previews as 1200×630 PNGs", async () => {
  const [{ total, demo, shops }, point, inHouse, term] = await Promise.all([
    placeShops("ghent"),
    placePoint("ghent"),
    placeInHouseCount("ghent"),
    activeCapability("digital"),
  ])
  const capability = await capabilityShops(term!)
  const places = await Promise.all(["ghent", "antwerp", "brussels", "liege"].map(placePoint))
  const around = (p: { lng: number; lat: number }, n: number) =>
    Array.from({ length: n }, (_, i) => ({
      lng: p.lng + 0.012 * Math.cos(i * 2.4) * (1 + i / 3),
      lat: p.lat + 0.008 * Math.sin(i * 2.4) * (1 + i / 3),
      approximate: false,
    }))
  const live = {
    "place-be-ghent": placeCardText("Ghent", total, demo, {
      point,
      inHouse,
      markers: plateMarkers(shops),
    }),
    "capability-digital": capabilityCardText(
      term!,
      capability.total,
      capability.demo,
      plateMarkers(capability.shops),
    ),
  }
  vi.stubEnv("DEMO_MODE", "false") // the QA cases set demo themselves
  const qa = {
    // Non-demo wording on a made-up place, counts and positions: fixture data is never shown without its demo label.
    "qa-not-demo": placeCardText("Exampletown", 14, false, {
      point: { lat: 50.5, lng: 4.5 },
      inHouse: 3,
      markers: around({ lat: 50.5, lng: 4.5 }, 8),
    }),
    "qa-long-name": placeCardText("Example-sur-Longue-Riviere-la-Neuve-Grande", 6, false, {
      point: { lat: 50.67, lng: 4.57 },
      inHouse: 2,
      markers: around({ lat: 50.67, lng: 4.57 }, 6),
    }),
    "qa-long-name-demo": placeCardText("Sint-Lievens-Houtem", 12, true, {
      point: { lat: 50.92, lng: 3.86 },
      inHouse: 11,
      markers: around({ lat: 50.92, lng: 3.86 }, 12),
    }),
    "qa-one-shop": placeCardText("Exampleville", 1, false, {
      point: { lat: 50.6, lng: 5.5 },
      inHouse: 0,
      markers: [{ lat: 50.6, lng: 5.5, approximate: true }],
    }),
    "qa-none": capabilityCardText(term!, 0, false, []),
    // The figure's capacity: the longest demo figure set whole, whatever fitsTwoLines decides.
    "qa-fit-probe": {
      ...placeCardText("Ghent", 14, true, { point, markers: plateMarkers(shops) }),
      count: "14 demo shops listed · 13 shops report offset or digital printing in-house",
    },
    "qa-approximate-several": capabilityCardText(
      term!,
      9,
      false,
      // Made-up points around four made-up places, each with a city-level listing at its reference point.
      [
        { lat: 51.05, lng: 3.6 },
        { lat: 51.2, lng: 4.3 },
        { lat: 50.8, lng: 4.4 },
        { lat: 50.6, lng: 5.5 },
      ].flatMap((p) => [
        { ...p, approximate: true },
        ...around(p, 1).map((m) => ({ ...m, lng: m.lng + 0.05 })),
      ]),
    ),
    "qa-approximate-several-demo": capabilityCardText(
      term!,
      9,
      true,
      places.map((p) => ({ ...p!, approximate: true })),
    ),
  }
  vi.unstubAllEnvs()
  const shop = (await getPublishedShop("demo-print-house-01"))!
  const cards: Record<string, () => Promise<React.ReactElement>> = {
    ...Object.fromEntries(
      Object.entries({ ...live, ...qa }).map(([name, text]) => [name, () => listCard(text)]),
    ),
    home: () => homeCard(),
    "shop-demo-print-house-01": () => shopCard(shop),
    "qa-shop-long-name": () =>
      shopCard({ ...shop, name: "Drukkerij Van den Bossche-Vermeulen en Zonen" }),
  }
  for (const [name, card] of Object.entries(cards)) {
    const png = Buffer.from(
      await new ImageResponse(await card(), {
        ...OG_SIZE,
        fonts: await ogFonts(),
      }).arrayBuffer(),
    )
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
    const out = process.env.OG_EVIDENCE
    if (out) {
      mkdirSync(out, { recursive: true })
      writeFileSync(path.join(out, `${name}-1200x630.png`), png)
    }
  }
})
