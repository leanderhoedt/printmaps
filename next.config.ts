import type { NextConfig } from "next"

import { contactEmailProblem } from "./lib/contact"
import { demoModeProblem } from "./lib/demo-mode"
import { basemapProblem } from "./lib/map/basemap-config"

// Ticket 06 (FR-050): a build or server with demo data refuses to start unless both the site and the database are
// local. Next.js has loaded .env.local before it reads this file.
const demoProblem = demoModeProblem(process.env)
if (demoProblem) throw new Error(demoProblem)
// Ticket 60 (FR-002): and a deployment's build needs the contact address, shown on /contact and the legal pages.
const contactProblem = contactEmailProblem(process.env)
if (contactProblem) throw new Error(contactProblem)
// Ticket 22 (FR-009, D-057): and street tiles, or its map is blank at street zoom.
const mapProblem = basemapProblem(process.env)
if (mapProblem) throw new Error(mapProblem)

const nextConfig: NextConfig = {
  // Demo mode is a property of a build: inlined here, so every page of one build shows the demo ribbon, or none does
  // (ticket 04). Next.js has loaded .env.local before it reads this file.
  env: { DEMO_MODE: process.env.DEMO_MODE ?? "", CONTACT_EMAIL: process.env.CONTACT_EMAIL ?? "" },
  cacheComponents: true,
  // D-057 privacy: other sites (the tile host, a shop's website) learn the atlas's origin at most, never a page's path
  // or its search. Browsers default to this; set so that none does otherwise.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
    ]
  },
  partialPrefetching: true,
  // Ticket 50: an image upload is up to 4 MB (lib/media/process.ts), with its form fields; every other action stays
  // far below this (the CSV import keeps under 1 MB, lib/imports/fields.ts).
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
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
