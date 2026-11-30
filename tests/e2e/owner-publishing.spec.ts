import { expect, test } from "./fixtures"
import { expectAccessible } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 48 (FR-026; docs/05 owner reconfirmation; spec §8 scenario 6; demo: "as the D01 owner, propose a new
// description and confirm the details are current; approve it as an editor"). On a published listing made for this test
// (so no fixture changes), its owner proposes a description, which the profile does not show, and confirms the details,
// which the profile's freshness note dates today at once. An editor sees the owner's proposal in the queue and approves
// it; the profile shows it. It publishes a change, so it runs in the `publishing` project, and deletes what it made.
const DOMAIN = "owner-publishing-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const stamp = Date.now()
const NAME = `Demo Owner Published ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const DESCRIPTION = `Letterpress wedding stationery, printed in the back room. ${stamp}`
let shop = ""
const cleanups: (() => Promise<unknown>)[] = []

test.afterAll(async () => {
  for (const cleanup of cleanups) await cleanup()
  await end()
})

test("an owner's description is published only after an editor approves it; confirming dates the profile at once", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const owner = await account("owner", false)
  cleanups.push(owner.remove)
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, last_owner_update_at,
                               public_phone, contact_permission_on, contact_source)
     select $1, $2, p.id, 'city', 'published', true, '2026-01-05', '+3292234567', current_date, 'self_report'
     from public.places p where p.slug = 'ghent'
     returning id`,
    [SLUG, NAME],
  )
  shop = rows[0]!.id
  cleanups.unshift(() => admin.query("delete from public.shops where id = $1", [shop]))
  await admin.query(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
    [shop, owner.id],
  )
  const profile = `/shops/${SLUG}`
  await page.goto(profile)
  await expect(page.getByRole("main")).toContainText("last owner update 05 Jan 2026")
  // Geo-expansion ticket 06: a number stored in E.164 (a test fixture in an allocated range) shows in international
  // format and links E.164.
  await expect(
    page.getByRole("region", { name: "Contact" }).getByRole("link", { name: "+32 9 223 45 67" }),
  ).toHaveAttribute("href", "tel:+3292234567")
  // A valid number is never proof that it is the shop's (ADR-0012 §7).
  await expect(page.getByRole("region", { name: "Contact" })).not.toContainText(/verified/i)

  await signInByMail(page, owner.email)
  await page.goto("/dashboard")
  await page.getByRole("link", { name: `Manage ${NAME}`, exact: true }).click()
  const description = page.getByRole("region", { name: "Description" })
  await description.getByLabel("Description").fill(DESCRIPTION)
  await description.getByRole("button", { name: "Send for review" }).click()
  await expect(description).toContainText(`Waiting for review: ${DESCRIPTION}`)
  // Geo-expansion ticket 06: the owner's form reads a number in the listing's country and names it when it is not
  // valid there (nothing is sent).
  const phone = page.getByRole("region", { name: "Public phone" })
  await expect(phone).toContainText("+32 9 223 45 67") // what the profile shows now
  await phone.getByLabel("Public phone").fill("12345")
  await phone.getByRole("button", { name: "Send for review" }).click()
  await expect(phone).toContainText(
    "Enter a number that’s valid in Belgium, or the full number with its country code",
  )
  await page.getByRole("button", { name: "Confirm details are current" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Thanks. Your profile shows today as the date you confirmed your details.",
  )
  await expect(page.getByRole("main")).toContainText(`Details confirmed by you: `) // the owner's page, its own label
  const today = (
    await admin.query<{ d: string }>("select to_char(current_date, 'DD Mon YYYY') as d")
  ).rows[0]!.d
  await page.goto(profile)
  // Ticket 94 (D-058): the confirmation has its own date; the owner-update date waits for an approved edit.
  await expect(page.getByRole("main")).toContainText(
    `last owner update 05 Jan 2026 · details confirmed by the owner ${today}.`,
  )
  await expect(page.getByRole("main")).not.toContainText(DESCRIPTION) // scenario 6: not before approval

  const editor = await account("reviewer")
  cleanups.push(editor.remove)
  await page.context().clearCookies() // the owner signs out; the editor signs in
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.goto("/admin/reports")
  await page.getByRole("link", { name: `Review the report on ${NAME}`, exact: true }).click()
  await expect(page.getByRole("main")).toContainText("Owner proposal · Description")
  await expect(page.getByRole("main")).not.toContainText(owner.email) // never the owner's address
  await expectAccessible(page)
  // Ticket 93 (D-054): the approval itself dates the profile, apart from the owner's confirmation above.
  await page.getByLabel("Reason", { exact: true }).fill("The owner describes their own shop")
  await page.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Approved and applied: the listing shows the new value now.",
  )
  await page.goto(profile)
  await expect(page.getByRole("main")).toContainText(DESCRIPTION)
  await expect(page.getByRole("main")).toContainText(`last owner update ${today}`)
  await expect(page.getByRole("main")).not.toContainText(/verified/i)
})
