import { expect, test } from "./fixtures"
import { expectAccessible } from "./helpers"
import { mailedText, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 49 (FR-028, FR-025; demo: "as an owner, unclaim a shop; as an editor, resolve a dispute"). On a published
// listing made for this test with two owners: one steps back (the profile still says "Owner claimed", for the other),
// then an editor ends the other's ownership with a reason, which reaches them by email; the label goes. It changes a
// public label, so it runs in the `publishing` project, and deletes what it made.
const DOMAIN = "unclaim-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const stamp = Date.now()
const NAME = `Demo Unclaim ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const REASON = "The registry names a new manager"
const cleanups: (() => Promise<unknown>)[] = []

test.afterAll(async () => {
  for (const cleanup of cleanups) await cleanup()
  await end()
})

test("an owner steps back, then an editor ends the last ownership with a reason; the label follows", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const leaving = await account("leaving", false)
  const staying = await account("staying", false)
  cleanups.push(leaving.remove, staying.remove)
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, claim_status, claimed_at)
     select $1, $2, p.id, 'city', 'published', true, 'approved', current_date from public.places p where p.slug = 'ghent'
     returning id`,
    [SLUG, NAME],
  )
  const shop = rows[0]!.id
  cleanups.unshift(() => admin.query("delete from public.shops where id = $1", [shop]))
  for (const owner of [leaving, staying])
    await admin.query(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
      [shop, owner.id],
    )
  const profile = `/shops/${SLUG}`

  // The owner steps back, after confirming.
  await signInByMail(page, leaving.email)
  await page.goto(`/dashboard/shops/${shop}`)
  await page.getByRole("button", { name: "Step back" }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toContainText(`Step back from ${NAME}?`)
  await dialog.getByRole("button", { name: "Step back" }).click()
  await expect(page).toHaveURL(/\/dashboard\?done=unclaimed$/)
  await expect(page.getByRole("status")).toHaveText("You no longer manage that listing.")
  await page.goto(profile)
  await expect(page.getByRole("main")).toContainText("Owner claimed") // the other owner remains

  // An editor ends the other ownership, with a reason the former owner receives.
  const editor = await account("reviewer")
  cleanups.push(editor.remove)
  await page.context().clearCookies()
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.goto(`/admin/listings/${shop}`)
  const owners = page.getByRole("region", { name: "Owners" })
  await expect(owners).toContainText(staying.email)
  await expect(owners).not.toContainText(leaving.email)
  await expectAccessible(page)
  await owners.getByLabel("Reason", { exact: true }).fill(REASON)
  await owners.getByRole("button", { name: "End ownership" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "End ownership" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Ownership ended. The former owner was emailed the reason.",
  )
  await expect(owners).toContainText("Nobody manages this listing.")
  const notice = await mailedText(staying.email, `About ${NAME} on Print Shop Atlas`)
  expect(notice).toContain(REASON)
  await page.goto(profile)
  await expect(page.getByRole("main")).not.toContainText("Owner claimed")
})
