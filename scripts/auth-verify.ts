// `pnpm auth:verify` (D-037, ticket 86, ADR-0008): probes a running site from outside, as an attacker would, and checks
// that no authentication or database endpoint is served, that opening a sign-in link spends nothing, and that public
// pages set no session. Locally against `pnpm dev` or `pnpm start`; for the hosted check (ticket 88), set
// AUTH_VERIFY_URL to the deployment's origin. It only reads; it never creates an account or sends mail. Behind Vercel's
// deployment protection (staging), VERCEL_AUTOMATION_BYPASS_SECRET passes it: sent in a header, never in a link, and
// only to an https origin.
const target = new URL(process.env.AUTH_VERIFY_URL || "http://localhost:3000")
const bypass =
  target.protocol === "https:" ? process.env.VERCEL_AUTOMATION_BYPASS_SECRET : undefined
const probe = (path: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers)
  if (bypass) headers.set("x-vercel-protection-bypass", bypass)
  return fetch(new URL(path, target), { redirect: "manual", ...init, headers })
}
const results: { check: string; ok: boolean; detail: string }[] = []
const record = (check: string, ok: boolean, detail: string) => results.push({ check, ok, detail })
const sessionCookie = (res: Response) =>
  res.headers.getSetCookie().some((c) => /^(__Secure-)?atlas\./.test(c))

// No Better Auth handler, no database API, no Supabase endpoint: each answers 404 and makes nothing.
for (const [method, path] of [
  ["POST", "/api/auth/sign-in/magic-link"],
  ["GET", "/api/auth/magic-link/verify?token=probe"],
  ["GET", "/api/auth/get-session"],
  ["POST", "/api/auth/sign-up/email"],
  ["POST", "/api/auth/sign-in/email"],
  ["GET", "/rest/v1/shops"],
  ["POST", "/auth/v1/otp"],
  ["POST", "/graphql/v1"],
] as const) {
  const res = await probe(path, {
    method,
    headers: { "content-type": "application/json" },
    body: method === "POST" ? JSON.stringify({ email: "probe@example.test" }) : undefined,
  })
  record(
    `${method} ${path} is not served`,
    res.status === 404 && !sessionCookie(res),
    `${res.status}`,
  )
}

// Opening a link (a mail scanner's GET) shows the confirm page and spends nothing.
const callback = await probe("/auth/callback?token=probeprobeprobeprobe&email=probe%40example.test")
record(
  "GET /auth/callback signs nobody in",
  callback.status === 200 && !sessionCookie(callback),
  `${callback.status}`,
)

// Public pages and the sign-in page set no session for a visitor.
for (const path of ["/", "/explore", "/login"]) {
  const res = await probe(path)
  record(`GET ${path} sets no session`, res.status === 200 && !sessionCookie(res), `${res.status}`)
}

// The admin area reveals nothing to a visitor.
const adminRes = await probe("/admin")
record("GET /admin answers a visitor 404", adminRes.status === 404, `${adminRes.status}`)

for (const r of results) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.check} (${r.detail})`)
const failed = results.filter((r) => !r.ok).length
console.log(`${results.length} checks against ${target.origin}, ${failed} failed.`)
process.exitCode = failed ? 1 : 0

export {} // a module, so top-level await is allowed
