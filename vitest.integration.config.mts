import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// Integration tests run against the local Supabase stack (`pnpm db:start && pnpm db:reset && pnpm db:env`) or, for
// Proxy, against local sockets. CI sets the same variables directly instead of .env.local.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // Server-only modules load in tests as on the server (the marker package's react-server export).
      "server-only": fileURLToPath(new URL("node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["tests/integration/next-globals.ts"],
    fileParallelism: false,
  },
})
