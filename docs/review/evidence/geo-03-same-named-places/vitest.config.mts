import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

// The 250,000-place benchmark (geo-expansion ticket 03): `pnpm exec vitest run --config
// docs/review/evidence/geo-03-same-named-places/vitest.config.mts`. It runs the app's own modules against a scratch database
// on the local Docker stack, which it creates; it reads no .env file.
const root = fileURLToPath(new URL("../../../..", import.meta.url))

export default defineConfig({
  root,
  resolve: {
    alias: {
      "@": root,
      "server-only": fileURLToPath(
        new URL("../../../../node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    include: ["docs/review/evidence/geo-03-same-named-places/bench.test.ts"],
    testTimeout: 1_800_000,
    hookTimeout: 1_800_000,
  },
})
