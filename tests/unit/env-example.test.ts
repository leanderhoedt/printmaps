import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Ticket 02: `.env.example` names every variable docs/03 "Config and environment" lists and every variable the code
// reads; the README names them too; and no value is filled in except the three local defaults below.
const root = new URL("../../", import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), "utf8")
const example = read(".env.example")
const declared = new Map(
  [...example.matchAll(/^([A-Z0-9_]+)=(.*)$/gm)].map(([, name, value]) => [name!, value!]),
)

const LOCAL_DEFAULTS = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  DEMO_MODE: "false",
}
const TEST_ONLY = new Set([
  "PROFILE_EVIDENCE",
  "PROFILE09_EVIDENCE",
  "STACK_EVIDENCE",
  "CHROME_EVIDENCE",
]) // Playwright evidence screenshot switches
const sources = [
  ...["app", "components", "lib", "scripts", "tests"].flatMap((dir) =>
    (readdirSync(new URL(`${dir}/`, root), { recursive: true }) as string[])
      .filter((f) => /\.(ts|tsx|mjs)$/.test(f))
      .map((f) => `${dir}/${f}`),
  ),
  ...readdirSync(root).filter((f) => /\.(ts|mts|mjs)$/.test(f)), // proxy.ts and the root configs
]
// The dot and bracket forms of process.env, and names destructured from it.
const readInCode = new Set(
  sources.flatMap((file) => {
    const code = read(file)
    return [
      ...[...code.matchAll(/process\.env(?:\.|\[["'])([A-Z0-9_]+)/g)].map((m) => m[1]!),
      ...[...code.matchAll(/\{([^}]*)\}\s*=\s*process\.env\b/g)].flatMap((m) =>
        m[1]!.split(",").map((part) => part.split(":")[0]!.trim()),
      ),
    ]
  }),
)

describe(".env.example", () => {
  it("names every variable the code reads", () => {
    const missing = [...readInCode].filter((name) => !declared.has(name) && !TEST_ONLY.has(name))
    expect(missing).toEqual([])
  })

  it("names every variable docs/03 lists, and the README names them all", () => {
    const section = read("docs/03-ARCHITECTURE.md")
      .split("## Config and environment")[1]!
      .split("\n## ")[0]!
    const documented = [...section.matchAll(/`([A-Z][A-Z0-9_]{2,})[`=]/g)].map((m) => m[1]!)
    expect(documented).toContain("DEMO_MODE")
    expect(documented.filter((name) => !declared.has(name))).toEqual([])
    const readme = read("README.md")
    expect([...declared.keys()].filter((name) => !readme.includes(`\`${name}\``))).toEqual([])
  })

  it("fills in no value except the local defaults", () => {
    const filled = [...declared].filter(
      ([name, value]) => value !== "" && !(name in LOCAL_DEFAULTS),
    )
    expect(filled).toEqual([])
    for (const [name, value] of Object.entries(LOCAL_DEFAULTS))
      expect(declared.get(name)).toBe(value)
  })
})
