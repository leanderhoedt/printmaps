import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY } from "./helpers"
import { ownClientIp } from "./mail"

// Ticket 38 (FR-021, COPY §7, COMPONENT-STATES §5): "Suggest a correction" on a profile opens the report form, which
// anyone can send without an account; nothing on the listing changes. Errors are linked to their fields; a problem
// report asks only what is wrong; an id that is not a published listing is the ordinary 404. Each test is its own
// client and deletes its own rows (projects run in parallel). An editor's decision is report-publishing.spec.ts.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
test.afterAll(() => admin.end())
const SHOP = "d0000000-0000-4000-8000-000000000008" // demo-screen-print-08
const stamp = (project: string) => `E2E ${project} ${Date.now()}`

test("a profile links to its report form, which is accessible and fits", async ({ page }) => {
  await page.goto("/shops/demo-screen-print-08")
  await page.getByRole("link", { name: "Suggest a correction" }).click()
  await expect(page).toHaveURL(`/report/${SHOP}`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Suggest a correction")
  await expect(page.getByRole("main")).toContainText(
    "Tell an editor what is wrong or out of date on the listing of Demo Screen Print 08.",
  )
  await expect(
    page.getByRole("checkbox", { name: "Email me that you received it" }),
  ).not.toBeChecked()
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test(
  "a correction is received, focus moves to the answer, and the listing is unchanged",
  JOURNEY,
  async ({ page }, info) => {
    await ownClientIp(page)
    const value = `Demo Screen Print ${stamp(info.project.name)}`
    await page.goto(`/report/${SHOP}`)
    await page.getByLabel("Which detail").selectOption("name")
    await page.getByLabel("What it should say").fill(value)
    await page.getByRole("button", { name: "Send" }).click()
    const thanks = page.getByRole("status")
    await expect(thanks.getByRole("heading", { level: 2 })).toHaveText("Thank you.")
    await expect(thanks.getByRole("heading", { level: 2 })).toBeFocused()
    await expectAccessible(page)
    const { rows } = await admin.query(
      "select kind, field, status from public.reports where suggested_value = $1",
      [value],
    )
    expect(rows).toEqual([{ kind: "correction", field: "name", status: "pending" }])
    await thanks.getByRole("link", { name: "Back to the profile" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Demo Screen Print 08")
    await admin.query("delete from public.reports where suggested_value = $1", [value])
  },
)

test("a problem report asks what is wrong; a summary takes focus and links each error", async ({
  page,
}, info) => {
  await ownClientIp(page)
  await page.goto(`/report/${SHOP}`)
  await page.getByLabel("What would you like to report?").selectOption("report_problem")
  await expect(page.getByLabel("Which detail")).toHaveCount(0)
  await page.getByLabel("Where an editor can check it (optional)").fill("javascript:alert(1)")
  await page.getByRole("button", { name: "Send" }).click()
  const summary = page
    .getByRole("alert")
    .filter({ hasText: "Please check the fields marked below." })
  await expect(summary).toBeVisible()
  await expect(summary.locator("..")).toBeFocused()
  await expect(page.getByLabel("Anything else an editor should know")).toHaveAttribute(
    "aria-invalid",
    "true",
  )
  await summary.getByRole("link", { name: /at least 10/ }).click()
  await expect(page).toHaveURL(/#details$/)
  await expectAccessible(page)
  await expectNoOverflow(page)

  const details = `The shop closed last month ${stamp(info.project.name)}`
  await page.getByLabel("Where an editor can check it (optional)").fill("")
  await page.getByLabel("Anything else an editor should know").fill(details)
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByRole("status").getByRole("heading", { level: 2 })).toHaveText("Thank you.")
  const { rows } = await admin.query("select kind, field from public.reports where details = $1", [
    details,
  ])
  expect(rows).toEqual([{ kind: "report_problem", field: null }])
  await admin.query("delete from public.reports where details = $1", [details])
})

test("an id that is not a published listing is the ordinary 404", async ({ request }) => {
  for (const id of [
    "d0000000-0000-4000-8000-000000000017", // a draft
    "d0000000-0000-4000-8000-000000000015", // suppressed
    "d0000000-0000-4000-8000-000000009999",
    "not-a-uuid",
  ])
    expect((await request.get(`/report/${id}`)).status(), id).toBe(404)
})
