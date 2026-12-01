import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

// Ticket 64, gap test G4 (docs/05 threat T4, SSRF): server code reaches out only from these files, each to an address
// that comes from configuration, never from a user. A new outbound call fails this test until it is reviewed and,
// if it could reach a user-supplied URL, given an egress filter.
const REVIEWED = {
  "lib/auth/captcha.ts": "Turnstile's siteverify (fixed URL)",
  "lib/mail/transport.ts": "the configured SMTP server (SMTP_HOST)",
  "lib/media/r2.ts": "the configured R2 endpoint",
  "lib/malware-scan.ts": "the configured ClamAV daemon (CLAMD_URL, tcp:// only)",
  "proxy.ts": "the atlas's own site URL",
  // In the browser, to the atlas's own routes only (relative URLs): no server egress, listed so a new one is seen.
  "components/activity/activity-beacon.tsx": "browser: /api/activity (sendBeacon)",
  "components/discovery/atlas-map.tsx": "browser: /map/places.geojson and world-labels.geojson",
  "components/discovery/filter-form.tsx": "browser: /api/shops",
  "components/discovery/search-form.tsx": "browser: /api/search/suggest",
  "components/media/media-upload-form.tsx": "browser: the form's own upload route",
}
const OUTBOUND =
  /\bfetch\(|\bsendBeacon(\?\.)?\(|new (WebSocket|EventSource|XMLHttpRequest)\b|(from |import\(|require\()["'](node:)?(net|tls|http|https|http2|dgram)["']|(from |require\()["'](undici|axios|got|node-fetch|nodemailer|ws)["']/

const files = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => path.join(dir, f))

describe("server egress (G4)", () => {
  it("only the reviewed files make outbound calls", () => {
    const calling = [...files("lib"), ...files("app"), ...files("components"), "proxy.ts"]
      .filter((f) => OUTBOUND.test(readFileSync(f, "utf8")))
      .sort()
    expect(calling).toEqual(Object.keys(REVIEWED).sort())
  })
})
