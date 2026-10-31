import { createHash, createHmac } from "node:crypto"
import { createServer as createHttpServer } from "node:http"
import { createServer } from "node:net"
import { createClient } from "@supabase/supabase-js"
import { NextRequest } from "next/server"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { proxy } from "../../proxy"

import { captchaVerifier, TurnstileVerifier } from "../../lib/auth/captcha"
import { requestSignInLink, type SignInDeps } from "../../lib/auth/sign-in"
import type { Database } from "../../lib/db/supabase-types"
import { FakeTransport, LocalInbox, type MailTransport } from "../../lib/mail/transport"
import { messages } from "../../lib/messages"

// Ticket 07 (FR-024, FR-047, TEST-SEAMS S11, docs/05) against the local stack: the MailTransport contract for the
// local inbox (Mailpit) and the fake; sign-in links that sign in; the same answer for known and unknown addresses;
// the truthful failure; the rate limits of docs/AUTH.md; the public Auth API closed (supabase/config.toml); and the
// session boundary (forged and revoked tokens, Proxy's refresh). Users and mails made here are deleted at the end.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const INBOX = process.env.LOCAL_INBOX_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const anon = () =>
  createClient<Database>(API_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)

const DOMAIN = "sign-in-test.example.test"
const address = (name: string) => `${name}@${DOMAIN}`
const SECRET = process.env.ABUSE_HMAC_SECRET!
const deps = (
  transport: MailTransport = new LocalInbox(INBOX, "atlas@localhost"),
  overrides: Partial<SignInDeps> = {},
): SignInDeps => ({
  admin: service,
  transport,
  siteUrl: "http://localhost:3000",
  hmacSecret: SECRET,
  captcha: { verify: async () => true },
  ...overrides,
})
const accountOf = async (email: string) =>
  (await service.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email)

type InboxMessage = { ID: string; Subject: string; To: { Address: string }[] }
const inbox = async (to: string): Promise<InboxMessage[]> => {
  const response = await fetch(
    new URL(`/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`, INBOX),
  )
  // Mailpit matches substrings ("known" is in "unknown"), so keep exact recipients; a leading "@" keeps the domain.
  return ((await response.json()) as { messages: InboxMessage[] }).messages.filter((m) =>
    m.To.some((t) => (to.startsWith("@") ? t.Address.endsWith(to) : t.Address === to)),
  )
}

const text = async (id: string) =>
  ((await (await fetch(new URL(`/api/v1/message/${id}`, INBOX))).json()) as { Text: string }).Text

beforeEach(async () => {
  await service.from("sign_in_requests").delete().neq("key_hash", "")
})
afterAll(async () => {
  await service.from("sign_in_requests").delete().neq("key_hash", "")
  const { data } = await service.auth.admin.listUsers({ perPage: 1000 })
  for (const user of data.users.filter((u) => u.email?.endsWith(`@${DOMAIN}`)))
    await service.auth.admin.deleteUser(user.id)
  for (const message of await inbox(`@${DOMAIN}`))
    await fetch(new URL("/api/v1/messages", INBOX), {
      method: "DELETE",
      body: JSON.stringify({ IDs: [message.ID] }),
    })
})

