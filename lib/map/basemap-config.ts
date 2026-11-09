// The map's street tiles at build time (ticket 22, FR-009, D-057). No imports but the demo switch: next.config.ts
// loads this file.
import { isDemoMode, isLocal } from "../demo-mode"

/**
 * Why this environment may not build, or null: a build for any deployment (a site that is not local) needs street
 * tiles, an https TileJSON in NEXT_PUBLIC_MAP_TILES_URL (or a provider's whole style in NEXT_PUBLIC_MAP_STYLE_URL);
 * without them the map is blank at street zoom. A local build, the labelled demo included, may go without.
 */
export function basemapProblem(env: Record<string, string | undefined>): string | null {
  if (isDemoMode(env.DEMO_MODE) || isLocal(env.NEXT_PUBLIC_SITE_URL)) return null
  const url = env.NEXT_PUBLIC_MAP_TILES_URL || env.NEXT_PUBLIC_MAP_STYLE_URL || ""
  return url.startsWith("https://")
    ? null
    : "NEXT_PUBLIC_MAP_TILES_URL must hold the street tiles' https TileJSON (FR-009, D-057): a build for any deployment needs them, or the map is blank at street zoom."
}
