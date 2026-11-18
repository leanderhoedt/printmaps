import { randomUUID } from "node:crypto"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { AwsClient } from "aws4fetch"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { GET } from "../../app/media/[file]/route"
import { addClaimDocument, purgeClaimDocuments, readDocument } from "../../lib/claim-documents"
import { requestClaim, type Account } from "../../lib/claims"
import {
  addMedia,
  decideMedia,
  sweepMediaOrphans,
  takeDownMedia,
  withdrawMedia,
} from "../../lib/media/assets"
import { derivativeWidths } from "../../lib/media/names"
import { r2Config } from "../../lib/media/r2"
import {
  mediaStoreAvailable,
  publish,
  putEvidence,
  putPrivate,
  readEvidence,
  readStored,
  removeStored,
  unpublish,
} from "../../lib/media/store"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  verifiedAccount,
} from "../support/staff-session"

// Ticket 99 (ADR-0011, D-070): the R2 driver of the media store, through the S3 API, against an isolated local
// S3-compatible store (`docker compose --profile storage up -d storage`; R2_TEST_ENDPOINT, default the local one). Each
// run makes its own two buckets and removes them. This proves the adapter and the app's behaviour on an S3 API; it is
// not proof of hosted R2 (ticket 66's gate). The test fails, rather than skips, without the local store.
// The hosted gate (docs/operations/R2-STORAGE.md) runs the same file against R2 with R2_TEST_ENDPOINT, R2_TEST_REGION,
// R2_TEST_ACCESS_KEY_ID, R2_TEST_SECRET_ACCESS_KEY and two dedicated, empty test buckets (R2_TEST_MEDIA_BUCKET,
// R2_TEST_EVIDENCE_BUCKET): it then makes no bucket and empties those two after.
const ENDPOINT = process.env.R2_TEST_ENDPOINT ?? "http://127.0.0.1:55900"
const REGION = process.env.R2_TEST_REGION ?? "us-east-1"
const CREDENTIALS = {
  accessKeyId: process.env.R2_TEST_ACCESS_KEY_ID ?? "atlas-local",
  secretAccessKey: process.env.R2_TEST_SECRET_ACCESS_KEY ?? "atlas-local-only-not-a-secret",
}
const HOSTED = Boolean(process.env.R2_TEST_MEDIA_BUCKET && process.env.R2_TEST_EVIDENCE_BUCKET)
const db = testDb()
const app = db.pools.app
const run = runPrefix("t99")
const suffix = run
  .toLowerCase()
  .replace(/[^a-z0-9-]/g, "-")
  .slice(-20)
const BUCKETS = HOSTED
  ? { media: process.env.R2_TEST_MEDIA_BUCKET!, evidence: process.env.R2_TEST_EVIDENCE_BUCKET! }
  : { media: `atlas-media-${suffix}`, evidence: `atlas-evidence-${suffix}` }
const admin = new AwsClient({ ...CREDENTIALS, service: "s3", region: REGION, retries: 0 })
const SHOP = "d0000000-0000-4000-8000-000000000009"
const CLAIM_SHOP = "d0000000-0000-4000-8000-000000000013"
const people: string[] = []
let editor: Awaited<ReturnType<typeof staffAccount>>
let claimant: Account
const jpeg = () => new Uint8Array(readFileSync("tests/fixtures/media/M-OK.jpg"))
const key = (ext = "jpg") => `${randomUUID()}.${ext}`
const served = (file: string) =>
  GET(new Request(`http://test/media/${file}`), { params: Promise.resolve({ file }) })
const objects = async (bucket: string, prefix = "") => {
  const res = await admin.fetch(
    `${ENDPOINT}/${bucket}?list-type=2&prefix=${encodeURIComponent(prefix)}`,
  )
  return [...(await res.text()).matchAll(/<Key>([^<]*)<\/Key>/g)].map((m) => m[1]!)
}
const env = (overrides: Record<string, string | undefined>) => {
  const before = Object.fromEntries(Object.keys(overrides).map((k) => [k, process.env[k]]))
  Object.assign(process.env, overrides)
  for (const [k, v] of Object.entries(overrides)) if (v === undefined) delete process.env[k]
  return () => {
    for (const [k, v] of Object.entries(before))
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
  }
}