describe("MailTransport contract (S11)", () => {
  it("the local inbox delivers to Mailpit; an unreachable inbox fails without throwing", async () => {
    const to = address("contract")
    expect(
      await new LocalInbox(INBOX, "atlas@localhost").send({
        to,
        subject: "Contract",
        text: "Hello",
      }),
    ).toEqual({
      ok: true,
    })
    expect((await inbox(to)).map((m) => m.Subject)).toEqual(["Contract"])
    const dead = await new LocalInbox("http://127.0.0.1:9", "atlas@localhost").send({
      to,
      subject: "x",
      text: "x",
    })
    expect(dead.ok).toBe(false)
  })

  it("the local inbox gives up after its timeout when the inbox hangs", async () => {
    const hanging = createServer(() => {}) // accepts connections, never answers
    await new Promise<void>((resolve) => hanging.listen(0, "127.0.0.1", resolve))
    const { port } = hanging.address() as { port: number }
    try {
      const started = Date.now()
      const result = await new LocalInbox(`http://127.0.0.1:${port}`, "atlas@localhost", 200).send({
        to: address("hang"),
        subject: "x",
        text: "x",
      })
      expect(result.ok).toBe(false)
      expect(Date.now() - started).toBeLessThan(2_000)
    } finally {
      hanging.close()
    }
  })

  it("the fake keeps what it accepts and fails as a provider can", async () => {
    const mail = { to: address("fake"), subject: "Fake", text: "Hello" }
    const accept = new FakeTransport()
    expect(await accept.send(mail)).toEqual({ ok: true })
    expect(accept.sent).toEqual([mail])
    for (const mode of ["reject", "timeout"] as const) {
      const failing = new FakeTransport(mode)
      expect((await failing.send(mail)).ok).toBe(false)
      expect(failing.sent).toEqual([])
    }
  })
})

