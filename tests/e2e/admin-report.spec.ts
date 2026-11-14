import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 58 (FR-038, FR-034): the atlas report and the stale-records queue, for a stepped-up editor, at every width and
// theme (a COMPONENT-STATES screen). The numbers themselves are checked against the tables in
// tests/integration/admin-report.test.ts.
const { account, end } = staffAccounts("admin-report-e2e.example.test")
test.afterAll(() => end())

test("an editor opens the atlas report: listings, moderation, provenance, privacy and what waits too long", async ({
  page,
}, info) => {
  test.setTimeout(90_000)
  const editor = await account(`report-${info.project.name}`)
  try {
    await signInByMail(page, editor.email)
    await page.goto("/admin/mfa")
    await enrol(page)
    await page.goto("/admin")
    await page.getByRole("link", { name: /^Atlas report/ }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Atlas report")
    for (const name of [
      "Listings",
      "Moderation (last 90 days)",
      "Provenance",
      "Removal and privacy requests",
      "Waiting too long",
    ])
      await expect(page.getByRole("heading", { level: 2, name })).toBeVisible()
    await expect(page.getByRole("main")).toContainText("Published and not claimed")
    await expect(page.getByRole("main")).not.toContainText(/visitors|page views|sessions/i)
    await expectAccessible(page)
    await expectNoOverflow(page)
  } finally {
    await editor.remove()
  }
})

test("signed out, the report is not there", async ({ page }) => {
  const answer = await page.goto("/admin/report")
  expect(answer?.status()).toBe(404)
})
