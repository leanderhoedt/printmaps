import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  addMedia,
  decideMedia,
  listingMedia,
  mediaFile,
  purgeMedia,
  staffMediaQueue,
  withdrawMedia,
  type MediaInput,
} from "../../lib/media/assets"
import { cleanFileName, processImage, sniff } from "../../lib/media/process"
import { purge } from "../../lib/retention"
import { FakeTransport } from "../../lib/mail/transport"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 50 (FR-016, FR-034, FR-051; TEST-SEAMS S5 and S9; D-052): uploads checked by their bytes and made anew without
// metadata, private until an editor approves them with complete rights, and gone 30 days after upload unless approved.
// Through lib/media and migration 0037, on the seeded listings, with the media store in a temporary folder.
const db = testDb()
const app = db.pools.app
const run = `t50-${Date.now()}`
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const [OWNER, STRANGER, EDITOR] = [3, 5, 2].map(
  (n) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
)
const SHOP = D(9)
const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/media/${name}`))
const RIGHTS: MediaInput = {
  kind: "photo",
  altText: "The shop's riso drum on a work table",
  rightsHolder: "Demo Print House 09",
  licence: "own_work",
  attribution: undefined,
  consent: undefined,
  allowedUses: ["profile"],
}
type Session = Awaited<ReturnType<typeof staffSession>>
let owner: Session, stranger: Session, editor: Session
let store = ""
const stored = (area: "private" | "public", key: string) => existsSync(path.join(store, area, key))
const keyOf = async (id: string) =>
  (
    await db.asAdmin<{ key: string }>(
      "select object_key as key from public.media_assets where id = $1",
      [id],
    )
  )[0]?.key
const add = (session: Session, name = "M-OK.jpg", input: Partial<MediaInput> = {}) =>
  addMedia(app, session, SHOP, { bytes: fixture(name), name }, { ...RIGHTS, ...input })

beforeAll(async () => {
  store = mkdtempSync(path.join(tmpdir(), "atlas-media-"))
  process.env.MEDIA_DIR = store
  ;[owner, stranger] = await Promise.all(
    [OWNER, STRANGER].map((user) => staffSession(db, run, user, { stepUp: false })),
  )
  editor = await staffSession(db, run, EDITOR)
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [SHOP, OWNER],
  )
})
afterAll(async () => {
  await db.asAdmin("delete from public.media_assets where shop_id = $1", [SHOP])
  await db.asAdmin("delete from public.shop_memberships where shop_id = $1 and user_id = $2", [
    SHOP,
    OWNER,
  ])
  await db.asAdmin(
    "delete from public.erased_details where shop_id = $1 and field = 'description'",
    [SHOP],
  )
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
  await db.asAdmin(
    "delete from public.audit_events where details ->> 'shop' = $1 and action like 'media.%'",
    [SHOP],
  )
  rmSync(store, { recursive: true, force: true })
  delete process.env.MEDIA_DIR
})

describe("S5: the file", () => {
  it("M-FAKE (HTML bytes), M-BIG (12 MB) and M-ANIM (animated) are refused with their reason", async () => {
    expect(await processImage(fixture("M-FAKE.png"))).toEqual({ problem: "unsupported_type" })
    const big = new Uint8Array(12 * 1024 * 1024)
    big.set([0xff, 0xd8, 0xff, 0xe0])
    expect(await processImage(big)).toEqual({ problem: "too_large" })
    expect(await processImage(fixture("M-ANIM.gif"))).toEqual({ problem: "animated_not_allowed" })
    // SVG is never taken, even named .png; nor a JPEG's first bytes in front of something else.
    expect(sniff(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull()
    expect(await processImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 1, 2, 3]))).toEqual({
      problem: "unreadable",
    })
  })

  it("M-OK is made anew without its EXIF: no GPS position, no camera (byte check)", async () => {
    const original = Buffer.from(fixture("M-OK.jpg"))
    expect(original.indexOf("Exif\0\0")).toBeGreaterThan(-1) // the fixture carries GPS (tag 0x8825) and a make
    const made = await processImage(original)
    if ("problem" in made) throw new Error(made.problem)
    expect(made).toMatchObject({ contentType: "image/jpeg", ext: "jpg", width: 800, height: 600 })
    expect(made.bytes.indexOf("Exif\0\0")).toBe(-1)
    expect(made.bytes.indexOf("FixtureCam")).toBe(-1)
    expect((await sharp(made.bytes).metadata()).exif).toBeUndefined()
  })

  it("an upload's name is cleaned for display; the stored file is named by a fresh id", () => {
    expect(cleanFileName("../../etc/passwd")).toBe("passwd")
    expect(cleanFileName("C:\\photos\\shop <1>.jpg")).toBe("shop _1_.jpg")
    expect(cleanFileName(".hidden")).toBe("hidden")
    expect(cleanFileName("")).toBe("image")
  })
})

describe("S5: moderation", () => {
  it("an owner's upload is private until an editor approves it; then only it is in the public area", async () => {
    const added = await add(owner)
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    const key = (await keyOf(added.id))!
    expect(key).toMatch(/^[0-9a-f-]{36}\.jpg$/)
    expect([stored("private", key), stored("public", key)]).toEqual([true, false])
    expect((await listingMedia(app, owner, SHOP))!.find((m) => m.id === added.id)).toMatchObject({
      status: "pending",
      fileName: "M-OK.jpg",
    })
    // The stored file carries no EXIF.
    const file = await mediaFile(app, owner, added.id)
    if (!file || file === "gone") throw new Error("no file")
    expect(file.bytes.indexOf("Exif\0\0")).toBe(-1)
    expect((await staffMediaQueue(app, editor))!.map((q) => q.id)).toContain(added.id)
    expect(await decideMedia(app, editor, added.id, "approved", "")).toEqual({
      status: "done",
      shop: SHOP,
    })
    expect([stored("private", key), stored("public", key)]).toEqual([true, true])
    // Decided once: a second decision finds nothing waiting.
    expect(await decideMedia(app, editor, added.id, "rejected", "Too late")).toEqual({
      status: "gone",
    })
  })

  it("a rejected file never reaches the public area; a rejection needs a reason", async () => {
    const added = await add(editor, "M-OK.jpg", { kind: "logo" })
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    expect(await decideMedia(app, editor, added.id, "rejected", "")).toEqual({ status: "reason" })
    expect(
      await decideMedia(app, editor, added.id, "rejected", "Not the shop's own work"),
    ).toMatchObject({
      status: "done",
    })
    expect(stored("public", (await keyOf(added.id))!)).toBe(false)
    const [row] = await db.asAdmin<{ status: string; reason: string }>(
      "select status, reason from public.media_assets where id = $1",
      [added.id],
    )
    expect(row).toEqual({ status: "rejected", reason: "Not the shop's own work" })
  })

  it("an approval without alt text or rights fails with rights_incomplete", async () => {
    const added = await add(owner)
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    await db.asAdmin(
      "update public.media_assets set alt_text = null, licence = null where id = $1",
      [added.id],
    )
    expect(await decideMedia(app, editor, added.id, "approved", "")).toEqual({
      status: "rights_incomplete",
    })
    expect(stored("public", (await keyOf(added.id))!)).toBe(false)
  })

  it("withdrawing deletes the record and its files, public or not", async () => {
    const added = await add(owner)
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    const key = (await keyOf(added.id))!
    await decideMedia(app, editor, added.id, "approved", "")
    expect(await withdrawMedia(app, owner, added.id)).toEqual({ shop: SHOP, wasPublic: true })
    expect([stored("private", key), stored("public", key)]).toEqual([false, false])
    expect(await withdrawMedia(app, owner, added.id)).toBe("gone")
  })
})

describe("S5: who may", () => {
  it("only an owner of the listing or a stepped-up editor adds, sees or withdraws; only editors decide", async () => {
    expect(await add(stranger)).toBeNull()
    const unstepped = await staffSession(db, run, EDITOR, { stepUp: false })
    expect(await add(unstepped)).toBeNull()
    const added = await add(owner)
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    expect(await listingMedia(app, stranger, SHOP)).toBeNull()
    expect(await mediaFile(app, stranger, added.id)).toBeNull()
    expect(await withdrawMedia(app, stranger, added.id)).toBeNull()
    expect(await decideMedia(app, owner, added.id, "approved", "")).toBeNull()
    expect(await staffMediaQueue(app, owner)).toBeNull()
    // Nothing a refused caller sent was stored.
    expect(
      (await db.asAdmin("select from public.media_assets where uploaded_by = $1", [STRANGER]))
        .length,
    ).toBe(0)
  })

  it("a value erased from the listing is refused in a description, credit or file name (D-052)", async () => {
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'description', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words('Jana Peeters', 'BE') w`,
      [SHOP],
    )
    expect(await add(owner, "M-OK.jpg", { attribution: "Photo: Jana Peeters" })).toEqual({
      status: "erased",
    })
    expect(await add(owner, "M-OK.jpg", { altText: "Jana Peeters at the press" })).toEqual({
      status: "erased",
    })
    expect(
      await addMedia(
        app,
        owner,
        SHOP,
        { bytes: fixture("M-OK.jpg"), name: "jana peeters.jpg" },
        RIGHTS,
      ),
    ).toEqual({ status: "erased" })
  })

  it("an account adds 20 images an hour at most", async () => {
    await db.asAdmin(
      `insert into public.media_assets (shop_id, kind, object_key, content_type, bytes, width, height, sha256,
                                        file_name, uploaded_by)
       select $1, 'photo', gen_random_uuid() || '.jpg', 'image/jpeg', 1, 64, 64, repeat('a', 64), 'filler.jpg', $2
       from generate_series(1, 20)`,
      [SHOP, OWNER],
    )
    expect(await add(owner)).toEqual({ status: "rate" })
    await db.asAdmin("delete from public.media_assets where file_name = 'filler.jpg'")
  })
})

