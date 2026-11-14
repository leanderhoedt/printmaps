import { expect, test } from "./fixtures"
import { pointIn } from "./helpers"
import { staffAccounts } from "./staff"

// Ticket 21 (FR-014, ADR-0005): a published listing whose location is hidden has no mini-map, and its stored point is in
// no part of its profile. Made for this test (a new published listing changes what other tests count), so it runs in
// the `publishing` project, and deletes what it made.
const { admin, end } = staffAccounts("profile-map-e2e.example.test")
const stamp = Date.now()
const NAME = `Demo Hidden ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const STORED: [number, number] = [3.7181, 51.0489]

test.afterAll(async () => {
  await admin.query("delete from public.shops where slug = $1", [SLUG])
  await end()
})

test("a hidden location: no map, no marker, no stored point in the page", async ({
  page,
  request,
}) => {
  await admin.query(
    `insert into public.shops (slug, name, place_id, location, location_precision, listing_status, is_demo)
     select $1, $2, p.id, extensions.st_point($3, $4, 4326)::extensions.geography, 'hidden', 'published', true
     from public.places p where p.slug = 'ghent'`,
    [SLUG, NAME, ...STORED],
  )
  await page.goto(`/shops/${SLUG}`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAME)
  await expect(page.locator(".atlas-map")).toHaveCount(0)
  await expect(page.locator(".map-marker")).toHaveCount(0)
  // Neither coordinate, in either order or alone.
  const html = await (await request.get(`/shops/${SLUG}`)).text()
  expect(pointIn(html, STORED)).toEqual([])
  expect(html).not.toMatch(/3\.7181|51\.0489/)
})
