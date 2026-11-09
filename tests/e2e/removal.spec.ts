import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY } from "./helpers"
import { ownClientIp } from "./mail"

// Ticket 47 (FR-052.1, COPY §11): a removal or privacy request is two interactions from a profile (the link, then
// Send), without an account, and the footer leads to the same path. Each test is its own client and deletes its rows.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
test.afterAll(() => admin.end())

test(
  "from a profile, a removal request takes two interactions: the link, then Send",
  JOURNEY,
  async ({ page }, info) => {
    await ownClientIp(page)
    const details = `This listing names me; please remove it. ${info.project.name} ${Date.now()}`
    await page.goto("/shops/demo-screen-print-08")
    await page.getByRole("link", { name: "Request removal or a privacy change" }).click() // 1
    await expect(page.getByLabel("What would you like to report?")).toHaveValue("removal_privacy")
    await expect(page.getByLabel("Your email")).toHaveAttribute("required", "")
    await expectAccessible(page)
    await expectNoOverflow(page)
    await page.getByLabel("Anything else an editor should know").fill(details)
    await page.getByLabel("Your email").fill(`removal-${Date.now()}@removal-e2e.example.test`)
    await page.getByRole("button", { name: "Send" }).click() // 2
    await expect(page.getByRole("status")).toContainText(
      "An editor will check it within a month, usually much sooner, and email you the decision.",
    )
    const { rows } = await admin.query(
      "select kind, due_on is not null as due from public.reports where details = $1",
      [details],
    )
    expect(rows).toEqual([{ kind: "removal_privacy", due: true }])
    await admin.query("delete from public.reports where details = $1", [details])
  },
)

test("the footer leads to the removal page, which says how to ask", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("contentinfo").getByRole("link", { name: "Removal and privacy" }).click()
  await expect(page).toHaveURL(/\/removal$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Removal and privacy requests")
  await expect(page.getByRole("main")).toContainText("You don’t need an account.")
  await expectAccessible(page)
  await expectNoOverflow(page)
})
