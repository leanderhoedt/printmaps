import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { mailedText, ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 32 (FR-034, FR-035, FR-023; TEST-SEAMS S2; spec §8 scenario 3; demo: "submit a nomination, then approve it
// as an editor in /admin and find the draft listing"). Two visitors suggest shops and ask to hear back. An editor
// approves one into a draft, which stays private until it is published; publishing it tells its submitter that the
// profile is live. The other is rejected with a reason and an internal note: its submitter gets the reason, never the
// note. It publishes a listing, so it runs in the `publishing` project, after every other test (playwright.config.ts),
// and deletes what it made.
const DOMAIN = "nominations-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
test.use({ contextOptions: { reducedMotion: "reduce" } })
const stamp = Date.now()
// A prefix of its own: tests/integration/nominations.test.ts deletes every "Demo Nominated…" row.
const names = { approve: `Demo Review Approved ${stamp}`, reject: `Demo Review Declined ${stamp}` }
const slug = names.approve.toLowerCase().replace(/\W+/g, "-")
let removeEditor: (() => Promise<void>) | undefined

test.afterAll(async () => {
  const made = Object.values(names)
  const { rows } = await admin.query<{ shop_id: string }>(
    "select shop_id from public.submissions where shop_name = any($1) and shop_id is not null",
    [made],
  )
  await admin.query("delete from public.submissions where shop_name = any($1)", [made])
  // By the nomination's link and by the slug, so the published listing goes even if the nomination row went first.
  await admin.query("delete from public.shops where id = any($1::uuid[]) or slug = $2", [
    rows.map((r) => r.shop_id),
    slug,
  ])
  await removeEditor?.()
  await end()
})

async function nominate(page: Page, name: string, email: string, website: string) {
  await ownClientIp(page) // its own client, so the per-IP limit is its own
  await page.goto("/add-shop")
  await page.getByLabel("Shop name").fill(name)
  await page.getByLabel("City or postcode").fill("Antwerp")
  await page.getByLabel("Website (optional)").fill(website)
  await page.getByRole("checkbox", { name: "Email me about this suggestion" }).click()
  await page.getByLabel("Your email (optional)").fill(email)
  await page.getByRole("button", { name: "Send suggestion" }).click()
  await expect(page.getByRole("status").getByRole("heading", { level: 1 })).toHaveText("Thank you.")
}

test("an editor approves a nomination into a draft and publishes it, and the submitter hears; a rejection mails only its reason", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000)
  const asked = `asked-${stamp}@${DOMAIN}`
  const declined = `declined-${stamp}@${DOMAIN}`
  await nominate(page, names.approve, asked, "https://nominated-print.example/")
  await nominate(page, names.reject, declined, "https://declined-print.example/")
  const editor = await account("reviewer")
  removeEditor = editor.remove
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)

  // The queue, from the admin home: accessible, and fitting at a phone width.
  await page.getByRole("link", { name: /^Nominations/ }).click()
  await expect(page).toHaveURL(/\/admin\/nominations$/)
  await expect(page.getByRole("heading", { name: /^Waiting/ })).toBeVisible()
  await expectAccessible(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await expectNoOverflow(page)
  await page.setViewportSize({ width: 1440, height: 900 })

  // Approve: a private draft listing, opened at once.
  await page.getByRole("link", { name: `Review ${names.approve}`, exact: true }).click()
  await expect(page.getByRole("main")).toContainText(
    "The submitter asked to hear about the decision.",
  )
  await expect(page.getByRole("main")).not.toContainText(asked) // never the address
  await expectAccessible(page)
  await page.getByLabel("Reason", { exact: true }).fill("Its website shows a print shop in Antwerp")
  await page.getByRole("button", { name: "Approve as draft" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Nomination approved. This draft listing stays private until you publish it.",
  )
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(names.approve)
  const profile = `/shops/${slug}`
  expect((await request.get(profile)).status()).toBe(404) // scenario 3: private until published

  // Publish: the profile is live, and the submitter is told.
  await page
    .getByRole("region", { name: "Status" })
    .getByLabel("Reason")
    .fill("Checked the website")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Published. The listing is public now. The submitter who asked to hear back was emailed that the profile is live.",
  )
  expect((await request.get(profile)).status()).toBe(200)
  expect(await mailedText(asked, "Your print shop profile is live on Print Shop Atlas")).toContain(
    profile,
  )

  // Reject the other, with an internal note that never leaves the admin pages.
  await page.goto("/admin/nominations")
  await page.getByRole("link", { name: `Review ${names.reject}`, exact: true }).click()
  await page.getByLabel("Reason", { exact: true }).fill("We could not find a print shop there")
  await page.getByLabel("Internal note (optional)").fill("Internal: same sender as last week")
  await page.getByRole("button", { name: "Reject" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Rejected. The submitter was emailed the reason.",
  )
  await expect(page.getByRole("main")).toContainText("Internal note: Internal: same sender")
  await expectAccessible(page)
  const notice = await mailedText(declined, "About your suggestion")
  expect(notice).toContain("We could not find a print shop there")
  expect(notice).not.toContain("same sender")
  expect(notice).not.toContain(names.reject) // nothing the visitor typed (D-040)
})
