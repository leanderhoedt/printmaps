// The team's contact address (ticket 60, FR-002). No imports but the demo switch: next.config.ts loads this file.
import { isDemoMode, isLocal } from "./demo-mode"

const ADDRESS = /^[^@\s]+@[^@\s]+\.[^@\s.]+$/

/**
 * Why this environment may not build, or null: a build for any deployment (a site that is not local) needs
 * CONTACT_EMAIL (FR-002). A local build, the labelled demo included, may go without one: /contact then says so.
 */
export function contactEmailProblem(env: Record<string, string | undefined>): string | null {
  if (isDemoMode(env.DEMO_MODE) || isLocal(env.NEXT_PUBLIC_SITE_URL)) return null
  return ADDRESS.test(env.CONTACT_EMAIL ?? "")
    ? null
    : "CONTACT_EMAIL must hold the team's contact address (FR-002): a build for any deployment needs it."
}
