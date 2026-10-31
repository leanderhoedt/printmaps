import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Ticket 17: editorial content never uses the phrases COPY §12 ("Never say") and §9 (PREPTA wording) rule out.
// "Not independently checked" stays allowed: it is the canonical evidence tooltip (spec §6, COPY §12).
const NEVER = [
  /#1 printer marketplace/i,
  /\bevery print shop\b/i,
  /\bverified quality\b/i,
  /\binstant quotes?\b/i,
  /\bpowered by (AI|PREPTA)\b/i,
  /\btrusted partners?\b/i,
  /\bbest printers?\b/i,
  /\bsponsored by\b/i,
  /\bverified by PREPTA\b/i,
  /\bPREPTA customers?\b/i,
]

/** Each sentence that breaks a rule, with the rule. */
export function lint(text: string): string[] {
  const problems: string[] = []
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const rule of NEVER)
      if (rule.test(sentence)) problems.push(`${rule.source}: ${sentence.trim()}`)
    if (/\bindependen(t|tly|ce)\b/i.test(sentence.replace(/not independently checked/gi, "")))
      problems.push(`independent as a claim: ${sentence.trim()}`)
    if (/\bPREPTA\b/.test(sentence) && /\bpartner/i.test(sentence))
      problems.push(`PREPTA as a partner: ${sentence.trim()}`)
  }
  return problems
}

const root = new URL("../../", import.meta.url)
const files = [
  ...readdirSync(new URL("content/pages/", root)).map((f) => `content/pages/${f}`),
  "messages/en.json",
]

describe("content lint (COPY §9, §12)", () => {
  it.each(files)("%s says nothing COPY rules out", (file) => {
    expect(lint(readFileSync(new URL(file, root), "utf8"))).toEqual([])
  })

  it("catches each ruled-out phrase, and allows the evidence tooltip", () => {
    const bad = [
      "We are the #1 printer marketplace.",
      "Every print shop in Belgium is here.",
      "Verified quality, guaranteed.",
      "Get instant quotes.",
      "Powered by PREPTA.",
      "Our trusted partners.",
      "The best printers in Ghent.",
      "Sponsored by PREPTA.",
      "Verified by PREPTA.",
      "Offers for PREPTA customers.",
      "An independent directory.",
      "Our independence is guaranteed.",
      "PREPTA is our partner.",
    ]
    for (const sentence of bad) expect(lint(sentence), sentence).not.toEqual([])
    expect(
      lint(
        "The shop's representative reported this. Not independently checked. The shop arranges this through a partner.",
      ),
    ).toEqual([])
  })
})
