import { parse, stringify } from "yaml"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { readContentDir, syncTarget, syncTaxonomy } from "../../scripts/content-sync"
import { testDb } from "../support/db"

// TEST-SEAMS S8 (ticket 03, ADR-0004, D-035): content/taxonomy is synced idempotently with stable ids; bad content
// fails with a clear message and writes nothing; profiles read the synced labels; draft definitions go live only in
// demo mode, and demo mode only targets a local database. The fixtures are derived from the real content, so the
// tests keep working as editors add terms or approve definitions. The suite restores the real content at the end.
const db = testDb()

type Entry = Record<string, unknown>
const content = readContentDir()
const TERM_FILES = ["processes.yaml", "products.yaml", "finishing.yaml", "client-types.yaml"]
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

const sync = (sources = content, demo = true) => syncTaxonomy(db.pools.admin, sources, { demo })
const stored = () => db.asAdmin("select * from public.taxonomy_terms order by id")
const publicTerms = async () =>
  (await db.asPublic<{ id: string }>("select id from public.taxonomy_terms order by id")).map(
    (t) => t.id,
  )
beforeEach(() => sync())
afterAll(async () => {
  await sync()
  await db.end()
})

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
    const data = await db.asPublic(
      "select term_id, label from public.public_shop_capabilities where term_id = 'offset_sheetfed'",
    )
    expect(data.length).toBeGreaterThan(0) // D01 and D03 (ticket 06 fixtures)
    for (const row of data)
      expect(row).toEqual({ term_id: "offset_sheetfed", label: "Renamed in a test" })
  })

  it("groups sheetfed and web offset under Offset, public once a member is active", async () => {
    expect(
      await db.asAdmin(
        "select id from public.taxonomy_terms where group_id = 'offset' order by id",
      ),
    ).toEqual([{ id: "offset_sheetfed" }, { id: "offset_web" }])
    await sync(approveAll(), false)
    expect(
      await db.asPublic("select id, kind, label from public.taxonomy_groups order by id"),
    ).toEqual([
      { id: "cutting", kind: "finishing", label: "Cutting" },
      { id: "offset", kind: "process", label: "Offset" },
    ])
    await sync(nothingActive())
    expect(await db.asPublic("select id from public.taxonomy_groups")).toEqual([])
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
      "a taxonomy alias that is a place's own alias (place_names, geo ticket 02)",
      edited("finishing.yaml", ([first, ...rest]) => [
        { ...first, aliases: { nl: [], fr: ["Gand"] } }, // Ghent's exonym, stored in places.aliases
        ...rest,
      ]),
      /term "\w+": "Gand" is also a name of the place "ghent"/,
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

  it("syncs the client types: `trade` is a client type with the owner's definition, never a capability (ticket 62)", async () => {
    // Owner ruling 2026-11-29 (OWNER-ADR-0012-APPROVAL §13): approved, so it is public outside demo mode too.
    await sync(content, false)
    expect(
      await db.asPublic(
        "select id, kind, label, definition from public.taxonomy_terms where kind = 'client_type'",
      ),
    ).toEqual([
      {
        id: "trade",
        kind: "client_type",
        label: "Serves the trade",
        definition:
          "The business explicitly accepts production work from other print businesses, resellers or print-industry intermediaries.",
      },
    ])
  })
})

