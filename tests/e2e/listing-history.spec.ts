import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, once } from "./helpers"

// Ticket 31 (FR-019; TEST-SEAMS S6 D16 and D20): old and duplicate addresses. A renamed listing's past slug and a
// merged duplicate's slug answer 308 to the published profile; an archived listing's answer 410 with a page that names
// no shop; a suppressed listing's past slug answers exactly like an unknown slug.
const at = (location: string | undefined) => {
  const url = new URL(location ?? "", "http://x")
  return url.pathname + url.search
}

test("a renamed or merged listing's old address answers 308 to the profile, its path and query kept", async ({
  page,
  request,
}, info) => {
  once(info)
  for (const old of ["demo-merged-20", "demo-print-house-one"]) {
    const moved = await request.get(`/shops/${old}?ref=x`, { maxRedirects: 0 })
    expect(moved.status(), old).toBe(308)
    expect(at(moved.headers().location), old).toBe("/shops/demo-print-house-01?ref=x")
  }
  const image = await request.get("/shops/demo-print-house-one/opengraph-image", {
    maxRedirects: 0,
  })
  // Not cached: a past slug can come back as a listing's current one.
  expect(image.headers()["cache-control"]).toBe("no-store")
  expect(image.status()).toBe(308)
  expect(at(image.headers().location)).toBe("/shops/demo-print-house-01/opengraph-image")
  await page.goto("/shops/demo-merged-20")
  await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
})

test("an archived listing answers 410 with a page that names no shop; its preview is the 404", async ({
  page,
  request,
}, info) => {
  once(info)
  for (const slug of ["demo-archived-16", "demo-archived-old-16"]) {
    const gone = await request.get(`/shops/${slug}`)
    expect(gone.status(), slug).toBe(410)
    expect(gone.headers()["cache-control"]).toBe("no-store")
    const html = await gone.text()
    expect(html).toContain("This listing is no longer listed.")
    expect(html).not.toContain("Demo Archived 16")
  }
  expect((await request.get("/shops/demo-archived-16/opengraph-image")).status()).toBe(404)
  await page.goto("/explore") // keeps the fixture's page open for the shared afterEach
})

test("a suppressed listing's past slug answers exactly like an unknown slug", async ({
  page,
  request,
}, info) => {
  once(info)
  const unknown = await request.get("/shops/no-such-listing-anywhere")
  const old = await request.get("/shops/demo-suppressed-old-15")
  expect(old.status()).toBe(404)
  expect(await old.text()).toBe(await unknown.text())
  await page.goto("/explore")
})

test("the no-longer-listed page is accessible and fits at every width", async ({ page }) => {
  const response = await page.goto("/shops/demo-archived-16")
  expect(response?.status()).toBe(410)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "This listing is no longer listed.",
  )
  await expect(page).toHaveURL(/\/shops\/demo-archived-16$/)
  await expectAccessible(page)
  await expectNoOverflow(page)
})