beforeAll(async () => {
  for (const bucket of HOSTED ? [] : Object.values(BUCKETS)) {
    const res = await admin.fetch(`${ENDPOINT}/${bucket}`, { method: "PUT" }).catch((error) => {
      throw new Error(
        `The R2 tests need the local S3 store (docker compose --profile storage up -d storage): ${error}`,
      )
    })
    if (!res.ok) throw new Error(`Could not make bucket ${bucket}: ${res.status}`)
  }
  delete process.env.MEDIA_DIR
  Object.assign(process.env, {
    MEDIA_STORE: "r2",
    R2_ENDPOINT: ENDPOINT,
    R2_REGION: REGION,
    R2_ACCESS_KEY_ID: CREDENTIALS.accessKeyId,
    R2_SECRET_ACCESS_KEY: CREDENTIALS.secretAccessKey,
    R2_MEDIA_BUCKET: BUCKETS.media,
    R2_EVIDENCE_BUCKET: BUCKETS.evidence,
  })
  editor = await staffAccount(db, run)
  claimant = await verifiedAccount(db, run, `${run}@r2-store.example.test`)
  people.push(claimant.userId)
})
afterAll(async () => {
  await db.asAdmin("delete from public.media_assets where shop_id = $1", [SHOP])
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [people])
  await db.asAdmin(
    "delete from public.audit_events where details ->> 'shop' = $1 and action like 'media.%'",
    [SHOP],
  )
  await removeStaffAccounts(db)
  for (const bucket of Object.values(BUCKETS)) {
    for (const k of await objects(bucket))
      await admin.fetch(`${ENDPOINT}/${bucket}/${k}`, { method: "DELETE" })
    if (!HOSTED) await admin.fetch(`${ENDPOINT}/${bucket}`, { method: "DELETE" })
  }
  for (const k of [
    "MEDIA_STORE",
    "R2_ENDPOINT",
    "R2_REGION",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_MEDIA_BUCKET",
    "R2_EVIDENCE_BUCKET",
  ])
    delete process.env[k]
  await db.end()
})

