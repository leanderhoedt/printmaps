import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { lint } from "../../lib/content-rules"

// Ticket 17: editorial content never uses the phrases COPY §12 and §9 rule out (lib/content-rules.ts).

const root = new URL("../../", import.meta.url)
const files = [
  ...readdirSync(new URL("content/pages/", root)).map((f) => `content/pages/${f}`),
  "content/prepta/owner-panel.md",
  ...readdirSync(new URL("messages/en/", root)).map((f) => `messages/en/${f}`),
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
