import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs"
import { randomUUID } from "node:crypto"
import { tmpdir } from "node:os"
import path from "node:path"

import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  addClaimDocument,
  claimDocumentFile,
  documentLink,
  documentResponse,
  linkValid,
  ownClaimDocuments,
  purgeClaimDocuments,
  staffClaimDocuments,
} from "../../lib/claim-documents"
import { requestClaim, type Account } from "../../lib/claims"
import { scanBytes } from "../../lib/malware-scan"
import { MAX_MEDIA_BYTES } from "../../lib/media/process"
import { exportPersonalData } from "../../lib/privacy-export"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  verifiedAccount,
} from "../support/staff-session"

// Ticket 53 (FR-025, FR-051; docs/05 private evidence; migration 0043; TEST-SEAMS S4, S5, S9): a claimant's private
// documents, checked by their bytes, at most three on a pending claim, readable by editors only through a five-minute
// signed link, deleted with their files 90 days after the decision. The store is a temporary folder; the claim is this
// file's own, on D11, deleted with its account after. Ticket 98: a PDF is taken only after the structural check and a
// clean ClamAV scan; the PDF tests need the scanner (`docker compose --profile scanner up -d scanner`; CLAMD_URL, default
// the local one) and fail, rather than skip, without it.
process.env.CLAMD_URL ??= "tcp://127.0.0.1:55310"
process.env.CLAIM_PDF_EVIDENCE = "on" // off by default (ticket 98); on here to test the PDF path
const db = testDb()
const app = db.pools.app
const run = runPrefix("t53")
const SHOP = "d0000000-0000-4000-8000-000000000011"
const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n")
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*" // the industry's harmless test file
const INFECTED = Buffer.from(
  `%PDF-1.4\n1 0 obj << /Length ${EICAR.length} >> stream\n${EICAR}\nendstream endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n`,
  "latin1",
)
const ACTIVE = Buffer.from(
  "%PDF-1.4\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
  "latin1",
)
const people: string[] = []
let claimant: Account, stranger: Account
let editor: Awaited<ReturnType<typeof staffAccount>>,
  admin: Awaited<ReturnType<typeof staffAccount>>
