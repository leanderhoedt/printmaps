import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY } from "./helpers"

// Ticket 17 (FR-043, FR-030, J8): /about and /methodology render from content/pages, carry the maker credit, list the
// complete ranking inputs and the inputs that never count, and are reachable from the chrome.
const CREDIT = "Print Shop Atlas is a free print-industry resource, a project by PREPTA."

for (const [path, title] of [
  ["/about", "About Print Shop Atlas"],
  ["/methodology", "Methodology"],
] as const) {
  test(
    `${path}: the maker credit in the page and the footer, semantic headings, accessible`,
    JOURNEY,
    async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title)
      await expect(page.getByRole("main")).toContainText(CREDIT)
      await expect(page.getByRole("contentinfo")).toContainText(CREDIT)
      // One h1, then h2 sections: no skipped levels.
      const levels = await page
        .getByRole("main")
        .locator("h1, h2, h3, h4")
        .evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])))
      expect(levels[0]).toBe(1)
      levels.slice(1).forEach((level, i) => expect(level - (levels[i] ?? 1)).toBeLessThanOrEqual(1))
      await expectAccessible(page)
      await expectNoOverflow(page)
    },
  )
}

test("/methodology lists every ranking input and the inputs that never count", async ({ page }) => {
  await page.goto("/methodology")
  await expect(page.locator("#ranking")).toBeVisible()
  const main = page.getByRole("main")
  for (const input of [
    "exact match on the shop's name",
    "start of the name",
    "start of any word in the name", // ticket 12 (D-056)
    "trigram similarity of at least 0.3",
    "distance to the search anchor",
    "the shop's name, and finally a fixed identifier",
  ])
    await expect(main).toContainText(input)
  for (const never of [
    "payment of any kind",
    "claim status and who owns a shop",
    "how a capability is evidenced",
    "any relationship with PREPTA",
    "photos and other media",
    "how complete a listing is",
    "how many capabilities a shop reports",
    "how recently a listing changed",
  ])
    await expect(main.locator("p", { hasText: "Never an input" })).toContainText(never)
  // Every label of spec §6, with the tooltips that keep evidence from reading as a quality claim (COPY §6).
  const table = main.getByRole("table")
  for (const label of [
    "In-house",
    "Outsourced",
    "Not confirmed",
    "Editor checked",
    "Owner reported",
    "Imported from",
    "Owner claimed",
    "Capabilities reviewed",
    "Not a quality guarantee.",
    "Not independently checked.",
    "Not a seal of quality or capability.",
  ])
    await expect(table).toContainText(label)
  for (const statement of [
    "It is not complete", // coverage (docs/05)
    "a shop appears only with its permission", // spotlights (docs/04)
    "A municipality is not a disc.", // D-028 limits (ADR-0005)
    "counts never drop the shop silently",
    "No account is needed.", // corrections (FR-021, FR-052)
    "access, correct, restrict or remove",
  ])
    await expect(main).toContainText(statement)
})

test("the chrome links to both pages; Corrections lands on its section", async ({ page }, info) => {
  await page.goto("/about")
  if (!isPhone(info))
    // phones reach About through the menu (chrome.spec.ts)
    await expect(
      page
        .getByRole("banner")
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "About" }),
    ).toHaveAttribute("aria-current", "page")
  const footer = page.getByRole("contentinfo").getByRole("navigation", { name: "Footer" })
  await footer.getByRole("link", { name: "Corrections" }).click()
  await expect(page).toHaveURL(/\/methodology#corrections$/)
  await expect(page.locator("#corrections")).toBeInViewport()
})

test("About describes PREPTA plainly and says rankings do not depend on it (COPY §9, D-038)", async ({
  page,
}) => {
  await page.goto("/about#who-builds")
  const main = page.getByRole("main")
  await expect(main).toContainText(
    "PREPTA helps print shops check customer artwork against production requirements and prepare files for print.",
  )
  await expect(main).toContainText(
    "Print Shop Atlas is a free industry directory created by the team behind PREPTA.",
  )
  await expect(main).toContainText(
    "Listings and organic search rankings do not depend on PREPTA subscriptions or commercial relationships.",
  )
  // Body links stand out by more than colour (WCAG 1.4.1): always underlined, as atlas.css draws `a`.
  const link = page.getByRole("main").getByRole("link", { name: "methodology", exact: true })
  expect(await link.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe("underline")
})
