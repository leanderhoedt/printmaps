# 22: Production basemap and the Printed Atlas map style

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 11 (Map-to-profile tracer)
**Sources:** FR-009 (map quality, D-025), FR-047 · D-007/DP-16 · D-030 (the Ghent extract is a style reference only) · docs/03 mapping · owner D-025 ticket instructions ("Map quality")

**What to build:** The map looks like the approved Printed Atlas cartography, with readable street and neighbourhood labels where the provider supports them, dominant markers and visible attribution, on a production-grade tile provider rather than public OSM servers or prototype data.

**Demo:** Open /explore with the configured style at zoom 12–16 in light and dark; simulate a tile outage.

## Boundaries
- **In:** A tile-provider adapter (style URL, attribution, terms) configured through the environment; a custom style that reproduces the approved Ghent reference with brand tokens; street and neighbourhood label layers where available; markers above labels; provider outage falls back to the list path; a guard that no prototype geography or fixture is presented as production data.
- **Out:** Choosing and paying for the provider (owner).

## Owner blockers
- Production only: tile provider and terms (D-007/DP-16) for production; development uses a dev key or the local style. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] The style renders with token colours; labels are legible at zoom 12–16 in light and dark (screenshots).
- [x] Attribution from configuration is visible in every state.
- [x] A simulated outage keeps the list usable.
- [x] No production code path references the prototype OSM extract (test).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- Screenshot evidence at 390 and 1440; e2e outage test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 11 (Claude, 2026-11-07):** `NEXT_PUBLIC_MAP_STYLE_URL` is read by `components/discovery/atlas-map.tsx`: set, the map loads that style; empty, it draws the development base map (`lib/map/atlas-style.ts`, Natural Earth 1:10m in `public/map/`, public domain, no tile, glyph or sprite server). At street zoom that base map is empty: production tiles are a deployment dependency, not optional polish. The production style must keep the map tokens and the dark-mode repaint, and its attribution replaces "Base map: Natural Earth (public domain)".
- **Hand-off from the milestone B review (Claude, 2026-11-07, `docs/review/evidence/milestone-b-discovery/REVIEW.md` issues 1 and 10):** at street zoom the development map is a blank sheet, so markers in cluster lists and selections float on flat land; the owner's tile decision (provider, key, terms) unblocks this ticket. The dark-mode attribution strip reads heavy; settle it with the production credit.
- **Lane `t22-basemap` (Claude, 2026-11-09, Node 24.14.1). Evidence per criterion:**
  - **Recommendation (owner request of 2026-11-09):** Protomaps tiles self-hosted on Cloudflare R2 with a tile Worker (the atlas's own, `workers/tiles`, since the owner's approval), from measurements (Belgium extract 1.31 GB in 134 s; city tiles 65–130 KB; a modelled session about 50 requests and 5 MB; about $5/month with Workers Paid up to roughly 200k sessions (corrected 2026-11-09 by the owner: the first estimate said $0 to 10k), against MapTiler's $30 and about $705 at 100k): `docs/review/evidence/22-basemap/TILE-OPTIONS.md`, D-057. No account, plan or infrastructure created.
  - **Style in token colours, labels legible z12–16 in light and dark:** `lib/map/atlas-style.ts` street layers (land, water, parks, buildings, roads by class, towns, neighbourhoods, street names) from zoom 11 over the Natural Earth sheet, colours only from map tokens (`tests/unit/atlas-style.test.ts`); self-hosted Noto Sans glyphs. Screenshots against the real extract: `docs/review/evidence/22-basemap/ghent-z{12,14,16}-{1440,390}-{light,dark}.png` (`shots.mjs`).
  - **Attribution from configuration, visible in every state:** "© OpenStreetMap" (the style's source attribution, linked and underlined) beside the sheet's credit whenever street tiles draw; the credit strip is the brand panel in both themes (it had been MapLibre's translucent default in dark mode). `tests/e2e/basemap.spec.ts`.
  - **Outage keeps the list usable:** the sheet stays underneath with its names; the map stays ready; logged once. `tests/e2e/basemap.spec.ts` (routes the tile source to a refused connection).
  - **No prototype OSM extract, no public OSM tile server:** `tests/unit/basemap-sources.test.ts`.
  - **Real interaction with real tiles:** the map suites (basemap, map, map-select, map-results, phone-shell) against the real Belgium extract served locally: 242 passed, 0 failed, on the ten Chrome widths and the WebKit iPhone and Firefox journeys (zoom, pan, clusters, marker selection, list and map in step).
  - **Deployment guard:** a deployment's build needs an https tile source (`lib/map/basemap-config.ts`, `tests/unit/basemap-config.test.ts`).
- **Results:** see LANE-LOG `t22-basemap`.
- **FR states:** FR-009 map quality met locally with real tiles; production depends on the owner's D-057 (tiles host, cost) and the privacy notice naming the host. FR-010/047 outage path tested.
- **Owner decisions (D-057, 2026-11-09):** approved with conditions; Noto Sans kept; town names follow the page's language with the own name beneath (lane `d057-tiles`); the privacy notice names the host (draft, legal review). Provisioning blocked on the Print Shop Atlas Cloudflare account (MAP-TILES.md).
