import type { Dimension } from "@/lib/activity-events"

/**
 * Ticket 104: what kind of street-tile failure the map reported, for the activity count: the tile host answered with an
 * error status ("http"), gave no answer at all ("network": offline, refused, blocked, timed out), or answered with
 * something the map could not use ("other"). An aborted request is not a failure: the map cancels tiles it no longer
 * needs (a pan, a zoom, a new style), and MapLibre normally drops those before they reach the error event.
 */
export function tileFailure(error: unknown): Dimension<"map_tiles_failed"> | null {
  if (!(error instanceof Error) || error.name === "AbortError") return null
  const status = (error as { status?: unknown }).status
  if (typeof status !== "number") return "other"
  return status >= 400 ? "http" : status === 0 ? "network" : "other"
}
