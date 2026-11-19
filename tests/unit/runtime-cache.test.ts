import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

// Ticket 102 (ADR-0007 amendment): data that a change expires at runtime is never kept in `"use cache"`. That store
// lives in each server instance, so an expired tag reaches only the instance that ran the change, and Next.js 16.4.5
// compares its entries' times with tag expirations its file-system cache writes on another clock (Date.now), so even
// that instance can keep the old value. What remains cached (places, taxonomy) changes only with a deployment or a
// gazetteer run.
const files = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => path.join(dir, f))

/** The tag helpers and names the publishing service expires (lib/listings.ts `publicTags`). */
const RUNTIME_TAGS = /\b(shopTag|SHOPS_LIST_TAG|SITEMAP_TAG)\b|["'`](shop:|shops:list|sitemap)/

describe("runtime-invalidated data stays out of use cache (ticket 102)", () => {
  const cached = [...files("lib"), ...files("app"), ...files("components")].filter((f) =>
    /^\s*["']use cache(: [a-z]+)?["']/m.test(readFileSync(f, "utf8")),
  )

  it("no use cache file carries a tag that a listing change expires", () => {
    expect(cached.length).toBeGreaterThan(0) // the scan sees the cached files at all
    expect(cached.filter((f) => RUNTIME_TAGS.test(readFileSync(f, "utf8")))).toEqual([])
  })

  it("the profile is read on every request", () => {
    expect(cached).not.toContain(path.join("lib", "shops", "profile.ts"))
  })
})
