import "server-only"

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { lexer, type Token, type Tokens } from "marked"

/*
 * Geo-expansion ticket 08 (ADR-0012 §10): docs/operations/CLAIM-EVIDENCE.md, shown on a claim's page: "## Every country",
 * then one "## <Name> (<CODE>)" section per country. The claim page renders them with the editorial Markdown format
 * (components/editorial/markdown.tsx), which refuses what it does not draw.
 */
export type EvidenceGuidance = { general: Token[]; countries: Map<string, Token[]> }

export function parseEvidenceGuidance(markdown: string): EvidenceGuidance {
  const general: Token[] = []
  const countries = new Map<string, Token[]>()
  let section: Token[] | null = null
  for (const token of lexer(markdown)) {
    if (token.type === "heading" && (token as Tokens.Heading).depth === 2) {
      const { text } = token as Tokens.Heading
      const code = /\(([A-Z]{2})\)$/.exec(text)?.[1]
      section = text === "Every country" ? general : code ? [] : null
      if (code) countries.set(code, section!)
    } else if (token.type !== "space") section?.push(token)
  }
  return { general, countries }
}

/** The claim page calls it at module scope, so a missing file fails `next build`. */
export const readEvidenceGuidance = () =>
  parseEvidenceGuidance(
    readFileSync(join(process.cwd(), "docs/operations/CLAIM-EVIDENCE.md"), "utf8"),
  )
