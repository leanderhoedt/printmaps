import en from "@/messages/en.json"

/**
 * The interface copy, one catalogue per language (spec §0.4). docs/brand/COPY.md is the source; English only until
 * Dutch and French arrive (ticket 74). Components read strings from here, never literals (a unit test checks the chrome).
 */
export const messages = en

/** Fills `{name}` placeholders with values: `format("{n} of {m}", { n: 1, m: 5 })` → "1 of 5". */
export const format = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  )

/** Splits a template at `{name}`, so a component can put an element (a link, say) in its place. */
export function around(template: string, name: string): [before: string, after: string] {
  const [before = "", after = ""] = template.split(`{${name}}`)
  return [before, after]
}