describe("the R2 driver (ticket 99)", () => {
  it("is configured only when everything is there; plain http only to a local endpoint", () => {
    expect(mediaStoreAvailable()).toBe(true)
    expect(r2Config({ ...process.env, R2_EVIDENCE_BUCKET: undefined })).toBeNull()
    expect(r2Config({ ...process.env, R2_ENDPOINT: "http://r2.example.com" })).toBeNull()
    expect(r2Config({ ...process.env, R2_EVIDENCE_BUCKET: BUCKETS.media })).toBeNull() // never one bucket for both
    expect(
      r2Config({ ...process.env, R2_ENDPOINT: "https://account.r2.cloudflarestorage.com" }),
    ).not.toBeNull()
  })

  it("refuses a key outside the naming rule before either driver sees it (ticket 64, G2)", async () => {
    const bad: [string, () => unknown][] = [
      ["../x.jpg", () => putPrivate("../x.jpg", jpeg())],
      ["a.jpg", () => putPrivate("a.jpg", jpeg())],
      ["a PDF in the media area", () => putPrivate(key("pdf"), jpeg())],
      ["a traversal on read", () => readStored("public", "../evidence/x.jpg")],
      ["a .webp evidence key", () => putEvidence(key("webp"), jpeg())],
      ["an evidence traversal", () => readEvidence("../media/x.jpg")],
    ]
    const before = [...(await objects(BUCKETS.media)), ...(await objects(BUCKETS.evidence))]
    const dir = mkdtempSync(path.join(tmpdir(), "atlas-g2-"))
    try {
      for (const store of ["r2", "disk"] as const) {
        const restore =
          store === "disk" ? env({ MEDIA_STORE: undefined, MEDIA_DIR: dir }) : () => {}
        try {
          for (const [name, call] of bad)
            await expect(Promise.resolve().then(call), `${store}: ${name}`).rejects.toThrow(
              /^Not an? (media|evidence) key$/,
            )
        } finally {
          restore()
        }
      }
      expect([...(await objects(BUCKETS.media)), ...(await objects(BUCKETS.evidence))]).toEqual(
        before,
      )
      expect(readdirSync(dir, { recursive: true })).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("stores, reads, publishes and deletes; never replaces an object; a missing one is ENOENT", async () => {
    const k = key()
    await putPrivate(k, jpeg())
    await expect(putPrivate(k, new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ code: "ESTORE" })
    expect(Buffer.from(await readStored("private", k))).toEqual(Buffer.from(jpeg()))
    await expect(readStored("public", k)).rejects.toMatchObject({ code: "ENOENT" })
    await publish(k)
    expect(await objects(BUCKETS.media, "public/")).toContain(`public/${k}`)
    await unpublish(k)
    await expect(readStored("public", k)).rejects.toMatchObject({ code: "ENOENT" })
    await removeStored(k)
    await expect(readStored("private", k)).rejects.toMatchObject({ code: "ENOENT" })
    expect(await objects(BUCKETS.media)).not.toContain(`private/${k}`)
  })

  it("a shop's image: private until approved, delivered only by the app's route, gone at once after a takedown", async () => {
    const added = await addMedia(
      app,
      editor,
      SHOP,
      { bytes: jpeg(), name: "M-OK.jpg" },
      {
        kind: "photo",
        altText: "The shop's riso drum on a work table",
        rightsHolder: "Demo Print Hub 09",
        licence: "own_work",
        attribution: undefined,
        consent: undefined,
        allowedUses: ["profile"],
      },
    )
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    const [row] = await db.asAdmin<{ key: string }>(
      "select object_key as key from public.media_assets where id = $1",
      [added.id],
    )
    const id = row!.key.slice(0, row!.key.lastIndexOf("."))
    // Waiting: in the private area only; the route serves nothing.
    expect(await objects(BUCKETS.media, "public/")).not.toContain(`public/${row!.key}`)
    expect((await served(`${id}-480.webp`)).status).toBe(404)
    expect(await decideMedia(app, editor, added.id, "approved", "")).toMatchObject({
      status: "done",
    })
    for (const width of derivativeWidths(800)) {
      const answer = await served(`${id}-${width}.webp`)
      expect(answer.status).toBe(200)
      expect(answer.headers.get("content-type")).toBe("image/webp")
      expect(answer.headers.get("cache-control")).toBe("private, no-store")
    }
    // Taken down: the URL obtained before answers 404 at once, and the objects are gone from both areas.
    expect(await takeDownMedia(app, editor, added.id)).toEqual({ shop: SHOP })
    for (const width of derivativeWidths(800))
      expect((await served(`${id}-${width}.webp`)).status).toBe(404)
    expect((await objects(BUCKETS.media)).filter((k) => k.includes(id))).toEqual([])
  })

  it("a withdrawal before approval leaves nothing behind", async () => {
    const added = await addMedia(
      app,
      editor,
      SHOP,
      { bytes: jpeg(), name: "M-OK.jpg" },
      {
        kind: "logo",
        altText: "The shop's logo",
        rightsHolder: "Demo Print Hub 09",
        licence: "own_work",
        attribution: undefined,
        consent: undefined,
        allowedUses: ["profile"],
      },
    )
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    const [stored] = await db.asAdmin<{ key: string }>(
      "select object_key as key from public.media_assets where id = $1",
      [added.id],
    )
    expect(await objects(BUCKETS.media, "private/")).toContain(`private/${stored!.key}`)
    expect(await withdrawMedia(app, editor, added.id)).toEqual({ shop: SHOP, wasPublic: false })
    expect((await objects(BUCKETS.media)).filter((k) => k.endsWith(stored!.key))).toEqual([])
    const [left] = await db.asAdmin<{ n: number }>(
      "select count(*)::int as n from public.media_assets where id = $1",
      [added.id],
    )
    expect(left!.n).toBe(0)
  })

  it("claim evidence goes to its own bucket, never the media bucket, and is purged with its files", async () => {
    const asked = await requestClaim(app, claimant, {
      shop: CLAIM_SHOP,
      role: "owner",
      domainEmail: false,
      callback: false,
      other: true,
      notes: `${run}: a photo of our register extract.`,
      updates: true,
      news: false,
    })
    if (!asked.claim) throw new Error(asked.outcome)
    const added = await addClaimDocument(app, claimant, asked.claim, {
      bytes: jpeg(),
      name: "extract.jpg",
    })
    expect(added?.status).toBe("added")
    const evidence = await objects(BUCKETS.evidence)
    expect(evidence).toHaveLength(1)
    expect((await objects(BUCKETS.media)).some((k) => k.endsWith(evidence[0]!))).toBe(false)
    expect((await readEvidence(evidence[0]!)).byteLength).toBeGreaterThan(0)
    // Decided 90 days and a second ago: the purge deletes row and object.
    await db.asAdmin(
      `update public.claims set status = 'rejected', decided_at = now() - interval '90 days' - interval '1 second',
                                decided_by = $2, decision_reason = 'Not enough to show a link to the business.'
       where id = $1`,
      [asked.claim, editor.userId],
    )
    await purgeClaimDocuments(app, null)
    expect(await objects(BUCKETS.evidence)).toEqual([])
    await expect(readEvidence(evidence[0]!)).rejects.toMatchObject({ code: "ENOENT" })
  })

  it("many operations at once; the same key put twice at once is stored once", async () => {
    const keys = Array.from({ length: 10 }, () => key())
    await Promise.all(keys.map((k) => putPrivate(k, jpeg())))
    await Promise.all(keys.map((k) => publish(k)))
    const listed = await objects(BUCKETS.media, "public/")
    for (const k of keys) expect(listed).toContain(`public/${k}`)
    await Promise.all(keys.map((k) => removeStored(k)))
    expect((await objects(BUCKETS.media)).filter((o) => keys.some((k) => o.endsWith(k)))).toEqual(
      [],
    )
    const same = key()
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => putPrivate(same, jpeg())),
    )
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    await removeStored(same)
  })

  it("an outage of the store is a 503, said as such; a takedown never waits for it, and the sweep deletes the files later", async () => {
    const added = await addMedia(
      app,
      editor,
      SHOP,
      { bytes: jpeg(), name: "M-OK.jpg" },
      {
        kind: "photo",
        altText: "The press room",
        rightsHolder: "Demo Print Hub 09",
        licence: "own_work",
        attribution: undefined,
        consent: undefined,
        allowedUses: ["profile"],
      },
    )
    if (added?.status !== "added") throw new Error(JSON.stringify(added))
    expect(await decideMedia(app, editor, added.id, "approved", "")).toMatchObject({
      status: "done",
    })
    const [row] = await db.asAdmin<{ key: string }>(
      "select object_key as key from public.media_assets where id = $1",
      [added.id],
    )
    const id = row!.key.slice(0, row!.key.lastIndexOf("."))
    const down = env({ R2_ENDPOINT: "http://127.0.0.1:9" }) // nothing listens
    try {
      const answer = await served(`${id}-480.webp`)
      expect(answer.status).toBe(503) // approved, but the store does not answer: an outage, not a missing file
      expect(answer.headers.get("cache-control")).toBe("no-store")
      // The takedown goes through without the store: the record is gone, the URL answers 404 at once.
      expect(await takeDownMedia(app, editor, added.id)).toEqual({ shop: SHOP })
      expect((await served(`${id}-480.webp`)).status).toBe(404)
    } finally {
      down()
    }
    expect((await objects(BUCKETS.media)).some((k) => k.includes(id))).toBe(true) // left for the sweep
    expect(await sweepMediaOrphans(app, Date.now() + 2 * 3_600_000)).toBeGreaterThanOrEqual(3)
    expect((await objects(BUCKETS.media)).filter((k) => k.includes(id))).toEqual([])
    // Evidence the same way: a file no row names goes once it is an hour old.
    const stray = key("pdf")
    await putEvidence(stray, new Uint8Array([37, 80, 68, 70]))
    await purgeClaimDocuments(app, null)
    expect(await objects(BUCKETS.evidence)).toContain(stray) // too new
    await purgeClaimDocuments(app, null, Date.now() + 2 * 3_600_000)
    expect(await objects(BUCKETS.evidence)).not.toContain(stray)
  })

  it("fails safe: bad credentials or no store answer errors that name no key or secret, and the route serves nothing", async () => {
    const k = key()
    await putPrivate(k, jpeg())
    await publish(k)
    const restore = env({ R2_SECRET_ACCESS_KEY: "wrong-secret-value" })
    try {
      const error = await readStored("public", k).catch((e: Error & { code?: string }) => e)
      expect(error).toMatchObject({ code: "ESTORE" })
      expect(String((error as Error).message)).not.toMatch(
        /wrong-secret-value|atlas-local|[0-9a-f-]{36}/,
      )
      await expect(putEvidence(key("pdf"), new Uint8Array([37]))).rejects.toMatchObject({
        code: "ESTORE",
      })
    } finally {
      restore()
    }
    const down = env({ R2_ENDPOINT: "http://127.0.0.1:9" }) // nothing listens
    try {
      await expect(readStored("public", k)).rejects.toBeTruthy()
      const id = k.slice(0, k.lastIndexOf("."))
      expect((await served(`${id}-480.webp`)).status).toBe(404) // no row approves it, and no store answers
    } finally {
      down()
    }
    const off = env({ R2_ACCESS_KEY_ID: undefined })
    try {
      expect(mediaStoreAvailable()).toBe(false)
      expect(await readDocument(jpeg())).toMatchObject({ checked: "reencoded" }) // reading needs no store
    } finally {
      off()
    }
    await removeStored(k)
  })
})
