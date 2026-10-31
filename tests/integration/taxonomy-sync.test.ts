import { createClient } from "@supabase/supabase-js"
import { parse, stringify } from "yaml"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import type { Database } from "../../lib/db/types"
import { readContentDir, syncTarget, syncTaxonomy } from "../../scripts/content-sync"

// TEST-SEAMS S8 (ticket 03, ADR-0004, D-035): content/taxonomy is synced idempotently with stable ids; bad content
// fails with a clear message and writes nothing; profiles read the synced labels; draft definitions go live only in
// demo mode, and demo mode only targets a local database. The fixtures are derived from the real content, so the
// tests keep working as editors add terms or approve definitions. The suite restores the real content at the end.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const anon = createClient<Database>(API_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)

type Entry = Record<string, unknown>
const content = readContentDir()
const TERM_FILES = ["processes.yaml", "products.yaml", "finishing.yaml"]
const termsIn = (sources: Record<string, string>) =>
  TERM_FILES.flatMap((f) => parse(sources[f]!) as Entry[])
const ids = (entries: Entry[]) => entries.map((t) => String(t.id)).sort()

/** The real content with every term changed by `change` (YAML in, YAML out). */
const withTerms = (change: (term: Entry) => Entry, sources = content) =>
  Object.fromEntries(
    Object.entries(sources).map(([f, text]) => [
      f,
      TERM_FILES.includes(f) ? stringify((parse(text) as Entry[]).map(change)) : text,
    ]),
  )
const APPROVAL = { by: "Test editor", date: "2026-10-31" }
const approveAll = () => withTerms((t) => ({ ...t, approved: APPROVAL }))
const nothingActive = () => withTerms((t) => ({ ...t, active: false }))
const edited = (file: string, change: (entries: Entry[]) => unknown) => ({
  ...content,
  [file]: stringify(change(parse(content[file]!) as Entry[])),
})

const sync = (sources = content, demo = true) => syncTaxonomy(service, sources, { demo })
const stored = async () => (await service.from("taxonomy_terms").select("*").order("id")).data
const publicTerms = async () =>
  ((await anon.from("taxonomy_terms").select("id").order("id")).data ?? []).map((t) => t.id)
beforeEach(() => sync())
afterAll(() => sync())

