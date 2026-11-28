import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { STAGING_TEST_SOURCE, STAGING_TEST_TERM_PREFIX } from "../../lib/staging-test"

// STAGING-CONFIG §7 (owner 2026-11-28, D-082): the staging test data is synthetic and says so. It writes only a source,
// places and terms, each labelled, idempotently; never an account, a shop or an approval.
const sql = readFileSync(new URL("../../db/staging-test.sql", import.meta.url), "utf8")
const code = sql.replace(/^--.*$/gm, "")
const inserts = [...code.matchAll(/insert into ([\w.]+)[\s\S]*?;/g)]
const rows = (table: string) =>
  inserts
    .filter(([, t]) => t === table)
    .flatMap(([statement]) => statement.split(/\n(?=\s*\(')/).slice(1))

describe("db/staging-test.sql", () => {
  it("writes a source, places and terms only, each insert idempotent", () => {
    expect(inserts.map(([, table]) => table)).toEqual([
      "public.sources",
      "public.places",
      "public.taxonomy_terms",
    ])
    for (const [statement] of inserts) expect(statement).toMatch(/on conflict \(id\) do nothing;$/)
    expect(code).not.toMatch(/\b(auth\.|shops|update |delete |approved|@)/i)
  })

  it("labels every place and term as staging test data, under its own source and id prefix", () => {
    const places = rows("public.places")
    expect(places).toHaveLength(3)
    for (const place of places) {
      expect(place).toContain(`'${STAGING_TEST_SOURCE}'`)
      expect(place).toMatch(/'staging-test-[a-z-]+'/)
      // Every name it gives (municipality, English, each official language) carries the label.
      const names = [...place.matchAll(/'[^']*(Town|gemeente|Commune)[^']*'/g)].map(([n]) => n)
      expect(names.length).toBeGreaterThanOrEqual(3)
      for (const name of names) expect(name).toContain("(staging test)")
    }
    const terms = rows("public.taxonomy_terms")
    expect(terms).toHaveLength(3)
    for (const term of terms) {
      expect(term).toMatch(new RegExp(`^\\s*\\('${STAGING_TEST_TERM_PREFIX}[a-z_]+'`))
      expect(term).toMatch(/\(staging test\)'/)
      expect(term).toContain("Synthetic staging term")
    }
    expect(rows("public.sources").join()).toContain(`'${STAGING_TEST_SOURCE}'`)
  })
})
