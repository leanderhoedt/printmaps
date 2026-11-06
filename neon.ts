import { defineConfig } from "@neon/config/v1"

// The Neon CLI's policy for project `print-maps` (`neon config plan` / `neon config apply`; ticket 88,
// docs/review/NEON-CUTOVER.md). Operator tooling only: the app and CI never read it and need no Neon session.
export default defineConfig({
  // Neon Managed Auth stays off: sign-in is self-hosted Better Auth (D-044, ADR-0008).
  auth: false,
  branch: (branch) => {
    // A new throwaway branch (`neon checkout <name>`, e.g. one per preview) expires after 7 days. The default branch
    // and long-lived branches such as `dev`, created with `neon branches create`, keep the project defaults.
    if (!branch.isDefault && !branch.exists) return { ttl: "7d" }
    return {}
  },
})
