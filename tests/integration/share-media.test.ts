import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))

const { addMedia, decideMedia, takeDownMedia } = await import("../../lib/media/assets")
const { GET } = await import("../../app/shops/[slug]/share-image/route")
const { shareMedia } = await import("../../lib/social/media")
const { readSocialQuery, socialImage } = await import("../../lib/social/image")
const { testDb } = await import("../support/db")
const { removeStaffAccounts, staffAccount } = await import("../support/staff-session")

// Ticket 63 (FR-018, FR-016, FR-041; TEST-SEAMS D23, S5): a shop's share images and the editors' spotlight show only an
// image whose rights allow share assets, with its credit, asked on every render; without one the PNG is byte for byte the
// one it was. Records on D09 (as media.test.ts: a seeded record would need a file in every store), the store a temporary
// folder.
const db = testDb()
const app = db.pools.app
const run = `t63-${Date.now()}`
const SHOP = "d0000000-0000-4000-8000-000000000009"
const SLUG = "demo-print-hub-09"
let editor: Awaited<ReturnType<typeof staffAccount>>
let store = ""

const render = async (size = "post") => {
  const response = await GET(new Request(`http://test/shops/${SLUG}/share-image?size=${size}`), {
    params: Promise.resolve({ slug: SLUG }),
  })
  return {
    png: Buffer.from(await response.arrayBuffer()),
    cache: response.headers.get("cache-control"),
  }
}
const approve = async (
  uses: ("profile" | "share_assets")[],
  extra: Record<string, string> = {},
) => {
  const name = "M-OK.jpg"
  const added = await addMedia(
    app,
    editor,
    SHOP,
    { bytes: new Uint8Array(readFileSync(`tests/fixtures/media/${name}`)), name },
    {
      kind: "photo",
      altText: "The shop's riso drum on a work table",
      rightsHolder: "Demo Print Hub 09",
      licence: "own_work",
      attribution: undefined,
      consent: undefined,
      allowedUses: uses,
      ...extra,
    },
  )
  if (added?.status !== "added") throw new Error(JSON.stringify(added))
  expect(await decideMedia(app, editor, added.id, "approved", "")).toMatchObject({ status: "done" })
  return added.id
}
const spotlight = (media?: string) => {
  const read = readSocialQuery({
    template: "spotlight",
    size: "post",
    shop: SLUG,
    agreed: "1",
    ...(media && { media }),
  })
  if (!("query" in read)) throw new Error(read.error)
  return socialImage(read.query)
}
const bytes = async (image: Awaited<ReturnType<typeof spotlight>>) =>
  typeof image === "string" ? image : Buffer.from(await image.arrayBuffer())

beforeAll(async () => {
  store = mkdtempSync(path.join(tmpdir(), "atlas-share-media-"))
  process.env.MEDIA_DIR = store
  editor = await staffAccount(db, run)
})
afterAll(async () => {
  await db.asAdmin("delete from public.media_assets where shop_id = $1", [SHOP])
  await db.asAdmin(
    "delete from public.audit_events where details ->> 'shop' = $1 and action like 'media.%'",
    [SHOP],
  )
  await removeStaffAccounts(db)
  rmSync(store, { recursive: true, force: true })
  delete process.env.MEDIA_DIR
  await db.end()
})

describe("licensed media in share outputs (ticket 63)", () => {
  it("only an image allowed for share assets appears, with its credit; without one the image is unchanged", async () => {
    const before = await render()
    const plain = await bytes(await spotlight())
    // D23's case: an approved image allowed on the profile only is never in a share output.
    const profileOnly = await approve(["profile"])
    expect((await shareMedia(SHOP)).map((m) => m.id)).not.toContain(profileOnly)
    const still = await render()
    expect(still.png.equals(before.png)).toBe(true)
    expect(still.cache).toBe(before.cache)
    expect(await bytes(await spotlight(profileOnly))).toBe("media") // an editor cannot pick it either
    // Allowed for share assets: offered, credited (the holder as a copyright line without a credit line), drawn.
    const shared = await approve(["share_assets"])
    expect(await shareMedia(SHOP)).toEqual([
      expect.objectContaining({ id: shared, kind: "photo", credit: "© Demo Print Hub 09" }),
    ])
    const withImage = await render()
    expect(withImage.png.equals(before.png)).toBe(false)
    expect(withImage.cache).toBe("private, no-store")
    expect((await render("story")).cache).toBe("private, no-store")
    expect((await render("link")).cache).toBe("public, max-age=0, must-revalidate") // the link preview: no image
    const chosen = await bytes(await spotlight(shared))
    expect(Buffer.isBuffer(chosen) && !chosen.equals(plain as Buffer)).toBe(true)
    // A credit line given is the credit.
    const credited = await approve(["share_assets", "profile"], {
      attribution: "Photo: Jan Peeters",
    })
    expect((await shareMedia(SHOP)).find((m) => m.id === credited)?.credit).toBe(
      "Photo: Jan Peeters",
    )
    // Taken down: the next render is without it, as the URL obtained before shows.
    for (const id of [shared, credited])
      expect(await takeDownMedia(app, editor, id)).toEqual({ shop: SHOP })
    const after = await render()
    expect(after.png.equals(before.png)).toBe(true)
    expect(after.cache).toBe(before.cache)
    expect(await bytes(await spotlight(shared))).toBe("media")
    expect(await bytes(await spotlight())).toEqual(plain)
  })

  it("an image is chosen only for a spotlight", () => {
    expect(
      readSocialQuery({
        template: "printMap",
        size: "post",
        place: "ghent",
        media: "00000000-0000-4000-8000-000000000000",
      }),
    ).toEqual({ error: "invalid" })
  })
})
