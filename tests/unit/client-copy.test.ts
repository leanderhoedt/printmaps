import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

// docs/06 JS budget: a client component, and every module it reaches (static, relative, re-exported or dynamic
// imports, resolved by the TypeScript compiler), reads its own namespaces from messages/en/*.json, never the whole
// catalogue through lib/messages.ts, which would put every string of the site in its bundle. Server actions are
// references, not bundled, so they may.
const root = join(import.meta.dirname, "../..")
const CATALOGUE = join(root, "lib/messages.ts")
const sources = (dir: string): string[] =>
  readdirSync(join(root, dir)).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(join(root, path)).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) ? [join(root, path)] : []
  })
const options: ts.CompilerOptions = {
  baseUrl: root,
  paths: { "@/*": ["./*"] },
  jsx: ts.JsxEmit.Preserve,
  allowImportingTsExtensions: true,
  resolveJsonModule: true,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
}
const text = (path: string) => readFileSync(path, "utf8")
const directive = (path: string) =>
  text(path)
    .trimStart()
    .match(/^["']use (client|server)["']/)?.[1]
/** The modules a file imports at run time: imports, `export … from` and `import()`, resolved; never `import type`. */
function imports(path: string) {
  const specs: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly) {
      const bindings = node.importClause?.namedBindings
      const allTypes =
        !node.importClause?.name &&
        bindings &&
        ts.isNamedImports(bindings) &&
        bindings.elements.length > 0 &&
        bindings.elements.every((e) => e.isTypeOnly)
      if (!allTypes) specs.push((node.moduleSpecifier as ts.StringLiteral).text)
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && !node.isTypeOnly)
      specs.push((node.moduleSpecifier as ts.StringLiteral).text)
    else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      specs.push(node.arguments[0].text)
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile(path, text(path), ts.ScriptTarget.Latest, true))
  return specs
    .map(
      (spec) => ts.resolveModuleName(spec, path, options, ts.sys).resolvedModule?.resolvedFileName,
    )
    .filter((resolved): resolved is string => !!resolved && !resolved.includes("node_modules"))
}

describe("client bundles and the message catalogue", () => {
  const clients = ["app", "components", "lib"]
    .flatMap(sources)
    .filter((path) => directive(path) === "client")

  it("finds the client components", () => {
    expect(clients.length).toBeGreaterThan(10)
  })

  it.each(clients.map((path) => path.slice(root.length + 1)))(
    "%s and every module it reaches read only their own namespaces",
    (client) => {
      const seen = new Set<string>()
      const offenders: string[] = []
      const walk = (path: string) => {
        if (seen.has(path) || /\.json$/.test(path) || directive(path) === "server") return
        seen.add(path)
        for (const target of imports(path))
          if (target === CATALOGUE) offenders.push(path.slice(root.length + 1))
          else walk(target)
      }
      walk(join(root, client))
      expect(offenders).toEqual([])
    },
  )
})