let claim = ""
let store = ""
const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/media/${name}`))
const email = `${run}@claim-documents.example.test`
const add = (account: Account, bytes: Uint8Array, name: string) =>
  addClaimDocument(app, account, claim, { bytes, name })
const keys = async () =>
  (
    await db.asAdmin<{ key: string }>(
      "select object_key as key from public.claim_documents where claim_id = $1 order by uploaded_at, id",
      [claim],
    )
  ).map((r) => r.key)
const stored = (key: string) => existsSync(path.join(store, "evidence", key))

beforeAll(async () => {
  const scanner = await scanBytes(PDF)
  if (scanner.status !== "clean")
    throw new Error(
      `The PDF tests need ClamAV (docker compose --profile scanner up -d scanner): ${JSON.stringify(scanner)}`,
    )
  store = mkdtempSync(path.join(tmpdir(), "atlas-evidence-"))
  process.env.MEDIA_DIR = store
  claimant = await verifiedAccount(db, run, email)
  stranger = await verifiedAccount(db, run, `${run}-other@claim-documents.example.test`)
  people.push(claimant.userId, stranger.userId)
  editor = await staffAccount(db, run)
  admin = await staffAccount(db, run, "admin")
  const asked = await requestClaim(app, claimant, {
    shop: SHOP,
    role: "owner",
    domainEmail: false,
    callback: false,
    other: true,
    notes: `${run}: our register extract follows.`,
    updates: true,
    news: false,
  })
  if (!asked.claim) throw new Error(asked.outcome)
  claim = asked.claim
})
afterAll(async () => {
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [people]) // claims and documents go too
  await db.asAdmin("delete from public.audit_events where details ->> 'claim' = $1", [claim])
  await removeStaffAccounts(db)
  rmSync(store, { recursive: true, force: true })
  delete process.env.MEDIA_DIR
  await db.end()
})

describe("claim documents (ticket 53)", () => {
  it("are checked by their bytes, not their names: a clean, scanned PDF kept as sent, an image made anew without metadata", async () => {
    expect(await add(claimant, fixture("M-FAKE.png"), "register.png")).toEqual({
      status: "problem",
      problem: "unsupported_type",
    })
    expect(await add(claimant, fixture("M-ANIM.gif"), "register.pdf")).toEqual({
      status: "problem",
      problem: "unsupported_type",
    })
    const big = new Uint8Array(MAX_MEDIA_BYTES + 1)
    big.set(PDF)
    expect(await add(claimant, big, "huge.pdf")).toEqual({
      status: "problem",
      problem: "too_large",
    })
    expect(await keys()).toEqual([]) // nothing refused was stored
    const pdf = await add(claimant, PDF, "../KBO extract 2026.pdf")
    const photo = await add(claimant, fixture("M-OK.jpg"), "invoice.jpg")
    expect([pdf?.status, photo?.status]).toEqual(["added", "added"])
    const [pdfKey, photoKey] = await keys()
    expect(readFileSync(path.join(store, "evidence", pdfKey!))).toEqual(Buffer.from(PDF))
    const meta = await sharp(readFileSync(path.join(store, "evidence", photoKey!))).metadata()
    expect([meta.format, meta.exif]).toEqual(["jpeg", undefined])
    // The claimant sees names only; the stored key is a fresh id, never the sent name.
    const own = await ownClaimDocuments(app, claimant, claim)
    expect(own!.map((d) => d.fileName)).toEqual(["KBO extract 2026.pdf", "invoice.jpg"])
    expect(pdfKey).toMatch(/^[0-9a-f-]{36}\.pdf$/)
    // How each was made safe (ticket 98): the image re-encoded, the PDF scanned, with the scanner's version.
    const checks = await db.asAdmin<{ checked: string; checked_by: string | null }>(
      "select checked, checked_by from public.claim_documents where claim_id = $1 order by uploaded_at, id",
      [claim],
    )
    expect(checks[0]!.checked).toBe("scanned")
    expect(checks[0]!.checked_by).toMatch(/^ClamAV \d/)
    expect(checks[1]).toEqual({ checked: "reencoded", checked_by: null })
  })

  it("PDF safety (ticket 98): malware, active content and failed scans are refused and never stored; no scanner, no PDF", async () => {
    expect(await add(claimant, INFECTED, "invoice.pdf")).toEqual({
      status: "problem",
      problem: "infected",
    })
    expect(await add(claimant, ACTIVE, "form.pdf")).toEqual({
      status: "problem",
      problem: "pdf_refused",
    })
    const configured = process.env.CLAMD_URL
    try {
      process.env.CLAMD_URL = "tcp://127.0.0.1:9" // nothing listens: the scan fails, and so does the upload
      expect(await add(claimant, PDF, "register.pdf")).toEqual({
        status: "problem",
        problem: "scan_failed",
      })
      delete process.env.CLAMD_URL // no scanner configured: no PDF is taken at all
      expect(await add(claimant, PDF, "register.pdf")).toEqual({
        status: "problem",
        problem: "pdf_unavailable",
      })
      process.env.CLAMD_URL = configured
      process.env.CLAIM_PDF_EVIDENCE = "off" // a scanner, but PDFs not turned on: none taken either
      expect(await add(claimant, PDF, "register.pdf")).toEqual({
        status: "problem",
        problem: "pdf_unavailable",
      })
    } finally {
      process.env.CLAMD_URL = configured
      process.env.CLAIM_PDF_EVIDENCE = "on"
    }
    expect((await keys()).length).toBe(2) // nothing refused was stored
  })

  it("at most three, on the claimant's own pending claim only", async () => {
    expect((await add(claimant, PDF, "third.pdf"))?.status).toBe("added")
    expect(await add(claimant, PDF, "fourth.pdf")).toEqual({ status: "full" })
    expect(await add(stranger, PDF, "mine.pdf")).toBeNull()
    expect(await ownClaimDocuments(app, stranger, claim)).toBeNull()
    expect((await keys()).length).toBe(3)
  })

  it("editors only, through a link for them that expires after five minutes", async () => {
    const listed = await staffClaimDocuments(app, editor, claim)
    expect(listed).toHaveLength(3)
    const first = listed![0]!
    const url = new URL(first.href!, "http://test")
    const [expires, signature] = [
      url.searchParams.get("expires"),
      url.searchParams.get("signature"),
    ]
    expect(linkValid(claim, first.id, editor.userId, expires, signature)).toBe(true)
    expect(linkValid(claim, first.id, admin.userId, expires, signature)).toBe(false) // another editor's link
    expect(linkValid(claim, listed![1]!.id, editor.userId, expires, signature)).toBe(false) // another document
    expect(linkValid(randomUUID(), first.id, editor.userId, expires, signature)).toBe(false) // another claim
    expect(linkValid(claim, first.id, editor.userId, expires, `${signature}x`)).toBe(false)
    const old = new URL(
      documentLink(claim, first.id, editor.userId, Date.now() - 301_000),
      "http://test",
    )
    expect(
      linkValid(
        claim,
        first.id,
        editor.userId,
        old.searchParams.get("expires"),
        old.searchParams.get("signature"),
      ),
    ).toBe(false)
    // The file: staff only, never cached or sniffed, a PDF downloads.
    expect(await staffClaimDocuments(app, claimant, claim)).toBeNull()
    expect(await claimDocumentFile(app, claimant, claim, first.id)).toBeNull()
    expect(await claimDocumentFile(app, stranger, claim, first.id)).toBeNull()
    // Only for its own claim: through another claim's page it is gone, as an unknown document is.
    expect(await claimDocumentFile(app, editor, randomUUID(), first.id)).toBe("gone")
    const file = await claimDocumentFile(app, editor, claim, first.id)
    const answer = documentResponse(file)
    expect(answer.status).toBe(200)
    expect(Buffer.from(await answer.arrayBuffer())).toEqual(Buffer.from(PDF))
    expect(Object.fromEntries(answer.headers)).toMatchObject({
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-type": "application/pdf",
      "content-disposition": 'attachment; filename="claim-document.pdf"',
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "same-origin",
      "referrer-policy": "no-referrer",
    })
    expect(documentResponse(null).status).toBe(404)
    // Each opening is audited, ids only.
    const [opened] = await db.asAdmin<{ n: number }>(
      `select count(*)::int as n from public.audit_events
       where action = 'claim.document_opened' and details = jsonb_build_object('claim', $1::uuid, 'document', $2::uuid)
         and actor = $3`,
      [claim, first.id, editor.userId],
    )
    expect(opened!.n).toBe(1)
  })

  it("the export lists what the account sent, by name", async () => {
    const found = await exportPersonalData(app, admin, email)
    if (typeof found === "string") throw new Error(found)
    expect(
      (
        found as unknown as { claim_documents_sent: { file_name: string }[] }
      ).claim_documents_sent.map((d) => d.file_name),
    ).toEqual(["KBO extract 2026.pdf", "invoice.jpg", "third.pdf"])
  })

  it("a PDF kept as sent before scanning existed is listed but never opened", async () => {
    const [old] = await db.asAdmin<{ id: string }>(
      `insert into public.claim_documents (claim_id, object_key, content_type, bytes, sha256, file_name, checked)
       values ($1, gen_random_uuid() || '.pdf', 'application/pdf', 10, repeat('a', 64), 'old.pdf', 'unchecked')
       returning id`,
      [claim],
    )
    try {
      const listed = await staffClaimDocuments(app, editor, claim)
      expect(listed!.find((d) => d.id === old!.id)).toMatchObject({ openable: false, href: null })
      expect(await claimDocumentFile(app, editor, claim, old!.id)).toBe("gone")
    } finally {
      await db.asAdmin("delete from public.claim_documents where id = $1", [old!.id])
    }
  })

  it("no more once decided; kept at 90 days − 1 s after the decision, gone with their files at 90 days + 1 s", async () => {
    await db.asAdmin(
      `update public.claims set status = 'rejected', decided_at = now(), decided_by = $2,
                               decision_reason = 'Not enough to show a link to the business.'
       where id = $1`,
      [claim, editor.userId],
    )
    expect(await add(claimant, PDF, "late.pdf")).toEqual({ status: "not_pending" })
    const files = await keys()
    await db.asAdmin(
      "update public.claims set decided_at = now() - interval '90 days' + interval '1 second' where id = $1",
      [claim],
    )
    await purgeClaimDocuments(app, null)
    expect(await keys()).toEqual(files)
    expect(files.every(stored)).toBe(true)
    await db.asAdmin(
      "update public.claims set decided_at = now() - interval '90 days' - interval '1 second' where id = $1",
      [claim],
    )
    expect(await purgeClaimDocuments(app, null)).toBeGreaterThanOrEqual(3)
    expect(await keys()).toEqual([])
    expect(files.some(stored)).toBe(false)
  })

  it("a file no row names (its row went with an account, or an add failed half way) goes once it is an hour old", async () => {
    mkdirSync(path.join(store, "evidence"), { recursive: true })
    const [old, fresh] = [`${randomUUID()}.pdf`, `${randomUUID()}.pdf`]
    for (const name of [old, fresh]) writeFileSync(path.join(store, "evidence", name), PDF)
    const twoHoursAgo = new Date(Date.now() - 7_200_000)
    utimesSync(path.join(store, "evidence", old), twoHoursAgo, twoHoursAgo)
    await purgeClaimDocuments(app, null)
    expect(stored(old)).toBe(false)
    expect(stored(fresh)).toBe(true) // an add may still be writing its row
  })
})

// Ticket 64, gap test G7 (docs/05 A9): the upload route refuses before reading anything: a post from another origin is
// 403, one without a length fails, one over the limit is too large; nothing is stored.
describe("the claim document upload route's own checks (G7)", () => {
  it("refuses another origin, a missing length and an oversized body, and stores nothing", async () => {
    const { POST } = await import("../../app/dashboard/claims/[id]/documents/route")
    const site = new URL(process.env.NEXT_PUBLIC_SITE_URL!).origin
    const claim = randomUUID()
    const post = (headers: Record<string, string>) =>
      POST(
        new Request(`${site}/dashboard/claims/${claim}/documents`, {
          method: "POST",
          headers,
          body: "x",
        }),
        { params: Promise.resolve({ id: claim }) },
      )
    const [{ n: before }] = await db.asAdmin<{ n: number }>(
      "select count(*)::int as n from public.claim_documents",
    )
    const foreign = await post({ origin: "https://elsewhere.example", "content-length": "1" })
    expect(foreign.status).toBe(403)
    const where = (r: Response) => new URL(r.headers.get("location")!).searchParams.get("upload")
    const noLength = await post({ origin: site }) // no content-length header at all
    expect([noLength.status, where(noLength)]).toEqual([303, "failed"])
    const zero = await post({ origin: site, "content-length": "0" })
    expect([zero.status, where(zero)]).toEqual([303, "failed"])
    const tooLarge = await post({
      origin: site,
      "content-length": String(MAX_MEDIA_BYTES + 64 * 1024 + 1),
    })
    expect([tooLarge.status, where(tooLarge)]).toEqual([303, "too_large"])
    const [{ n: after }] = await db.asAdmin<{ n: number }>(
      "select count(*)::int as n from public.claim_documents",
    )
    expect(after).toBe(before)
  })
})
