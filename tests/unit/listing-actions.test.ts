import { beforeEach, describe, expect, it, vi } from "vitest"

// Ticket 25 (FR-048, FR-053.3, TEST-SEAMS S6 "the invalidation adapter recorded tags shop:D01, shops:list, sitemap"): the listing
// Server Action refuses anyone the staff check does not allow, validates the form, hands the change to lib/listings
// with the session's token, and expires exactly the listing's public tags when, and only when, the change was done.
// Its collaborators are replaced at their module boundary; the database side is tests/integration/listings.test.ts.
const updateTag = vi.fn()
const staffSession = vi.fn()
const changeStatus = vi.fn()
const setPrecision = vi.fn()
const mergeListing = vi.fn()
const renameListing = vi.fn()
const archiveListing = vi.fn()
class Redirect extends Error {}
vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ updateTag: (tag: string) => updateTag(tag) }))
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to)
  },
}))
vi.mock("@/lib/auth/staff", () => ({ staffSession: () => staffSession() }))
vi.mock("@/lib/db/pool", () => ({ appDb: () => "app-db" }))
vi.mock("@/lib/listings", async (original) => ({
  ...(await original<typeof import("@/lib/listings")>()),
  changeStatus: (...args: unknown[]) => changeStatus(...args),
  setPrecision: (...args: unknown[]) => setPrecision(...args),
  mergeListing: (...args: unknown[]) => mergeListing(...args),
  renameListing: (...args: unknown[]) => renameListing(...args),
  archiveListing: (...args: unknown[]) => archiveListing(...args),
}))

const { changeListing, curateListing } = await import("@/app/admin/listings/actions")

const D01 = "d0000000-0000-4000-8000-000000000001"
const ALLOWED = {
  access: { status: "allowed", roles: ["editor"], expiresAt: 0 },
  user: { id: "c0000000-0000-4000-8000-000000000002", email: "e@example.test" },
  sessionToken: "token",
}
const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [k, v] of Object.entries(fields)) data.set(k, v)
  return data
}
/** Where the action sent the editor. */
async function run(fields: Record<string, string>, action = changeListing) {
  try {
    await action(form(fields))
  } catch (error) {
    if (error instanceof Redirect) return error.message
    throw error
  }
  throw new Error("The action always redirects")
}

beforeEach(() => {
  vi.clearAllMocks()
  staffSession.mockResolvedValue(ALLOWED)
})

