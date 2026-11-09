import { expect, test } from "./fixtures"
import { expectAccessible } from "./helpers"
import { mailedText, ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 38 (FR-021, FR-035; spec §8 scenario 4; TEST-SEAMS S2 C-XSS; demo: "use Suggest a correction on a profile,
// approve it as an editor and see the revision"). A visitor suggests a new name with markup in their note and asks for
// a receipt; a website that is not one is refused at the form; a postal code of another place is sent. The profile is
// unchanged until an editor decides; the editor sees the markup as text and never the visitor's address, cannot apply
// the postal code and rejects it, and approves the name, which the profile shows at once with its revision in the admin. A last correction puts the name back. It
// changes a listing, so it runs in the `publishing` project, after every other test, and deletes what it made.
const DOMAIN = "reports-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const SHOP = "d0000000-0000-4000-8000-000000000008"
const PROFILE = "/shops/demo-screen-print-08"
const ORIGINAL = "Demo Screen Print 08"
const stamp = Date.now()
// Markup in the new name and in the note: the profile and the admin show both as text (C-XSS).
const REVISED = `Demo Screen Print <b>Revised</b> ${stamp}`
const XSS = `<img src=x onerror="window.__xss=1"> ${stamp}`
let removeEditor: (() => Promise<void>) | undefined

test.afterAll(async () => {
  await admin.query("update public.shops set name = $2 where id = $1", [SHOP, ORIGINAL])
  const made = await admin.query<{ id: string }>(
    "select id from public.reports where shop_id = $1 and created_at > to_timestamp($2 / 1000.0)",
    [SHOP, stamp],
  )
  const ids = made.rows.map((r) => r.id)
  await admin.query("delete from public.shop_revisions where report_id = any($1::uuid[])", [ids])
  await admin.query("delete from public.reports where id = any($1::uuid[])", [ids])
  await removeEditor?.()
  await end()
})

test("an editor applies a correction as a revision and rejects a malicious one; the profile changes only on approval", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const visitor = `visitor-${stamp}@${DOMAIN}`
  const suggest = async (field: string, value: string, details = "", email = "") => {
    await ownClientIp(page)
    await page.goto(PROFILE)
    await page.getByRole("link", { name: "Suggest a correction" }).click()
    await page.getByLabel("Which detail").selectOption(field)
    await page.getByLabel("What it should say").fill(value)
    if (details) await page.getByLabel("Anything else an editor should know").fill(details)
    if (email) {
      await page.getByLabel("Your email (optional)").fill(email)
      await page.getByRole("checkbox", { name: "Email me that you received it" }).click()
    }
    await page.getByRole("button", { name: "Send" }).click()
    await expect(page.getByRole("status").getByRole("heading", { level: 2 })).toHaveText(
      "Thank you.",
    )
  }
  /** The profile's text once it is interactive ("Share…" appears then, where the browser has a share sheet). */
  const profileText = async () => {
    await page.goto(PROFILE)
    if (await page.evaluate(() => typeof navigator.share === "function"))
      await expect(page.getByRole("button", { name: "Share…" })).toBeVisible()
    return page.getByRole("main").innerText()
  }
  // Scenario 4 and TEST-SEAMS C-XSS: the profile reads the same, word for word, before and after every report.
  const untouched = await profileText()
  await suggest("name", REVISED, XSS, visitor)
  // C-XSS: a website that is not a web address never reaches an editor.
  await page.goto(PROFILE)
  await page.getByRole("link", { name: "Suggest a correction" }).click()
  await page.getByLabel("Which detail").selectOption("website")
  await page.getByLabel("What it should say").fill("javascript:alert(document.cookie)")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByLabel("What it should say")).toHaveAttribute("aria-invalid", "true")
  // A postal code of another place does, and cannot go on the listing.
  await suggest("postal_code", "1000")
  const receipt = await mailedText(visitor, `We received your correction for ${ORIGINAL}`)
  expect(receipt).not.toContain(REVISED) // nothing the visitor typed (D-040)
  expect(await profileText()).toBe(untouched)

  const editor = await account("reviewer")
  removeEditor = editor.remove
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.getByRole("link", { name: /^Corrections and reports/ }).click()
  await expect(page).toHaveURL(/\/admin\/reports$/)
  await expectAccessible(page)

  // The postal code of Brussels cannot go on a Ghent listing: the editor is told, and rejects it.
  const review = page.getByRole("link", { name: `Review the report on ${ORIGINAL}`, exact: true })
  await review.last().click()
  await expect(page.getByRole("main")).toContainText("Postal code")
  await page.getByLabel("Reason", { exact: true }).fill("Not a Ghent postal code")
  await page.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "That value can’t go on the listing as it is",
  )
  await page.getByLabel("Reason", { exact: true }).fill("Not a Ghent postal code")
  await page.getByRole("button", { name: "Reject" }).click()
  await expect(page.getByRole("status")).toHaveText("Rejected. Nothing changed.")

  // The name: the visitor's markup is text, their address is not shown, and approval applies it at once.
  await page.goto("/admin/reports")
  await review.first().click()
  await expect(page.getByRole("main")).toContainText(XSS)
  await expect(page.getByRole("main")).not.toContainText(visitor)
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined()
  await page.getByLabel("Reason", { exact: true }).fill("Matches the shop sign")
  await page.getByLabel("Internal note (optional)").fill("Internal: walked past the shop")
  await page.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Approved and applied: the listing shows the new value now.",
  )
  await expect(page.getByRole("main")).toContainText(
    `Changed Name from “${ORIGINAL}” to “${REVISED}”.`,
  )
  await expect(page.getByRole("main")).toContainText("Internal note: Internal: walked past")
  await expectAccessible(page)
  await page.getByRole("link", { name: "View the public profile" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(REVISED) // the tags as text
  await expect(page.getByRole("heading", { level: 1 }).locator("b")).toHaveCount(0)

  // Put the name back the same way, so every later reader sees the fixture again (and its cache expires).
  await suggest("name", ORIGINAL)
  await page.goto("/admin/reports")
  // Every report on the listing now carries its new name; the waiting one comes first.
  await page
    .getByRole("link", { name: `Review the report on ${REVISED}`, exact: true })
    .first()
    .click()
  await page.getByLabel("Reason", { exact: true }).fill("Restores the fixture")
  await page.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Approved and applied: the listing shows the new value now.",
  )
  expect(await profileText()).toBe(untouched)
})
