import { createHash, createHmac } from "node:crypto"
import { createServer as createHttpServer } from "node:http"
import { createServer } from "node:net"
import { createTransport } from "nodemailer"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { captchaVerifier, TurnstileVerifier } from "../../lib/auth/captcha"
import { confirmSignInLink, requestSignInLink, type SignInDeps } from "../../lib/auth/sign-in"
import {
  FakeTransport,
  SmtpTransport,
  smtpOptions,
  type MailTransport,
} from "../../lib/mail/transport"
import { messages } from "../../lib/messages"
import { signIn, testAuth } from "../support/auth"
import { testDb } from "../support/db"

// Ticket 07 on Better Auth (ticket 83, FR-024, FR-047, TEST-SEAMS S11, docs/05, D-037): the MailTransport contract for
// the local inbox (Mailpit) and the fake; sign-in links that sign in once; the same answer for known and unknown
// addresses; no account before a link is confirmed; the truthful failure; the rate limits of docs/AUTH.md; and the
// session boundary (wrong, used and forged tokens, sign-out). No Better Auth endpoint is reachable over HTTP at all
// (tests/e2e/sign-in.spec.ts). Users and mails made here are deleted at the end.
const INBOX = process.env.LOCAL_INBOX_URL!
// The local sink: Mailpit's SMTP port (docker compose `mail`); the tests read what arrived through its API (INBOX).
const SINK = {
  host: "127.0.0.1",
  port: Number(process.env.SMTP_PORT || 55125),
  from: "atlas@localhost",
}
const db = testDb()
const { auth, end } = testAuth()

const DOMAIN = "sign-in-test.example.test"
const address = (name: string) => `${name}@${DOMAIN}`
const SECRET = process.env.ABUSE_HMAC_SECRET!
const deps = (
  transport: MailTransport = new SmtpTransport(SINK),
  overrides: Partial<SignInDeps> = {},
): SignInDeps => ({
  auth,
  db: db.pools.app,
  transport,
  siteUrl: "http://localhost:3000",
  hmacSecret: SECRET,
  captcha: { verify: async () => true },
  ...overrides,
})
const accountOf = async (email: string) =>
  (
    await db.asAdmin<{ id: string; emailVerified: boolean }>(
      'select id, "emailVerified" from auth."user" where email = $1',
      [email],
    )
  )[0]
const requests = () =>
  db.asAdmin<{ key_hash: string }>("select key_hash from public.sign_in_requests")
/** The token in a sign-in mail's link (`/auth/callback?token=…&email=…`). */
const linkIn = (body: string) => new URL(/http\S+\/auth\/callback\S+/.exec(body)![0])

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
  await db.asAdmin("delete from public.sign_in_requests")
})
afterAll(async () => {
  await db.asAdmin("delete from public.sign_in_requests")
  await db.asAdmin('delete from auth."user" where email like $1', [`%@${DOMAIN}`])
  for (const message of await inbox(`@${DOMAIN}`))
    await fetch(new URL("/api/v1/messages", INBOX), {
      method: "DELETE",
      body: JSON.stringify({ IDs: [message.ID] }),
    })
  await end()
  await db.end()
})

