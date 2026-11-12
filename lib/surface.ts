/** The brand's card panel (COMPONENT-STATES directory card: panel, 1px line, --r-card), shared by every card surface. */
export const panel = "rounded-lg border border-border bg-card"
/** The frame of the live map and the static plate: water under the land. */
export const mapFrame = "relative overflow-hidden rounded-lg border border-line bg-(--map-water)"
/** The sage note band (atlas.css .rights-note): the moderation notice, hints and link notices. */
export const band = "rounded-md bg-sage px-4 py-3"
/** The title of a card panel (signal cards, contact, photos): display 700 at the small title size. */
export const cardTitle = "font-display text-(length:--fs-title-sm) font-bold"
/** An inline text link on a panel or in running text. */
export const underlineLink = "underline underline-offset-3"
/** The small label link back to the page above (admin pages). */
export const backLink = `t-label text-muted-foreground ${underlineLink}`
/** A chip that is a link (the landing's popular processes): Explore's filter chip, unpressed. */
export const chipLink =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-(length:--fs-small) font-medium text-foreground no-underline t-fade hover:border-ink"
/** An applied filter (COMPONENT-STATES §2 "Applied pill"): sage fill, ink label, a remove control at its end. */
export const appliedPill =
  "inline-flex min-h-9 items-center gap-1 rounded-full bg-sage pr-1 pl-3 text-(length:--fs-small) font-medium text-ink"
/** An admin queue's entry on the admin home (tickets 25, 32, 39): a panel that is one link. */
export const queueCard = `${panel} grid max-w-reading gap-1 p-6 t-fade hover:border-ink`
