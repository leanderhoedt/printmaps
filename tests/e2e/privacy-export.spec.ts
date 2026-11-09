import { expect, test } from "./fixtures"
import { expectAccessible, once } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 59 (FR-052.6): an admin downloads the personal data linked to one address from /admin/privacy; an editor has
// no such page. Server behaviour and one download: it runs once.
const { admin, account, end } = staffAccounts("privacy-export-e2e.example.test")
const cleanups: (() => Promise<unknown>)[] = []

test.afterAll(async () => {
  for (const cleanup of cleanups) await cleanup()
  await end()
})

test("an admin downloads the export for an address; an editor cannot reach it", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(120_000)
  const editor = await account("editor")
  cleanups.push(editor.remove)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  expect((await page.goto("/admin/privacy"))!.status()).toBe(404)
  await page.goto("/admin")
  await expect(page.getByRole("link", { name: /Personal data requests/ })).toHaveCount(0)

  // The same account made an admin (as `pnpm roles grant … admin` does).
  await admin.query(
    "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'admin', 'e2e')",
    [editor.id],
  )
  cleanups.unshift(() =>
    admin.query("delete from public.role_assignments where user_id = $1 and role = 'admin'", [
      editor.id,
    ]),
  )
  await page.goto("/admin")
  await page.getByRole("link", { name: /Personal data requests/ }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Personal data requests")
  await expectAccessible(page)
  await page.getByLabel("Email address").fill("u-owner1@fixtures.example.test")
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download the export" }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(
    /^print-shop-atlas-personal-data-\d{4}-\d{2}-\d{2}\.json$/,
  )
  const body = JSON.parse(
    await (await import("node:fs/promises")).readFile((await file.path())!, "utf8"),
  ) as {
    email_address: string
    listings_managed: { listing: string }[]
  }
  expect(body.email_address).toBe("u-owner1@fixtures.example.test")
  expect(body.listings_managed.map((l) => l.listing)).toContain("Demo Print House 01")
  // Another site cannot make the admin's browser start one.
  const forged = await page.request.post("/admin/privacy/export", {
    form: { email: "u-owner1@fixtures.example.test" },
    headers: { origin: "https://evil.example" },
  })
  expect(forged.status()).toBe(403)
})
