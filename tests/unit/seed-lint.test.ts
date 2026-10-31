import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Ticket 06 (FR-050, TEST-SEAMS ground rules): the local seed holds only labelled synthetic shops. Every shop row, in
// every insert into public.shops, is `is_demo` and named "Demo …"; every web address is under the reserved `.example`
// domain; no email address uses a real domain. Real-looking data fails here before it can be mistaken for a listing.
const seed = readFileSync(new URL("../../supabase/seed.sql", import.meta.url), "utf8")

/** Every row of every `insert into public.shops … values …;` statement, one tuple per line. */
export const shopRows = (sql: string) =>
  [...sql.matchAll(/insert into public\.shops\b[\s\S]*?\bvalues\b([\s\S]*?);/g)].flatMap(
    ([, values]) => values!.split("\n").filter((line) => line.trimStart().startsWith("(")),
  )

/** Problems in seed SQL: real-looking shop names, rows not marked demo, web or email addresses on real domains. */
export function seedProblems(sql: string): string[] {
  const problems: string[] = []
  // The is_demo check reads each row's last value, so every shops insert must list is_demo last.
  for (const [, columns] of sql.matchAll(/insert into public\.shops\s*\(([^)]*)\)/g))
    if (!/\bis_demo\s*$/.test(columns!)) problems.push("a shops insert does not list is_demo last")
  for (const row of shopRows(sql)) {
    const [, name] = /^\s*\('[^']+', '[^']+', '([^']+)'/.exec(row) ?? []
    if (!name?.startsWith("Demo ")) problems.push(`shop name not labelled "Demo …": ${name ?? row}`)
    if (!/, true\)[,;]?\s*$/.test(row)) problems.push(`shop not marked is_demo: ${name ?? row}`)
  }
  for (const [url] of sql.matchAll(/https?:\/\/[^\s'"]+/g))
    if (!/^https?:\/\/[a-z0-9.-]+\.example(\/|$)/.test(url))
      problems.push(`web address outside .example: ${url}`)
  for (const [email] of sql.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g))
    if (!/\.(example|test)$/.test(email))
      problems.push(`email address with a real domain: ${email}`)
  return problems
}

describe("seed lint", () => {
  it("finds the D01–D22 shops in supabase/seed.sql", () => {
    expect(shopRows(seed).length).toBeGreaterThanOrEqual(22)
  })

  it("supabase/seed.sql holds only labelled synthetic data", () => {
    expect(seedProblems(seed)).toEqual([])
  })

  it("requires is_demo as the last column of every shops insert", () => {
    expect(
      seedProblems("insert into public.shops (id, is_demo, name) values\n  ('x', true, 'Demo X');"),
    ).toContain("a shops insert does not list is_demo last")
  })

  it("rejects real-looking names, domains and emails, in any shops insert and with any id", () => {
    const bad = `insert into public.shops (id, slug, name, is_demo) values
  ('e0000000-0000-4000-8000-000000000099', 'acme', 'Acme Printing', 'x', '9000', null, 'exact', 'https://acme.be', 'published', 'unclaimed', null, null, null, false);
-- info@acme.be`
    expect(seedProblems(`${seed}\n${bad}`)).toEqual([
      'shop name not labelled "Demo …": Acme Printing',
      "shop not marked is_demo: Acme Printing",
      "web address outside .example: https://acme.be",
      "email address with a real domain: info@acme.be",
    ])
  })
})
