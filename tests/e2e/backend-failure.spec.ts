import { expect, test } from "./fixtures"
import { expectAccessible } from "./helpers"

// Owner 2026-11-19, section 11: a streamed page answers 200 before its data arrives, so a status proves nothing. On a
// server whose database never answers (:3102, playwright.config.ts), the pages that read data show the error page,
// accessible and with a way to try again: never a page that looks like it worked but lists nothing, nor "not found".
// The guard that no other test passes on an error page is tests/e2e/fixtures.ts (errorPagesShown); here it must see it.
const DOWN = "http://localhost:3102"
const DATA_PAGES = [
  "/",
  "/explore?place=ghent",
  "/shops/demo-print-house-01",
  "/places/be/ghent",
  "/capabilities/digital",
]

test.use({ errorPageExpected: true })

test.describe("with the database down", () => {
  test.beforeEach(({}, info) => {
    test.skip(
      !["1440x900-light", "390x844-dark"].includes(info.project.name),
      "a desktop and a phone, light and dark",
    )
  })

  for (const path of DATA_PAGES)
    test(`${path} shows the error page, accessible, with Try again; not an empty result or a 404`, async ({
      page,
      errorPagesShown,
    }) => {
      await page.goto(DOWN + path)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Something went wrong on our side.",
      )
      // The page's own error boundary offers a button; Proxy's outage page (a status it could not check) a link.
      await expect(
        page
          .getByRole("button", { name: "Try again" })
          .or(page.getByRole("link", { name: "Try again" })),
      ).toBeVisible()
      await expect(page.locator("[data-shop-card]")).toHaveCount(0)
      await expect(page.getByText(/^0 shops|no shops|not found/i)).toHaveCount(0)
      await expectAccessible(page)
      // The guard every other test relies on saw it too.
      await expect.poll(() => errorPagesShown.length).toBeGreaterThan(0)
    })
})
