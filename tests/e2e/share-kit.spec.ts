import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY } from "./helpers"
import { signInByMail } from "./mail"
import { staffAccounts } from "./staff"

// Ticket 55 (FR-027, FR-018; demo: "as the D01 owner, open the share kit, preview and download the three formats").
// Each test makes its own account and gives it D01 (a membership changes nothing public), and deletes both.
const DOMAIN = "share-kit-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
test.afterAll(() => end())
const D01 = "d0000000-0000-4000-8000-000000000001"
const pngSize = (body: Buffer) => [body.readUInt32BE(16), body.readUInt32BE(20)]

test(
  "the D01 owner previews and downloads the three images, with no opt-in of any kind",
  JOURNEY,
  async ({ page }, info) => {
    test.setTimeout(90_000)
    const owner = await account(`owner-${info.project.name}`, false)
    await admin.query(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
      [D01, owner.id],
    )
    try {
      await signInByMail(page, owner.email)
      await page.goto(`/dashboard/shops/${D01}`)
      await page.getByRole("link", { name: "Open your share kit" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Share kit")
      // Each preview is the file itself, loaded.
      const previews = page.getByRole("img", { name: /^Share image for Demo Print House 01/ })
      await expect(previews).toHaveCount(3)
      for (const preview of await previews.all()) {
        await preview.scrollIntoViewIfNeeded()
        await expect
          .poll(() => preview.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
          .toBeGreaterThan(0)
      }
      // FR-027: nothing to opt into, and the downloads work as they are.
      await expect(page.getByRole("checkbox")).toHaveCount(0)
      await expect(page.getByRole("main")).not.toContainText(/newsletter sign|marketing|subscribe/i)
      await expectAccessible(page)
      await expectNoOverflow(page)
      for (const [size, dimensions] of [
        ["Post · 1080 × 1350", [1080, 1350]],
        ["Story · 1080 × 1920", [1080, 1920]],
        ["Link preview · 1200 × 630", [1200, 630]],
      ] as const) {
        const link = page.getByRole("link", { name: `Download share image, ${size}` })
        const response = await page.request.get((await link.getAttribute("href"))!)
        expect(response.status(), size).toBe(200)
        expect(response.headers()["content-type"]).toBe("image/png")
        expect(response.headers()["content-disposition"]).toContain("attachment")
        expect(pngSize(await response.body()), size).toEqual(dimensions)
      }
      // A download counts social_export_created (ticket 44), with nothing about the owner; by keyboard, too.
      const beacon = page.waitForRequest((r) => new URL(r.url()).pathname === "/api/activity")
      const post = page.getByRole("link", { name: "Download share image, Post · 1080 × 1350" })
      await post.focus()
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.keyboard.press("Enter"),
      ])
      expect(download.suggestedFilename()).toMatch(/\.png$/)
      expect((await beacon).postDataJSON()).toEqual({
        event: "social_export_created",
        dimension: "",
      })
    } finally {
      await owner.remove() // the membership goes with the account
    }
  },
)

test("another account gets 403 for the share kit of a listing it does not manage", async ({
  page,
}, info) => {
  const other = await account(`other-${info.project.name}`, false)
  try {
    await signInByMail(page, other.email)
    const response = await page.goto(`/dashboard/shops/${D01}/share`)
    expect(response?.status()).toBe(403)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "This listing isn’t yours to manage.",
    )
  } finally {
    await other.remove()
  }
})

test("signed out, the share kit is the sign-in page; a listing that is not public has no images", async ({
  page,
}, info) => {
  const response = await page.request.get(`/dashboard/shops/${D01}/share`, { maxRedirects: 0 })
  expect(response.status()).toBe(307)
  expect(response.headers()["location"]).toContain("/login?next=")
  const owner = await account(`draft-${info.project.name}`, false)
  const name = `Demo Share Kit Draft ${Date.now()}`
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, is_demo)
     select $1, $2, p.id, 'city', true from public.places p where p.slug = 'ghent' returning id`,
    [name.toLowerCase().replace(/\W+/g, "-"), name],
  )
  const draft = rows[0]!.id
  try {
    await admin.query(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
      [draft, owner.id],
    )
    await signInByMail(page, owner.email)
    await page.goto(`/dashboard/shops/${draft}/share`)
    await expect(page.getByRole("main")).toContainText(
      "Your listing isn’t public right now, so it has no share images.",
    )
    await expect(page.getByRole("img")).toHaveCount(0)
    await expectAccessible(page)
    await expectNoOverflow(page)
  } finally {
    await admin.query("delete from public.shops where id = $1", [draft])
    await owner.remove()
  }
})
