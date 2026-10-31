// D-037 hosted verification (owner, 2026-10-31; docs/AUTH.md "Hosted verification"). Probes Supabase Auth over plain
// HTTP, as any client on the internet can, and prints PASS, FAIL or SKIP per check; it exits 1 when anything fails.
// What it probes: the public settings; /signup, /otp (with and without account creation), /token with a password,
// /recover, /resend and /magiclink for a known and an unknown address, with no CAPTCHA token, a malformed one,
// Cloudflare's test dummy token and (hosted) a real token from the public /login widget; and the admin API with the
// anon key and (hosted) a signed-in user's token. It prints no key.
// Safety: it refuses to probe a project whose public settings allow sign-up or any provider, because there the probes
// could create accounts or send mail. A hosted run must say so (AUTH_VERIFY_TARGET=hosted) and supply every input;
// nothing falls back to local values.
//
//   pnpm auth:verify                       the local stack (.env.local)
//   AUTH_VERIFY_TARGET=hosted AUTH_VERIFY_URL=… AUTH_VERIFY_ANON_KEY=… AUTH_VERIFY_KNOWN_EMAIL=… \
//     AUTH_VERIFY_FOREIGN_TOKEN=… AUTH_VERIFY_USER_TOKEN=… pnpm auth:verify

const env = (name: string) => process.env[name] || undefined // an empty value counts as unset
const target = env("AUTH_VERIFY_TARGET") ?? "local"
const hosted = target === "hosted"
const url = (hosted ? env("AUTH_VERIFY_URL") : env("NEXT_PUBLIC_SUPABASE_URL"))?.replace(/\/$/, "")
const key = hosted ? env("AUTH_VERIFY_ANON_KEY") : env("NEXT_PUBLIC_SUPABASE_ANON_KEY")
const known = hosted ? env("AUTH_VERIFY_KNOWN_EMAIL") : "u-owner1@fixtures.example.test"
const foreign = env("AUTH_VERIFY_FOREIGN_TOKEN")
const userToken = env("AUTH_VERIFY_USER_TOKEN")
const unknown = `auth-verify-${Date.now()}@example.test`
// The token Cloudflare's test site keys produce; a real secret, and the always-fail test secret, refuse it.
const DUMMY_TOKEN = "XXXX.DUMMY.TOKEN.XXXX"

type Answer = { status: number; code: string }
const results: { verdict: "PASS" | "FAIL" | "SKIP"; check: string; detail: string }[] = []
const report = (ok: boolean, check: string, detail: string) =>
  results.push({ verdict: ok ? "PASS" : "FAIL", check, detail })

async function call(path: string, body?: object, bearer = key): Promise<Answer> {
  const response = await fetch(`${url}/auth/v1${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      apikey: key!,
      authorization: `Bearer ${bearer}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  })
  const json = (await response.json().catch(() => ({}))) as {
    error_code?: string
    code?: string | number
  }
  return { status: response.status, code: String(json.error_code ?? json.code ?? "") }
}

const password = "Auth-verify-" + "x".repeat(12) // gitleaks:allow (a probe value, never a real credential)
const probes: Record<string, (email: string, security: object) => Promise<Answer>> = {
  signup: (email, security) => call("/signup", { email, password, ...security }),
  "otp (no new account)": (email, security) =>
    call("/otp", { email, create_user: false, ...security }),
  "otp (new account)": (email, security) => call("/otp", { email, create_user: true, ...security }),
  "password sign-in": (email, security) =>
    call("/token?grant_type=password", { email, password, ...security }),
  recover: (email, security) => call("/recover", { email, ...security }),
  resend: (email, security) => call("/resend", { type: "signup", email, ...security }),
  magiclink: (email, security) => call("/magiclink", { email, ...security }),
}

/** Every endpoint, for a known and an unknown address: both must be refused by the CAPTCHA. */
async function refusedAll(label: string, token: string | undefined) {
  const security = token === undefined ? {} : { gotrue_meta_security: { captcha_token: token } }
  for (const [name, probe] of Object.entries(probes)) {
    const [a, b] = [await probe(known!, security), await probe(unknown, security)]
    report(
      a.code === "captcha_failed" && b.code === "captcha_failed",
      `${label}: ${name}`,
      `known ${a.status} ${a.code} · unknown ${b.status} ${b.code}`,
    )
  }
}

