import { messages } from "@/lib/messages"

/**
 * Chrome navigation (COPY §4, COMPONENT-STATES §6). A link appears only once its route exists: each route ticket adds
 * its own entry with a catalogue label, for example `{ href: "/explore", label: messages.nav.explore }` in ticket 08.
 */
export type NavItem = { href: string; label: string }

export const PRIMARY_NAV: NavItem[] = [
  { href: "/explore", label: messages.nav.explore },
  { href: "/about", label: messages.nav.about },
  { href: "/add-shop", label: messages.nav.addShop },
]
export const FOOTER_NAV: NavItem[] = [
  { href: "/methodology", label: messages.footer.methodology },
  { href: "/privacy", label: messages.footer.privacy }, // ticket 60
  { href: "/terms", label: messages.footer.terms }, // ticket 60
  { href: "/methodology#corrections", label: messages.footer.corrections },
  { href: "/contact", label: messages.footer.contact }, // ticket 60 (FR-002)
  { href: "/press", label: messages.footer.press },
  { href: "/removal", label: messages.footer.removal }, // ticket 47 (FR-052.1)
]
/** The "For shop owners" button (COMPONENT-STATES §6): owner sign-in (ticket 07). */
export const OWNER_CTA: NavItem | undefined = { href: "/login", label: messages.nav.owners }
