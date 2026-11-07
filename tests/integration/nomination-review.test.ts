import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { searchShops } from "../../lib/discovery/search"
import {
  changeStatus,
  decideSubmission,
  liveNotices,
  staffNominations,
  type Actor,
} from "../../lib/listings"
import { nominationNotAddedMail } from "../../lib/mail/templates"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 32 (FR-034, FR-035, FR-023; TEST-SEAMS S2, S4, spec §8 scenario 3): editors decide nominations through
// lib/listings and the functions of migration 0012. An approval makes a private, city-level draft listing that stays
// out of every public answer until published; a rejection needs a reason, and only that reason, never the internal
// note, goes to a submitter who asked to hear back; every decision records the actor, the time and the reason, once;
// only staff with a live, stepped-up session decide; the "profile live" notice goes once, after publishing.
const db = testDb()
const app = db.pools.app
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const STRANGER = "c0000000-0000-4000-8000-000000000005"
const REASON = "A real shop: its website lists risograph and binding"
const NOTE = "Internal: the owner phoned us; do not repeat this"
let editor: Actor
let ghent = ""
const made: string[] = []

beforeAll(async () => {
  editor = await staffSession(db, "t32", EDITOR)
  ghent = (
    await db.asAdmin<{ id: string }>("select id from public.places where slug = 'ghent'")
  )[0]!.id
})
afterAll(async () => {
  const shops = await db.asAdmin<{ shop_id: string }>(
    "select shop_id from public.submissions where id = any($1::uuid[]) and shop_id is not null",
    [made],
  )
  await db.asAdmin("delete from public.submissions where id = any($1::uuid[])", [made])
  await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [
    shops.map((s) => s.shop_id),
  ])
  await db.asAdmin("delete from auth.session where token like $1", ["t32-%"])
  await db.asAdmin("delete from public.staff_factors where user_id in ($1, $2)", [EDITOR, STRANGER])
  await db.end()
})