describe("content:sync", () => {
  it("is idempotent: a second run changes nothing", async () => {
    const second = await sync()
    expect([...second.added, ...second.changed]).toEqual([])
    const groups = parse(content["groups.yaml"]!) as Entry[]
    expect(second.unchanged).toBe(termsIn(content).length + groups.length)
  })

  it("keeps the id when a label is renamed, and the profile shows the new label", async () => {
    const report = await sync(
      edited("processes.yaml", (terms) =>
        terms.map((t) => (t.id === "offset_sheetfed" ? { ...t, label: "Renamed in a test" } : t)),
      ),
    )
    expect(report.changed).toEqual(["term offset_sheetfed"])
    const { data } = await anon
      .from("public_shop_capabilities")
      .select("term_id, label")
      .eq("term_id", "offset_sheetfed")
    expect(data!.length).toBeGreaterThan(0) // D01 and D03 (ticket 06 fixtures)
    for (const row of data!)
      expect(row).toEqual({ term_id: "offset_sheetfed", label: "Renamed in a test" })
  })

  it("groups sheetfed and web offset under Offset, public once a member is active", async () => {
    const { data } = await service
      .from("taxonomy_terms")
      .select("id")
      .eq("group_id", "offset")
      .order("id")
    expect(data).toEqual([{ id: "offset_sheetfed" }, { id: "offset_web" }])
    await sync(approveAll(), false)
    expect((await anon.from("taxonomy_groups").select("id, kind, label").order("id")).data).toEqual(
      [
        { id: "cutting", kind: "finishing", label: "Cutting & finishing" },
        { id: "offset", kind: "process", label: "Offset" },
      ],
    )
    await sync(nothingActive())
    expect((await anon.from("taxonomy_groups").select("id")).data).toEqual([])
  })

  it.each([
    [
      "an empty entry",
      edited("finishing.yaml", (terms) => [...terms, null]),
      /finishing\.yaml, entry \d+: must be a mapping of keys/,
    ],
    [
      "an unknown key",
      edited("finishing.yaml", ([first, ...rest]) => [{ ...first, colour: "gold" }, ...rest]),
      /finishing\.yaml, entry 1: unknown key "colour"/,
    ],
    [
      "an unknown key named like an object method",
      edited("finishing.yaml", ([first, ...rest]) => [{ ...first, constructor: "x" }, ...rest]),
      /finishing\.yaml, entry 1: unknown key "constructor"/,
    ],
    [
      "a missing definition",
      edited("products.yaml", ([first, ...rest]) => [{ ...first, definition: undefined }, ...rest]),
      /products\.yaml, entry 1: missing key "definition"/,
    ],
    [
      "an impossible approval date",
      edited("products.yaml", ([first, ...rest]) => [
        { ...first, approved: { by: "Editor", date: "2026-13-45" } },
        ...rest,
      ]),
      /products\.yaml, entry 1: "approved" must be null or/,
    ],
    [
      "a group of another kind",
      edited("finishing.yaml", ([first, ...rest]) => [{ ...first, group: "offset" }, ...rest]),
      /group "offset" is not a finishing group/,
    ],
    [
      "a removed term (ids are permanent)",
      edited("finishing.yaml", (terms) => terms.slice(0, -1)),
      /term "\w+" is in the database but not in content\/taxonomy/,
    ],
    [
      "a duplicate id",
      edited("products.yaml", ([first, second, ...rest]) => [
        first,
        { ...second, id: first!.id },
        ...rest,
      ]),
      /duplicate term id/,
    ],
    [
      "unparsable YAML",
      { ...content, "groups.yaml": "- id: offset\n  id: again\n" },
      /groups\.yaml: Map keys must be unique/,
    ],
    [
      "a taxonomy alias that is also a place name (FR-037, FR-054.4)",
      edited("finishing.yaml", ([first, ...rest]) => [
        { ...first, aliases: { nl: ["liege"], fr: [] } }, // matched after normalising: Liège
        ...rest,
      ]),
      /term "\w+": "liege" is also a name of the place "liege"/,
    ],
    [
      "a missing file",
      Object.fromEntries(Object.entries(content).filter(([f]) => f !== "products.yaml")),
      /products\.yaml: missing/,
    ],
  ])("fails on %s, with a clear message, and writes nothing", async (_case, sources, message) => {
    const before = await stored()
    await expect(sync(sources)).rejects.toThrow(message)
    expect(await stored()).toEqual(before)
  })

  it("outside demo mode, fails on any active term without an approved definition", async () => {
    const oneDraft = withTerms((t) =>
      t.id === "digital" ? { ...t, active: true, approved: null } : { ...t, approved: APPROVAL },
    )
    await expect(sync(oneDraft, false)).rejects.toThrow(
      /processes\.yaml, entry \d+ \(digital\): active, but its definition is not approved/,
    )
  })

  it("puts active drafts live only in demo mode, and approved active terms live in any mode", async () => {
    const active = ids(termsIn(content).filter((t) => t.active === true))
    // One explicit draft, so the demo path stays tested after the owner approves the real definitions.
    const oneDraft = withTerms((t) =>
      t.id === "digital" ? { ...t, active: true, approved: null } : { ...t, approved: APPROVAL },
    )

    await sync(nothingActive())
    expect(await publicTerms()).toEqual([])
    const demo = await sync(oneDraft)
    expect(demo.draftsActivated).toEqual(["digital"])
    expect(await publicTerms()).toContain("digital")

    await sync(nothingActive())
    const production = await sync(approveAll(), false)
    expect(production.draftsActivated).toEqual([])
    expect(await publicTerms()).toEqual(active)
  })
})

describe("content:sync target", () => {
  const env = { SUPABASE_SERVICE_ROLE_KEY: "key", DEMO_MODE: "true" }
  it("allows demo mode only against a local database", () => {
    for (const url of ["http://127.0.0.1:54321", "http://localhost:54321"])
      expect(syncTarget({ ...env, NEXT_PUBLIC_SUPABASE_URL: url }).demo).toBe(true)
    expect(() =>
      syncTarget({ ...env, NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" }),
    ).toThrow(/only writes to a local database, not abc\.supabase\.co/)
    expect(
      syncTarget({
        ...env,
        DEMO_MODE: "false",
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
      }).demo,
    ).toBe(false)
  })

  it("needs the URL and the service-role key", () => {
    expect(() => syncTarget({ DEMO_MODE: "true" })).toThrow(/Set NEXT_PUBLIC_SUPABASE_URL/)
  })
})
