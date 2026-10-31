/**
 * Chrome navigation (COPY §4, COMPONENT-STATES §6). A link appears only once its route exists: each route ticket adds
 * its own entry with a catalogue label, for example `{ href: "/explore", label: messages.nav.explore }` in ticket 08.
 */
export type NavItem = { href: string; label: string }

export const PRIMARY_NAV: NavItem[] = []
export const FOOTER_NAV: NavItem[] = []
/** The "For shop owners" button (COMPONENT-STATES §6); ticket 07 sets it once sign-in exists. */
export const OWNER_CTA: NavItem | undefined = undefined
