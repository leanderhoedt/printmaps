// Test helpers (FR-053.7): codes come from the app's own TOTP (lib/auth/totp.ts), so no external service is needed.
export { totp } from "../../lib/auth/totp"

/** U-ADMIN's fixture factor (registered by the seed step, ticket 84). A well-known example secret, local fixtures only. */
export const FIXTURE_TOTP_SECRET = "JBSWY3DPEHPK3PXP" // gitleaks:allow (public test fixture)
