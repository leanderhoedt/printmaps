import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { mailedText, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 39 (FR-025, FR-029, FR-024; TEST-SEAMS S3; demo: "approve one claim … and see the competing claim and the
// public label"). Two accounts claim D10. An editor approves one: the profile says "Owner claimed" and the claimant is
// emailed. The other cannot be approved without an override; the editor rejects it with a reason and an internal
// note, and the claimant's mail carries the reason, never the note. It changes a public profile, so it runs in the
// `publishing` project, after every other test, and puts D10 back.
const DOMAIN = "claim-decisions-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const D10 = "d0000000-0000-4000-8000-000000000010"
const stamp = Date.now()
const first = `first-${stamp}@${DOMAIN}`
const second = `second-${stamp}@${DOMAIN}`
test.use({ contextOptions: { reducedMotion: "reduce" } })
let removeEditor: (() => Promise<void>) | undefined

test.afterAll(async () => {
  await admin.query("delete from public.shop_memberships where shop_id = $1", [D10])
  await admin.query(
    "update public.shops set claim_status = 'unclaimed', claimed_at = null where id = $1",
    [D10],
  )
  await admin.query('delete from auth."user" where email = any($1)', [[first, second]])
  await removeEditor?.()
  await end()
})

test("an editor approves one claim, the profile says Owner claimed; the competing one needs an override and is rejected", async ({
  page,
}) => {
  test.setTimeout(120_000)
  // Two pending claims on D10, as two accounts file them (ticket 33 covers filing in the browser).
  for (const [email, role] of [
    [first, "owner"],
    [second, "manager"],
  ])
    await admin.query(
      `with u as (insert into auth."user" (email, "emailVerified") values ($1, true) returning id)
       insert into public.claims (shop_id, user_id, role) select $2, id, $3::public.claim_role from u`,
      [email, D10, role],
    )
  const editor = await account("claims-reviewer")
  removeEditor = editor.remove
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)

  await page.getByRole("link", { name: /^Claims/ }).click()
  await expect(page).toHaveURL(/\/admin\/claims$/)
  await expectAccessible(page)
  await page
    .getByRole("link", { name: `Review the claim on Demo Quick Print 10 by ${first}` })
    .click()
  await expect(page.getByRole("main")).toContainText("Nobody manages this listing yet.")
  await expect(page.getByRole("main")).toContainText(second) // the competing claim, for the editor
  await expectAccessible(page)
  await page.getByLabel("Reason", { exact: true }).fill("The register extract names the owner")
  // Ticket 48 (44): an approval adds one to today's aggregate count, and nothing else.
  const approvals = () =>
    admin
      .query<{ count: number }>(
        `select coalesce(sum(count), 0)::int as count from public.activity_counts
         where event = 'listing_claim_approved' and day = (now() at time zone 'utc')::date`,
      )
      .then((r) => r.rows[0]!.count)
  const approvedBefore = await approvals()
  await page.getByRole("button", { name: "Approve as owner" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Approved. The claimant manages the listing now and was emailed.",
  )
  expect(await approvals()).toBe(approvedBefore + 1)
  expect(await mailedText(first, "Your claim for Demo Quick Print 10 was approved")).toContain(
    "/dashboard/claims/",
  )
  // The public label, at once.
  await page.goto("/shops/demo-quick-print-10")
  await expect(page.getByRole("heading", { name: "Owner claimed" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Not claimed yet" })).toHaveCount(0)

  // The competing claim: no second owner without an override; rejected with a reason and an internal note.
  await page.goto("/admin/claims")
  await page
    .getByRole("link", { name: `Review the claim on Demo Quick Print 10 by ${second}` })
    .click()
  await expect(page.getByRole("main")).toContainText(`Managed by ${first}.`)
  await page.getByLabel("Reason", { exact: true }).fill("Not shown to work at the shop")
  await page.getByRole("button", { name: "Approve as owner" }).click()
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "This listing already has an owner.",
  )
  await page.getByLabel("Reason", { exact: true }).fill("We could not link you to the shop")
  await page.getByLabel("Internal note (optional)").fill("Internal: same address as a spam report")
  await page.getByRole("button", { name: "Reject" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Rejected. The claimant was emailed the reason.",
  )
  const notice = await mailedText(second, "About your claim for Demo Quick Print 10")
  expect(notice).toContain("We could not link you to the shop")
  expect(notice).not.toContain("spam report")
  await page.setViewportSize({ width: 390, height: 844 })
  await expectNoOverflow(page)
  await expectAccessible(page)
})
