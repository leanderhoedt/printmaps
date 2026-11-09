import { messages } from "@/lib/messages"

import type { Mail } from "./transport"

// Transactional mail (D-037, COPY §11): one plain-text template per purpose, each with its own subject, body and the
// short attribution footer. Informative, never promotional: PREPTA appears only in the footer.

type Template = { subject: string; body: string }

/**
 * Fills `{name}` placeholders. Every value but `{link}` (which our server builds) becomes one line of at most 300
 * characters (an editor's reason 500, its own limit), so a value such as a shop name from a nomination can never add a
 * header line to a subject, nor forge a paragraph, a link block or the footer in a body. An editor's multi-line reason
 * arrives as one paragraph.
 */
const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = values[name] ?? ""
    if (name === "link") return value
    return value
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, name === "reason" ? 500 : 300)
  })

const mail = (template: Template, to: string, values: Record<string, string>): Mail => ({
  to,
  subject: fill(template.subject, values),
  text: `${fill(template.body, values)}\n\n--\n${messages.mail.footer}\n`,
})

const {
  signIn,
  nominationReceived,
  claimReceived,
  claimApproved,
  claimNotApproved,
  correctionReceived,
  ownershipEnded,
  ownershipEndedByEditor,
  ownershipGranted,
  removalReceived,
  removalApproved,
  removalDetailApproved,
  removalOtherApproved,
  removalDeclined,
  removalDetailDeclined,
  nominationNotAdded,
  profileLive,
  inactiveAccount,
} = messages.mail

export const signInLinkMail = (to: string, link: string) => mail(signIn, to, { link })
// No visitor text: the address is not verified, so the form must not carry someone else's words to it (D-040).
export const nominationReceivedMail = (to: string) => mail(nominationReceived, to, {})
// The editor's reason only: never the internal note, and still nothing the visitor typed (ticket 32).
export const nominationNotAddedMail = (to: string, reason: string) =>
  mail(nominationNotAdded, to, { reason })
export const claimReceivedMail = (to: string, shop: string, link: string) =>
  mail(claimReceived, to, { shop, link })
export const claimApprovedMail = (to: string, shop: string, link: string) =>
  mail(claimApproved, to, { shop, link })
export const claimNotApprovedMail = (to: string, shop: string, reason: string, link: string) =>
  mail(claimNotApproved, to, { shop, reason, link })
// To an owner whose membership an editor's override ended (ticket 39): restrained, with the profile's link.
export const ownershipEndedMail = (to: string, shop: string, link: string) =>
  mail(ownershipEnded, to, { shop, link })
/** Ticket 49: an editor ended or transferred the ownership in a dispute; the reason, never an internal note. */
export const ownershipEndedByEditorMail = (
  to: string,
  shop: string,
  reason: string,
  link: string,
) => mail(ownershipEndedByEditor, to, { shop, reason, link })
/** Ticket 49: an editor gave the account the listing's ownership. */
export const ownershipGrantedMail = (to: string, shop: string, link: string) =>
  mail(ownershipGranted, to, { shop, link })
/** Ticket 47 (FR-052.4): a removal or privacy request's acknowledgement and decision; the reason, never a note. */
export const removalReceivedMail = (to: string, shop: string) => mail(removalReceived, to, { shop })
/** Ticket 92 (D-052): `detail` is the one detail the request named (null: the whole listing), told as the form names it. */
export const removalDecisionMail = (
  to: string,
  shop: string,
  approved: boolean,
  reason: string,
  detail: string | null = null,
) => {
  const named = messages.report.removalWhat[detail as "other"] as string | undefined
  const values = { shop, reason, detail: named ? named[0]!.toLowerCase() + named.slice(1) : "" }
  if (!detail || !named) return mail(approved ? removalApproved : removalDeclined, to, values)
  if (!approved) return mail(removalDetailDeclined, to, values)
  return mail(detail === "other" ? removalOtherApproved : removalDetailApproved, to, values)
}
export const correctionReceivedMail = (to: string, shop: string) =>
  mail(correctionReceived, to, { shop })
export const profileLiveMail = (to: string, shop: string, link: string) =>
  mail(profileLive, to, { shop, link })
/** Ticket 61 (FR-051.2): 23 months without signing in; the account goes on `date` unless its owner signs in. */
export const inactiveAccountMail = (to: string, date: string, link: string) =>
  mail(inactiveAccount, to, { date, link })
