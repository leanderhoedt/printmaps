import { createHmac } from "node:crypto"
import type { Page } from "@playwright/test"
import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY } from "./helpers"

// Ticket 26 (FR-020/AM-17, FR-023, COPY §5a): anyone suggests a shop without an account; errors are linked to their
// fields; the consent is unchecked by default; the duplicate hint names a published listing only. Each test is its own
// client (x-forwarded-for, as the platform sets it), so tests never share the per-IP limit. Each test deletes its own
// rows (projects run in parallel).
// The test runner checks and cleans up as the migration owner (never the app's roles).
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
test.afterAll(() => admin.end())
const ownClient = (page: Page) =>
  page.setExtraHTTPHeaders({
    "x-forwarded-for": `198.18.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250) + 1}`,
  })
const uniqueName = (project: string) => `Demo E2E ${project.replace(/\W/g, "-")} ${Date.now()}`

test("/add-shop: the form, the moderation notice and the header link, accessible", async ({
  page,
}, info) => {
  await page.goto("/")
  if (!isPhone(info))
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Add a shop" }),
    ).toHaveAttribute("href", "/add-shop")
  await page.goto("/add-shop")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suggest a print shop")
  await expect(page.getByRole("main")).toContainText(
    "Every nomination is checked by an editor before anything is published. Your notes and contact details are never shown publicly.",
  )
  await expect(
    page.getByRole("checkbox", { name: "Email me about this suggestion" }),
  ).not.toBeChecked()
  await expect(page.getByLabel("Website (optional)")).toBeVisible()
  await expect(page.getByLabel("Country (optional)")).toHaveValue("") // ticket 08: none by default
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test(
  "a suggestion without a website, with identifying details, is received",
  JOURNEY,
  async ({ page }, info) => {
    await ownClient(page)
    const name = uniqueName(info.project.name)
    await page.goto("/add-shop")
    await page.getByLabel("Shop name").fill(name)
    await page.getByLabel("City or postcode").fill("9000")
    await page
      .getByLabel("How can an editor identify this shop?")
      .fill("Near the station; prints risograph posters.")
    await page.getByRole("button", { name: "Send suggestion" }).click()
    const thanks = page.getByRole("status")
    await expect(thanks.getByRole("heading", { level: 1 })).toHaveText("Thank you.")
    await expect(thanks.getByRole("heading", { level: 1 })).toBeFocused()
    await expect(thanks).toContainText(
      `An editor will check your suggestion for ${name}. Nothing about it is published unless an editor approves it.`,
    )
    await expectAccessible(page)
    const { rows } = await admin.query(
      "select status, website from public.submissions where shop_name = $1",
      [name],
    )
    expect(rows).toEqual([{ status: "pending", website: null }])
    // Nothing is public: no profile exists for a pending nomination.
    expect(
      (await page.request.get(`/shops/${name.toLowerCase().replace(/\W+/g, "-")}`)).status(),
    ).toBe(404)
    await admin.query("delete from public.submissions where shop_name = $1", [name])
  },
)

// Geo-expansion ticket 08 (ADR-0012 §6): the chosen country is where the place is read, and the choice survives an error.
test("a chosen country is where the place is read", async ({ page }, info) => {
  await ownClient(page)
  const name = uniqueName(info.project.name)
  await page.goto("/add-shop")
  await page.getByLabel("Shop name").fill(name)
  await page.getByLabel("Country (optional)").selectOption("NL")
  await page.getByLabel("City or postcode").fill("Ghent")
  await page.getByLabel("Website (optional)").fill("https://demo-country-choice.example/")
  await page.getByRole("button", { name: "Send suggestion" }).click()
  await expect(page.getByLabel("City or postcode")).toHaveAccessibleDescription(
    /We couldn't find that place in the chosen country, Netherlands\./,
  )
  await expect(page.getByLabel("Country (optional)")).toHaveValue("NL")
  await page.getByLabel("Country (optional)").selectOption("BE")
  await page.getByRole("button", { name: "Send suggestion" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you.")
  await admin.query("delete from public.submissions where shop_name = $1", [name])
})

test("missing details: a summary takes focus and each error is linked to its field", async ({
  page,
}, info) => {
  await ownClient(page)
  await page.goto("/add-shop")
  await page.getByLabel("Shop name").fill(uniqueName(info.project.name))
  await page.getByLabel("City or postcode").fill("Ghent")
  await page.getByLabel("Website (optional)").fill("javascript:alert(1)")
  await page.getByRole("button", { name: "Send suggestion" }).click()
  const summary = page.getByRole("main").getByRole("alert")
  await expect(summary).toContainText("Please check the fields marked below.")
  await expect(summary.locator("..")).toBeFocused()
  const website = page.getByLabel("Website (optional)")
  await expect(website).toHaveAttribute("aria-invalid", "true")
  await expect(website).toHaveAccessibleDescription(/starts with https:\/\/ or http:\/\//)
  await expect(website).toHaveValue("javascript:alert(1)")
  // Without a website, the identifying details become required, and their error is linked too.
  await website.fill("")
  await page.getByRole("button", { name: "Send suggestion" }).click()
  const identification = page.getByLabel("How can an editor identify this shop?")
  await expect(identification).toHaveAttribute("aria-invalid", "true")
  await expect(identification).toHaveAccessibleDescription(/Without a website/)
  await expect(website).not.toHaveAttribute("aria-invalid", "true")
  // A ticked consent survives an error: asking for updates without an address keeps the box ticked.
  const notify = page.getByRole("checkbox", { name: "Email me about this suggestion" })
  await notify.click()
  await page.getByRole("button", { name: "Send suggestion" }).click()
  await expect(page.getByLabel("Your email (optional)")).toHaveAttribute("aria-invalid", "true")
  await expect(notify).toBeChecked()
  // The whole label row is the touch target.
  const row = await page.locator("label", { has: notify }).boundingBox()
  expect(row!.height).toBeGreaterThanOrEqual(44)
  await expectAccessible(page)
})

test("a published listing with the same name: the hint, then a deliberate send", async ({
  page,
}) => {
  await ownClient(page)
  await page.goto("/add-shop")
  // Ticket 37: the same name, its legal form aside (TEST-SEAMS S2 N-DUP).
  await page.getByLabel("Shop name").fill("Demo Print House 01 BV")
  await page.getByLabel("City or postcode").fill("Gand")
  await page.getByLabel("Website (optional)").fill("https://another-print-house.example/")
  await page.getByRole("button", { name: "Send suggestion" }).click()
  await expect(page.getByRole("main")).toContainText(
    "This might already be listed: Demo Print House 01. Is it the same business?",
  )
  await expect(page.getByRole("link", { name: "Open the listing" })).toHaveAttribute(
    "href",
    "/shops/demo-print-house-01",
  )
  const different = `Demo E2E Print House 01 ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  await page.getByLabel("Shop name").fill(different)
  await page.getByRole("button", { name: "It's a different shop. Send it" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thank you.")
  await admin.query("delete from public.submissions where shop_name = $1", [different])
})

test("over the limit, the form says when to try again, and keeps what was typed", async ({
  page,
}) => {
  const client = `198.18.250.${Math.floor(Math.random() * 250) + 1}`
  const key = createHmac("sha256", process.env.ABUSE_HMAC_SECRET!)
    .update(`ip:${client}`)
    .digest("hex")
  await admin.query(
    "insert into public.nomination_requests (key_hash) select $1 from generate_series(1, 5)",
    [key],
  )
  await page.setExtraHTTPHeaders({ "x-forwarded-for": client })
  await page.goto("/add-shop")
  await page.getByLabel("Shop name").fill("Demo E2E Limited")
  await page.getByLabel("City or postcode").fill("Ghent")
  await page.getByLabel("Website (optional)").fill("https://demo-e2e-limited.example/")
  await page.getByRole("button", { name: "Send suggestion" }).click()
  const alert = page.getByRole("main").getByRole("alert")
  await expect(alert).toContainText("Too many suggestions from here.")
  await expect(alert).toContainText(/Nothing was sent\. Try again in (60|59) minutes\./)
  await expect(page.getByLabel("Shop name")).toHaveValue("Demo E2E Limited")
  await admin.query("delete from public.nomination_requests where key_hash = $1", [key])
})

// Ticket 36 (FR-006, FR-020; COPY §3, §5): where the atlas comes up short, it invites a nomination. Explore's zero
// results offer Clear filters and Add a shop; the landing's coverage line links to the form. By keyboard, and without
// JavaScript.
const NOTHING = "/explore?process=digital&region=walloon-region" // no published shop matches both

test(
  "zero results on Explore offer Clear filters and Add a shop, which opens the form by keyboard",
  JOURNEY,
  async ({ page }) => {
    await page.goto(NOTHING)
    const main = page.getByRole("main")
    await expect(main).toContainText("No perfect match.")
    await expect(main).toContainText("Try fewer filters, or suggest a printer we've missed.")
    await expect(main.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/explore",
    )
    const add = main.getByRole("link", { name: "Add a shop" })
    await expect(add).toHaveAttribute("href", "/add-shop")
    await expectAccessible(page)
    await add.focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/add-shop$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suggest a print shop")
  },
)

test("the landing's coverage line leads to the form by keyboard", JOURNEY, async ({ page }) => {
  await page.goto("/")
  const line = page
    .getByRole("main")
    .locator("p")
    .filter({ hasText: "We're starting in Belgium. Help us map what we're missing." })
  const add = line.getByRole("link", { name: "Add a shop" })
  await expect(add).toHaveAttribute("href", "/add-shop")
  await add.focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/add-shop$/)
})

test("without JavaScript both invitations are plain links to the form", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "1440x900-light", "server-rendered links: once")
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(NOTHING)
  await page.getByRole("main").getByRole("link", { name: "Add a shop" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suggest a print shop")
  await page.goto("/")
  await page
    .getByRole("main")
    .locator("p")
    .filter({ hasText: "Help us map what we're missing." })
    .getByRole("link", { name: "Add a shop" })
    .click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suggest a print shop")
  await context.close()
})
