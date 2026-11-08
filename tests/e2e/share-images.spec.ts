import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 45 (FR-018, FR-040, FR-041; TEST-SEAMS S5): a published profile offers its share images in three sizes, each a
// PNG at its exact size with its own file name; a suppressed listing has none (the same 404 as any unknown path).
const size = (body: Buffer) => [body.readUInt32BE(16), body.readUInt32BE(20)]

test("a profile's three share images download at their exact sizes; a suppressed listing has none", async ({
  page,
  request,
}, info) => {
  once(info)
  await page.goto("/shops/demo-quick-print-10")
  const share = page.getByRole("region", { name: "Share this profile" })
  await expect(share).toContainText("Download share image (PNG)")
  await expect(share).toContainText("No logo unless the shop allows it.")
  for (const [label, dims] of [
    ["Post · 1080 × 1350", [1080, 1350]],
    ["Story · 1080 × 1920", [1080, 1920]],
    ["Link preview · 1200 × 630", [1200, 630]],
  ] as const) {
    const href = (await share.getByRole("link", { name: label }).getAttribute("href"))!
    const response = await request.get(href)
    expect(response.status(), label).toBe(200)
    expect(response.headers()["content-type"]).toBe("image/png")
    expect(response.headers()["content-disposition"]).toBe(
      `attachment; filename="demo-quick-print-10-${dims[0]}x${dims[1]}.png"`,
    )
    expect(size(await response.body()), label).toEqual(dims)
  }
  // A download is counted in the browser, as an event with no dimension and nothing else (ticket 44).
  const beacon = page.waitForRequest((r) => new URL(r.url()).pathname === "/api/activity")
  await page.evaluate(() => document.addEventListener("click", (e) => e.preventDefault(), true)) // no file is saved: the click only has to reach the page's listener
  await share.getByRole("link", { name: "Post · 1080 × 1350" }).click()
  expect((await beacon).postDataJSON()).toEqual({ event: "social_export_created", dimension: "" })
  expect((await request.get("/shops/demo-suppressed-15/share-image?size=post")).status()).toBe(404)
  expect((await request.get("/shops/demo-quick-print-10/share-image?size=huge")).status()).toBe(404)
})
