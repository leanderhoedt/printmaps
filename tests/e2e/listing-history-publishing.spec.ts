import type { APIRequestContext, Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 31 (FR-019, FR-035; demo: "Open /shops/demo-merged-20 (308 to D01) and /shops/demo-archived-16 (410)"): an
// editor renames, merges and closes listings from /admin/listings, and the old addresses answer at once. On three
// listings this test makes and deletes, so the fixtures stay as every other test reads them; in the publishing
// project, which runs alone after the others (it changes what they would read).
const DOMAIN = "history-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const run = Date.now().toString(36)
const GHENT = "a0000000-0000-4000-8000-000000000001"
test.use({ contextOptions: { reducedMotion: "reduce" } })
let removeEditor: (() => Promise<void>) | undefined

test.afterAll(async () => {
  await admin.query("delete from public.shops where slug like $1", [`e2e-history-%-${run}%`])
  await removeEditor?.()
  await end()
})

async function listing(name: string) {
  const { rows } = await admin.query<{ id: string; slug: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status)
     values ($1, $2, $3, 'city', 'published') returning id, slug`,
    [`e2e-history-${name.toLowerCase()}-${run}`, `E2E History ${name} ${run}`, GHENT],
  )
  return rows[0]!
}
const statusOf = async (request: APIRequestContext, slug: string) => {
  const response = await request.get(`/shops/${slug}`, { maxRedirects: 0 })
  return { status: response.status(), location: response.headers().location ?? null }
}
const target = (location: string | null) =>
  location ? new URL(location, "http://x").pathname : null

async function confirmIn(page: Page, region: string, button: string, reason: string) {
  const section = page.getByRole("region", { name: region })
  await section.getByLabel("Reason").fill(reason)
  await section.getByRole("button", { name: button, exact: true }).click()
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toBeVisible()
  await expectAccessible(page)
  await confirm.getByRole("button", { name: button, exact: true }).click()
}

test("an editor renames, merges and closes listings; the old addresses answer 308 and 410 at once", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000)
  const [keep, dup, closing] = [await listing("Keep"), await listing("Dup"), await listing("Close")]
  const editor = await account("historian")
  removeEditor = editor.remove
  await ownClientIp(page)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)

  // Rename: the slug follows the name, the old one redirects.
  await page.goto(`/admin/listings/${keep.id}`)
  await expectAccessible(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expectNoOverflow(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const rename = page.getByRole("region", { name: "Rename" })
  await rename.getByLabel("New name").fill(`E2E History Kept ${run}`)
  await rename.getByLabel("Reason").fill("The shop changed its name")
  await rename.getByRole("button", { name: "Rename", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Renamed. The old address leads to the new one.",
  )
  const kept = `e2e-history-kept-${run}`
  expect(await statusOf(request, keep.slug)).toMatchObject({ status: 308 })
  expect(target((await statusOf(request, keep.slug)).location)).toBe(`/shops/${kept}`)
  expect((await statusOf(request, kept)).status).toBe(200)

  // Merge, naming the listing to keep by its profile's address: the duplicate's address leads there.
  await page.goto(`/admin/listings/${dup.id}`)
  await page
    .getByRole("region", { name: "Merge into another listing" })
    .getByLabel("Listing to keep")
    .fill(`http://localhost:3100/shops/${kept}`)
  await confirmIn(page, "Merge into another listing", "Merge", "The same shop, listed twice")
  await expect(page.getByRole("status")).toContainText("Merged.")
  const merged = await statusOf(request, dup.slug)
  expect(merged.status).toBe(308)
  expect(target(merged.location)).toBe(`/shops/${kept}`)

  // Close: the address answers 410, naming no shop.
  await page.goto(`/admin/listings/${closing.id}`)
  await confirmIn(page, "Close the listing", "Close listing", "The shop has closed")
  await expect(page.getByRole("status")).toContainText("Closed.")
  const gone = await request.get(`/shops/${closing.slug}`)
  expect(gone.status()).toBe(410)
  expect(await gone.text()).not.toContain(`E2E History Close ${run}`)
  // Its page now offers a suppression (a privacy request), and the list shows it as closed.
  await expect(page.getByRole("region", { name: "Status" })).toBeVisible()
  await page.goto("/admin/listings")
  await expect(page.getByRole("region", { name: "Closed and merged" })).toContainText(
    `E2E History Close ${run}`,
  )
})
