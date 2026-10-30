import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { expect, test, type TestInfo } from "@playwright/test"

import { expectAccessible, expectNoOverflow } from "./helpers"

// Ticket 01 walking skeleton. TEST-SEAMS S6 (HTTP against the production server) and S7 (browser + axe).
// Needs the seeded local database: `pnpm db:start && pnpm db:reset && pnpm db:env` before `pnpm test:e2e`.
// PROFILE_EVIDENCE=1 also writes screenshots to docs/review/evidence/01-walking-skeleton/ (docs/06 evidence).
const PROFILE = "/shops/demo-print-house-01"
const once = (info: TestInfo) =>
  test.skip(info.project.name !== "1440x900-light", "server checks run once")
const isPhone = (info: TestInfo) => (info.project.use.viewport?.width ?? 1440) <= 767

// D01 as TEST-SEAMS §2 defines it: capability, provision, evidence (spec §6 wording).
const D01 = [
  ["Digital", "In-house", "Owner reported · 12 Oct 2026"],
  ["Offset (sheetfed)", "In-house", "Editor checked · 03 Sep 2026"],
  ["Foil", "Outsourced", "Owner reported · 12 Oct 2026"],
  ["Die cutting", "Not confirmed", "Imported from Demo fixtures · 01 Aug 2026"],
  ["Binding", "In-house", "Owner reported · 12 Oct 2026"],
]

test.describe("shop profile: server responses (S6)", () => {
  test("renders the published demo shop from the database", async ({ request }, info) => {
    once(info)
    const res = await request.get(PROFILE)
    expect(res.status()).toBe(200)
    const html = await res.text()
    for (const text of ["Demo Print House 01", "Ghent", "Not provided", ...D01.flat()]) {
      expect(html, text).toContain(text)
    }
  })

  test("answers the same 404 for unknown and unpublished slugs", async ({ request }, info) => {
    once(info)
    for (const path of ["/shops/no-such-shop", "/shops/demo-draft-17"]) {
      const res = await request.get(path)
      expect(res.status(), path).toBe(404)
      expect(await res.text(), path).toContain("This page isn’t available.")
    }
    // A request header must never skip the status check (ADR-0007 §4).
    const crafted = await request.get("/shops/demo-draft-17", {
      headers: { "next-router-prefetch": "1" },
    })
    expect(crafted.status()).toBe(404)
  })

  test("keeps the service-role key out of client bundles", async ({}, info) => {
    once(info)
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
    expect(secret, "SUPABASE_SERVICE_ROLE_KEY must be set (pnpm db:env)").toBeTruthy()
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) =>
        statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)],
      )
    for (const file of files(".next/static")) {
      const body = readFileSync(file, "utf8")
      expect(body.includes(secret!), file).toBe(false)
      expect(body.includes("SUPABASE_SERVICE_ROLE_KEY"), file).toBe(false)
    }
  })
})

test.describe("shop profile: in the browser (S7)", () => {
  test("shows every capability with its provision and evidence label", async ({ page }) => {
    await page.goto(PROFILE)
    await expect(page.getByRole("heading", { level: 1, name: "Demo Print House 01" })).toBeVisible()
    for (const [capability, provision, evidence] of D01) {
      const row = page.getByRole("row").filter({ hasText: capability })
      await expect(row).toContainText(provision)
      await expect(row).toContainText(evidence)
    }
  })

  test("offers a safe, keyboard-reachable website link with a visible focus ring", async ({
    page,
  }, info) => {
    await page.goto(PROFILE)
    const website = page.getByRole("link", { name: /Visit website of Demo Print House 01/ })
    await expect(website).toHaveAttribute("href", "https://demo-print-house-01.example/")
    await expect(website).toHaveAttribute("target", "_blank")
    await expect(website).toHaveAttribute("rel", /noopener/)
    await expect(website).toHaveAttribute("rel", /noreferrer/)
    for (
      let i = 0;
      i < 30 && !(await website.evaluate((el) => el === document.activeElement));
      i++
    ) {
      await page.keyboard.press("Tab")
    }
    await expect(website).toBeFocused()
    const ring = await website.evaluate((el) => ({
      visible: el.matches(":focus-visible"),
      width: parseFloat(getComputedStyle(el).outlineWidth),
    }))
    expect(ring.visible).toBe(true)
    expect(ring.width).toBeGreaterThanOrEqual(2) // TEST-SEAMS J5: computed outline ≥ 2px
    if (isPhone(info)) expect((await website.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  })

  test("is accessible with no horizontal overflow", async ({ page }, info) => {
    await page.goto(PROFILE)
    await expectAccessible(page)
    await expectNoOverflow(page)
    if (process.env.PROFILE_EVIDENCE === "1") {
      await page.screenshot({
        path: `docs/review/evidence/01-walking-skeleton/profile-${info.project.name}.png`,
        fullPage: true,
      })
    }
  })

  test("the 404 page is accessible", async ({ page }) => {
    await page.goto("/shops/no-such-shop")
    await expect(
      page.getByRole("heading", { level: 1, name: "This page isn’t available." }),
    ).toBeVisible()
    await expectAccessible(page)
  })
})
