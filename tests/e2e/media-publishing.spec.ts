import { copyFile, mkdir, readdir, rm } from "node:fs/promises"
import path from "node:path"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 54 (FR-016; TEST-SEAMS D23; demo: "Open the D23 profile: only the profile-allowed image shows, with credit;
// take it down as an editor"). On a published listing made for this test, an editor approves two images: one allowed on
// the profile, one only in share images. The profile shows the first, with its alt text and credit, as the derivatives
// made at approval, and never the second; the editor takes the first down from the listing's page, and the profile and
// the file route drop it at once. It changes what is public, so it runs in the `publishing` project, and deletes what it
// made.
const DOMAIN = "media-publishing-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const STORE = path.resolve(process.env.MEDIA_DIR || ".data/media")
const stamp = Date.now()
const NAME = `Demo Rights ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const HOLDER = `Demo Rights Studio ${stamp}`
const ALT = `The press room of ${NAME}, two presses under daylight`
const ELSEWHERE = `The counter of ${NAME}, for share images only`
const cleanups: (() => Promise<unknown>)[] = []

test.afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup()
  await end()
})

/** A waiting record with its file, as an upload stores one (the runner writes it straight to the private area). */
async function waiting(shop: string, alt: string, uses: string) {
  const { rows } = await admin.query<{ key: string }>(
    `insert into public.media_assets (shop_id, kind, object_key, content_type, bytes, width, height, sha256, file_name,
                                      alt_text, rights_holder, licence, allowed_uses)
     values ($1, 'photo', gen_random_uuid() || '.jpg', 'image/jpeg', 1, 800, 600, repeat('a', 64), 'press.jpg', $2, $3,
             'own_work', $4)
     returning object_key as key`,
    [shop, alt, HOLDER, uses],
  )
  const key = rows[0]!.key
  await mkdir(path.join(STORE, "private"), { recursive: true })
  await copyFile("tests/fixtures/media/M-OK.jpg", path.join(STORE, "private", key))
  const id = key.slice(0, key.lastIndexOf("."))
  cleanups.push(async () => {
    for (const area of ["private", "public"]) {
      const names = await readdir(path.join(STORE, area)).catch(() => [] as string[])
      for (const name of names.filter((n) => n.startsWith(id)))
        await rm(path.join(STORE, area, name), { force: true })
    }
  })
  return id
}

test("D23: only the profile-allowed image shows, with its credit; an editor's takedown removes it at once", async ({
  page,
  request,
}) => {
  test.setTimeout(150_000)
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
     select $1, $2, p.id, 'city', 'published', true from public.places p where p.slug = 'ghent' returning id`,
    [SLUG, NAME],
  )
  const shop = rows[0]!.id
  cleanups.push(() => admin.query("delete from public.shops where id = $1", [shop]))
  const shown = await waiting(shop, ALT, "{profile}")
  await waiting(shop, ELSEWHERE, "{share_assets}")

  const editor = await account("media-publisher")
  cleanups.push(editor.remove)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
  await page.goto("/admin/media")
  for (const alt of [ALT, ELSEWHERE]) {
    await page
      .getByRole("listitem")
      .filter({ hasText: alt })
      .getByRole("button", { name: "Approve" })
      .click()
    await expect(page.getByRole("status")).toHaveText(
      "Approved: the file is now in the public files.",
    )
  }

  // The profile: the allowed image, with its alt text and its credit (the rights holder, no credit line given).
  await page.goto(`/shops/${SLUG}`)
  const photos = page.getByRole("region", { name: "Photos" })
  const image = photos.getByRole("img", { name: ALT })
  await image.scrollIntoViewIfNeeded()
  await expect(image).toBeVisible()
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0)
  await expect(image).toHaveAttribute(
    "srcset",
    `/media/${shown}-480.webp 480w, /media/${shown}-800.webp 800w`,
  )
  await expect(photos.getByRole("figure")).toContainText(`© ${HOLDER}`)
  await expect(photos.getByRole("img", { name: ELSEWHERE })).toHaveCount(0)
  await expect(photos).not.toContainText("No photos yet.")
  await expectAccessible(page)
  expect((await request.get(`/media/${shown}-480.webp`)).status()).toBe(200)
  // The Photos card with an image at every width and theme (COMPONENT-STATES §3 "Media"); evidence with MEDIA_EVIDENCE.
  for (const colorScheme of ["light", "dark"] as const)
    for (const width of [360, 390, 768, 1280, 1440]) {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: width < 768 ? 844 : 900 })
      await image.scrollIntoViewIfNeeded()
      await expect(image).toBeVisible()
      await expectAccessible(page)
      await expectNoOverflow(page)
      if (process.env.MEDIA_EVIDENCE)
        await photos.screenshot({
          path: `docs/review/evidence/54-profile-media/photos-${width}-${colorScheme}.png`,
        })
    }
  await page.emulateMedia({ colorScheme: "light" })
  await page.setViewportSize({ width: 1440, height: 900 })

  // The takedown, from the listing's page.
  await page.goto(`/admin/listings/${shop}`)
  const approved = page.getByRole("region", { name: "Approved logo and photos" })
  const item = approved.getByRole("listitem").filter({ hasText: ALT })
  await expect(item).toBeVisible()
  await item.getByRole("button", { name: "Take down" }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Take down" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Taken down: the image and its files are deleted, and the profile no longer shows it.",
  )

  await page.goto(`/shops/${SLUG}`)
  await expect(photos.getByRole("img", { name: ALT })).toHaveCount(0)
  await expect(photos).toContainText("No photos yet.")
  expect((await request.get(`/media/${shown}-480.webp`)).status()).toBe(404)
})
