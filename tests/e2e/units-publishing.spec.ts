import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"

// Geo-expansion ticket 12 (ADR-0012 §6, §8; D-084 §6, §8): miles for the countries whose rules say so, km elsewhere,
// and the region in the address line where the country writes it. Labelled `units-e2e-` fixtures made and deleted here:
// US (miles) and CA (km) rows, Portland, Oregon and Toronto, a coverage box around Portland, and demo shops. They add
// published listings and countries, so this runs in the `publishing` project, alone at 1440 and then at 390.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
const PORTLAND = "units-e2e-portland"
const TORONTO = "units-e2e-toronto"
// The first is city level in Portland: 2/3 of a 705 km² disc's radius is 9.98 km (6.2 mi). The others are exact, about
// 24 km (15 mi) and 48 km (30 mi) east, each in its own place (a searched place's own shops are always in scope).
const SHOPS = [
  { slug: "units-e2e-shop-a", place: PORTLAND, precision: "city", point: null },
  { slug: "units-e2e-shop-b", place: "units-e2e-town-b", precision: "exact", point: -122.368 },
  { slug: "units-e2e-shop-c", place: "units-e2e-town-c", precision: "exact", point: -122.06 },
  { slug: "units-e2e-shop-t", place: TORONTO, precision: "city", point: null },
]

const cleanup = async () => {
  await admin.query("delete from public.shops where slug like 'units-e2e-%'")
  await admin.query("delete from public.places where slug like 'units-e2e-%'")
  await admin.query("delete from public.coverage_areas where country in ('US', 'CA')")
  await admin.query("delete from public.countries where code in ('US', 'CA')")
}

test.beforeAll(async () => {
  await cleanup()
  await admin.query(
    `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, distance_unit,
                                   address_format)
     values ('US', 'United States', 'review', '^[0-9]{5}$', '1', 'mi', '{place}, {region} {postal} · {country}'),
            ('CA', 'Canada', 'format', '^[A-Z0-9]{6}$', '1', 'km', '{place}, {region} {postal} · {country}')`,
  )
  await admin.query("update public.countries set publication = 'test' where code in ('US', 'CA')")
  await admin.query(
    `insert into public.coverage_areas (country, boundary, source_id)
     values ('US', 'SRID=4326;POLYGON((-124 44, -120 44, -120 47, -124 47, -124 44))', $1)`,
    [FIXTURE_SOURCE],
  )
  for (const [slug, country, region, name, lng, lat, km2] of [
    [PORTLAND, "US", "Oregon", "Portland", -122.6765, 45.5231, 705],
    ["units-e2e-town-b", "US", "Oregon", "Demo Town B", -122.368, 45.5231, 10],
    ["units-e2e-town-c", "US", "Oregon", "Demo Town C", -122.06, 45.5231, 10],
    [TORONTO, "CA", "Ontario", "Toronto", -79.3832, 43.6532, 630],
  ])
    await admin.query(
      `insert into public.places (slug, country, region, municipality, name_en, official_names, postal_codes,
                                  reference_point, land_area_km2, source_id)
       values ($1, $2, $3, $4, $4, jsonb_build_object('en', $4::text), '{}',
               extensions.st_point($5, $6, 4326)::extensions.geography, $7, $8)`,
      [slug, country, region, name, lng, lat, km2, FIXTURE_SOURCE],
    )
  for (const [i, shop] of SHOPS.entries())
    await admin.query(
      `insert into public.shops (slug, name, place_id, postal_code, location, location_precision, listing_status,
                                 is_demo)
       select $1, $2, id, $3,
              case when $5::float is not null
                   then extensions.st_point($5, 45.5231, 4326)::extensions.geography end,
              $4::public.location_precision, 'published', true
       from public.places where slug = $6`,
      [
        shop.slug,
        `Demo Units Shop ${i + 1}`,
        shop.place === TORONTO ? null : "97201",
        shop.precision,
        shop.point,
        shop.place,
      ],
    )
})

test.afterAll(async () => {
  await cleanup()
  await admin.end()
})

test("a Portland search reads in miles and widens by 10, 20 and 40 mi; km elsewhere", async ({
  page,
}) => {
  await page.goto("/explore")
  await page.getByLabel("Shop name, city or postal code").fill("Portland, Oregon")
  await page.getByRole("button", { name: "Search" }).click()
  const main = page.getByRole("main")
  const status = main.getByRole("status").filter({ hasText: "of Portland" })
  await expect(status).toHaveText("1 shop within 10 mi of Portland · demo data")
  await expect(main).toContainText("≈ 6.2 mi · approximate (city-level location)")
  await main.getByRole("link", { name: "Include 1 more shop up to 20 mi away" }).click()
  await expect(page).toHaveURL(new RegExp(`place=${PORTLAND}&within=20$`))
  await expect(status).toHaveText("2 shops within 20 mi of Portland · demo data")
  await expect(main.getByText("15 mi", { exact: true })).toBeVisible()
  await main.getByRole("link", { name: "Include 1 more shop up to 40 mi away" }).click()
  await expect(status).toHaveText("3 shops within 40 mi of Portland · demo data")
  await expect(main.getByRole("link", { name: /^Show all \d+ shops$/ })).toBeVisible()
  await expectNoOverflow(page)

  await page.goto("/explore?place=ghent")
  await expect(main.getByRole("status").filter({ hasText: "of Ghent" })).toContainText(
    "within 15 km of Ghent",
  )
  await page.goto(`/explore?place=${TORONTO}`)
  await expect(main).toContainText("1 shop within 15 km of Toronto")
  await expect(main).toContainText(/≈ [\d.]+ km · approximate/)
  // A view centred on Belgium that also shows France: no searched place, so the centre's country, in km.
  await page.goto("/explore?bbox=2,49.5,7,51.4")
  await expect(main.locator("[data-shop-card]").first()).toContainText(/\d km/)
  await expect(main.locator("[data-shop-card]", { hasText: /\d mi\b/ })).toHaveCount(0)
})

test("the profile and the place page name the region and read in miles", async ({ page }) => {
  await page.goto("/shops/units-e2e-shop-a")
  await expect(page.getByText("Portland, Oregon 97201 · United States")).toBeVisible()
  const jsonLd = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').first().textContent())!,
  ) as { address: object }
  expect(jsonLd.address).toMatchObject({ addressRegion: "Oregon", addressCountry: "US" })
  await page.goto(`/places/us/${PORTLAND}`)
  await expect(page.getByRole("main")).toContainText("≈ 6.2 mi · approximate (city-level location)")
})

test("on a phone: miles, and the filter sheet counts the mile step it is in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/explore?place=${PORTLAND}&within=20`)
  const main = page.getByRole("main")
  await expect(main).toContainText("2 shops within 20 mi of Portland")
  await expectNoOverflow(page)
  await expectAccessible(page)
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  // Reset counts again through /api/shops, in km: 20 mi reaches the shop 24 km away, which 20 km would not.
  const counted = page.waitForResponse((r) => r.url().includes("/api/shops?"))
  await page.getByRole("button", { name: "Reset" }).click()
  expect(new URL((await counted).url()).searchParams.get("radiusKm")).toBe("32")
  await expect(page.getByRole("button", { name: "Show 2 shops" })).toBeVisible()
  // 40 mi is past the API's largest radius: the sheet applies without a count.
  await page.goto(`/explore?place=${PORTLAND}&within=40`)
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  await page.getByRole("button", { name: "Reset" }).click()
  await expect(page.getByRole("button", { name: "Show results" })).toBeVisible()
})
