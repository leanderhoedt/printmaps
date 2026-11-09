import { bindings, defineConfig } from "cf/config"

// D-057 (docs/operations/MAP-TILES.md): the atlas's tile Worker and its R2 bucket, both named for Print Shop Atlas only.
// Deploying needs the owner's Print Shop Atlas Cloudflare account and the tiles domain (both blocked, D-057); `cf dev`
// runs it locally against a local bucket. No per-request logs: Workers metrics (requests, errors, status codes) are
// enough to watch it, and a log would hold visitors' addresses.
export default defineConfig({
  worker: {
    name: "print-shop-atlas-tiles",
    entrypoint: "./index.ts",
    compatibilityDate: "2026-10-26",
    // The tiles domain (tiles.<atlas domain>) is added with the domain decision; the edge cache works only there.
    workersDev: false,
    observability: { enabled: false },
    bindings: {
      TILES: bindings.r2({ name: "print-shop-atlas-tiles" }),
      ALLOWED_ORIGINS: bindings.text(process.env.TILES_ALLOWED_ORIGINS ?? "http://localhost:3000"),
    },
  },
})
