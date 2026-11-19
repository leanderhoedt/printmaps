import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { publicTags } from "@/lib/listings"

// Ticket 102 (D-078, ADR-0007 amendment of 2026-11-19): data that a listing change expires at runtime is never kept in
// `"use cache"`, nor the profile read that carries it.
const files = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => path.join(dir, f))
const read = (f: string) => readFileSync(f, "utf8")

/** The tags a listing change expires, as values and as the helpers that make them (lib/shops/cache-tags.ts). */
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const expired = publicTags("ID").map((tag) => tag.replace("ID", ""))
const RUNTIME = new RegExp(
  [
    `\\b(shopTag|SHOPS_LIST_TAG|SITEMAP_TAG)\\b`,
    ...expired.map((tag) => `["'\`]${escape(tag)}`),
    `\\bgetPublishedShop\\b`,
  ].join("|"),
)

describe("runtime-invalidated data stays out of use cache (ticket 102)", () => {
  const cached = [...files("lib"), ...files("app"), ...files("components")].filter((f) =>
    /^\s*["']use cache(: [a-z]+)?["']/m.test(read(f)),
  )

  it("no use cache file carries a tag that a listing change expires, or reads the profile", () => {
    expect(expired).toEqual(["shop:", "shops:list", "sitemap"]) // the guard follows publicTags
    expect(cached.length).toBeGreaterThan(0) // the scan sees the cached files at all
    expect(cached.filter((f) => RUNTIME.test(read(f)))).toEqual([])
  })

  it("the profile is read on every request", () => {
    expect(cached).not.toContain(path.join("lib", "shops", "profile.ts"))
  })
})
