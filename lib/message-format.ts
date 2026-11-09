// The catalogue's placeholder helpers (lib/messages.ts), with no strings of their own, so client components can use
// them without bundling the catalogue.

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
