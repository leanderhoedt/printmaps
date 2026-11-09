// The team's contact address (ticket 60, FR-002). No imports but the demo switch: next.config.ts loads this file.
import { isDemoMode } from "./demo-mode"

const ADDRESS = /^[^@\s]+@[^@\s]+\.[^@\s.]+$/

/**
 * Why this environment may not build, or null: a build for any deployment needs CONTACT_EMAIL (FR-002). Only the
 * labelled local demo (DEMO_MODE=true, which itself refuses a non-local site or database) may build without one.
 */
export function contactEmailProblem(env: Record<string, string | undefined>): string | null {
  if (isDemoMode(env.DEMO_MODE)) return null
  return ADDRESS.test(env.CONTACT_EMAIL ?? "")
    ? null
    : "CONTACT_EMAIL must hold the team's contact address (FR-002): a build for any deployment needs it."
}
