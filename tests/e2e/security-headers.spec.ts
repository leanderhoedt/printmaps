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

// Ticket 64 (owner 2026-11-18, "Finalize CSP"): the full policy is on every page. That the pages run under it without a
// violation is checked for every page of every test (the noCspViolation fixture in fixtures.ts); here, the directives.
test("every page carries the full content security policy", async ({ request }, info) => {
  once(info)
  for (const path of [
    "/",
    "/explore?place=ghent",
    "/shops/demo-print-house-01",
    "/login",
    "/admin",
  ]) {
    const csp = (await request.get(path)).headers()["content-security-policy"] ?? ""
    for (const directive of [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
      "script-src-attr 'none'", // N-1 (2026-11-19): no inline event handlers
      "connect-src 'self'",
      "frame-src https://challenges.cloudflare.com",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ])
      expect(csp, path).toContain(directive)
    expect(csp, path).not.toContain("unsafe-eval")
  }
})

// N-1 (owner 2026-11-19, "do not accept broad unsafe inline execution without a concrete and bounded justification"):
// the policy refuses event-handler attributes, the commonest shape of injected markup. Injected here on purpose, in a
// context of its own (the fixtures fail a test on any violation; here one is the expected answer).
test("an injected event-handler attribute does not run", async ({ browser }, info) => {
  once(info)
  const context = await browser.newContext()
  await context.route(
    (url) => !["localhost", "127.0.0.1"].includes(url.hostname),
    (route) => route.abort("blockedbyclient"),
  )
  const page = await context.newPage()
  await page.goto("/about")
  const directive = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (e) => resolve(e.effectiveDirective))
        setTimeout(() => resolve("no violation within 5 s"), 5_000)
        const img = document.createElement("img")
        img.setAttribute("onerror", "window.__injected = true")
        img.src = "/no-such-image.png"
        document.body.append(img)
      }),
  )
  expect(directive).toBe("script-src-attr")
  expect(await page.evaluate(() => (window as { __injected?: boolean }).__injected)).toBeUndefined()
  await context.close()
})
