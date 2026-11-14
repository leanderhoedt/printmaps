import { expect, test } from "./fixtures"
import { expectAccessible } from "./helpers"
import { mailedText, ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 47 (FR-052, FR-019; spec §8 scenario 15; demo: "from a profile, file a removal request without an account;
// apply temporary suppression as an editor; read the decision notice"). On a published listing made for this test: a
// visitor asks for its removal; an editor hides it in one action, and it answers exactly like a listing that never
// existed; the editor approves with a reason and an internal note; the requester receives the reason, never the note.
// It changes what is public, so it runs in the `publishing` project, and deletes what it made.
const DOMAIN = "removal-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const stamp = Date.now()
const NAME = `Demo Removal ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const REQUESTER = `requester-${stamp}@${DOMAIN}`
const REASON = "The listing names a private person"
const NOTE = "Internal: matched the name on the registry"
const cleanups: (() => Promise<unknown>)[] = []

test.afterAll(async () => {
  for (const cleanup of cleanups) await cleanup()
  await end()
})

test("scenario 15: a request without an account, temporary suppression, the never-existed answer, the notice", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000)
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
     select $1, $2, p.id, 'city', 'published', true from public.places p where p.slug = 'ghent' returning id`,
    [SLUG, NAME],
  )
  const shop = rows[0]!.id
  cleanups.push(() => admin.query("delete from public.shops where id = $1", [shop]))

  await ownClientIp(page)
  await page.goto(`/shops/${SLUG}`)
  await page.getByRole("link", { name: "Request removal or a privacy change" }).click()
  await page
    .getByLabel("What should be removed, and why")
    .fill("This listing names me without my consent.")
  await page.getByLabel("Your email").fill(REQUESTER)
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByRole("status").getByRole("heading", { level: 2 })).toHaveText("Thank you.")
  expect(await mailedText(REQUESTER, `We received your request about ${NAME}`)).toContain(NAME)

  const editor = await account("reviewer")
  cleanups.push(editor.remove)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.goto("/admin/reports")
  await page.getByRole("link", { name: `Review the report on ${NAME}`, exact: true }).click()
  await expect(page.getByRole("main")).toContainText("Due ")
  await expect(page.getByRole("main")).not.toContainText(REQUESTER)
  await page.getByRole("button", { name: "Hide the listing" }).click()
  await expect(page.getByRole("status")).toHaveText("The listing is hidden while you decide.")

  // FR-019: exactly like a slug that never existed.
  const hidden = await request.get(`/shops/${SLUG}`)
  const never = await request.get(`/shops/never-existed-${stamp}`)
  expect(hidden.status()).toBe(404)
  expect(never.status()).toBe(404)
  const main = (html: string) => /<main[\s\S]*<\/main>/.exec(html)?.[0]
  expect(main(await hidden.text())).toBe(main(await never.text()))

  await page.getByLabel("Reason", { exact: true }).fill(REASON)
  await page.getByLabel("Internal note (optional)").fill(NOTE)
  await page.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Approved. The listing is hidden, and the requester was emailed the decision.",
  )
  const notice = await mailedText(REQUESTER, `Your request about ${NAME}`)
  expect(notice).toContain(REASON)
  expect(notice).not.toContain("registry") // never the internal note (FR-052.4)
  expect((await request.get(`/shops/${SLUG}`)).status()).toBe(404)

  // D-068: the listing's page offers no restore; only an admin's documented review lets an editor restore it.
  await page.goto(`/admin/listings/${shop}`)
  await expect(page.getByRole("heading", { name: "Removed at someone’s request" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Restore", exact: true })).toHaveCount(0)
  await expect(page.getByText("Only an admin can record the review")).toBeVisible()
  await expectAccessible(page)
  await admin.query(
    "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'admin', 'e2e')",
    [editor.id],
  )
  await page.reload()
  await page
    .getByLabel("Why republishing is permissible (admins only)")
    .fill("The requester withdrew the request in writing")
  await page.getByRole("button", { name: "Record the review" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Review recorded. An editor may now restore the listing; erased details stay off it.",
  )
  expect((await request.get(`/shops/${SLUG}`)).status()).toBe(404) // a review publishes nothing
  await page.locator("#status-reason").fill("Republished after the admin's review")
  await page.getByRole("button", { name: "Restore", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Restored. The listing is public again.")
  expect((await request.get(`/shops/${SLUG}`)).status()).toBe(200) // the cached 404 is gone at once
})
