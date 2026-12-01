import { NextRequest } from "next/server"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { GET as apiShops } from "../../app/api/shops/route"
import { mileCountries, publishedCountries, viewCountry } from "../../lib/countries"
import {
  anchorUnit,
  formatDistance,
  NO_FACETS,
  parseQuery,
  searchFor,
  type Box,
} from "../../lib/discovery/query"
import { scopeSteps, searchShops } from "../../lib/discovery/search"
import { withPlaces } from "../../lib/gazetteer"
import { addressLine } from "../../lib/places"
import { shopJsonLd } from "../../lib/shops/json-ld"
import { getPublishedShop } from "../../lib/shops/profile"
import { testDb } from "../support/db"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} })) // outside Next.js

// Geo-expansion ticket 12 (ADR-0012 §6, §8; D-084 §6, §8): miles for the countries whose rules say so, km elsewhere.
// Storage, ranking and /api/shops stay in km. Labelled `unit-` fixtures this file adds and deletes: Portland, Oregon and
// Toronto in fixture rows for the US (miles) and CA (km), a coverage box around Portland, and demo shops at about
// 6, 15, 30 and 60 miles, the far ones each in a place of its own. Land areas and points are fixture values.
const db = testDb()
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
const PORTLAND = "unit-portland-oregon-us"
// Nearest first. The first is city level in Portland: 2/3 of a 705 km² disc's radius is 9.98 km, 6.2 mi. The others
// are exact, east of Portland's reference point by about 24, 48 and 96 km (a searched place's own shops are always in
// scope, so each is in another place).
const SHOPS = [
  { slug: "unit-shop-a", place: PORTLAND, precision: "city", lng: -122.6765 },
  { slug: "unit-shop-b", place: "unit-town-b", precision: "exact", lng: -122.368 },
  { slug: "unit-shop-c", place: "unit-town-c", precision: "exact", lng: -122.06 },
  { slug: "unit-shop-d", place: "unit-town-d", precision: "exact", lng: -121.444 },
] as const

const cleanup = async () => {
  await db.asAdmin("delete from public.shops where slug like 'unit-%'")
  await db.asAdmin("delete from public.places where slug like 'unit-%'")
  await db.asAdmin("delete from public.coverage_areas where country in ('US', 'CA')")
  await db.asAdmin("delete from public.countries where code in ('US', 'CA')")
}

beforeAll(async () => {
  await cleanup()
  await db.asAdmin(
    `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, distance_unit,
                                   address_format)
     values ('US', 'United States', 'review', '^[0-9]{5}$', '1', 'mi', '{place}, {region} {postal} · {country}'),
            ('CA', 'Canada', 'format', '^[A-Z0-9]{6}$', '1', 'km', '{place}, {region} {postal} · {country}')`,
  )
  await db.asAdmin("update public.countries set publication = 'test' where code in ('US', 'CA')")
  await db.asAdmin(
    `insert into public.coverage_areas (country, boundary, source_id)
     values ('US', 'SRID=4326;POLYGON((-124 44, -120 44, -120 47, -124 47, -124 44))', $1)`,
    [FIXTURE_SOURCE],
  )
  await db.asAdmin(
    `insert into public.places (slug, country, region, region_code, municipality, name_en, official_names, postal_codes,
                                reference_point, land_area_km2, source_id)
     values ($1, 'US', 'Oregon', 'OR', 'Portland', 'Portland', '{"en": "Portland"}', '{97201}',
             'SRID=4326;POINT(-122.6765 45.5231)', 705, $2),
            ('unit-toronto', 'CA', 'Ontario', 'ON', 'Toronto', 'Toronto', '{"en": "Toronto"}', '{}',
             'SRID=4326;POINT(-79.3832 43.6532)', 630, $2)`,
    [PORTLAND, FIXTURE_SOURCE],
  )
  for (const shop of SHOPS.slice(1))
    await db.asAdmin(
      `insert into public.places (slug, country, region, municipality, name_en, official_names, postal_codes,
                                  reference_point, land_area_km2, source_id)
       values ($1, 'US', 'Oregon', $1, $1, '{"en": "Unit town"}', '{}',
               extensions.st_point($2, 45.5231, 4326)::extensions.geography, 10, $3)`,
      [shop.place, shop.lng, FIXTURE_SOURCE],
    )
  for (const [i, shop] of SHOPS.entries())
    await db.asAdmin(
      `insert into public.shops (slug, name, place_id, postal_code, location, location_precision, listing_status,
                                 is_demo)
       select $1, $2, id, '97201',
              case when $3 = 'exact' then extensions.st_point($4, 45.5231, 4326)::extensions.geography end,
              $3::public.location_precision, 'published', true
       from public.places where slug = $5`,
      [shop.slug, `Demo Unit Shop ${i + 1}`, shop.precision, shop.lng, shop.place],
    )
})
afterAll(async () => {
  await cleanup()
  await db.end()
})

/** Explore's own reading of a link, in the countries' units. */
const read = async (params: Record<string, string>) => {
  const miles = await mileCountries(db.pools.public)
  return withPlaces(db.pools.public, (places) => parseQuery(params, places, NO_FACETS, miles)).then(
    (r) => r.value.query,
  )
}
const listed = async (params: Record<string, string>) =>
  (await searchShops(searchFor(await read(params)))).shops
const slugs = (shops: { slug: string }[]) => shops.map((s) => s.slug)

