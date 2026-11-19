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

// Ticket 64 (owner 2026-11-18, "Finalize CSP"; D-077): the page policy. Scripts only from the atlas itself and
// Turnstile; the map's tiles from the configured provider's origin (a TileJSON that lists another host needs it added
// here: LAUNCH-CHECKLIST C); MapLibre's worker from a blob. Inline scripts stay allowed ('unsafe-inline'): Next.js's
// inline bootstrap needs that or a per-request nonce, and nonces require dynamic rendering of every page, which gives up
// Partial Prerendering (cacheComponents); SRI covers only the script files (tested, R-CSP). So script-src does not stop
// an injected inline script element: React's escaping does. Event-handler attributes are refused outright
// (`script-src-attr 'none'`, N-1 of 2026-11-19): React never writes them, so an injected `onerror=` cannot run. The
// options compared and the residual risk: docs/review/evidence/64-csp/CSP-OPTIONS-2026-11-19.md.
const originOf = (url: string | undefined) => {
  try {
    return url ? new URL(url).origin : null
  } catch {
    return null
  }
}
const TURNSTILE = "https://challenges.cloudflare.com"
const mapOrigins = [process.env.NEXT_PUBLIC_MAP_TILES_URL, process.env.NEXT_PUBLIC_MAP_STYLE_URL]
  .map(originOf)
  .filter((o): o is string => o !== null)
const contentSecurityPolicy = [
  "default-src 'self'",
  // React's development build evaluates code; production never does.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""} ${TURNSTILE}`,
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  ["connect-src 'self'", ...new Set(mapOrigins)].join(" "),
  `frame-src ${TURNSTILE}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://")
    ? ["upgrade-insecure-requests"]
    : []),
].join("; ")

const nextConfig: NextConfig = {
  // Demo mode is a property of a build: inlined here, so every page of one build shows the demo ribbon, or none does
  // (ticket 04). Next.js has loaded .env.local before it reads this file.
  env: { DEMO_MODE: process.env.DEMO_MODE ?? "", CONTACT_EMAIL: process.env.CONTACT_EMAIL ?? "" },
  cacheComponents: true,
  // D-057 privacy: other sites (the tile host, a shop's website) learn the atlas's origin at most, never a page's path
  // or its search. Browsers default to this; set so that none does otherwise.
  // Ticket 64 (security verification): no page may be framed (clickjacking: the admin and owner pages above all), no
  // response sniffed, forms post to the atlas only, no plugins, a narrow permissions policy (location only for the
  // atlas's own "Use my location"), HTTPS remembered once served over it, a page's window kept from others, and the
  // content policy above. Routes that serve files add their own stricter policy (`default-src 'none'; sandbox`).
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
      // The public media route and the claim-document route set their own, stricter policy (`default-src 'none';
      // sandbox`) and get only theirs; the private file routes get both (the stricter one still applies).
      {
        source: "/:path((?!media/|admin/claims/[^/]+/documents/).*)",
        headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }],
      },
    ]
  },
  partialPrefetching: true,
  // Ticket 50: Proxy buffers each request body it sees; an image upload (4 MB, lib/media) is the largest the atlas
  // takes, so nothing larger is held in memory (Next.js's default is 10 MB).
  experimental: {
    proxyClientMaxBodySize: "5mb",
    // A production build always starts from nothing: twice (2026-11-18 and 2026-11-19) a cached build served the
    // previous app/globals.css with the new components' classes, so a test or a Lighthouse run measured CSS that was not
    // the tree's. A cold build compiles in seconds here.
    turbopackFileSystemCacheForBuild: false,
  },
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