describe("requesting a sign-in link", () => {
  it("answers known and unknown addresses the same way, and both links sign in", async () => {
    const known = address("known")
    await service.auth.admin.createUser({ email: known, email_confirm: true })
    const unknown = address("unknown")
    const answers = [
      await requestSignInLink({ email: known, captchaToken: "test" }, "198.51.100.1", deps()),
      await requestSignInLink({ email: unknown, captchaToken: "test" }, "198.51.100.1", deps()),
    ]
    expect(answers).toEqual([
      { status: "sent", email: known },
      { status: "sent", email: unknown },
    ])
    for (const email of [known, unknown]) {
      const [mail] = await inbox(email)
      expect(mail?.Subject).toBe(messages.mail.signIn.subject) // COPY §11
      const body = await text(mail!.ID)
      expect(body).toContain("You requested a sign-in link for Print Shop Atlas.") // D-037
      expect(body.trimEnd().endsWith(messages.mail.footer)).toBe(true)
      const link = new URL(/http\S+\/auth\/callback\S+/.exec(body)![0])
      const type = link.searchParams.get("type") as "magiclink" | "signup"
      const client = anon()
      const { data, error } = await client.auth.verifyOtp({
        token_hash: link.searchParams.get("token_hash")!,
        type,
      })
      expect(error, email).toBeNull()
      expect(data.user?.email).toBe(email)
      // One-time: the same link does not sign in twice.
      expect(
        (await anon().auth.verifyOtp({ token_hash: link.searchParams.get("token_hash")!, type }))
          .error,
      ).not.toBeNull()
    }
  })

  it("reports a failed send truthfully, sends nothing, and leaves no account for a new address", async () => {
    const email = address("fails")
    const transport = new FakeTransport("reject")
    expect(
      await requestSignInLink(
        { email: email, captchaToken: "test" },
        "198.51.100.2",
        deps(transport),
      ),
    ).toEqual({
      status: "send_failed",
      email,
    })
    expect(transport.sent).toEqual([])
    expect(await inbox(email)).toEqual([])
    expect(await accountOf(email)).toBeUndefined()
    // An existing account stays when a send fails.
    const known = address("fails-known")
    await service.auth.admin.createUser({ email: known, email_confirm: true })
    expect(
      (
        await requestSignInLink(
          { email: known, captchaToken: "test" },
          "198.51.100.2",
          deps(transport),
        )
      ).status,
    ).toBe("send_failed")
    expect(await accountOf(known)).toBeDefined()
  })

  it("fails truthfully, before counting, without a site URL or the HMAC secret", async () => {
    for (const overrides of [
      { siteUrl: undefined },
      { siteUrl: "not a url" },
      { hmacSecret: undefined },
    ])
      expect(
        await requestSignInLink(
          { email: address("misconfigured"), captchaToken: "test" },
          "198.51.100.8",
          deps(new FakeTransport(), overrides),
        ),
      ).toEqual({ status: "send_failed", email: address("misconfigured") })
    expect((await service.from("sign_in_requests").select("key_hash")).data).toEqual([])
  })

  it("checks the CAPTCHA before counting, creating or sending anything (D-037)", async () => {
    const email = address("bot")
    const transport = new FakeTransport()
    const refuse = { verify: async () => false }
    expect(
      await requestSignInLink(
        { email, captchaToken: "x" },
        "198.51.100.9",
        deps(transport, { captcha: refuse }),
      ),
    ).toEqual({ status: "check_failed", email })
    expect(transport.sent).toEqual([])
    expect((await service.from("sign_in_requests").select("key_hash")).data).toEqual([])
    expect(await accountOf(email)).toBeUndefined()
  })

  it("Turnstile: passes only Cloudflare's success for our hostname, sends the secret, and fails closed", async () => {
    let answer: object = { success: true, hostname: "localhost" }
    let status = 200
    const received: URLSearchParams[] = []
    const siteverify = createHttpServer((request, response) => {
      let body = ""
      request.on("data", (chunk) => (body += chunk))
      request.on("end", () => {
        received.push(new URLSearchParams(body))
        response.statusCode = status
        response.setHeader("content-type", "application/json")
        response.end(JSON.stringify(answer))
      })
    })
    await new Promise<void>((resolve) => siteverify.listen(0, "127.0.0.1", resolve))
    const url = `http://127.0.0.1:${(siteverify.address() as { port: number }).port}/siteverify`
    try {
      const turnstile = new TurnstileVerifier("test-secret", "localhost", url)
      expect(await turnstile.verify("token-1", "198.51.100.10")).toBe(true)
      expect(Object.fromEntries(received[0]!)).toEqual({
        secret: "test-secret",
        response: "token-1",
        remoteip: "198.51.100.10",
      })
      answer = { success: true, hostname: "preview.example" } // solved on another hostname
      expect(await turnstile.verify("token-2", "unknown")).toBe(false)
      expect(received[1]!.has("remoteip")).toBe(false)
      answer = { success: false, hostname: "localhost" }
      expect(await turnstile.verify("token-3", "unknown")).toBe(false)
      answer = { success: true, hostname: "localhost" }
      status = 500
      expect(await turnstile.verify("token-4", "unknown")).toBe(false)
      for (const token of ["", "x".repeat(2049), 42, undefined])
        expect(await turnstile.verify(token, "unknown")).toBe(false)
      expect(received).toHaveLength(4) // malformed tokens never reach Cloudflare
      expect(
        await new TurnstileVerifier("s", "localhost", "http://127.0.0.1:9/x").verify(
          "t",
          "unknown",
        ),
      ).toBe(false)
    } finally {
      siteverify.close()
    }
  })

  it("skips the check only in the local demo, read at request time; elsewhere it needs the key", async () => {
    const local = {
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    }
    expect(
      await captchaVerifier({ ...local, DEMO_MODE: "true" }).verify(undefined, "unknown"),
    ).toBe(true)
    expect(await captchaVerifier({}).verify("anything", "unknown")).toBe(false)
    expect(await captchaVerifier({ ...local }).verify("anything", "unknown")).toBe(false)
    // A deployment started with DEMO_MODE=true still checks: its site is not local.
    expect(
      await captchaVerifier({
        ...local,
        NEXT_PUBLIC_SITE_URL: "https://atlas.example",
        DEMO_MODE: "true",
      }).verify(undefined, "unknown"),
    ).toBe(false)
    expect(
      captchaVerifier({ ...local, TURNSTILE_SECRET_KEY: "k", DEMO_MODE: "true" }),
    ).toBeInstanceOf(TurnstileVerifier)
  })

  it("rejects an invalid address without counting it", async () => {
    for (const raw of ["", "not-an-email", "a@b", 42, null, `${"x".repeat(250)}@example.test`])
      expect(
        await requestSignInLink(
          { email: raw, captchaToken: "test" },
          "198.51.100.3",
          deps(new FakeTransport()),
        ),
      ).toEqual({
        status: "invalid",
      })
    expect((await service.from("sign_in_requests").select("key_hash")).data).toEqual([])
  })

  it("limits each address to 5 links and each IP to 20 per hour, the same way for every address", async () => {
    const transport = new FakeTransport()
    const email = address("limited")
    for (let i = 0; i < 5; i++)
      expect(
        (
          await requestSignInLink(
            { email: email, captchaToken: "test" },
            "198.51.100.4",
            deps(transport),
          )
        ).status,
      ).toBe("sent")
    expect(
      await requestSignInLink(
        { email: email, captchaToken: "test" },
        "198.51.100.5",
        deps(transport),
      ),
    ).toEqual({
      status: "rate_limited",
      email,
      minutes: 60, // until the oldest of the five leaves the hour
    })
    for (let i = 0; i < 20; i++)
      expect(
        (
          await requestSignInLink(
            { email: address(`ip-${i}`), captchaToken: "test" },
            "198.51.100.6",
            deps(transport),
          )
        ).status,
      ).toBe("sent")
    const next = address("ip-20")
    expect(
      await requestSignInLink(
        { email: next, captchaToken: "test" },
        "198.51.100.6",
        deps(transport),
      ),
    ).toEqual({
      status: "rate_limited",
      email: next,
      minutes: 60,
    })
    expect(transport.sent).toHaveLength(25)
  })

  it("stores only HMAC fingerprints of the address and the IP, keyed with the server secret", async () => {
    const email = address("hashed")
    await requestSignInLink(
      { email: email, captchaToken: "test" },
      "198.51.100.7",
      deps(new FakeTransport()),
    )
    const { data } = await service.from("sign_in_requests").select("key_hash")
    const hmac = (value: string) => createHmac("sha256", SECRET).update(value).digest("hex")
    expect(data!.map((r) => r.key_hash).sort()).toEqual(
      [hmac(`email:${email}`), hmac("ip:198.51.100.7")].sort(),
    )
    const plain = createHash("sha256").update(`email:${email}`).digest("hex")
    expect(data!.map((r) => r.key_hash)).not.toContain(plain)
  })
})

