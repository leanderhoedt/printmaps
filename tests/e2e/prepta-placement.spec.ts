import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 56 (FR-031, COPY §9 "Never: search results, map, markers, profiles' main content"): PREPTA is credited in the
// footer only. Search and profiles never name it in their main content, and nothing the map loads (its search data,
// markers and popover details) names it either.
test("search, the map and profiles never name PREPTA in their main content", async ({
  page,
}, info) => {
  once(info)
  const loaded: string[] = []
  page.on("response", async (response) => {
    const url = new URL(response.url())
    const type = response.headers()["content-type"] ?? ""
    if (url.origin === new URL(page.url() || response.url()).origin && /json|geo/.test(type))
      loaded.push(await response.text().catch(() => ""))
  })
  await page.goto("/explore?place=ghent")
  await expect(page.getByRole("main")).toContainText("Demo Print House 01")
  await page.waitForLoadState("networkidle")
  await expect(page.getByRole("main")).not.toContainText(/prepta/i)
  expect(loaded.length).toBeGreaterThan(0) // the map's data was fetched
  expect(loaded.filter((body) => /prepta/i.test(body))).toEqual([])
  for (const profile of ["/shops/demo-print-house-01", "/shops/demo-quick-print-10"]) {
    await page.goto(profile)
    await expect(page.getByRole("main")).not.toContainText(/prepta/i)
    await expect(page.getByRole("contentinfo")).toContainText("PREPTA") // the credit, where it belongs
  }
})