describe("miles are a display of the same search (ADR-0012 §8)", () => {
  it("reads the units from the country rules", async () => {
    const miles = await mileCountries(db.pools.public)
    expect([...miles]).toContain("US")
    for (const km of ["BE", "NL", "LU", "CA"]) expect(miles.has(km), km).toBe(false)
    expect((await read({ place: PORTLAND })).unit).toBe("mi")
    for (const place of ["ghent", "unit-toronto"])
      expect((await read({ place })).unit, place).toBeUndefined()
  })

  it("ranks and orders a mile search exactly as the same search in km", async () => {
    for (const [within, radiusKm] of [
      ["10", 16],
      ["20", 32],
      ["40", 64],
      ["all", null],
    ] as const) {
      const mile = await listed({ place: PORTLAND, within })
      const km = (await searchShops({ place: PORTLAND, radiusKm, sort: "relevance", pageSize: 50 }))
        .shops
      expect(
        mile.map((s) => [s.slug, s.distanceKm]),
        within,
      ).toEqual(km.map((s) => [s.slug, s.distanceKm]))
    }
    // Everywhere reaches the Belgian demo shops too, after these four.
    expect(slugs(await listed({ place: PORTLAND, within: "all" })).slice(0, 4)).toEqual(
      SHOPS.map((s) => s.slug),
    )
  })

  it("offers 10, 20 and 40 mi, each adding the shops within it", async () => {
    const query = await read({ place: PORTLAND })
    expect(slugs((await searchShops(searchFor(query))).shops)).toEqual(["unit-shop-a"])
    const steps = await scopeSteps(PORTLAND, searchFor(query), "mi")
    expect(steps.slice(0, 3)).toEqual([
      { scope: 10, total: 1 },
      { scope: 20, total: 2 },
      { scope: 40, total: 3 },
    ])
    expect(steps[3]!.scope).toBe("all")
    expect(steps[3]!.total).toBeGreaterThan(3)
  })

  it("shows the ranking distance in miles", async () => {
    const [first] = await listed({ place: PORTLAND })
    expect(formatDistance(first!.distanceKm!, "mi")).toBe("6.2 mi")
  })

  it("keeps /api/shops in km, its default 15 km included", async () => {
    const api = async (query: string) =>
      (await apiShops(new NextRequest(`http://localhost/api/shops?${query}`))).json() as Promise<{
        radiusKm: number | null
        items: { slug: string; distanceKm: number }[]
      }>
    const wide = await api(`place=${PORTLAND}&radiusKm=32`)
    expect(wide.radiusKm).toBe(32)
    expect(wide.items.map((s) => s.slug)).toEqual(["unit-shop-a", "unit-shop-b"])
    expect(wide.items[0]!.distanceKm).toBeCloseTo(9.98, 1) // km, not miles
    expect((await api(`place=${PORTLAND}`)).radiusKm).toBe(15)
  })

  it("takes a view's unit from the country of its centre", async () => {
    const miles = await mileCountries(db.pools.public)
    const unit = async (box: Box) =>
      anchorUnit(miles, undefined, await viewCountry(db.pools.public, box))
    expect(await unit([-122.9, 45.4, -122.4, 45.7])).toBe("mi")
    expect(await unit([2, 49.5, 7, 51.4])).toBe("km") // centred on Belgium, France in view too
    expect(await unit([-30, 20, -29, 21])).toBe("km") // open sea
  })
})

// Geo-expansion ticket 18: the map marks the countries with published shops (ADR-0012 §2), and no other.
describe("the countries with published shops", () => {
  it("holds a country with a published listing, not one with only places and a draft", async () => {
    await db.asAdmin(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       select 'unit-draft', 'Demo Unit Draft', id, 'hidden', 'draft', true from public.places
       where slug = 'unit-toronto'`,
    )
    const countries = await publishedCountries(db.pools.public)
    expect(countries).toContainEqual({ code: "US", name: "United States" })
    expect(countries).toContainEqual({ code: "BE", name: "Belgium" })
    expect(countries.map((c) => c.code)).not.toContain("CA")
  })
})

describe("the address line and structured data (ADR-0012 §6)", () => {
  const seen = async (slug: string) => {
    const shop = (await getPublishedShop(slug))!
    return {
      line: addressLine(shop.addressFormat, {
        place: shop.place,
        region: shop.region,
        postal: shop.postalCode,
        country: new Intl.DisplayNames(["en"], { type: "region" }).of(shop.country)!,
      }),
      address: shopJsonLd(shop, "https://atlas.example").address,
    }
  }

  it("names the region where the country writes it", async () => {
    expect(await seen("unit-shop-a")).toEqual({
      line: "Portland, Oregon 97201 · United States",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Portland",
        addressRegion: "Oregon",
        postalCode: "97201",
        addressCountry: "US",
      },
    })
  })

  it("is byte for byte as before in Belgium, whose rule NL and LU share: no region named", async () => {
    const formats = await db.asPublic<{ address_format: string }>(
      "select address_format from public.countries where code in ('BE', 'NL', 'LU')",
    )
    expect(formats.map((f) => f.address_format)).toEqual(
      Array(3).fill("{place}, {postal} · {country}"),
    )
    const { line, address } = await seen("demo-print-house-01")
    expect(line).toBe("Ghent, 9000 · Belgium")
    expect(JSON.stringify(address)).toBe(
      '{"@type":"PostalAddress","addressLocality":"Ghent","postalCode":"9000","addressCountry":"BE"}',
    )
  })
})
