import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 64 (security verification; finding F1 of docs/review/SECURITY-VERIFICATION-2026-11-15.md): every page, public
// or staff, refuses to be framed and carries the same baseline headers, whatever its status.
const BASELINE = {
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
}

test("every page refuses framing and sniffing, and posts forms to the atlas only", async ({
  request,
}, info) => {
  once(info)
  for (const path of [
    "/",
    "/explore?place=ghent",
    "/shops/demo-print-house-01",
    "/login",
    "/admin",
    "/dashboard",
    "/no-such-page",
    "/api/shops?place=ghent",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 })
    const headers = response.headers()
    expect(headers, path).toMatchObject(BASELINE)
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'")
    expect(headers["content-security-policy"], path).toContain("form-action 'self'")
    expect(headers["permissions-policy"], path).toContain("camera=()")
    expect(headers["strict-transport-security"], path).toMatch(/^max-age=\d+/)
  }
  // A file route keeps only its own policy (none at all on its 404), never this page policy.
  const file = await request.get("/media/00000000-0000-4000-8000-000000000000-480.webp")
  expect(file.status()).toBe(404)
  expect(file.headers()["content-security-policy"]).toBeUndefined()
  expect(file.headers()["x-frame-options"]).toBe("DENY")
})