describe("MailTransport contract (S11)", () => {
  it("SMTP delivers to the local sink (Mailpit); an unreachable server fails without throwing", async () => {
    const to = address("contract")
    expect(
      await new SmtpTransport(SINK).send({
        to,
        subject: "Contract · Zoë",
        text: "Hello\n.\nDot line",
      }),
    ).toEqual({ ok: true })
    expect((await inbox(to)).map((m) => m.Subject)).toEqual(["Contract · Zoë"])
    const dead = await new SmtpTransport({ ...SINK, port: 9 }).send({
      to,
      subject: "x",
      text: "x",
    })
    expect(dead.ok).toBe(false)
    expect(!dead.ok && dead.reason).toMatch(/^SMTP E[A-Z]+$/) // the code only (a refused connection: ESOCKET)
  })

  it("SMTP refuses to send in plain text to a server that is not local and offers no STARTTLS", async () => {
    // The settings a provider's host gets (TLS required), pointed at Mailpit, which offers no STARTTLS: refused.
    const options = { ...smtpOptions({ ...SINK, host: "smtp.provider.example" }), host: SINK.host }
    expect(options.requireTLS).toBe(true)
    await expect(
      createTransport(options).sendMail({
        from: SINK.from,
        to: address("plain"),
        subject: "Never sent",
        text: "x",
      }),
    ).rejects.toMatchObject({ code: "ETLS" })
    expect(await inbox(address("plain"))).toEqual([])
  })

  it("SMTP sends to one address only: a list or a bracketed name is refused before any connection", async () => {
    for (const to of [
      "a@b.example, c@d.example",
      "Someone <a@b.example>",
      "a@b.example;c@d.example",
    ])
      expect(
        await new SmtpTransport({ ...SINK, port: 9 }).send({ to, subject: "x", text: "x" }),
      ).toEqual({
        ok: false,
        reason: "SMTP invalid recipient",
      })
  })

  it("SMTP gives up after its timeout when the server hangs, and names no address or secret", async () => {
    const hanging = createServer(() => {}) // accepts connections, never greets
    await new Promise<void>((resolve) => hanging.listen(0, "127.0.0.1", resolve))
    const { port } = hanging.address() as { port: number }
    try {
      const started = Date.now()
      const result = await new SmtpTransport({
        ...SINK,
        port,
        user: "u",
        password: "secret-pw",
        timeoutMs: 200,
      }).send({ to: address("hang"), subject: "x", text: "x" })
      expect(result.ok).toBe(false)
      expect(JSON.stringify(result)).not.toMatch(/@|secret-pw/)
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
  it("answers known and unknown addresses the same way; each link signs in once", async () => {
    const known = address("known")
    await signIn(auth, known) // the account exists now
    const unknown = address("unknown")
    expect(await accountOf(unknown)).toBeUndefined()
    const answers = [
      await requestSignInLink({ email: known, captchaToken: "test" }, "198.51.100.1", deps()),
      await requestSignInLink({ email: unknown, captchaToken: "test" }, "198.51.100.1", deps()),
    ]
    expect(answers).toEqual([
      { status: "sent", email: known },
      { status: "sent", email: unknown },
    ])
    // No account is made by a request: only a confirmed link makes one (D-037).
    expect(await accountOf(unknown)).toBeUndefined()
    for (const email of [known, unknown]) {
      const [mail] = await inbox(email)
      expect(mail?.Subject).toBe(messages.mail.signIn.subject) // COPY §11
      const body = await text(mail!.ID)
      expect(body).toContain("You requested a sign-in link for Print Shop Atlas.") // D-037
      expect(body.trimEnd().endsWith(messages.mail.footer)).toBe(true)
      const link = linkIn(body)
      expect(link.searchParams.get("email")).toBe(email)
      const token = link.searchParams.get("token")
      const user = await confirmSignInLink(auth, { token, email }, new Headers())
      expect(user?.email, email).toBe(email)
      // One-time: the same link does not sign in twice.
      expect(await confirmSignInLink(auth, { token, email }, new Headers())).toBeNull()
    }
    expect(await accountOf(unknown)).toMatchObject({ emailVerified: true })
  })

  it("stores only a hash of the link's token", async () => {
    const email = address("hashed-token")
    const transport = new FakeTransport()
    await requestSignInLink({ email, captchaToken: "test" }, "198.51.100.11", deps(transport))
    const token = linkIn(transport.sent[0]!.text).searchParams.get("token")!
    const stored = await db.asAdmin<{ identifier: string; value: string }>(
      "select identifier, value from auth.verification",
    )
    expect(JSON.stringify(stored)).not.toContain(token)
  })

  it("carries a same-site path to continue to, and drops anything else (ticket 33)", async () => {
    const transport = new FakeTransport()
    const ask = (name: string, next: unknown) =>
      requestSignInLink(
        { email: address(name), captchaToken: "test", next },
        "198.51.100.15",
        deps(transport),
      )
    await ask("next-claim", "/shops/demo-quick-print-10/claim/evidence")
    await ask("next-elsewhere", "//evil.example/claim")
    await ask("next-none", undefined)
    const nexts = transport.sent.map((mail) => linkIn(mail.text).searchParams.get("next"))
    expect(nexts).toEqual(["/shops/demo-quick-print-10/claim/evidence", null, null])
  })

  it("a link expires after 60 minutes", async () => {
    const email = address("expired")
    const transport = new FakeTransport()
    await requestSignInLink({ email, captchaToken: "test" }, "198.51.100.13", deps(transport))
    const token = linkIn(transport.sent[0]!.text).searchParams.get("token")
    const [row] = await db.asAdmin<{ minutes: number }>(
      `select round(extract(epoch from "expiresAt" - "createdAt") / 60)::int as minutes
       from auth.verification where value like $1`,
      [`%${email}%`],
    )
    expect(row?.minutes).toBe(60)
    await db.asAdmin(
      `update auth.verification set "expiresAt" = now() - interval '1 second' where value like $1`,
      [`%${email}%`],
    )
    expect(await confirmSignInLink(auth, { token, email }, new Headers())).toBeNull()
    expect(await accountOf(email)).toBeUndefined()
  })

  it("reports a failed send truthfully, sends nothing, and leaves no account", async () => {
    const email = address("fails")
    const transport = new FakeTransport("reject")
    expect(
      await requestSignInLink({ email, captchaToken: "test" }, "198.51.100.2", deps(transport)),
    ).toEqual({ status: "send_failed", email })
    expect(transport.sent).toEqual([])
    expect(await inbox(email)).toEqual([])
    expect(await accountOf(email)).toBeUndefined()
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
    expect(await requests()).toEqual([])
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
    expect(await requests()).toEqual([])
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
      DATABASE_URL_PUBLIC: "postgres://atlas_public:x@127.0.0.1:55432/atlas",
      DATABASE_URL_APP: "postgres://atlas_app:x@127.0.0.1:55432/atlas",
      DATABASE_URL_AUTH: "postgres://atlas_auth:x@127.0.0.1:55432/atlas",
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
    expect(await requests()).toEqual([])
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
    const data = await requests()
    const hmac = (value: string) => createHmac("sha256", SECRET).update(value).digest("hex")
    expect(data.map((r) => r.key_hash).sort()).toEqual(
      [hmac(`email:${email}`), hmac("ip:198.51.100.7")].sort(),
    )
    const plain = createHash("sha256").update(`email:${email}`).digest("hex")
    expect(data.map((r) => r.key_hash)).not.toContain(plain)
  })
})

describe("account and session boundaries", () => {
  it("registers a new owner with a verified address and no role or membership", async () => {
    const email = address("new-owner")
    const headers = await signIn(auth, email)
    const session = await auth.api.getSession({ headers })
    expect(session?.user).toMatchObject({ email, emailVerified: true })
    const id = session!.user.id
    expect(
      await db.asApp("select role from public.role_assignments where user_id = $1", [id]),
    ).toEqual([])
    expect(
      await db.asApp("select shop_id from public.shop_memberships where user_id = $1", [id]),
    ).toEqual([])
  })

  it("failed verification: a wrong, malformed or used token, or another address, signs nobody in", async () => {
    const email = address("verify")
    for (const token of ["", "short", "x".repeat(32), "not a token!", 42, null])
      expect(await confirmSignInLink(auth, { token, email }, new Headers())).toBeNull()
    const transport = new FakeTransport()
    await requestSignInLink({ email, captchaToken: "test" }, "198.51.100.12", deps(transport))
    const token = linkIn(transport.sent[0]!.text).searchParams.get("token")
    // A link minted for one address, shown for another, does not sign in as either.
    expect(
      await confirmSignInLink(auth, { token, email: address("other") }, new Headers()),
    ).toBeNull()
    // The session the link started is ended again, not just its cookie.
    expect(
      await db.asAdmin(
        `select s.id from auth.session s join auth."user" u on u.id = s."userId" where u.email = $1`,
        [email],
      ),
    ).toEqual([])
  })

  it("rejects a forged session cookie, and a session after sign-out", async () => {
    const forged = new Headers({ cookie: "atlas.session_token=forged.signature" })
    expect(await auth.api.getSession({ headers: forged })).toBeNull()
    const headers = await signIn(auth, address("signed-out"))
    expect(await auth.api.getSession({ headers })).not.toBeNull()
    await auth.api.signOut({ headers })
    expect(await auth.api.getSession({ headers })).toBeNull()
  })
})
