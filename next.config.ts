import type { NextConfig } from "next"

import { demoModeProblem } from "./lib/demo-mode"

// Ticket 06 (FR-050): a build or server with demo data refuses to start unless both the site and the database are
// local. Next.js has loaded .env.local before it reads this file.
const demoProblem = demoModeProblem(process.env)
if (demoProblem) throw new Error(demoProblem)

const nextConfig: NextConfig = {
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
