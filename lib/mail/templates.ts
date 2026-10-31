import { around, messages } from "@/lib/messages"

import type { Mail } from "./transport"

// Transactional mail content (ticket 07): each mail has its COPY §11 subject and ends with the COPY §9 footer. Every
// later mail (claims, corrections, publication) is built with `transactional`.

/** A mail body with the COPY §9 transactional footer appended. */
export const transactional = (to: string, subject: string, body: string): Mail => ({
  to,
  subject,
  text: `${body}\n\n--\n${messages.mail.footer}\n`,
})

export function signInLinkMail(to: string, link: string): Mail {
  const [before, after] = around(messages.mail.signInBody, "link")
  return transactional(to, messages.mail.signInSubject, `${before}${link}${after}`)
}
