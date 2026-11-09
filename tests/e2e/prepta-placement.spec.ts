import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 56 (FR-031, COPY §9 "Never: search results, map, markers, profiles' main content"): PREPTA is credited in the
// footer only. Search, the map with a selected shop's popover, and profiles never name it in their main content.
test("search, the map and profiles never name PREPTA in their main content", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/explore?place=ghent")
  await expect(page.getByRole("main")).toContainText("Demo Print House 01")
  await expect(page.getByRole("main")).not.toContainText(/prepta/i)
  await page
    .getByRole("button", { name: /Demo Print House 01/ })
    .first()
    .click()
  await expect(page.getByRole("main")).not.toContainText(/prepta/i)
  for (const profile of ["/shops/demo-print-house-01", "/shops/demo-quick-print-10"]) {
    await page.goto(profile)
    await expect(page.getByRole("main")).not.toContainText(/prepta/i)
    await expect(page.getByRole("contentinfo")).toContainText("PREPTA") // the credit, where it belongs
  }
})