describe("S9: retention", () => {
  it("an unapproved upload and its file are gone 30 days after upload, kept at 30 days − 1 s; an approved one stays", async () => {
    const [waiting, approved] = [await add(owner), await add(owner)]
    if (waiting?.status !== "added" || approved?.status !== "added") throw new Error("not added")
    await decideMedia(app, editor, approved.id, "approved", "")
    // To the millisecond, as a Date holds it.
    const [{ ms }] = (await db.asAdmin<{ ms: number }>(
      `update public.media_assets set uploaded_at = date_trunc('milliseconds', now()) - interval '31 days'
       where id = any ($1) returning (extract(epoch from uploaded_at) * 1000)::float8 as ms`,
      [[waiting.id, approved.id]],
    )) as [{ ms: number }]
    const key = (await keyOf(waiting.id))!
    const day30 = new Date(ms + 30 * 86_400_000)
    expect(await purgeMedia(app, new Date(day30.getTime() - 1000))).toBe(0)
    expect(stored("private", key)).toBe(true)
    // The retention job runs it, as each class, and reports the count.
    const job = await purge(
      { db: app, transport: new FakeTransport(), signInUrl: "http://localhost:3100/login" },
      day30,
    )
    expect(job.counts.media_drafts).toBe(1)
    expect(await keyOf(waiting.id)).toBeUndefined()
    expect(stored("private", key)).toBe(false)
    expect(await keyOf(approved.id)).toBeDefined()
  })
})
