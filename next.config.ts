import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  /* config options here */
  // Demo mode is a property of a build: inlined here, so every page of one build shows the demo ribbon, or none does
  // (ticket 04). Next.js has loaded .env.local before it reads this file.
  env: { DEMO_MODE: process.env.DEMO_MODE ?? "" },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
