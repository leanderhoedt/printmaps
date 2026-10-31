import { LOGO_FILES } from "../../lib/press"
import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY, once } from "./helpers"

// Ticket 46 (FR-044, J8): /press renders from content/pages/press.md with the maker disclosure, the facts that keep
// coverage and evidence honest, attribution guidance, and downloads of the approved logo files.
const CREDIT = "Print Shop Atlas is a free print-industry resource, a project by PREPTA."

test(
  "/press: maker disclosure, honest facts, credit guidance and logo downloads, accessible",
  JOURNEY,
  async ({ page }, info) => {
    await page.goto("/")
    if (!isPhone(info))
      await expect(
        page.getByRole("contentinfo").getByRole("link", { name: "Press" }),
      ).toHaveAttribute("href", "/press")
    await page.goto("/press")
    const main = page.getByRole("main")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Press kit")
    await expect(main).toContainText(CREDIT)
    await expect(main).toContainText("A project by PREPTA.")
    await expect(main).toContainText(
      "Listings and organic search rankings do not depend on PREPTA subscriptions or commercial relationships.",
    )
    await expect(main).toContainText("It starts in Belgium and is not complete.")
    await expect(main).toContainText("This kit gives no shop count.")
    await expect(main.getByRole("link", { name: "methodology" })).toHaveAttribute(
      "href",
      "/methodology",
    )
    const download = main.getByRole("link", {
      name: "Download PNG, 1988 × 512 px (Horizontal lockup)",
    })
    await expect(download).toHaveAttribute("href", "/brand/psa-lockup-horizontal-4x.png")
    await expect(download).toHaveAttribute("download", "")
    // Keyboard: the download is reachable and shows focus.
    await download.focus()
    await expect(download).toBeFocused()
    await expectAccessible(page)
    await expectNoOverflow(page)
  },
)

test("/press: every download serves the file it names", async ({ page, request }, info) => {
  once(info)
  await page.goto("/press")
  const links = page.getByRole("main").getByRole("link", { name: /^Download / })
  await expect(links).toHaveCount(LOGO_FILES.flatMap((entry) => entry.files).length)
  for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) {
    const response = await request.get(href)
    expect(response.status(), href).toBe(200)
    expect(response.headers()["content-type"], href).toBe(
      href.endsWith(".svg") ? "image/svg+xml" : "image/png",
    )
  }
})
