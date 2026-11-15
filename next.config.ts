import type { NextConfig } from "next"

import { contactEmailProblem } from "./lib/contact"
import { demoModeProblem } from "./lib/demo-mode"
import { deploymentEnvProblems } from "./lib/deployment-env"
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
// Ticket 66: and everything else a deployment needs (TLS databases, long secrets, no operator settings, …).
const deploymentProblems = deploymentEnvProblems(process.env)
if (deploymentProblems.length)
  throw new Error(
    `This environment may not run as a deployment:\n- ${deploymentProblems.join("\n- ")}`,
  )

const nextConfig: NextConfig = {
  // Demo mode is a property of a build: inlined here, so every page of one build shows the demo ribbon, or none does
  // (ticket 04). Next.js has loaded .env.local before it reads this file.
  env: { DEMO_MODE: process.env.DEMO_MODE ?? "", CONTACT_EMAIL: process.env.CONTACT_EMAIL ?? "" },
  cacheComponents: true,
  // D-057 privacy: other sites (the tile host, a shop's website) learn the atlas's origin at most, never a page's path
  // or its search. Browsers default to this; set so that none does otherwise.
  // Ticket 64 (security verification): no page may be framed (clickjacking: the admin and owner pages above all), no
  // response sniffed, forms post to the atlas only, no plugins, a narrow permissions policy (location only for the
  // atlas's own "Use my location"), HTTPS remembered once served over it, and a page's window kept from others. A
  // script policy is not set here: Next.js's inline bootstrap needs nonces first (recorded in ticket 64). Routes that
  // serve files add their own stricter policy (`default-src 'none'; sandbox`).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Permissions-Policy",
            value: "geolocation=(self), camera=(), microphone=(), payment=(), usb=()",
          },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      // The routes that serve files set their own, stricter policy (`default-src 'none'; sandbox`): this one is not
      // added there, so theirs is the only one.
      {
        source: "/:path((?!media/|admin/claims/[^/]+/documents/).*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
    ]
  },
  partialPrefetching: true,
  // Ticket 50: Proxy buffers each request body it sees; an image upload (4 MB, lib/media) is the largest the atlas
  // takes, so nothing larger is held in memory (Next.js's default is 10 MB).
  experimental: { proxyClientMaxBodySize: "5mb" },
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