function finish(note?: string): never {
  for (const { verdict, check, detail } of results)
    console.log(`${verdict.padEnd(4)} ${check} — ${detail}`)
  const failed = results.filter((r) => r.verdict === "FAIL").length
  console.log(`\n${results.length} checks: ${failed} failed${note ? ` (${note})` : ""}`)
  console.log(
    "Not checked here: which CAPTCHA secret is set and whether the send-email hook is on (dashboard, docs/AUTH.md).",
  )
  process.exit(failed ? 1 : 0)
}

async function main() {
  if (!["local", "hosted"].includes(target))
    throw new Error("AUTH_VERIFY_TARGET is local or hosted.")
  const required = hosted
    ? [
        "AUTH_VERIFY_URL",
        "AUTH_VERIFY_ANON_KEY",
        "AUTH_VERIFY_KNOWN_EMAIL",
        "AUTH_VERIFY_FOREIGN_TOKEN",
        "AUTH_VERIFY_USER_TOKEN",
      ]
    : ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]
  const missing = required.filter((name) => !env(name))
  if (missing.length) throw new Error(`Set ${missing.join(", ")}.`)
  const host = new URL(url!).hostname
  if (!hosted && !["127.0.0.1", "localhost"].includes(host))
    throw new Error(
      `${host} is not the local stack: set AUTH_VERIFY_TARGET=hosted and the hosted inputs.`,
    )
  console.log(`Auth verification against ${host} (${target})`)

  // 1. Preflight: the settings the server publishes. Probing a project that allows sign-up could create accounts.
  const settings = (await (
    await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key! },
      signal: AbortSignal.timeout(10_000),
    })
  ).json()) as { disable_signup?: boolean; external?: Record<string, boolean> }
  const providers = Object.entries(settings.external ?? {})
    .filter(([, on]) => on)
    .map(([provider]) => provider)
  report(
    settings.disable_signup === true,
    "settings: public sign-up off",
    `disable_signup=${settings.disable_signup}`,
  )
  report(
    providers.length === 0,
    "settings: no public provider (email, phone, OAuth, anonymous)",
    providers.join(", ") || "none on",
  )
  if (results.some((r) => r.verdict === "FAIL")) finish("preflight failed: nothing was probed")

  // 2. The CAPTCHA-protected endpoints refuse every request: no token, a malformed one, the test dummy token and, on the
  // hosted project, a real token from the public /login widget.
  await refusedAll("missing token", undefined)
  await refusedAll("malformed token", "not-a-token")
  await refusedAll("test dummy token", DUMMY_TOKEN)
  if (foreign) await refusedAll("public /login widget token", foreign)
  else
    results.push({
      verdict: "SKIP",
      check: "public /login widget token",
      detail: "local: no real widget token",
    })

  // 3. Privileged functions: the admin API answers only the service role.
  for (const [name, path, body] of [
    ["list users", "/admin/users", undefined],
    ["create user", "/admin/users", { email: unknown, email_confirm: true }],
    ["generate link", "/admin/generate_link", { type: "magiclink", email: unknown }],
    ["invite", "/invite", { email: unknown }],
  ] as const) {
    const answer = await call(path, body)
    report(
      [401, 403].includes(answer.status),
      `admin API with the anon key: ${name}`,
      `${answer.status} ${answer.code}`,
    )
    if (userToken) {
      const asUser = await call(path, body, userToken)
      report(
        [401, 403].includes(asUser.status),
        `admin API with a user's token: ${name}`,
        `${asUser.status} ${asUser.code}`,
      )
    }
  }
  if (!userToken)
    results.push({
      verdict: "SKIP",
      check: "admin API with a user's token",
      detail: "local: covered by tests/integration/sign-in.test.ts",
    })
  finish()
}

main().catch((error: unknown) => {
  console.error(
    `auth:verify did not run: ${error instanceof Error ? error.message : String(error)}`,
  )
  process.exit(1)
})
