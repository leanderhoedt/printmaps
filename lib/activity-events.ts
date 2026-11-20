// Ticket 44 (FR-033; docs/04 "Measurement definitions"): the events the atlas counts and the only dimensions each may
// carry ("" for none), shared by the server (lib/activity), the beacon and the database's own check (migration 0015).
export const EVENTS = {
  search_performed: ["results", "none"],
  filter_applied: ["process", "product", "finishing", "region", "in_house"],
  profile_opened: ["search", "direct"],
  external_shop_click: ["card", "map", "list", "profile"],
  nomination_submitted: [""],
  listing_claim_approved: [""],
  social_export_created: [""],
  prepta_resource_opened: [""],
  // Ticket 104 (owner's N-5): a map's street tiles failed in a visitor's browser, once per visit: the tile host answered
  // with an error ("http"), gave no answer ("network": offline, refused, timed out), or the tile could not be used
  // ("other"). Never the tile, its place, the page or anything about the visitor.
  map_tiles_failed: ["http", "network", "other"],
} as const
export type ActivityEvent = keyof typeof EVENTS
export type Dimension<E extends ActivityEvent> = (typeof EVENTS)[E][number]
/** One event with one of its dimensions. */
export type ActivityPair = { [E in ActivityEvent]: readonly [E, Dimension<E>] }[ActivityEvent]

/** Whether this pair is on the list (anything else is dropped, never stored). */
export const isActivity = (event: unknown, dimension: unknown): event is ActivityEvent =>
  typeof event === "string" &&
  Object.hasOwn(EVENTS, event) &&
  (EVENTS[event as ActivityEvent] as readonly string[]).includes(String(dimension ?? ""))

/**
 * The north-star proxy (spec §1): a search leading to a shop, counted as a profile opened from Explore or a shop's
 * website clicked on a result card or the map.
 */
export const northStar = ({ event, dimension }: { event: string; dimension: string }) =>
  (event === "profile_opened" && dimension === "search") ||
  (event === "external_shop_click" && (dimension === "card" || dimension === "map"))
