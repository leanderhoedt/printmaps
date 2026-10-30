import { existsSync } from "node:fs"
import { defineConfig } from "vitest/config"

// Integration tests run against the local Supabase stack (`pnpm db:start && pnpm db:reset && pnpm db:env`).
// CI sets the same variables directly instead of .env.local.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")

export default defineConfig({
  test: { include: ["tests/integration/**/*.test.ts"], fileParallelism: false },
})