describe("content:sync target", () => {
  const env = { DEMO_MODE: "true" }
  const hosted = "postgres://neondb_owner:x@ep-cool-name.eu-central-1.aws.neon.tech/atlas"
  it("stores NL and FR aliases with their review (Q6), one by one, and checks every alias against places and other terms", async () => {
    const stored = () =>
      db.asAdmin<{ nl: string[]; fr: string[]; searched: string[] }>(
        `select aliases_nl as nl, aliases_fr as fr, reviewed_aliases as searched
         from public.taxonomy_terms where id = 'screen_print'`,
      )
    // Stored either way (ticket 92's business-word guard reads them, D-059); search reads only reviewed ones.
    await sync()
    expect((await stored())[0]).toEqual({ nl: ["zeefdruk"], fr: ["sérigraphie"], searched: [] })
    // One alias reviewed on its own (D-062): only it reaches search.
    await sync(
      withTerms((t) =>
        t.id === "screen_print"
          ? { ...t, aliases_reviewed: [{ ...APPROVAL, nl: ["zeefdruk"] }] }
          : t,
      ),
    )
    expect((await stored())[0]).toMatchObject({ searched: ["zeefdruk"] })
    // Every alias, by naming each: two reviewers, one per language.
    await sync(
      withTerms((t) =>
        t.id === "screen_print"
          ? {
              ...t,
              aliases_reviewed: [
                { ...APPROVAL, nl: ["zeefdruk"] },
                { ...APPROVAL, fr: ["sérigraphie"] },
              ],
            }
          : t,
      ),
    )
    expect((await stored())[0]).toMatchObject({ searched: ["zeefdruk", "sérigraphie"] })
    // A word in both languages, reviewed in one: stored once.
    await sync(
      withTerms((t) =>
        t.id === "screen_print"
          ? {
              ...t,
              aliases: { nl: ["serigrafie"], fr: ["serigrafie"] },
              aliases_reviewed: { ...APPROVAL, nl: ["serigrafie"] },
            }
          : t,
      ),
    )
    expect((await stored())[0]).toMatchObject({ searched: ["serigrafie"] })
    // A sign-off that names no alias, a nested list or an empty one is refused: a later alias is never covered.
    for (const review of [
      APPROVAL,
      [[{ ...APPROVAL, nl: ["zeefdruk"] }]],
      { ...APPROVAL, nl: [] },
      [null],
      { ...APPROVAL, nl: "zeefdruk" },
    ])
      await expect(
        sync(withTerms((t) => (t.id === "screen_print" ? { ...t, aliases_reviewed: review } : t))),
      ).rejects.toThrow(/"aliases_reviewed" must be null, \{ by/)
    // A reviewed alias must be one of the entry's.
    await expect(
      sync(
        withTerms((t) =>
          t.id === "screen_print"
            ? { ...t, aliases_reviewed: { ...APPROVAL, fr: ["sérigraphe"] } }
            : t,
        ),
      ),
    ).rejects.toThrow(/"sérigraphe" is reviewed but is not one of its FR aliases/)
    // The table holds search to the entry's aliases too, whatever writes it.
    await expect(
      db.asAdmin(
        "update public.taxonomy_terms set reviewed_aliases = '{sérigraphe}' where id = 'screen_print'",
      ),
    ).rejects.toThrow(/taxonomy_terms_reviewed_aliases/)
    // An unreviewed alias that is also a place's name, or another term's name, is refused.
    const clash = withTerms((t) =>
      t.id === "screen_print" ? { ...t, aliases: { nl: ["Liège"], fr: [] } } : t,
    )
    await expect(sync(clash)).rejects.toThrow(/also a name of the place "liege"/)
    const shared = withTerms((t) =>
      t.id === "screen_print" ? { ...t, aliases: { nl: ["Digital"], fr: [] } } : t,
    )
    await expect(sync(shared)).rejects.toThrow(/"Digital" is also a name of the term "digital"/)
    await sync()
  })

  it("allows demo mode only against a local database", () => {
    for (const url of [
      "postgres://p:x@127.0.0.1:55432/atlas",
      "postgres://p:x@localhost:55432/atlas",
    ])
      expect(syncTarget({ ...env, DATABASE_URL_ADMIN: url }).demo).toBe(true)
    expect(() => syncTarget({ ...env, DATABASE_URL_ADMIN: hosted })).toThrow(
      /only writes to a local database, not ep-cool-name\.eu-central-1\.aws\.neon\.tech/,
    )
    expect(syncTarget({ ...env, DEMO_MODE: "false", DATABASE_URL_ADMIN: hosted }).demo).toBe(false)
    // A hosted development branch only when its host is named on the command line (ticket 88), never another host.
    const host = "ep-cool-name.eu-central-1.aws.neon.tech"
    expect(syncTarget({ ...env, DATABASE_URL_ADMIN: hosted }, host).demo).toBe(true)
    expect(() => syncTarget({ ...env, DATABASE_URL_ADMIN: hosted }, "ep-other.neon.tech")).toThrow(
      /only writes to a local database/,
    )
  })

  it("needs the migration owner's connection", () => {
    expect(() => syncTarget({ DEMO_MODE: "true" })).toThrow(/Set DATABASE_URL_ADMIN/)
  })
})
