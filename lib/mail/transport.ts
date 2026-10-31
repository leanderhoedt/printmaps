// Transactional mail (ticket 07, TEST-SEAMS S11). Every sender goes through a MailTransport, and a mail counts as sent
// only when the transport acknowledges it (FR-047: the UI never says "sent" before that). Local development and tests
// deliver to the Supabase stack's Mailpit inbox; production needs the approved provider (DP-29), so without a
// configured transport every send fails truthfully.

export type Mail = { to: string; subject: string; text: string }
export type SendResult = { ok: true } | { ok: false; reason: string }
export type MailTransport = { send(mail: Mail): Promise<SendResult> }

/** Delivers to Mailpit through its HTTP send API (the local stack's inbox at LOCAL_INBOX_URL). Local and tests only. */
export class LocalInbox implements MailTransport {
  constructor(
    private readonly url: string,
    private readonly from: string,
    private readonly timeoutMs = 5_000,
  ) {}

  async send({ to, subject, text }: Mail): Promise<SendResult> {
    try {
      const response = await fetch(new URL("/api/v1/send", this.url), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          From: { Email: this.from },
          To: [{ Email: to }],
          Subject: subject,
          Text: text,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      })
      return response.ok ? { ok: true } : { ok: false, reason: `inbox answered ${response.status}` }
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : String(error) }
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

/** The configured transport: the local inbox when LOCAL_INBOX_URL and MAIL_FROM are set, otherwise one that fails. */
export function mailTransport(
  env: Record<string, string | undefined> = process.env,
): MailTransport {
  if (env.LOCAL_INBOX_URL && env.MAIL_FROM)
    return new LocalInbox(env.LOCAL_INBOX_URL, env.MAIL_FROM)
  return { send: async () => ({ ok: false, reason: "no mail transport is configured (DP-29)" }) }
}
