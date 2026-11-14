import { existsSync, readdirSync, rmSync } from "node:fs"
import path from "node:path"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 50 (FR-016, FR-034; spec §8 scenario 11; demo: "Upload M-OK.jpg, M-FAKE.png and M-BIG.jpg from the dashboard;
// approve M-OK as an editor"). Each test makes its own accounts and gives the owner D09 (a membership and a waiting
// image change nothing public), and deletes them, their images and their files.
const DOMAIN = "media-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const D09 = "d0000000-0000-4000-8000-000000000009"
const STORE = path.resolve(process.env.MEDIA_DIR || ".data/media")
// Unique per worker as well: each worker loads this file.
const run = `media-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
test.use({ contextOptions: { reducedMotion: "reduce" } })

test.afterAll(() => end())

/** Deletes this test's images (by their description) and their files, the derivatives an approval made included. */
async function removeImages(alt: string) {
  const { rows } = await admin.query<{ key: string }>(
    "delete from public.media_assets where alt_text = $1 returning object_key as key",
    [alt],
  )
  for (const { key } of rows)
    for (const area of ["private", "public"]) {
      const id = key.slice(0, key.lastIndexOf("."))
      const names = existsSync(path.join(STORE, area)) ? readdirSync(path.join(STORE, area)) : []
      for (const name of names.filter((n) => n.startsWith(id)))
        rmSync(path.join(STORE, area, name), { force: true })
    }
}

/** Fills the form's text fields; the file is chosen by each step. */
async function describe(page: import("@playwright/test").Page, alt: string) {
  await page.getByLabel("Describe the image").fill(alt)
  await page.getByLabel("Who holds the rights?").fill("Demo Print Hub 09")
  await page.getByLabel("May the atlas use it?").selectOption("own_work")
}

test(
  "an owner adds a photo: an HTML file and a 12 MB file are refused, a JPEG waits for review",
  JOURNEY,
  async ({ page }, info) => {
    test.setTimeout(90_000)
    const owner = await account(`owner-${info.project.name}`, false)
    await admin.query(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
      [D09, owner.id],
    )
    const alt = `${run} ${info.project.name}: the riso drum on a work table`
    try {
      await signInByMail(page, owner.email)
      await page.goto(`/dashboard/shops/${D09}`)
      await page.getByRole("link", { name: "Logo and photos" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Logo and photos")
      await describe(page, alt)
      // M-FAKE: HTML bytes behind a .png name. The answer keeps what was typed.
      await page.getByLabel("Image file").setInputFiles("tests/fixtures/media/M-FAKE.png")
      await page.getByRole("button", { name: "Send for review" }).click()
      await expect(
        page.getByText("That file isn’t a JPEG, PNG, WebP or still GIF image."),
      ).toBeVisible()
      await expect(page.getByLabel("Describe the image")).toHaveValue(alt)
      // M-BIG: 12 MB, refused before it is sent.
      await page.getByLabel("Image file").setInputFiles({
        name: "M-BIG.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.alloc(12 * 1024 * 1024, 0xff),
      })
      await page.getByRole("button", { name: "Send for review" }).click()
      await expect(page.getByText("That file is larger than 4 MB.", { exact: false })).toBeVisible()
      // M-OK: sent, and listed as it was stored.
      await page.getByLabel("Image file").setInputFiles("tests/fixtures/media/M-OK.jpg")
      await page.getByRole("button", { name: "Send for review" }).click()
      await expect(page.getByRole("status")).toHaveText(
        "Sent for review. An editor checks it before it can appear anywhere.",
      )
      // Other projects add to D09 at the same time: this run's image is the one described so.
      const image = page.getByRole("img", { name: alt })
      const listed = page.getByRole("listitem").filter({ has: image })
      await expect(listed).toContainText("M-OK.jpg")
      await expect(listed).toContainText("A photo · Waiting for review")
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
        .toBe(800)
      await expectAccessible(page)
      await expectNoOverflow(page)
      // Nothing of it is public.
      const [row] = (
        await admin.query<{ key: string; status: string }>(
          "select object_key as key, status from public.media_assets where alt_text = $1",
          [alt],
        )
      ).rows
      expect(row!.status).toBe("pending")
      expect(existsSync(path.join(STORE, "public", row!.key))).toBe(false)
    } finally {
      await owner.remove() // the membership goes with the account
      await removeImages(alt)
    }
  },
)

// At every width and theme, as the owner's journey: the queue is a COMPONENT-STATES screen too. Its image is for press
// material only, so the approval changes no profile while other tests read D09 (ticket 54 shows profile images).
test("an editor approves a waiting photo: only then is its file public", async ({ page }, info) => {
  test.setTimeout(120_000)
  const editor = await account(`media-editor-${info.project.name}`)
  const alt = `${run} queue ${info.project.name}: the shop's counter`
  const { rows } = await admin.query<{ key: string }>(
    `insert into public.media_assets (shop_id, kind, object_key, content_type, bytes, width, height, sha256, file_name,
                                      alt_text, rights_holder, licence, allowed_uses)
     values ($1, 'photo', gen_random_uuid() || '.jpg', 'image/jpeg', 1, 800, 600, repeat('a', 64), 'counter.jpg', $2,
             'Demo Print Hub 09', 'own_work', '{press}')
     returning object_key as key`,
    [D09, alt],
  )
  // Its file, as an upload stores one (the test runner writes it straight to the private area).
  const { mkdir, copyFile } = await import("node:fs/promises")
  const key = rows[0]!.key
  await mkdir(path.join(STORE, "private"), { recursive: true })
  await copyFile("tests/fixtures/media/M-OK.jpg", path.join(STORE, "private", key))
  try {
    await signInByMail(page, editor.email)
    await page.goto("/admin/mfa")
    await enrol(page)
    await page.goto("/admin")
    await page.getByRole("link", { name: /^Media/ }).click()
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Media")
    const item = page.getByRole("listitem").filter({ hasText: alt })
    await expect(item).toContainText("Demo Print Hub 09")
    await expect(item).toContainText("We made it, or the business owns it")
    await expectAccessible(page)
    await expectNoOverflow(page)
    await item.getByRole("button", { name: "Approve" }).click()
    await expect(page.getByRole("status")).toHaveText(
      "Approved: the file is now in the public files.",
    )
    await expect(page.getByRole("listitem").filter({ hasText: alt })).toHaveCount(0)
    expect(existsSync(path.join(STORE, "public", key))).toBe(true)
  } finally {
    await editor.remove()
    await removeImages(alt)
  }
})
