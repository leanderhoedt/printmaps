import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY } from "./helpers"
import { signInByMail } from "./mail"
import { staffAccounts } from "./staff"

// Ticket 48 (FR-026, FR-027; scenario 5; COMPONENT-STATES §5): an owner's dashboard. Each test makes its own account
// and its own private draft listing for it to manage (projects run in parallel, and a waiting proposal is per listing
// and field), and deletes both. An editor's approval is owner-publishing.spec.ts.
const DOMAIN = "owners-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
test.afterAll(() => end())

/** A draft listing in Ghent that `owner` manages; returns its id and a cleanup. */
async function ownedDraft(owner: string, label: string) {
  const name = `Demo Owner ${label} ${Date.now()}`
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, is_demo, website)
     select $1, $2, p.id, 'city', true, 'https://owner-draft.example/' from public.places p where p.slug = 'ghent'
     returning id`,
    [name.toLowerCase().replace(/\W+/g, "-"), name],
  )
  const id = rows[0]!.id
  await admin.query(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
    [id, owner],
  )
  return { id, name, remove: () => admin.query("delete from public.shops where id = $1", [id]) }
}

async function signIn(page: Page, label: string) {
  const person = await account(label, false)
  await signInByMail(page, person.email)
  return person
}

test("signed out, the dashboard is the sign-in page, which returns there", async ({ page }) => {
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/login\?next=(?:%2F|\/)dashboard$/)
  const response = await page.request.get("/dashboard/shops/d0000000-0000-4000-8000-000000000001", {
    maxRedirects: 0,
  })
  expect(response.status()).toBe(307)
  expect(response.headers()["location"]).toContain("/login?next=")
})

test(
  "an owner proposes a change, which waits for review; errors are linked to their field",
  JOURNEY,
  async ({ page }, info) => {
    test.setTimeout(90_000)
    const owner = await signIn(page, `owner-${info.project.name}`)
    const shop = await ownedDraft(owner.id, info.project.name.replace(/\W/g, ""))
    try {
      await page.goto("/login")
      await page.getByRole("link", { name: "Your shops" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your shops")
      await expectAccessible(page)
      await expectNoOverflow(page)
      await page.getByRole("link", { name: `Manage ${shop.name}`, exact: true }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(shop.name)
      // Ticket 56: the e2e build has no PREPTA URL, so no panel, though its wording is approved (TEST-SEAMS S8, D-050).
      await expect(page.getByText("Free artwork check by PREPTA")).toHaveCount(0)
      // Every field, and what the shop makes (ticket 51), says it is reviewed before it is published.
      await expect(page.getByText("Reviewed before it’s published")).toHaveCount(5)
      await expectAccessible(page)
      await expectNoOverflow(page)

      const website = page.getByRole("region", { name: "Website" })
      await website.getByLabel("Website").fill("http://localhost:3000/")
      await website.getByRole("button", { name: "Send for review" }).click()
      await expect(website.getByLabel("Website")).toHaveAttribute("aria-invalid", "true")
      await expect(website).toContainText("Use the shop’s public web address")
      await expect(website.getByLabel("Website")).toHaveValue("http://localhost:3000/") // kept

      const description = page.getByRole("region", { name: "Description" })
      await description.getByLabel("Description").fill("Risograph and screen printing for artists.")
      await description.getByRole("button", { name: "Send for review" }).click()
      await expect(description.getByRole("status")).toHaveText(
        "Sent for review. Your profile changes once an editor approves it.",
      )
      await expect(description).toContainText(
        "Waiting for review: Risograph and screen printing for artists.",
      )
      await expectAccessible(page)
      const { rows } = await admin.query(
        "select status, owner_id from public.reports where shop_id = $1 and field = 'description'",
        [shop.id],
      )
      expect(rows).toEqual([{ status: "pending", owner_id: owner.id }])
      // Ticket 49: the owner asks for the listing's removal, filed as theirs.
      await page
        .getByLabel("Ask for this listing to be removed")
        .fill("We closed the shop last month.")
      await page.getByRole("button", { name: "Send the request" }).click()
      await expect(page.getByRole("status")).toHaveText(
        "Your request was sent. An editor will check it.",
      )
      const removal = await admin.query(
        "select kind, owner_id from public.reports where shop_id = $1 and kind = 'removal_privacy'",
        [shop.id],
      )
      expect(removal.rows).toEqual([{ kind: "removal_privacy", owner_id: owner.id }])
    } finally {
      await shop.remove()
      await owner.remove()
    }
  },
)

test("another account gets 403 for a listing it does not manage, page or direct post (scenario 5)", async ({
  page,
}, info) => {
  const owner = await account(`real-${info.project.name}`, false)
  const shop = await ownedDraft(owner.id, `Other${info.project.name.replace(/\W/g, "")}`)
  const other = await signIn(page, `other-${info.project.name}`)
  try {
    const response = await page.goto(`/dashboard/shops/${shop.id}`)
    expect(response?.status()).toBe(403)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "This listing isn’t yours to manage.",
    )
    await expect(page.getByRole("main")).not.toContainText(shop.name)
    await expectAccessible(page)
    const post = await page.request.post(`/dashboard/shops/${shop.id}`, {
      form: { shop: shop.id, field: "description", value: "Hijacked" },
      headers: { "next-action": "forged" },
    })
    expect(post.status()).toBe(403)
    const { rows } = await admin.query("select 1 from public.reports where shop_id = $1", [shop.id])
    expect(rows).toEqual([])
  } finally {
    await shop.remove()
    await owner.remove()
    await other.remove()
  }
})
