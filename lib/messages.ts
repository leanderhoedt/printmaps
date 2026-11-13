import admin from "@/messages/en/admin.json"
import auth from "@/messages/en/auth.json"
import brand from "@/messages/en/brand.json"
import capabilities from "@/messages/en/capabilities.json"
import chrome from "@/messages/en/chrome.json"
import claim from "@/messages/en/claim.json"
import contact from "@/messages/en/contact.json"
import evidence from "@/messages/en/evidence.json"
import explore from "@/messages/en/explore.json"
import footer from "@/messages/en/footer.json"
import landing from "@/messages/en/landing.json"
import lists from "@/messages/en/lists.json"
import mail from "@/messages/en/mail.json"
import media from "@/messages/en/media.json"
import nav from "@/messages/en/nav.json"
import nominate from "@/messages/en/nominate.json"
import og from "@/messages/en/og.json"
import owner from "@/messages/en/owner.json"
import places from "@/messages/en/places.json"
import press from "@/messages/en/press.json"
import profile from "@/messages/en/profile.json"
import report from "@/messages/en/report.json"
import share from "@/messages/en/share.json"
import social from "@/messages/en/social.json"
import system from "@/messages/en/system.json"

/**
 * The interface copy, one catalogue per language (spec §0.4), one file per namespace in `messages/en/`. docs/brand/COPY.md
 * is the source; English only until Dutch and French arrive (ticket 74). Components read strings from here, never
 * literals (a unit test checks the chrome). Client components import their own namespace's file instead, so their
 * bundles carry only their own strings (docs/06 JS budget; a unit test checks it).
 */
export const messages = {
  og,
  brand,
  chrome,
  nav,
  footer,
  landing,
  system,
  auth,
  mail,
  nominate,
  press,
  explore,
  lists,
  capabilities,
  places,
  profile,
  share,
  evidence,
  admin,
  claim,
  social,
  report,
  owner,
  media,
  contact,
}

export { around, format } from "@/lib/message-format"
