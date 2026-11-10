import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 51 (FR-026, FR-029, FR-015; spec §8 scenario 6; demo: "As an owner, mark a capability in-house; approve it as
// an editor and read 'Owner reported'; add an editor check"). On a published listing made for this test: its owner
// updates what it makes, which the profile does not show before an editor approves it; after approval it reads "Owner
// reported" with the date the owner sent it (today here), never "Editor checked"; an editor's check against evidence makes it "Editor checked" and
// counts it as reviewed; withdrawing the check puts the label back. The claim that makes the owner (scenario 6's first
// step) is tickets 33 and 39's (claims e2e); here the membership is given directly. It publishes changes, so it runs in
// the `publishing` project, and deletes what it made.
const DOMAIN = "capability-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const stamp = Date.now()
const NAME = `Demo Capability Owner ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const cleanups: (() => Promise<unknown>)[] = []
test.use({ contextOptions: { reducedMotion: "reduce" } })

test.afterAll(async () => {
  for (const cleanup of cleanups) await cleanup()
  await end()
})

test("an owner's capability update reads Owner reported after approval; only an editor's check reads Editor checked", async ({
  page,
}) => {
  test.setTimeout(150_000)
  const owner = await account("maker", false)
  cleanups.push(owner.remove)
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
     select $1, $2, p.id, 'city', 'published', true from public.places p where p.slug = 'ghent'
     returning id`,
    [SLUG, NAME],
  )
  const shop = rows[0]!.id
  cleanups.unshift(() => admin.query("delete from public.shops where id = $1", [shop]))
  await admin.query(
    `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
     values ($1, 'digital', 'in_house', 'owner_declared', '2026-09-01')`,
    [shop],
  )
  await admin.query(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
    [shop, owner.id],
  )
  const today = (
    await admin.query<{ d: string }>("select to_char(current_date, 'DD Mon YYYY') as d")
  ).rows[0]!.d
  const profile = `/shops/${SLUG}`

  // The owner: foil in-house, digital now outsourced. Nothing public changes yet.
  await signInByMail(page, owner.email)
  await page.goto(`/dashboard/shops/${shop}`)
  const form = page.getByRole("region", { name: "What you make" })
  await expect(form.getByText("Now: In-house · Owner reported · 01 Sep 2026")).toBeVisible()
  await form.getByLabel("Foil").selectOption("in_house")
  await form.getByLabel("Digital").selectOption("outsourced")
  await form.getByRole("button", { name: "Send for review" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Sent. An editor reviews your update before it is published.",
  )
  await expect(form).toContainText("Waiting for an editor since")
  await expect(form.getByLabel("Foil")).toHaveValue("in_house") // the waiting update sets the choices
  await expectAccessible(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expectNoOverflow(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(profile)
  await expect(page.getByRole("main")).not.toContainText("Foil")

  // The editor approves it: Owner reported, today, never Editor checked.
  const editor = await account("checker")
  cleanups.push(editor.remove)
  await page.context().clearCookies() // the owner signs out; the editor signs in
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.goto("/admin/listings")
  await expect(page.getByRole("region", { name: "Owner updates waiting" })).toContainText(NAME)
  await page.goto(`/admin/listings/${shop}`)
  const review = page.getByRole("region", { name: "Capabilities" })
  await expect(review).toContainText("Foil: not listed → In-house")
  await expect(review).toContainText("Digital: In-house → Outsourced")
  await expectAccessible(page)
  await review.getByLabel("Reason").first().fill("Matches the shop's own website")
  await review.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("status")).toContainText("Approved.")
  await page.goto(profile)
  const main = page.getByRole("main")
  await expect(main).toContainText(`Owner reported · ${today}`)
  await expect(main).not.toContainText("Editor checked")

  // The editor's check against evidence: Editor checked, counted as reviewed; withdrawn, it is Owner reported again.
  await page.goto(`/admin/listings/${shop}`)
  const foil = page.getByRole("region", { name: "Capabilities" }).getByRole("listitem").filter({
    hasText: "Foil",
  })
  await foil.getByLabel("Evidence link").fill("https://example.com/foil-samples")
  await foil.getByRole("button", { name: "Check against evidence" }).click()
  await expect(page.getByRole("status")).toContainText("Checked.")
  await page.goto(profile)
  await expect(main).toContainText(`Editor checked · ${today}`)
  await expect(main).toContainText("Capabilities reviewed: 1 of 2")
  await page.goto(`/admin/listings/${shop}`)
  const checked = page.getByRole("region", { name: "Capabilities" }).getByRole("listitem").filter({
    hasText: "Foil",
  })
  await expect(checked).toContainText("Checked against https://example.com/foil-samples")
  await checked.getByLabel("Reason").fill("The samples page was taken down")
  await checked.getByRole("button", { name: "Withdraw the check" }).click()
  await expect(page.getByRole("status")).toContainText("Check withdrawn.")
  await page.goto(profile)
  await expect(main).not.toContainText("Editor checked")
})
