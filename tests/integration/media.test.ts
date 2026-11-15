import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { crc32 } from "node:zlib"

import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  addMedia,
  decideMedia,
  listingMedia,
  mediaFile,
  privateFileResponse,
  purgeMedia,
  staffMediaQueue,
  sweepMediaOrphans,
  takeDownMedia,
  withdrawMedia,
  type MediaInput,
} from "../../lib/media/assets"
import { derivativeWidths } from "../../lib/media/names"
import { cleanFileName, processImage, sniff } from "../../lib/media/process"
import { GET } from "../../app/media/[file]/route"
import { exportPersonalData } from "../../lib/privacy-export"
import { receiveUpload } from "../../lib/media/upload"
import { purge } from "../../lib/retention"
import { siteUrl } from "../../lib/site-url"
import { FakeTransport } from "../../lib/mail/transport"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Ticket 50 (FR-016, FR-034, FR-051; TEST-SEAMS S5 and S9; D-052): uploads checked by their bytes and made anew without
// metadata, private until an editor approves them with complete rights, and gone 30 days after upload unless approved.
// Through lib/media and migration 0037, on the seeded listings, with the media store in a temporary folder.
const db = testDb()
const app = db.pools.app
const run = `t50-${Date.now()}`
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const [OWNER, STRANGER] = [3, 5].map(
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
  editor = await staffAccount(db, run)
  EDITOR = editor.userId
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
  await removeStaffAccounts(db) // this file's editor and admin, never a seeded account's security fixtures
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

  it("an animated WebP or PNG is refused too", async () => {
    const frame = (colour: string) =>
      sharp({ create: { width: 64, height: 64, channels: 4, background: colour } })
        .png()
        .toBuffer()
    const frames = [await frame("#c0392b"), await frame("#2f5d8a")]
    const webp = await sharp(frames, { join: { animated: true } })
      .webp()
      .toBuffer()
    expect(await processImage(webp)).toEqual({ problem: "animated_not_allowed" })
    // An APNG: a PNG with its animation control chunk before the image data (libvips reads only frame one).
    const png = frames[0]!
    const data = Buffer.alloc(8) // two frames, played once
    data.writeUInt32BE(2, 0)
    data.writeUInt32BE(1, 4)
    const type = Buffer.from("acTL")
    const chunk = Buffer.concat([Buffer.alloc(4), type, data, Buffer.alloc(4)])
    chunk.writeUInt32BE(8, 0)
    chunk.writeUInt32BE(crc32(Buffer.concat([type, data])), 16)
    const apng = Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)])
    expect(await processImage(apng)).toEqual({ problem: "animated_not_allowed" })
    expect(await processImage(png)).toMatchObject({ contentType: "image/png" })
  })

  it("a private file is served uncached, unsniffed and sandboxed", async () => {
    const answer = privateFileResponse({ bytes: Buffer.from("x"), contentType: "image/png" })
    expect(Object.fromEntries(answer.headers)).toMatchObject({
      "content-type": "image/png",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    })
    expect(privateFileResponse("gone").status).toBe(404)
    expect(privateFileResponse(null).status).toBe(404)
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

// Ticket 54 (FR-016; TEST-SEAMS D23, S6): what a public profile shows, through migration 0039 as the public role reads
// it, and the route that serves the derivatives (app/media/[file]/route.ts).
describe("S6: approved media on the profile", () => {
  const shown = async (listing = SHOP) =>
    (
      await db.asPublic<{
        id: string
        alt_text: string
        credit: string | null
        holder: string | null
      }>("select id, alt_text, credit, holder from public.public_shop_media($1)", [listing])
    ).map((row) => row.id)
  const served = (file: string) =>
    GET(new Request(`http://test/media/${file}`), { params: Promise.resolve({ file }) })
  const approve = async (input: Partial<MediaInput> = {}) => {
    const added = await add(owner, "M-OK.jpg", input)
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    expect(await decideMedia(app, editor, added.id, "approved", "")).toMatchObject({
      status: "done",
    })
    return { id: added.id, key: (await keyOf(added.id))! }
  }
  const id = (key: string) => key.slice(0, key.lastIndexOf("."))

  it("an approved image allowed on the profile shows with its alt text and credit, as WebP derivatives", async () => {
    const { id: media, key } = await approve()
    const [row] = await db.asPublic<{
      alt_text: string
      credit: string | null
      holder: string | null
    }>("select alt_text, credit, holder from public.public_shop_media($1) where id = $2", [
      SHOP,
      media,
    ])
    // No credit line given: the rights holder is the credit.
    expect(row).toEqual({ alt_text: RIGHTS.altText, credit: null, holder: RIGHTS.rightsHolder })
    // M-OK is 800 px wide: derivatives at 480 and 800, WebP, without metadata.
    expect(derivativeWidths(800)).toEqual([480, 800])
    for (const width of [480, 800]) {
      const file = path.join(store, "public", `${id(key)}-${width}.webp`)
      const meta = await sharp(readFileSync(file)).metadata()
      expect([meta.format, meta.width, meta.exif]).toEqual(["webp", width, undefined])
      const answer = await served(`${id(key)}-${width}.webp`)
      expect(answer.status).toBe(200)
      expect(answer.headers.get("content-type")).toBe("image/webp")
      expect(answer.headers.get("cache-control")).toBe("private, no-store")
      expect(answer.headers.get("x-content-type-options")).toBe("nosniff")
    }
    // Only the derivative names the approval wrote: not the original, not another width, not another name.
    for (const file of [
      key,
      `${id(key)}-960.webp`,
      `${id(key)}-0480.webp`,
      `${id(key)}-480.jpg`,
      `../private/${key}`,
    ])
      expect((await served(file)).status).toBe(404)
  })

  it("D23: incomplete rights, other uses only, a waiting image and an unpublished listing never show", async () => {
    const elsewhere = await approve({ allowedUses: ["share_assets", "press"] })
    const incomplete = await approve()
    // Changed by hand after the approval (media_decide refuses an approval without them).
    await db.asAdmin("update public.media_assets set alt_text = null where id = $1", [
      incomplete.id,
    ])
    const waiting = await add(owner)
    if (waiting?.status !== "added") throw new Error(JSON.stringify(waiting))
    const list = await shown()
    for (const hidden of [elsewhere.id, incomplete.id, waiting.id])
      expect(list).not.toContain(hidden)
    for (const { key } of [elsewhere, incomplete])
      expect((await served(`${id(key)}-480.webp`)).status).toBe(404)
    // A draft listing (D22): an approved record on it shows nowhere.
    const [draft] = await db.asAdmin<{ id: string; key: string }>(
      `insert into public.media_assets (shop_id, kind, status, object_key, content_type, bytes, width, height, sha256,
                                        file_name, alt_text, rights_holder, licence, allowed_uses)
       values ($1, 'photo', 'approved', gen_random_uuid() || '.jpg', 'image/jpeg', 1, 800, 600, repeat('a', 64),
               'draft.jpg', 'A draft listing''s photo', 'Demo', 'own_work', '{profile}')
       returning id, object_key as key`,
      [D(22)],
    )
    try {
      expect(await shown(D(22))).toEqual([])
      const [file] = await db.asPublic<{ width: number | null }>(
        "select public.public_media_file($1) as width",
        [id(draft!.key)],
      )
      expect(file!.width).toBeNull()
    } finally {
      await db.asAdmin("delete from public.media_assets where id = $1", [draft!.id])
    }
  })

  it("a credit line is the credit; a value erased from the listing after the approval hides the image (D-052)", async () => {
    const { id: media, key } = await approve({ attribution: "Photo: Mieke Wouters" })
    const [row] = await db.asPublic<{ credit: string | null; holder: string | null }>(
      "select credit, holder from public.public_shop_media($1) where id = $2",
      [SHOP, media],
    )
    expect(row).toEqual({ credit: "Photo: Mieke Wouters", holder: null })
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'description', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words('Mieke Wouters', 'BE') w`,
      [SHOP],
    )
    expect(await shown()).not.toContain(media)
    expect((await served(`${id(key)}-480.webp`)).status).toBe(404)
  })

  it("a takedown deletes the record, the original and its derivatives, and delivery stops at once", async () => {
    const { id: media, key } = await approve()
    expect((await served(`${id(key)}-480.webp`)).status).toBe(200)
    // Only staff take an image down; an owner withdraws (ticket 50).
    expect(await takeDownMedia(app, owner, media)).toBeNull()
    expect(await takeDownMedia(app, editor, media)).toEqual({ shop: SHOP })
    const [audit] = await db.asAdmin<{ details: Record<string, string> }>(
      "select details from public.audit_events where action = 'media.taken_down' and details ->> 'media' = $1",
      [media],
    )
    expect(audit!.details).toEqual({ media, shop: SHOP, kind: "photo" }) // ids and kind only
    expect(await takeDownMedia(app, editor, media)).toBe("gone")
    expect(await shown()).not.toContain(media)
    expect(readdirSync(path.join(store, "public")).filter((f) => f.startsWith(id(key)))).toEqual([])
    expect(stored("private", key)).toBe(false)
    expect((await served(`${id(key)}-480.webp`)).status).toBe(404)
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

  it("an account adds 20 images an hour at most, counted from the trail and asked before decoding", async () => {
    // Twenty additions in the last hour, as the trail records them (a withdrawal gives none back).
    await db.asAdmin(
      `insert into public.audit_events (actor, action, details)
       select $1, 'media.added', jsonb_build_object('shop', $2::text, 'filler', true) from generate_series(1, 20)`,
      [OWNER, SHOP],
    )
    const files = () =>
      existsSync(path.join(store, "private")) ? readdirSync(path.join(store, "private")).length : 0
    const before = files()
    try {
      expect(await add(owner)).toEqual({ status: "rate" })
      expect(files()).toBe(before) // refused before the file was decoded or stored
    } finally {
      await db.asAdmin("delete from public.audit_events where details ->> 'filler' = 'true'")
    }
  })

  it("an import's draft takes no images (an import rollback deletes drafts, D-063)", async () => {
    const [draft] = await db.asAdmin<{ id: string }>(
      `with s as (insert into public.sources (source_type, name, license, attribution, captured_at,
                                             acquisition_method, allowed_use)
                  values ('other', $1, 'Test', 'Test', '2026-11-01', 'Test', 'A media test, removed after.')
                  returning id),
            b as (insert into public.import_batches (source_id, file_sha256, created_by)
                  select id, repeat('b', 64), $2 from s returning id)
       insert into public.shops (slug, name, place_id, location_precision, listing_status, import_batch_id)
       select $1, 'T50 Draft', p.id, 'city', 'draft', b.id from b, public.places p where p.slug = 'ghent'
       returning id`,
      [run, EDITOR],
    )
    try {
      expect(
        await addMedia(
          app,
          editor,
          draft!.id,
          { bytes: fixture("M-OK.jpg"), name: "M-OK.jpg" },
          RIGHTS,
        ),
      ).toEqual({ status: "draft" })
    } finally {
      await db.asAdmin("delete from public.shops where id = $1", [draft!.id])
      await db.asAdmin(
        "delete from public.import_batches where source_id in (select id from public.sources where name = $1)",
        [run],
      )
      await db.asAdmin("delete from public.sources where name = $1", [run])
    }
  })

  it("an approval checks the erased values again: a value erased after the upload stops it", async () => {
    const added = await add(owner, "M-OK.jpg", { attribution: "Photo: Piet Claes" })
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'description', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words('Piet Claes', 'BE') w`,
      [SHOP],
    )
    expect(await decideMedia(app, editor, added.id, "approved", "")).toEqual({ status: "erased" })
    expect(stored("public", (await keyOf(added.id))!)).toBe(false)
  })

  it("the export of an account's personal data lists the images it sent (FR-052.6)", async () => {
    const admin = await staffAccount(db, run, "admin")
    const [{ email }] = (await db.asAdmin<{ email: string }>(
      'select email from auth."user" where id = $1',
      [OWNER],
    )) as [{ email: string }]
    const found = await exportPersonalData(app, admin, email)
    if (typeof found === "string") throw new Error(found)
    const images = found.images_sent as {
      listing: string
      file_name: string
      rights_holder: string
    }[]
    expect(images.length).toBeGreaterThan(0)
    expect(images[0]).toMatchObject({ file_name: "M-OK.jpg", rights_holder: "Demo Print House 09" })
  })
})

describe("S5: the upload request", () => {
  /** A multipart post as a browser sends one: with its length, from `origin`. */
  async function post(origin: string | null, accept = "application/json", file = "M-OK.jpg") {
    const form = new FormData()
    for (const [k, v] of Object.entries({
      kind: "photo",
      altText: `${run} sent by the request test`,
      rightsHolder: "Demo Print Hub 09",
      licence: "own_work",
    }))
      form.set(k, v)
    form.set("allowedUses", "profile")
    form.set("file", new Blob([fixture(file)], { type: "image/jpeg" }), file)
    const draft = new Request("http://local/upload", { method: "POST", body: form })
    const body = await draft.arrayBuffer()
    const headers: Record<string, string> = {
      "content-type": draft.headers.get("content-type")!,
      "content-length": String(body.byteLength),
      accept,
    }
    if (origin) headers.origin = origin
    return { body, headers }
  }
  const send = (
    r: { body: ArrayBuffer; headers: Record<string, string> },
    account = owner as typeof owner | null,
  ) =>
    receiveUpload(
      new Request(`${siteUrl().origin}/dashboard/shops/${SHOP}/media/upload`, {
        method: "POST",
        ...r,
      }),
      account,
      SHOP,
      `/dashboard/shops/${SHOP}/media`,
    )

  it("only a same-origin post of known length up to the limit, from a signed-in caller, is read", async () => {
    expect((await send(await post("https://elsewhere.example"))).status).toBe(403)
    expect((await send(await post(null))).status).toBe(403)
    const unknown = await post(siteUrl().origin)
    delete unknown.headers["content-length"]
    expect((await send(unknown)).status).toBe(411)
    const large = await post(siteUrl().origin)
    large.headers["content-length"] = String(5 * 1024 * 1024)
    const refused = await send(large)
    expect([refused.status, await refused.json()]).toEqual([
      413,
      { status: "problem", problem: "too_large" },
    ])
    const signedOut = await send(await post(siteUrl().origin), null)
    expect([signedOut.status, await signedOut.json()]).toEqual([401, { status: "refused" }])
  })

  it("answers a script with JSON and a native post with its page and the outcome", async () => {
    const scripted = await send(await post(siteUrl().origin))
    expect(await scripted.json()).toEqual({ status: "added" })
    const native = await send(await post(siteUrl().origin, "text/html"))
    expect(native.status).toBe(303)
    expect(native.headers.get("location")).toBe(
      `${siteUrl().origin}/dashboard/shops/${SHOP}/media?upload=added`,
    )
  })
})

describe("S5: the hourly limit under concurrent uploads", () => {
  it("two uploads at once with one slot left: one is added, one refused", async () => {
    const [{ n }] = (await db.asAdmin<{ n: number }>(
      `select count(*)::integer as n from public.audit_events
       where actor = $1 and action = 'media.added' and at > now() - interval '1 hour'`,
      [OWNER],
    )) as [{ n: number }]
    await db.asAdmin(
      `insert into public.audit_events (actor, action, details)
       select $1, 'media.added', jsonb_build_object('shop', $2::text, 'filler', true) from generate_series(1, $3)`,
      [OWNER, SHOP, 19 - n],
    )
    try {
      const both = await Promise.all([add(owner), add(owner)])
      expect(both.map((o) => o?.status).sort()).toEqual(["added", "rate"])
    } finally {
      await db.asAdmin("delete from public.audit_events where details ->> 'filler' = 'true'")
    }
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

  it("a media purge removes the record even when the store does not answer; the sweep deletes the file later", async () => {
    // Ticket 99: a record goes first and its files after, so a purge (or a takedown) never waits on the store; a file
    // left behind is never served (no record) and the retention job's sweep deletes it.
    const waiting = await add(editor)
    if (waiting?.status !== "added") throw new Error(JSON.stringify(waiting))
    const key = (await keyOf(waiting.id))!
    const [{ ms }] = (await db.asAdmin<{ ms: number }>(
      `update public.media_assets set uploaded_at = date_trunc('milliseconds', now()) - interval '31 days'
       where id = $1 returning (extract(epoch from uploaded_at) * 1000)::float8 as ms`,
      [waiting.id],
    )) as [{ ms: number }]
    const day30 = new Date(ms + 30 * 86_400_000)
    delete process.env.MEDIA_DIR // the store is unreachable
    try {
      const job = await purge(
        { db: app, transport: new FakeTransport(), signInUrl: "http://localhost:3100/login" },
        day30,
      )
      expect(job.counts.media_drafts).toBeGreaterThanOrEqual(1)
      expect(job.counts.media_drafts_failed).toBeUndefined()
      expect(await keyOf(waiting.id)).toBeUndefined() // the record is gone
    } finally {
      process.env.MEDIA_DIR = store
    }
    expect(stored("private", key)).toBe(true) // its file waits for the sweep
    expect(await sweepMediaOrphans(app, Date.now() + 2 * 3_600_000)).toBeGreaterThanOrEqual(1)
    expect(stored("private", key)).toBe(false)
  })
})
