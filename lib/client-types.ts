// Client types (spec §3; ticket 62, owner ruling 2026-11-29, D-084 §13): who a shop accepts work from, never a
// capability. Every capability list, chip, count and in-house rule leaves a client type out; the database holds the
// same rule in listing_matches (migration 0048). No dependencies: client components use it too.

/** The taxonomy kind of a client type. */
export const CLIENT_TYPE = "client_type"
/** The client type the trade switch filters by: its stable id in content/taxonomy/client-types.yaml. */
export const TRADE = "trade"

export const isClientType = <T extends { kind: string }>(
  term: T,
): term is T & { kind: typeof CLIENT_TYPE } => term.kind === CLIENT_TYPE