/** A pending nomination as the public form files it, with consent to hear back unless told otherwise. */
async function nominate(name: string, { email = "submitter@example.test" as string | null } = {}) {
  const key = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.submissions (shop_name, name_key, place_id, website, context)
     values ($1, $2, $3, 'https://nominated.example/', 'They print zines') returning id`,
    [name, key, ghent],
  )
  made.push(row!.id)
  if (email)
    await db.asAdmin(
      "insert into public.consents (submission_id, purpose, email) values ($1, 'nomination_updates', $2)",
      [row!.id, email],
    )
  return row!.id
}
const submission = async (id: string) =>
  (
    await db.asAdmin<Record<string, string | null>>(
      `select status, decided_by, decided_at, decision_reason, internal_note, shop_id
       from public.submissions where id = $1`,
      [id],
    )
  )[0]!
const events = (id: string) =>
  db.asAdmin<{ actor: string; action: string; details: Record<string, unknown>; db_role: string }>(
    "select actor, action, details, db_role from public.audit_events where details->>'submission' = $1",
    [id],
  )

describe("nomination review (S2)", () => {
  it("an approval makes a private, city-level draft listing, with the decision and its audit event", async () => {
    const id = await nominate("Drukkerij Ème & Zonen")
    const result = await decideSubmission(app, editor, id, "approved", REASON, NOTE)
    expect(result).toMatchObject({ outcome: "done", notify: null })
    const [shop] = await db.asAdmin<Record<string, unknown>>(
      `select slug, name, place_id, website, location_precision, location, listing_status, catalogue_number
       from public.shops where id = $1`,
      [result.shop],
    )
    expect(shop).toEqual({
      slug: "drukkerij-eme-zonen",
      name: "Drukkerij Ème & Zonen",
      place_id: ghent,
      website: "https://nominated.example/",
      location_precision: "city",
      location: null,
      listing_status: "draft",
      catalogue_number: null,
    })
    // Scenario 3: nothing public before an editor publishes it.
    expect(
      await db.asPublic("select 1 from public.public_shops where id = $1", [result.shop]),
    ).toEqual([])
    const listed = await searchShops({ radiusKm: null, sort: "relevance", pageSize: 50 })
    expect(listed.shops.map((s) => s.id)).not.toContain(result.shop)
    expect(await submission(id)).toMatchObject({
      status: "approved",
      decided_by: EDITOR,
      decision_reason: REASON,
      internal_note: NOTE,
      shop_id: result.shop,
    })
    expect((await submission(id)).decided_at).not.toBeNull()
    const [event] = await events(id)
    expect(event).toMatchObject({
      actor: EDITOR,
      action: "submission.approved",
      db_role: "nomination_reviewer",
      details: { shop: result.shop, reason: REASON, noted: true },
    })
    expect(JSON.stringify(event)).not.toContain(NOTE)
    // Decided once: a second decision is a conflict, with no second event.
    expect((await decideSubmission(app, editor, id, "rejected", REASON, "")).outcome).toBe(
      "conflict",
    )
    expect(await events(id)).toHaveLength(1)
  })

  it("a rejection needs a reason, and only the reason reaches a submitter who asked to hear back", async () => {
    const id = await nominate("Copy Corner Ghent")
    expect((await decideSubmission(app, editor, id, "rejected", "no", NOTE)).outcome).toBe(
      "invalid",
    )
    expect(
      (await decideSubmission(app, editor, id, "rejected", REASON, "x".repeat(2001))).outcome,
    ).toBe("invalid")
    expect((await submission(id)).status).toBe("pending")
    const result = await decideSubmission(app, editor, id, "rejected", REASON, NOTE)
    expect(result).toEqual({ outcome: "done", shop: null, notify: "submitter@example.test" })
    expect(await submission(id)).toMatchObject({ status: "rejected", decision_reason: REASON })
    // The decision hands the mail an address and nothing of the note (the e2e reads the mail itself).
    expect(Object.keys(result).sort()).toEqual(["notify", "outcome", "shop"])
    expect(nominationNotAddedMail(result.notify!, REASON).text).toContain(REASON)
    // Without consent there is no one to tell.
    const quiet = await nominate("Quiet Print", { email: null })
    expect((await decideSubmission(app, editor, quiet, "rejected", REASON, "")).notify).toBeNull()
  })

  it("only staff with a live, stepped-up session decide; the app role writes no nomination and reads no address", async () => {
    const id = await nominate("Refused Print")
    const stranger = await staffSession(db, "t32", STRANGER)
    const notStepped = await staffSession(db, "t32", EDITOR, { stepUp: false })
    for (const actor of [stranger, notStepped]) {
      expect((await decideSubmission(app, actor, id, "approved", REASON, "")).outcome).toBe(
        "refused",
      )
      expect(await staffNominations(app, actor)).toBeNull()
    }
    await expect(
      db.asApp("update public.submissions set status = 'approved' where id = $1", [id]),
    ).rejects.toThrow(/permission denied/)
    await expect(db.asApp("select email from public.consents")).rejects.toThrow(/permission denied/)
    await expect(
      db.asApp(
        "insert into public.shops (slug, name, place_id, location_precision) values ('x', 'X', $1, 'city')",
        [ghent],
      ),
    ).rejects.toThrow(/permission denied/)
    expect((await submission(id)).status).toBe("pending")
  })

  it("two editors at once: one decision, one audit event", async () => {
    const id = await nominate("Race Print")
    const results = await Promise.all([
      decideSubmission(app, editor, id, "approved", REASON, ""),
      decideSubmission(app, editor, id, "rejected", REASON, ""),
    ])
    expect(results.map((r) => r.outcome).sort()).toEqual(["conflict", "done"])
    expect(await events(id)).toHaveLength(1)
  })

  it("a taken slug is numbered on", async () => {
    const [a, b] = [await nominate("Twin Press"), await nominate("Twin Press")]
    const first = await decideSubmission(app, editor, a, "approved", REASON, "")
    const second = await decideSubmission(app, editor, b, "approved", REASON, "")
    const slugs = await db.asAdmin<{ slug: string }>(
      "select slug from public.shops where id = any($1::uuid[]) order by slug",
      [[first.shop, second.shop]],
    )
    expect(slugs.map((s) => s.slug)).toEqual(["twin-press", "twin-press-2"])
  })

  it("lists the waiting nominations first, with whether the submitter asked to hear back but never the address", async () => {
    const asked = await nominate("Listed Print")
    const queue = (await staffNominations(app, editor))!
    const entry = queue.find((n) => n.id === asked)!
    expect(entry).toMatchObject({ status: "pending", wantsUpdates: true, place: "Ghent" })
    expect(JSON.stringify(queue)).not.toContain("submitter@example.test")
    // Waiting ones first, oldest first; then decisions, newest first.
    const split = queue.findIndex((n) => n.status !== "pending")
    const [waiting, decided] = [queue.slice(0, split), queue.slice(split)]
    expect(split).toBeGreaterThan(0)
    expect(decided.length).toBeGreaterThan(0) // the tests above decided some
    expect(decided.every((n) => n.status !== "pending")).toBe(true)
    const times = (rows: typeof queue, key: "createdAt" | "decidedAt") =>
      rows.map((n) => new Date(n[key]!).getTime())
    expect(times(waiting, "createdAt")).toEqual(
      [...times(waiting, "createdAt")].sort((a, b) => a - b),
    )
    expect(times(decided, "decidedAt")).toEqual(
      [...times(decided, "decidedAt")].sort((a, b) => b - a),
    )
  })

  it("tells a submitter who asked that the profile is live once it is published, and only once", async () => {
    const id = await nominate("Live Soon Print")
    const { shop } = await decideSubmission(app, editor, id, "approved", REASON, "")
    expect(await liveNotices(app, editor, shop!)).toEqual([]) // still a draft
    const stranger = await staffSession(db, "t32", STRANGER)
    await expect(liveNotices(app, stranger, shop!)).rejects.toMatchObject({ code: "42501" })
    expect(await changeStatus(app, editor, shop!, "draft", REASON)).toBe("done")
    expect(await liveNotices(app, editor, shop!)).toEqual([
      { email: "submitter@example.test", name: "Live Soon Print", slug: "live-soon-print" },
    ])
    expect(await liveNotices(app, editor, shop!)).toEqual([])
  })
})