describe("account and session boundaries", () => {
  it("the public Auth API answers known and unknown addresses alike, and creates, signs in and sends nothing", async () => {
    // Supabase Auth's own endpoints require a Turnstile token (supabase/config.toml [auth.captcha]): without one every
    // call fails the same way, before any address is looked up. A CAPTCHA slows automated probing; it does not make
    // enumeration impossible for someone who solves challenges (docs/AUTH.md).
    const known = address("public-known")
    await service.auth.admin.createUser({ email: known, email_confirm: true })
    const answers: unknown[] = []
    for (const email of [known, address("public-unknown")]) {
      const signUp = await anon().auth.signUp({ email, password: "Attacker-pass-123" }) // gitleaks:allow (test fixture, not a secret)
      const otp = await anon().auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
      const otpCreate = await anon().auth.signInWithOtp({ email })
      const password = await anon().auth.signInWithPassword({
        email,
        password: "Attacker-pass-123", // gitleaks:allow (test fixture, not a secret)
      })
      answers.push([
        signUp.error?.code,
        otp.error?.code,
        otpCreate.error?.code,
        password.error?.code,
      ])
      expect([signUp.data.session, password.data.session], email).toEqual([null, null])
      expect(await inbox(email), email).toEqual([])
    }
    expect(answers[0]).toEqual([
      "captcha_failed",
      "captcha_failed",
      "captcha_failed",
      "captcha_failed",
    ])
    expect(answers[1]).toEqual(answers[0])
    expect(await accountOf(address("public-unknown"))).toBeUndefined()
  })

  it("the public Auth endpoints refuse every CAPTCHA token, for known and unknown addresses alike (D-037)", async () => {
    // The Auth CAPTCHA secret is Cloudflare's always-fail test key, locally (package.json db:start) and on the hosted
    // project: our app never calls these endpoints, so no token may open them (docs/AUTH.md "Hosted verification").
    const known = address("closed-known")
    const unknown = address("closed-unknown")
    await service.auth.admin.createUser({ email: known, email_confirm: true })
    const password = "Probe-pass-123" // gitleaks:allow (test fixture, not a secret)
    for (const captchaToken of ["any", "XXXX.DUMMY.TOKEN.XXXX"])
      for (const email of [known, unknown]) {
        const codes = [
          (
            await anon().auth.signInWithOtp({
              email,
              options: { shouldCreateUser: false, captchaToken },
            })
          ).error?.code,
          (await anon().auth.signInWithOtp({ email, options: { captchaToken } })).error?.code,
          (await anon().auth.signUp({ email, password, options: { captchaToken } })).error?.code,
          (await anon().auth.signInWithPassword({ email, password, options: { captchaToken } }))
            .error?.code,
          (await anon().auth.resetPasswordForEmail(email, { captchaToken })).error?.code,
          (await anon().auth.resend({ type: "signup", email, options: { captchaToken } })).error
            ?.code,
        ]
        expect(codes, `${captchaToken} ${email}`).toEqual(Array(6).fill("captcha_failed"))
        expect(await inbox(email), email).toEqual([])
      }
    expect(await accountOf(unknown)).toBeUndefined()
  })

  it("a signed-in account cannot make Supabase Auth send mail: email-change and reauthentication mail is discarded (D-037)", async () => {
    const email = address("mail-probe")
    const target = address("mail-target")
    const link = await service.auth.admin.generateLink({ type: "magiclink", email })
    const client = anon()
    await client.auth.verifyOtp({
      token_hash: link.data.properties!.hashed_token,
      type: link.data.properties!.verification_type as "signup",
    })
    expect((await client.auth.updateUser({ email: target })).error).toBeNull()
    expect((await client.auth.reauthenticate()).error).toBeNull()
    // The send-email hook (migration 20261031200000) accepts and discards GoTrue's mail; the address is unchanged.
    expect(await inbox(target)).toEqual([])
    expect(await inbox(email)).toEqual([])
    expect((await accountOf(email))?.email).toBe(email)
  })

  it("the admin API answers only the service role: never the anon key or a signed-in user", async () => {
    const email = address("admin-probe")
    const link = await service.auth.admin.generateLink({ type: "magiclink", email })
    const { data } = await anon().auth.verifyOtp({
      token_hash: link.data.properties!.hashed_token,
      type: link.data.properties!.verification_type as "signup",
    })
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    for (const bearer of [anonKey, data.session!.access_token])
      for (const [method, path, body] of [
        ["GET", "/admin/users", undefined],
        ["POST", "/admin/users", { email: address("admin-made"), email_confirm: true }],
        ["POST", "/admin/generate_link", { type: "magiclink", email: address("admin-link") }],
      ] as const) {
        const response = await fetch(`${API_URL}/auth/v1${path}`, {
          method,
          headers: {
            apikey: anonKey,
            authorization: `Bearer ${bearer}`,
            "content-type": "application/json",
          },
          body: body && JSON.stringify(body),
        })
        expect(response.status, `${method} ${path}`).toBe(403)
      }
    expect(await accountOf(address("admin-made"))).toBeUndefined()
    expect(await accountOf(address("admin-link"))).toBeUndefined()
  })

  it("registers a new owner with a verified address and no privileges", async () => {
    const email = address("new-owner")
    expect(
      await requestSignInLink({ email, captchaToken: "test" }, "198.51.100.11", deps()),
    ).toEqual({
      status: "sent",
      email,
    })
    const account = await accountOf(email)
    expect(account?.email_confirmed_at ?? null).toBeNull() // not verified until the link is used
    const [mail] = await inbox(email)
    const link = new URL(/http\S+\/auth\/callback\S+/.exec(await text(mail!.ID))![0])
    const { data, error } = await anon().auth.verifyOtp({
      token_hash: link.searchParams.get("token_hash")!,
      type: link.searchParams.get("type") as "signup",
    })
    expect(error).toBeNull()
    expect(data.user?.email_confirmed_at).toBeTruthy()
    // No role, membership or other privilege comes with an account (roles: ticket 10).
    expect(data.user?.app_metadata).toEqual({ provider: "email", providers: ["email"] })
    expect(data.user?.user_metadata).toEqual(
      expect.not.objectContaining({ role: expect.anything() }),
    )
    const [roles, memberships] = await Promise.all([
      service.from("role_assignments").select("role").eq("user_id", data.user!.id),
      service.from("shop_memberships").select("shop_id").eq("user_id", data.user!.id),
    ])
    expect([roles.data, memberships.data]).toEqual([[], []]) // ticket 10: an account grants nothing
  })

  it("a newly registered owner cannot change any listing through the API", async () => {
    // D-037: an account grants nothing. With the new owner's verified session, every write to a listing is refused,
    // and the listing is unchanged. (The full role matrix, memberships and claims: tickets 10, 33 and 39.)
    const email = address("no-privilege")
    const link = await service.auth.admin.generateLink({ type: "magiclink", email })
    const owner = anon()
    const signedIn = await owner.auth.verifyOtp({
      token_hash: link.data.properties!.hashed_token,
      type: link.data.properties!.verification_type as "signup",
    })
    expect(signedIn.error).toBeNull() // the writes below run as this owner, not as anon
    expect(signedIn.data.session).not.toBeNull()
    const D01 = "d0000000-0000-4000-8000-000000000001"
    const before = (await service.from("shops").select("*").eq("id", D01).single()).data
    const attempts = [
      await owner.from("shops").update({ name: "Taken over" }).eq("id", D01).select(),
      await owner.from("shops").delete().eq("id", D01).select(),
      await owner.from("shops").insert({
        slug: "tap-takeover",
        name: "Tap takeover",
        place_id: "a0000000-0000-4000-8000-000000000001",
        location_precision: "city",
      }),
      await owner.from("shop_capabilities").insert({
        shop_id: D01,
        term_id: "digital",
        provision: "in_house",
        evidence_level: "editor_verified",
        confirmed_at: "2026-10-31",
      }),
    ]
    for (const [i, { error }] of attempts.entries())
      expect(error?.code, `attempt ${i}`).toBe("42501")
    // The public projection is not writable either (a join view: Postgres refuses the update outright).
    const view = await owner
      .from("public_shops")
      .update({ name: "Taken over" } as never)
      .eq("id", D01)
    expect(view.error, "public_shops").not.toBeNull()
    expect((await service.from("shops").select("*").eq("id", D01).single()).data).toEqual(before)
  })

  it("failed verification: a wrong, malformed or used token signs nobody in", async () => {
    for (const [token_hash, type] of [
      ["0".repeat(56), "magiclink"],
      ["not-a-token", "signup"],
    ] as const) {
      const { data, error } = await anon().auth.verifyOtp({ token_hash, type })
      expect(error, token_hash).not.toBeNull()
      expect(data.session).toBeNull()
    }
  })

  it("rejects a forged token, and a token after sign-out", async () => {
    expect(
      (await anon().auth.getUser("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.forged")).error, // gitleaks:allow (test fixture, not a secret)
    ).not.toBeNull()
    const email = address("revoked")
    const link = await service.auth.admin.generateLink({ type: "magiclink", email })
    const client = anon()
    const { data } = await client.auth.verifyOtp({
      token_hash: link.data.properties!.hashed_token,
      type: link.data.properties!.verification_type as "signup",
    })
    const token = data.session!.access_token
    expect((await anon().auth.getUser(token)).data.user?.email).toBe(email)
    await client.auth.signOut()
    expect((await anon().auth.getUser(token)).error).not.toBeNull()
  })

  it("Proxy refreshes the session on /login, and a response that sets session cookies is never cacheable", async () => {
    const ref = new URL(API_URL).hostname.split(".")[0]
    const expired = {
      access_token: "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjF9.expired", // gitleaks:allow (test fixture, not a secret)
      refresh_token: "not-a-refresh-token",
      expires_at: 1,
      expires_in: 0,
      token_type: "bearer",
      user: { id: "00000000-0000-4000-8000-000000000000" },
    }
    const cookie = `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(expired)).toString("base64url")}`
    const response = await proxy(new NextRequest("http://localhost/login", { headers: { cookie } }))
    expect(response.headers.get("set-cookie")).toContain(`sb-${ref}-auth-token=`)
    expect(response.headers.get("cache-control")).toContain("no-store")
  })
})
