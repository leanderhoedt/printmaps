import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY } from "./helpers"

// Ticket 24 (FR-018, FR-014, COPY §7): share a profile by copying its canonical link or through the browser's share
// sheet, with a text-only card of real fields. The share sheet is stubbed (no browser exposes one headless everywhere).
const D01 = "/shops/demo-print-house-01"
const canonical = new URL(D01, process.env.NEXT_PUBLIC_SITE_URL).href
const TEXT =
  "Demo Print House 01, Ghent. Reported in-house: Digital, Offset (sheetfed), Binding. Reported outsourced: Foil."

test(
  "Share… sends the title, real-field text and canonical URL; a cancel stays quiet",
  JOURNEY,
  async ({ page }) => {
    await page.addInitScript(() => {
      const calls: ShareData[] = []
      Object.assign(window, { shareCalls: calls })
      navigator.share = async (data?: ShareData) => {
        calls.push(data!)
        if (calls.length > 1) throw new DOMException("Share cancelled", "AbortError")
      }
    })
    await page.goto(D01)
    const panel = page.getByRole("region", { name: "Share this profile" })
    await expect(panel).toContainText(TEXT)
    await expect(panel).toContainText(canonical)
    await panel.getByRole("button", { name: "Share…" }).click()
    await panel.getByRole("button", { name: "Share…" }).click() // the second is cancelled
    const calls = await page.evaluate(
      () => (window as unknown as { shareCalls: ShareData[] }).shareCalls,
    )
    expect(calls[0]).toEqual({
      title: "Demo Print House 01: Ghent · Print Shop Atlas",
      text: TEXT,
      url: canonical,
    })
    // No contact data in what is shared, and no message after a cancel.
    expect(JSON.stringify(calls)).not.toMatch(/@|\+32/)
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)
    await expectAccessible(page)
  },
)

test("Copy link copies the canonical URL and says so; keyboard only; Share… hidden without a share sheet", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "clipboard permissions are a Chromium feature")
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await page.addInitScript(() => {
    // @ts-expect-error: removing the API, as on browsers without a share sheet
    delete Navigator.prototype.share
  })
  await page.goto(D01)
  const panel = page.getByRole("region", { name: "Share this profile" })
  await expect(panel.getByRole("button", { name: "Share…" })).toHaveCount(0)
  // The masthead's Share link leads to the panel.
  await expect(
    page.getByRole("main").getByRole("link", { name: "Share", exact: true }),
  ).toHaveAttribute("href", "#share")
  const copy = panel.getByRole("button", { name: "Copy link" })
  await copy.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("status").filter({ hasText: "Link copied." })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(canonical)
  expect((await copy.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expectNoOverflow(page)
  await expectAccessible(page)
})
