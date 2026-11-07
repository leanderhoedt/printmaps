import { describe, expect, it } from "vitest"

import type { ShopResult } from "../../lib/discovery/search"
import { mapShops } from "../../lib/map/shops"

// Ticket 11 (ADR-0005, FR-013, FR-014): the map gets one marker per result that has a public position, numbered as the
// list numbers it, with nothing it does not draw.
const shop = (n: number, extra: Partial<ShopResult> = {}): ShopResult => ({
  id: `id-${n}`,
  slug: `shop-${n}`,
  name: `Shop ${n}`,
  place: "Ghent",
  postalCode: "9000",
  precision: "exact",
  website: null,
  isDemo: true,
  placeKm2: 156,
  distanceKm: n,
  capabilities: [],
  marker: { lng: 3.7 + n / 100, lat: 51 },
  ...extra,
})

describe("mapShops", () => {
  it("numbers markers by list position and skips a result without a public position", () => {
    const markers = mapShops([shop(1), shop(2, { precision: "hidden", marker: null }), shop(3)])
    expect(markers.map((m) => [m.id, m.position])).toEqual([
      ["id-1", 1],
      ["id-3", 3],
    ])
  })

  it("marks a city-level marker approximate and keeps only safe website links", () => {
    const [city, unsafe] = mapShops([
      shop(1, { precision: "city", website: "https://print.example/" }),
      shop(2, { website: "javascript:alert(1)" }),
    ])
    expect(city).toMatchObject({
      approximate: true,
      placeKm2: 156, // for the 25% rule on its marker
      website: "https://print.example/",
    })
    expect(unsafe).toMatchObject({ approximate: false, placeKm2: null, website: null })
  })

  it("gives the popover the first two capability labels (COMPONENT-STATES §3)", () => {
    const capability = (label: string) => ({ label }) as ShopResult["capabilities"][number]
    const [one] = mapShops([
      shop(1, { capabilities: [capability("Offset"), capability("Digital"), capability("Foil")] }),
    ])
    expect(one!.capabilities).toEqual(["Offset", "Digital"])
  })

  it("passes only what the map draws: no distance, evidence or postal code", () => {
    expect(Object.keys(mapShops([shop(1)])[0]!).sort()).toEqual([
      "approximate",
      "capabilities",
      "id",
      "lat",
      "lng",
      "name",
      "place",
      "placeKm2", // the place's land area, for the 25% rule on city-level markers
      "position",
      "slug",
      "website",
    ])
  })
})
