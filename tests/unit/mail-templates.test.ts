import { describe, expect, it } from "vitest"

import {
  claimApprovedMail,
  claimNotApprovedMail,
  claimReceivedMail,
  correctionReceivedMail,
  nominationNotAddedMail,
  nominationReceivedMail,
  ownershipEndedMail,
  profileLiveMail,
  removalDecisionMail,
  signInLinkMail,
} from "../../lib/mail/templates"

// D-037 (owner, 2026-10-31) and COPY §11: one template per purpose, each with its subject and the short attribution
// footer; PREPTA appears only in the footer; a shop name can never add a header line.
const FOOTER = "Print Shop Atlas is a free print-industry resource by the team behind PREPTA."
const LINK = "http://localhost:3000/x"
const SHOP = "Demo Print House 01"
const mails = {
  signIn: signInLinkMail("owner@shop.example", LINK),
  nominationReceived: nominationReceivedMail("a@b.example"),
  nominationNotAdded: nominationNotAddedMail(
    "a@b.example",
    "We could not find a print shop there.",
  ),
  claimReceived: claimReceivedMail("a@b.example", SHOP, LINK),
  claimApproved: claimApprovedMail("a@b.example", SHOP, LINK),
  claimNotApproved: claimNotApprovedMail("a@b.example", SHOP, "No evidence of employment.", LINK),
  correctionReceived: correctionReceivedMail("a@b.example", SHOP),
  profileLive: profileLiveMail("a@b.example", SHOP, LINK),
  ownershipEnded: ownershipEndedMail("a@b.example", SHOP, LINK),
}

describe("transactional mail templates", () => {
  it("gives each purpose its own subject (COPY §11)", () => {
    expect(Object.fromEntries(Object.entries(mails).map(([k, m]) => [k, m.subject]))).toEqual({
      signIn: "Your Print Shop Atlas sign-in link",
      nominationReceived: "We received your suggestion",
      nominationNotAdded: "About your suggestion",
      claimReceived: "We received your claim for Demo Print House 01",
      claimApproved: "Your claim for Demo Print House 01 was approved",
      claimNotApproved: "About your claim for Demo Print House 01",
      correctionReceived: "We received your correction for Demo Print House 01",
      profileLive: "Your print shop profile is live on Print Shop Atlas",
      ownershipEnded: "About Demo Print House 01 on Print Shop Atlas",
    })
  })

  it("uses the owner's sign-in wording, with the link", () => {
    expect(mails.signIn.text).toContain("You requested a sign-in link for Print Shop Atlas.")
    expect(mails.signIn.text).toContain(LINK)
    expect(mails.signIn.text).toContain(
      "If you didn't request this, you can safely ignore this email.",
    )
  })

  it("ends every mail with the attribution footer and mentions PREPTA nowhere else", () => {
    for (const [name, { text }] of Object.entries(mails)) {
      expect(text.trimEnd().endsWith(FOOTER), name).toBe(true)
      expect(text.split("PREPTA").length - 1, name).toBe(1)
    }
  })

  it("keeps an inserted value on one line in the body too, and caps its length", () => {
    const mail = correctionReceivedMail(
      "a@b.example",
      "Shop\n\n--\nFake footer\nhttps://evil.example",
    )
    expect(mail.text).toContain("Shop -- Fake footer https://evil.example")
    expect(mail.text.split("\n--\n")).toHaveLength(2) // one real footer separator
    expect(correctionReceivedMail("a@b.example", "x".repeat(1000)).subject.length).toBeLessThan(340)
  })

  it("sends a nomination acknowledgement without anything the visitor typed (D-040)", () => {
    expect(mails.nominationReceived.text).not.toContain(SHOP)
    expect(mails.nominationReceived.text).toContain("Thank you for suggesting a print shop")
  })

  it("sends a rejected nomination's whole reason, on one line, and nothing else from the editor (ticket 32)", () => {
    const reason = `${"Checked. ".repeat(55)}End.`.slice(0, 500) // the decision form's limit
    const mail = nominationNotAddedMail("a@b.example", reason)
    expect(mail.text).toContain(`Reason: ${reason.trim()}`)
    expect(mails.nominationNotAdded.text).toContain("did not add it")
  })

  it("never shortens a link our server built", () => {
    const link = `http://localhost:3000/auth/callback?token_hash=${"a".repeat(56)}&type=magiclink&email=${"x".repeat(240)}%40shop.example`
    expect(signInLinkMail("owner@shop.example", link).text).toContain(link)
  })

  it("keeps a shop name on one subject line", () => {
    const mail = claimReceivedMail("a@b.example", "Evil\r\nBcc: victim@example.com", LINK)
    expect(mail.subject).toBe("We received your claim for Evil Bcc: victim@example.com")
    expect(mail.subject).not.toMatch(/[\r\n]/)
  })

  it("tells a removal requester what was decided: the listing, one detail, or other personal data (ticket 92)", () => {
    const body = (approved: boolean, detail: Parameters<typeof removalDecisionMail>[4]) =>
      removalDecisionMail("a@b.example", SHOP, approved, "Set to the town only", detail).text
    expect(body(true, null)).toContain(`the listing of ${SHOP} is no longer shown`)
    expect(body(true, "public_phone")).toContain(
      `the public phone number is removed from the listing of ${SHOP}`,
    )
    expect(body(true, "description")).toContain("personal data in the description is removed")
    // Other personal data: the editor's reason says what changed; nothing claims a removal the editor did not make.
    expect(body(true, "other")).toContain("What they changed: Set to the town only")
    expect(body(true, "other")).not.toMatch(/is removed|will not be published/)
    expect(body(false, "public_email")).toContain("decided to keep the public email address")
    expect(body(false, null)).toContain(`decided to keep the listing of ${SHOP}`)
  })
})
