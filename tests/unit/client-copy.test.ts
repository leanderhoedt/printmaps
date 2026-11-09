import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// docs/06 JS budget: a client component, and any module it imports from the app, reads its own namespaces from
// messages/en/*.json, never the whole catalogue through lib/messages.ts, which would put every string of the site in
// its bundle. Server actions are references, not bundled, so they may.
const root = join(import.meta.dirname, "../..")
const sources = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(join(root, path)).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [path] : []
  })
const files = ["app", "components", "lib"].flatMap(sources)
const text = (path: string) => readFileSync(join(root, path), "utf8")
const directive = (path: string) =>
  text(path)
    .trimStart()
    .match(/^["']use (client|server)["']/)?.[1]
/** The app modules a file imports at run time (`@/…` paths, without `import type`). */
const imports = (path: string) =>
  [...text(path).matchAll(/^import (?!type )[^"']*?["']@\/([^"']+)["']/gm)].flatMap(([, spec]) =>
    ["", ".ts", ".tsx"]
      .map((ext) => `${spec}${ext}`)
      .filter((candidate) => files.includes(candidate)),
  )
const readsCatalogue = (path: string) => /from "@\/lib\/messages"/.test(text(path))

describe("client bundles and the message catalogue", () => {
  const clients = files.filter((path) => directive(path) === "client")

  it("finds the client components", () => {
    expect(clients.length).toBeGreaterThan(10)
  })

  it.each(clients)("%s and the app modules it imports read only their own namespaces", (client) => {
    const seen = new Set<string>()
    const offenders: string[] = []
    const walk = (path: string) => {
      if (seen.has(path) || directive(path) === "server") return
      seen.add(path)
      if (readsCatalogue(path)) offenders.push(path)
      imports(path).forEach(walk)
    }
    walk(client)
    expect(offenders).toEqual([])
  })
})
