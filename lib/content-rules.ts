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

/** Each sentence that breaks a rule, with the rule (the content lint test, and ticket 43's headlines). */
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
