import type { APIRequestContext, Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, pointIn } from "./helpers"
import { ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048, FR-049; TEST-SEAMS S2, S6; demo: "publish D17 and see it in search;
// suppress D01 and open its profile (404); restore it"). An editor signs in, enters a code and changes listings through
// /admin/listings; every public surface follows within the same request cycle: profile (Proxy and the cached page),
// Explore, the API. This project runs alone after every other one (playwright.config.ts), because it changes what they
// read, and it puts every listing back as it found it.
const DOMAIN = "publishing-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
// Reduced motion: dialogs leave the page at once, so confirming must not depend on the closing button (review finding).
test.use({ contextOptions: { reducedMotion: "reduce" } })
let removeEditor: (() => Promise<void>) | undefined

test.afterAll(async () => {
  // Back to the seed, whatever happened.
  await admin.query(
    `update public.shops set listing_status = 'draft', catalogue_number = null, status_reason = null,
       status_changed_at = null where id = $1`,
    [D(17)],
  )
  await admin.query(
    `update public.shops set listing_status = 'published', location_precision = 'exact', status_reason = null,
       status_changed_at = null where id = $1`,
    [D(1)],
  )
  await removeEditor?.()
  await end()
})

const apiIds = async (request: APIRequestContext) =>
  (
    (await (await request.get("/api/shops?place=ghent")).json()) as { items: { id: string }[] }
  ).items.map((i) => i.id)

async function change(page: Page, shop: string, button: string, reason: string, done: string) {
  await page.goto(`/admin/listings/${shop}`)
  await page.getByRole("region", { name: "Status" }).getByLabel("Reason").fill(reason)
  await page.getByRole("button", { name: button, exact: true }).click()
  if (button === "Suppress") {
    // A destructive change asks first (COMPONENT-STATES §1 Danger).
    const confirm = page.getByRole("alertdialog")
    await expect(confirm).toContainText("disappears from Explore, the map, the API and its profile")
    await expectAccessible(page)
    await confirm.getByRole("button", { name: "Suppress listing" }).click()
  }
  await expect(page.getByRole("status")).toHaveText(done)
}
/** Every header but the date: no header may tell a suppressed listing from a missing one. */
const headersOf = (response: { headers(): Record<string, string> }) =>
  Object.entries(response.headers())
    .filter(([name]) => name !== "date")
    .map(([k, v]) => `${k}: ${v}`)
    .sort()

test("an editor publishes D17, suppresses and restores D01, and changes a precision; the public site follows at once", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000)
  const [point] = (
    await admin.query<{ lng: number; lat: number }>(
      `select extensions.st_x(location::extensions.geometry) as lng,
              extensions.st_y(location::extensions.geometry) as lat from public.shops where id = $1`,
      [D(1)],
    )
  ).rows
  const stored: [number, number] = [point!.lng, point!.lat]
  const editor = await account("publisher")
  removeEditor = editor.remove
  await ownClientIp(page)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)

  // The queue page, accessible and fitting at a desktop and a phone width.
  await page.goto("/admin/listings")
  await expect(page.getByRole("heading", { name: /^Drafts and pending/ })).toBeVisible()
  await expectAccessible(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expectNoOverflow(page)
  await page.setViewportSize({ width: 1440, height: 900 })

  // Publish D17: profile, Explore and the API have it at once. Its list entry leads to its page.
  expect((await request.get("/shops/demo-draft-17")).status()).toBe(404)
  await page.getByRole("link", { name: "Manage Demo Draft 17", exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/listings/${D(17)}$`))
  await change(
    page,
    D(17),
    "Publish",
    "Owner confirmed the details",
    "Published. The listing is public now.",
  )
  expect((await request.get("/shops/demo-draft-17")).status()).toBe(200)
  expect(await apiIds(request)).toContain(D(17))
  await page.goto("/explore?place=ghent")
  await expect(page.getByRole("heading", { name: "Demo Draft 17" })).toBeVisible()
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 15_000,
  })
  await expect(page.locator(`[data-shop-id="${D(17)}"]`)).toHaveCount(1) // on the map too

  // Suppress D01 after its profile was served (and cached): it answers exactly as a listing that never existed.
  const unknown = await request.get("/shops/no-such-listing-anywhere")
  const unknownImage = await request.get("/shops/no-such-listing-anywhere/opengraph-image")
  expect((await request.get("/shops/demo-print-house-01")).status()).toBe(200)
  expect((await request.get("/shops/demo-print-house-01/opengraph-image")).status()).toBe(200)
  // Ticket 64, gap test G8: the capability page, the suggestions and the city preview's count follow too.
  const suggested = async () =>
    (await (await request.get("/api/search/suggest?q=Demo%20Print%20House%2001")).text()).includes(
      "Demo Print House 01",
    )
  const capability = async () =>
    (await (await request.get("/capabilities/digital")).text()).includes("Demo Print House 01")
  const ghentImage = async () =>
    Buffer.from(await (await request.get("/places/be/ghent/opengraph-image")).body()).toString(
      "base64",
    )
  expect([await suggested(), await capability()]).toEqual([true, true])
  const imageBefore = await ghentImage()
  await change(
    page,
    D(1),
    "Suppress",
    "Shop asked to be removed",
    "Suppressed. The listing is gone from every public page.",
  )
  const gone = await request.get("/shops/demo-print-house-01")
  expect(gone.status()).toBe(404)
  expect(await gone.text()).toBe(await unknown.text())
  expect(headersOf(gone)).toEqual(headersOf(unknown))
  // Its link preview goes with it (ticket 29): the same 404 as an image that never existed.
  const goneImage = await request.get("/shops/demo-print-house-01/opengraph-image")
  expect(goneImage.status()).toBe(404)
  expect(await goneImage.text()).toBe(await unknownImage.text())
  // Its place page lists one shop fewer (ticket 40).
  const ghent = await request.get("/places/be/ghent")
  expect(ghent.status()).toBe(200)
  expect(await ghent.text()).not.toContain("Demo Print House 01")
  // And its sitemap entry (ticket 30).
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain(
    "/shops/demo-print-house-01<",
  )
  expect(await apiIds(request)).not.toContain(D(1))
  expect([await suggested(), await capability()]).toEqual([false, false])
  expect(await ghentImage()).not.toBe(imageBefore) // one shop fewer in its figure
  await page.goto("/explore?place=ghent")
  await expect(page.getByRole("heading", { name: "Demo Print House 01" })).toHaveCount(0)

  // The suppressed queue shows it with its reason; restore brings it back.
  await page.goto("/admin/listings")
  const suppressed = page.getByRole("region", { name: /^Suppressed/ })
  await expect(suppressed).toContainText("Demo Print House 01")
  await expect(suppressed).toContainText("Shop asked to be removed")
  await change(
    page,
    D(1),
    "Restore",
    "Shop asked to be listed again",
    "Restored. The listing is public again.",
  )
  expect((await request.get("/shops/demo-print-house-01")).status()).toBe(200)
  expect((await request.get("/shops/demo-print-house-01/opengraph-image")).status()).toBe(200)
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/shops/demo-print-house-01<")
  expect([await suggested(), await capability()]).toEqual([true, true])
  expect(await ghentImage()).toBe(imageBefore)

  // Precision: the cached profile shows the city-level line at once (its tag was expired), and back.
  await page.goto("/shops/demo-print-house-01")
  await expect(page.getByRole("main")).not.toContainText("Shown at city level")
  await page.goto(`/admin/listings/${D(1)}`)
  const precision = page.getByRole("region", { name: "Map precision" })
  await precision.getByLabel("Show this listing at").selectOption("city")
  await precision.getByLabel("Reason").fill("Works from home")
  await precision.getByRole("button", { name: "Change precision" }).click()
  await expect(page.getByRole("status")).toHaveText("Precision changed.")
  await expectAccessible(page)
  await page.goto("/shops/demo-print-house-01")
  await expect(page.getByRole("main")).toContainText(
    "Shown at city level. The exact address isn't public.",
  )
  // And the stored point is in no public answer: profile, Explore (list, map markers, clusters) or the API.
  expect(pointIn(await page.content(), stored)).toEqual([])
  await page.goto("/explore?place=ghent")
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 15_000,
  })
  expect(pointIn(await page.content(), stored)).toEqual([])
  for (const query of ["place=ghent", "place=ghent&radiusKm=all", "bbox=3.65,51.0,3.8,51.1"])
    expect(pointIn(await (await request.get(`/api/shops?${query}`)).text(), stored), query).toEqual(
      [],
    )

  // Every change is in the audit log with the editor, the reason and the states.
  const { rows } = await admin.query<{ action: string; actor: string }>(
    "select action, actor from public.audit_events where actor = $1 and action like 'listing.%' order by id",
    [editor.id],
  )
  expect(rows.map((r) => r.action)).toEqual([
    "listing.published",
    "listing.suppressed",
    "listing.restored",
    "listing.precision_changed",
  ])
})
