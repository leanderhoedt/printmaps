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
    "/admin/claims/00000000-0000-4000-8000-000000000000", // a claim review page keeps the page policy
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
  // The file routes keep only their own policy (none at all on a 404), never this page policy.
  for (const path of [
    "/media/00000000-0000-4000-8000-000000000000-480.webp",
    "/admin/claims/00000000-0000-4000-8000-000000000000/documents/00000000-0000-4000-8000-000000000001",
  ]) {
    const file = await request.get(path)
    expect(file.status(), path).toBe(404)
    expect(file.headers()["content-security-policy"], path).toBeUndefined()
    expect(file.headers()["x-frame-options"], path).toBe("DENY")
  }
})

// Ticket 64 (owner 2026-11-18, "Finalize CSP"): a full policy on every page, and the pages run under it: the map, its
// worker and tiles, the profile's mini map, the sign-in page's Turnstile and the staff pages raise no violation.
test("every page runs under the content security policy without a violation", async ({
  page,
}, info) => {
  once(info)
  await page.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { __csp: string[] }).__csp = seen
    document.addEventListener("securitypolicyviolation", (e) =>
      seen.push(`${e.effectiveDirective} ${e.blockedURI}`),
    )
  })
  for (const [path, ready] of [
    ["/", "main"],
    ["/explore?place=ghent", ".atlas-map[data-state='ready']"],
    ["/shops/demo-print-house-01", "main"],
    ["/login", "main"],
    ["/admin", "main"],
  ] as const) {
    const response = await page.goto(path)
    const csp = (await response!.allHeaders())["content-security-policy"] ?? ""
    for (const directive of [
      "default-src 'self'",
      "script-src 'self'",
      "object-src 'none'",
      "worker-src 'self' blob:",
    ])
      expect(csp, path).toContain(directive)
    await page.locator(ready).first().waitFor()
    await page.waitForLoadState("networkidle")
    expect(
      await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp),
      path,
    ).toEqual([])
  }
})
