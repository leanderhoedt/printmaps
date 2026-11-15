import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { staffReport, staffStaleQueue } from "../../lib/admin-report"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffAccount } from "../support/staff-session"

// Ticket 58 (FR-038, FR-034, FR-052; TEST-SEAMS S2; docs/operations/FRESHNESS.md): every number of the admin report
// equals what the tables say, computed here independently; the stale queue lists what is past its threshold and nothing
// fresher; only stepped-up staff read either. Records made here are this file's and deleted after.
const db = testDb()
const app = db.pools.app
const run = runPrefix("t58")
type Session = Awaited<ReturnType<typeof staffAccount>>
let editor: Session, stranger: Session
const made = { shops: [] as string[], submissions: [] as string[] }

const median = (values: number[]) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = (sorted.length - 1) / 2
  return Math.round(((sorted[Math.floor(mid)]! + sorted[Math.ceil(mid)]!) / 2) * 10) / 10
}

beforeAll(async () => {
  editor = await staffAccount(db, run)
  stranger = await staffAccount(db, run, null, { stepUp: false })
  // A published listing nobody has checked for 400 days, and one checked yesterday.
  // A third, a draft for 500 days and published yesterday: its publication is its last look.
  for (const [suffix, checked, changed] of [
    ["old", "now() - interval '400 days'", "null"],
    ["fresh", "now() - interval '1 day'", "null"],
    ["published", "null", "now() - interval '1 day'"],
  ] as const) {
    const [shop] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, created_at,
                                 last_checked_at, status_changed_at)
       select $1, $2, p.id, 'city', 'published', true, now() - interval '500 days', ${checked}, ${changed}
       from public.places p where p.slug = 'ghent' returning id`,
      [`${run}-${suffix}`, `Demo Stale ${run} ${suffix}`],
    )
    made.shops.push(shop!.id)
  }
  // A nomination waiting 20 days (past its 14), one waiting a day, and one decided 30 hours after it came.
  for (const [suffix, created, decided] of [
    ["late", "now() - interval '20 days'", null],
    ["new", "now() - interval '1 day'", null],
    ["done", "now() - interval '3 days'", "now() - interval '42 hours'"],
  ] as const) {
    const [row] = await db.asAdmin<{ id: string }>(
      `insert into public.submissions (shop_name, name_key, place_id, created_at, status, decided_at, decided_by,
                                       decision_reason)
       select $1, $2, p.id, ${created}, ${decided ? "'rejected'" : "'pending'"}, ${decided ?? "null"},
              ${decided ? `'${editor.userId}'` : "null"}, ${decided ? "'Not a print shop'" : "null"}
       from public.places p where p.slug = 'ghent' returning id`,
      [`Demo Nominee ${run} ${suffix}`, `demo-nominee-${run}-${suffix}`],
    )
    made.submissions.push(row!.id)
  }
})

afterAll(async () => {
  await db.asAdmin("delete from public.submissions where id = any($1::uuid[])", [made.submissions])
  await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [made.shops])
  await removeStaffAccounts(db)
})

describe("S2: the admin report", () => {
  it("only stepped-up staff read it", async () => {
    expect(await staffReport(app, stranger)).toBeNull()
    expect(await staffStaleQueue(app, stranger)).toBeNull()
    expect(await staffReport(app, editor)).not.toBeNull()
  })

  it("every number equals the tables' ground truth", async () => {
    const report = (await staffReport(app, editor))!
    // Listings by status, merged duplicates left out; published and unclaimed.
    const statuses = await db.asAdmin<{ status: string; n: string }>(
      "select listing_status as status, count(*) as n from public.shops where merged_into is null group by 1",
    )
    expect(report.listings).toEqual(
      Object.fromEntries(statuses.map((r) => [r.status, Number(r.n)])),
    )
    const [unclaimed] = await db.asAdmin<{ n: string }>(
      "select count(*) as n from public.shops where listing_status = 'published' and claim_status = 'unclaimed'",
    )
    expect(report.unclaimed).toBe(Number(unclaimed!.n))
    // Moderation: per queue, recomputed from the rows (the median in JavaScript, not SQL).
    for (const [queue, table, received, where] of [
      ["claims", "claims", "created_at", "true"],
      ["nominations", "submissions", "created_at", "true"],
      ["reports", "reports", "created_at", "kind <> 'removal_privacy'"],
      ["media", "media_assets", "uploaded_at", "true"],
    ] as const) {
      const rows = await db.asAdmin<{ hours: number | null; pending: boolean; waited: number }>(
        `select case when decided_at >= now() - interval '90 days'
                     then extract(epoch from decided_at - ${received}) / 3600 end::float8 as hours,
                status = 'pending' as pending, extract(epoch from now() - ${received})::float8 / 86400 as waited
         from public.${table} where ${where}`,
      )
      const decided = rows.flatMap((r) => (r.hours === null ? [] : [r.hours]))
      const waiting = rows.filter((r) => r.pending)
      expect(report.moderation[queue], queue).toEqual({
        decided: decided.length,
        medianHours: median(decided),
        waiting: waiting.length,
        oldestDays: waiting.length ? Math.floor(Math.max(...waiting.map((r) => r.waited))) : null,
      })
    }
    expect(report.moderation.nominations.decided).toBeGreaterThanOrEqual(1) // the 30-hour decision made above
    // Provenance, counted here from the rows: a published listing has an origin when it was imported, checked
    // (the column or a standing capability check) or updated or confirmed by its owner; a capability has a source.
    const listings = await db.asAdmin<{
      id: string
      imported: boolean
      checked: boolean
      owner: boolean
    }>(
      `select id, import_batch_id is not null as imported, last_checked_at is not null as checked,
              (last_owner_update_at is not null or owner_confirmed_at is not null) as owner
       from public.shops where listing_status = 'published'`,
    )
    const checks = new Set(
      (
        await db.asAdmin<{ shop: string }>(
          "select shop_id as shop from public.capability_checks where withdrawn_at is null",
        )
      ).map((r) => r.shop),
    )
    const published = new Set(listings.map((l) => l.id))
    const capabilities = (
      await db.asAdmin<{ shop: string; sourced: boolean }>(
        "select shop_id as shop, source_id is not null as sourced from public.shop_capabilities",
      )
    ).filter((c) => published.has(c.shop))
    expect(report.provenance).toEqual({
      listings: listings.length,
      listingsWithOrigin: listings.filter(
        (l) => l.imported || l.checked || l.owner || checks.has(l.id),
      ).length,
      capabilities: capabilities.length,
      capabilitiesWithSource: capabilities.filter((c) => c.sourced).length,
    })
    // Removal and privacy requests against FR-052.2's deadlines.
    const now = Date.now()
    const [{ today }] = await db.asAdmin<{ today: string }>("select current_date::text as today")
    const requests = await db.asAdmin<{
      status: string
      created: string
      due: string
      decided: string | null
    }>(
      `select status, created_at::text as created, due_on::text as due, decided_at::text as decided
       from public.reports where kind = 'removal_privacy'`,
    )
    const open = requests.filter((r) => r.status === "pending")
    const recent = requests.filter(
      (r) => r.decided !== null && Date.parse(r.decided) >= now - 90 * 86_400_000,
    )
    expect(report.privacy).toEqual({
      waiting: open.length,
      pastTarget: open.filter((r) => Date.parse(r.created) < now - 7 * 86_400_000).length,
      pastDue: open.filter((r) => r.due < today!).length,
      nextDue: open.length ? open.map((r) => r.due).sort()[0] : null,
      decided: recent.length,
      decidedLate: recent.filter((r) => r.decided!.slice(0, 10) > r.due).length,
    })
  })
})

describe("S2: the stale-records queue", () => {
  it("lists what is past its threshold, oldest first, and nothing fresher", async () => {
    const queue = (await staffStaleQueue(app, editor))!
    const ids = queue.map((r) => r.id)
    const [oldShop, freshShop, publishedShop] = made.shops
    const [lateNomination, newNomination, decidedNomination] = made.submissions
    expect(queue.find((r) => r.id === oldShop)).toMatchObject({
      kind: "listing",
      shopId: oldShop,
      thresholdDays: 365,
    })
    expect(queue.find((r) => r.id === lateNomination)).toMatchObject({
      kind: "nomination",
      shopId: null,
      thresholdDays: 14,
      label: `Demo Nominee ${run} late`,
    })
    for (const fresh of [freshShop, publishedShop, newNomination, decidedNomination])
      expect(ids).not.toContain(fresh)
    const since = queue.map((r) => Date.parse(r.since))
    expect(since).toEqual([...since].sort((a, b) => a - b))
    for (const record of queue)
      expect(Date.parse(record.since), record.kind).toBeLessThan(
        Date.now() - record.thresholdDays * 86_400_000,
      )
  })
})
