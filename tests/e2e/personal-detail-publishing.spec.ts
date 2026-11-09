import { expect, test } from "./fixtures"
import { mailedText, ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 92 (D-052, FR-052.7; demo: "request removal of a listing's public email; an editor approves; the profile no
// longer shows it"). On a published listing made for this test, with a public email shown by permission: a visitor asks
// for that one detail to be removed; an editor approves; the address leaves the profile while the listing stays, and
// the requester is told which detail went. It changes what is public, so it runs in `publishing`, and deletes what it made.
const DOMAIN = "detail-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const stamp = Date.now()
const NAME = `Demo Detail ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const ADDRESS = `jan.example.${stamp}@example.com`
const REQUESTER = `requester-${stamp}@${DOMAIN}`
const cleanups: (() => Promise<unknown>)[] = []

test.afterAll(async () => {
  for (const cleanup of cleanups) await cleanup()
  await end()
})

test("one personal detail removed on request: the listing stays, the address goes, the requester is told", async ({
  page,
}) => {
  test.setTimeout(120_000)
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, public_email,
                               contact_permission_on, contact_source)
     select $1, $2, p.id, 'city', 'published', true, $3, current_date, 'self_report'
     from public.places p where p.slug = 'ghent' returning id`,
    [SLUG, NAME, ADDRESS],
  )
  const shop = rows[0]!.id
  cleanups.push(() => admin.query("delete from public.shops where id = $1", [shop]))

  await ownClientIp(page)
  await page.goto(`/shops/${SLUG}`)
  await expect(page.getByRole("main")).toContainText(ADDRESS)
  await page.getByRole("link", { name: "Request removal or a privacy change" }).click()
  await page
    .getByLabel("What should be removed?")
    .selectOption({ label: "The public email address" })
  await page
    .getByLabel("What should be removed, and why")
    .fill("The public email is my private address, not the shop's.")
  await page.getByLabel("Your email").fill(REQUESTER)
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByRole("status").getByRole("heading", { level: 2 })).toHaveText("Thank you.")

  const editor = await account("reviewer")
  cleanups.push(editor.remove)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.goto("/admin/reports")
  await page.getByRole("link", { name: `Review the report on ${NAME}`, exact: true }).click()
  await expect(page.getByRole("main")).toContainText("This request is about one detail")
  await expect(page.getByRole("main")).toContainText(`The listing shows now: ${ADDRESS}`)
  await page
    .getByLabel("Reason", { exact: true })
    .fill("The address is a person's, not the business's")
  await page.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Approved. The detail is removed from the listing everywhere, the listing stays public, and the requester was emailed the decision.",
  )
  const notice = await mailedText(REQUESTER, `Your request about ${NAME}`)
  expect(notice).toContain("the public email address is removed from the listing")
  await page.goto(`/shops/${SLUG}`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAME) // the listing stays
  expect(await page.content()).not.toContain(ADDRESS) // nor its structured data
  const api = await page.request.get(`/api/shops?q=${encodeURIComponent(NAME)}`)
  expect(api.ok()).toBe(true)
  expect(await api.text()).toContain(SLUG)
  expect(await api.text()).not.toContain(ADDRESS)
})
