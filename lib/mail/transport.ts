// Transactional mail (tickets 07 and 66, TEST-SEAMS S11). Every sender goes through a MailTransport, and a mail counts
// as sent only when the transport acknowledges it (FR-047: the UI never says "sent" before that). One transport, SMTP:
// locally to the Docker stack's Mailpit, in production to the approved provider (DP-29). Without settings every send
// fails truthfully, and every failure is reported to monitoring.
import "server-only"

import { createTransport, type Transporter } from "nodemailer"

import { isLocalHost } from "@/lib/demo-mode"

import { report } from "@/lib/monitoring"

export type Mail = { to: string; subject: string; text: string }
export type SendResult = { ok: true } | { ok: false; reason: string }
export type MailTransport = { send(mail: Mail): Promise<SendResult> }

export type SmtpSettings = {
  host: string
  port: number
  from: string
  user?: string
  password?: string
  timeoutMs?: number
}

/**
 * The SMTP connection (ticket 66): TLS 1.2 or later to any provider, implicit on port 465 and STARTTLS required on any
 * other (a server that does not offer it is refused, never sent to in plain text); plain only to a local sink (the
 * Docker stack's Mailpit). Connect, greeting and socket each time out. The message carries no file or URL content.
 */
export function smtpOptions({ host, port, user, password, timeoutMs = 10_000 }: SmtpSettings) {
  const local = isLocalHost(host)
  return {
    host,
    port,
    secure: port === 465,
    requireTLS: !local && port !== 465,
    ignoreTLS: local,
    tls: { minVersion: "TLSv1.2" as const },
    auth: user ? { user, pass: password ?? "" } : undefined,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
    disableFileAccess: true,
    disableUrlAccess: true,
  }
}

/** One recipient address: no list separators, brackets, quotes or spaces (the address parser would split on them). */
const SINGLE_ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+$/

/**
 * Delivers through an SMTP server: the provider's in production (DP-29), Mailpit locally. A send gives up after
 * three timeouts' worth whatever the server does. A failure resolves with nodemailer's code and the SMTP reply code
 * (4xx temporary, 5xx permanent), never the server's text: it can echo an address.
 */
export class SmtpTransport implements MailTransport {
  private readonly transporter: Transporter
  constructor(private readonly settings: SmtpSettings) {
    this.transporter = createTransport(smtpOptions(settings))
  }

  async send({ to, subject, text }: Mail): Promise<SendResult> {
    if (!SINGLE_ADDRESS.test(to)) return { ok: false, reason: "SMTP invalid recipient" }
    const deadline = 3 * (this.settings.timeoutMs ?? 10_000)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        this.transporter.sendMail({
          from: this.settings.from,
          to: { name: "", address: to },
          subject,
          text,
        }),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(Object.assign(new Error("deadline"), { code: "EDEADLINE" })),
            deadline,
          )
        }),
      ])
      return { ok: true }
    } catch (error) {
      const { code, responseCode } = error as { code?: string; responseCode?: number }
      return {
        ok: false,
        reason: `SMTP ${code ?? "error"}${responseCode ? ` ${responseCode}` : ""}`,
      }
    } finally {
      clearTimeout(timer)
    }
  }
}

/** For tests: keeps what it accepted, or fails the way a provider can (a refusal or a timeout). */
export class FakeTransport implements MailTransport {
  readonly sent: Mail[] = []
  constructor(private readonly mode: "accept" | "reject" | "timeout" = "accept") {}

  async send(mail: Mail): Promise<SendResult> {
    if (this.mode === "reject") return { ok: false, reason: "rejected by the fake provider" }
    if (this.mode === "timeout") return { ok: false, reason: "the fake provider timed out" }
    this.sent.push(mail)
    return { ok: true }
  }
}

/** Every failed send goes to monitoring: the reason only, never the address or the text. */
const reported = (transport: MailTransport): MailTransport => ({
  async send(mail) {
    const result = await transport.send(mail)
    if (!result.ok) report({ event: "mail_failed", reason: result.reason })
    return result
  },
})

/** The configured transport: SMTP when SMTP_HOST and MAIL_FROM are set, otherwise one that fails truthfully. */
export function mailTransport(
  env: Record<string, string | undefined> = process.env,
): MailTransport {
  if (env.SMTP_HOST && env.MAIL_FROM)
    return reported(
      new SmtpTransport({
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        user: env.SMTP_USER || undefined,
        password: env.SMTP_PASSWORD || undefined,
        from: env.MAIL_FROM,
      }),
    )
  return reported({
    send: async () => ({ ok: false, reason: "no mail transport is configured (DP-29)" }),
  })
}
