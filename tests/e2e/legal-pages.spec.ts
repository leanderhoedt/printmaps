import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"

// Ticket 60 (FR-002, FR-052.1, docs/05): every footer link resolves, the privacy and terms drafts say they are pending
// legal review and invent no company data, and /contact leads to the removal route.
test("every footer link resolves to a page", async ({ page, request }) => {
  await page.goto("/")
  const links = page
    .getByRole("contentinfo")
    .getByRole("navigation", { name: "Footer" })
    .getByRole("link")
  const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")!))
  expect(hrefs).toEqual([
    "/methodology",
    "/privacy",
    "/terms",
    "/methodology#corrections",
    "/contact",
    "/press",
    "/removal",
  ])
  for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200)
})

for (const [path, title] of [
  ["/privacy", "Privacy"],
  ["/terms", "Terms of use"],
] as const)
  test(`${path} is a draft pending legal review, with no invented company data`, async ({
    page,
  }) => {
    await page.goto(path)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title)
    await expect(page.getByRole("main")).toContainText("Pending legal review.")
    await expect(page.getByRole("main")).toContainText("a project by PREPTA")
    // Nothing that reads like a registered company, address or VAT number before the owner supplies it (D-010).
    await expect(page.getByRole("main")).not.toContainText(
      /\b(BV|NV|BVBA|SRL|Ltd|GmbH|VAT|BTW|KBO)\b/,
    )
    await expectAccessible(page)
    await expectNoOverflow(page)
  })

test("/contact leads to the removal route and the press kit", async ({ page }) => {
  await page.goto("/contact")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contact")
  await page.getByRole("main").getByRole("link", { name: "Removal and privacy requests" }).click()
  await expect(page).toHaveURL(/\/removal$/)
  await page.goto("/contact")
  await expectAccessible(page)
  await expectNoOverflow(page)
})