describe("the listing Server Action", () => {
  it("suppresses with the session's token, then expires the listing's tag and the collection tag", async () => {
    changeStatus.mockResolvedValue("done")
    const to = await run({ kind: "status", shop: D01, seen: "published", reason: "  Shop asked  " })
    expect(changeStatus).toHaveBeenCalledWith(
      "app-db",
      { userId: ALLOWED.user.id, sessionToken: "token" },
      D01,
      "published",
      "Shop asked",
    )
    expect(updateTag.mock.calls.map(([tag]) => tag)).toEqual([
      `shop:${D01}`,
      "shops:list",
      "sitemap",
    ])
    expect(to).toBe(`/admin/listings/${D01}?done=suppress`)
  })

  it("expires the same tags after a precision change, and says so", async () => {
    setPrecision.mockResolvedValue("done")
    const to = await run({
      kind: "precision",
      shop: D01,
      seen: "exact",
      target: "city",
      reason: "Works from home",
    })
    expect(setPrecision).toHaveBeenCalledWith(
      "app-db",
      expect.anything(),
      D01,
      "exact",
      "city",
      "Works from home",
    )
    expect(updateTag.mock.calls.map(([tag]) => tag)).toEqual([
      `shop:${D01}`,
      "shops:list",
      "sitemap",
    ])
    expect(to).toBe(`/admin/listings/${D01}?done=precision`)
  })

  it("expires nothing when someone else changed the listing first, or the database refused", async () => {
    for (const outcome of ["conflict", "refused", "invalid"]) {
      updateTag.mockClear()
      changeStatus.mockResolvedValue(outcome)
      expect(
        await run({ kind: "status", shop: D01, seen: "suppressed", reason: "Back again" }),
      ).toBe(`/admin/listings/${D01}?error=${outcome}`)
      expect(updateTag).not.toHaveBeenCalled()
    }
  })

  it("refuses anyone the staff check does not allow, before reading the form", async () => {
    for (const access of [
      { status: "signed_out" },
      { status: "no_role" },
      { status: "expired" },
      { status: "needs_mfa", enrolled: true },
      { status: "unavailable" },
    ]) {
      staffSession.mockResolvedValue({ ...ALLOWED, access })
      expect(
        await run({ kind: "status", shop: D01, seen: "published", reason: "Shop asked" }),
      ).toBe("/admin")
    }
    staffSession.mockResolvedValue({ ...ALLOWED, sessionToken: null })
    expect(await run({ kind: "status", shop: D01, seen: "published", reason: "Shop asked" })).toBe(
      "/admin",
    )
    expect(changeStatus).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it("sends a malformed form back without a change: a short reason, an unknown status or precision, a bad id", async () => {
    for (const fields of [
      { kind: "status", shop: D01, seen: "published", reason: "ok" } as Record<string, string>,
      { kind: "status", shop: D01, seen: "closed", reason: "Shop asked" },
      { kind: "precision", shop: D01, seen: "exact", target: "street", reason: "Shop asked" },
    ])
      expect(await run(fields), JSON.stringify(fields)).toBe(`/admin/listings/${D01}?error=invalid`)
    expect(
      await run({ kind: "status", shop: "../../admin", seen: "published", reason: "Shop asked" }),
    ).toBe("/admin/listings")
    expect(changeStatus).not.toHaveBeenCalled()
    expect(setPrecision).not.toHaveBeenCalled()
  })
})

// Ticket 31 (FR-019, FR-035): closing, merging and renaming, through the same checks.
describe("the curation Server Action", () => {
  const D02 = "d0000000-0000-4000-8000-000000000002"
  const curate = (fields: Record<string, string>) => run(fields, curateListing)

  it("merges into the listing named by its slug or its profile's address, and expires both listings' tags", async () => {
    mergeListing.mockResolvedValue({ outcome: "done", canonical: D01 })
    for (const canonical of [
      "Demo-Print-House-01",
      "https://atlas.example/shops/demo-print-house-01?ref=x",
    ]) {
      updateTag.mockClear()
      expect(
        await curate({
          kind: "merge",
          shop: D02,
          seen: "published",
          canonical,
          reason: "Listed twice",
        }),
      ).toBe(`/admin/listings/${D02}?done=merged`)
      expect(mergeListing).toHaveBeenLastCalledWith(
        "app-db",
        { userId: ALLOWED.user.id, sessionToken: "token" },
        D02,
        "published",
        "demo-print-house-01",
        "Listed twice",
      )
      expect(updateTag.mock.calls.map(([tag]) => tag)).toEqual([
        `shop:${D02}`,
        "shops:list",
        "sitemap",
        `shop:${D01}`,
        "shops:list",
        "sitemap",
      ])
    }
  })

  it("says what to check when the database refuses, and expires nothing", async () => {
    for (const [outcome, error] of [
      ["claims", "claims"],
      ["owners", "owners"],
      ["invalid", "mergeInvalid"],
      ["conflict", "conflict"],
    ]) {
      updateTag.mockClear()
      mergeListing.mockResolvedValue({ outcome })
      expect(
        await curate({
          kind: "merge",
          shop: D02,
          seen: "draft",
          canonical: "a-b",
          reason: "Twice over",
        }),
      ).toBe(`/admin/listings/${D02}?error=${error}`)
      expect(updateTag).not.toHaveBeenCalled()
    }
    renameListing.mockResolvedValue({ outcome: "invalid" })
    expect(
      await curate({
        kind: "rename",
        shop: D02,
        seen: "demo-riso-studio-02",
        name: "New",
        reason: "New name",
      }),
    ).toBe(`/admin/listings/${D02}?error=renameInvalid`)
  })

  it("closes and renames with the session's token", async () => {
    archiveListing.mockResolvedValue("done")
    expect(await curate({ kind: "archive", shop: D02, reason: "The shop has closed" })).toBe(
      `/admin/listings/${D02}?done=archived`,
    )
    renameListing.mockResolvedValue({ outcome: "done", slug: "demo-riso-02" })
    expect(
      await curate({
        kind: "rename",
        shop: D02,
        seen: "demo-riso-studio-02",
        name: " Demo Riso 02 ",
        reason: "Renamed",
      }),
    ).toBe(`/admin/listings/${D02}?done=renamed`)
    expect(renameListing).toHaveBeenCalledWith(
      "app-db",
      expect.anything(),
      D02,
      "demo-riso-studio-02",
      "Demo Riso 02",
      "Renamed",
    )
  })

  it("refuses anyone the staff check does not allow, and a malformed form, without a change", async () => {
    staffSession.mockResolvedValue({ ...ALLOWED, access: { status: "needs_mfa", enrolled: true } })
    expect(await curate({ kind: "archive", shop: D02, reason: "The shop has closed" })).toBe(
      "/admin",
    )
    staffSession.mockResolvedValue(ALLOWED)
    for (const fields of [
      { kind: "merge", shop: D02, seen: "suppressed", canonical: "a-b", reason: "Twice over" },
      { kind: "merge", shop: D02, seen: "draft", canonical: "../../etc", reason: "Twice over" },
      { kind: "rename", shop: D02, seen: "x", name: "N", reason: "Renamed" },
      { kind: "archive", shop: D02, reason: "no" },
    ] as Record<string, string>[])
      expect(await curate(fields), JSON.stringify(fields)).toBe(
        `/admin/listings/${D02}?error=invalid`,
      )
    expect(mergeListing).not.toHaveBeenCalled()
    expect(archiveListing).not.toHaveBeenCalled()
    expect(renameListing).not.toHaveBeenCalled()
  })
})
