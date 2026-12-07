import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Ticket 02: `.env.example` names every variable docs/03 "Config and environment" lists and every variable the code
// reads; the README names them too; and no value is filled in except the local defaults below.
const root = new URL("../../", import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), "utf8")
const example = read(".env.example")
const declared = new Map(
  [...example.matchAll(/^([A-Z0-9_]+)=(.*)$/gm)].map(([, name, value]) => [name!, value!]),
)

const LOCAL_DEFAULTS = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  DEMO_MODE: "false",
}
const TEST_ONLY = new Set([
  "R2_TEST_ENDPOINT", // tests/integration/r2-store.test.ts: the local S3-compatible store, or R2 at the hosted gate
  "R2_TEST_REGION",
  "R2_TEST_ACCESS_KEY_ID",
  "R2_TEST_SECRET_ACCESS_KEY",
  "R2_TEST_MEDIA_BUCKET",
  "R2_TEST_EVIDENCE_BUCKET",
  "MEDIA_EVIDENCE",
  "SOCIAL_EVIDENCE",
  "OG_EVIDENCE", // tests/integration/og.test.ts: the previews for the visual review
  "PROFILE_EVIDENCE",
  "PROFILE09_EVIDENCE",
  "STACK_EVIDENCE",
  "CHROME_EVIDENCE",
  "LANDING_EVIDENCE",
  "LANDSCAPE_EVIDENCE",
  "NODE_OPTIONS", // playwright.config.ts keeps the shell's own Node options for the publishing server (ticket 102)
  "PW_FIREFOX_VARIANT", // playwright.config.ts: how the Firefox project gets WebGL on the Linux runner (e2e-subset.yml)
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
    // NODE_ENV is the runtime's own (Next.js sets it), never configured: next.config.ts reads it for the dev-only
    // script policy (ticket 64).
    const missing = [...readInCode].filter(
      (name) => name !== "NODE_ENV" && !declared.has(name) && !TEST_ONLY.has(name),
    )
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

// Ticket 87 (D-044, ADR-0008): Supabase is gone; nothing installed, imported or configured depends on it.
describe("no Supabase dependency", () => {
  it("installs no Supabase package, imports none and names no Supabase variable", () => {
    const pkg = JSON.parse(read("package.json")) as Record<string, Record<string, string>>
    const installed = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    expect(installed.filter((name) => /supabase/i.test(name))).toEqual([])
    expect(
      sources.filter((file) => /from ["']@supabase\/|import\(["']@supabase\//.test(read(file))),
    ).toEqual([])
    expect([...declared.keys(), ...readInCode].filter((name) => name.includes("SUPABASE"))).toEqual(
      [],
    )
  })
})
