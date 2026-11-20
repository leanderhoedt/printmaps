# Ticket 103: landscape phones moved when the page started running; measured before and after

Claude, 2026-11-19 and 20. Production builds of main `4f52e11c` (before, served on :3301 from a `git archive` copy) and
of lane `t103-landscape-first-paint` (after, :3300), `next start`, the labelled demo data, the e2e configuration's
site and street-tile URLs (the tiles are not served here, so the map draws its base sheet in both). Google Chrome.

## Every layout shift while the page loads (`land.mjs`; isMobile, 3× pixels)

Before (main), with the demo ribbon:

| Size | Explore | Landing |
|---|---|---|
| 932×430 | 0.392 | 0.282 |
| 844×390 | 0.395 | 0.333 |
| 844×340 | 0.381 | 0.320 (cramped: the full map) |
| 740×360 | 0.786 | 0.347 |
| 667×375 | 0.795 | 0.350 |
| 667×325, 740×304, 568×270 (browser chrome) | 0.71–0.76 (the full map) | not measured |

The same in light and dark. Each page had exactly one shift: the switch from the plain layout, which the server drew, to
the side panel once the page ran (at 844×390 the shell from y 229 to 77, the map from full width below the count to
the right of the panel, the search row and Filters into the panel). The spec review (2026-11-20) found two more on the
first version of the change: "Use my location" (two notes over the list make the head taller, so the page opens the
full map on taller screens than the shell's height suggests: 0.26–0.30, main 0.64–1.09) and a notched phone's bottom
safe area (21px: 0.31).

After (the map under the shell), **every case 0.0000**: 240 cases, three pages (`/`, `/explore?place=ghent`, and
`/explore?bbox=…&near=1`, the "Use my location" view with its two notes), ten sizes (932×430, 844×390, 844×360,
844×340, 812×320, 740×360, 667×375, 667×325, 740×304, 568×270), light and dark, each with the demo ribbon and with the
production chrome (`noribbon`: the header only), each with and without a 21px bottom safe area (`inset`). Many of the
short ones open the full map once the page runs (`cramped=true` in the output): the panel goes, nothing moves.

## Lighthouse 13.6.0, mobile, default simulated throttling, landscape screen emulation (`lh-pair.sh`)

Before and after alternating run by run on the same host (CPU benchmark 4,147–4,593 in every run), three pairs per
page and size; median.

| Size | Page | Performance before → after | CLS before → after | LCP before → after | TBT before / after |
|---|---|---|---|---|---|
| 844×390 | landing | 84 → **100** | 0.332 → **0.000** | 1.06 → 1.06 s | 57 / 54 ms |
| 844×390 | Explore | 82 → **100** | 0.395 → **0.000** | 0.92 → 0.92 s | 59 / 57 ms |
| 667×375 | landing | 83 → **100** | 0.350 → **0.000** | 1.06 → 1.06 s | 56 / 55 ms |
| 667×375 | Explore | 63 → **100** | 0.795 → **0.000** | 4.06 → **0.92 s** | 62 / 63 ms |
| 844×340 | landing | 84 → **100** | 0.320 → **0.000** | 1.06 → 1.06 s | 60 / 63 ms |
| 844×340 | Explore | 82 → **100** | 0.381 → **0.000** | 0.92 → 0.92 s | 62 / 58 ms |

Explore's largest paint is the results head ("14 shops within 15 km of Ghent"), from the server, in both builds; at
667×375 it was painted again after the page ran, which the lab model put at 4.06 s. Script work is unchanged (TBT). An
earlier series, not paired, ran partly while the host was about four times slower (benchmark about 1,200): its slow runs
had TBT around 750 ms and are not used; at normal speed it gave the same results as the paired series (CLS 0.000 after
in every run). Kept: the first pair of 844×390 (both pages) and of 667×375 Explore, gzipped; every run's start time
and host load in `lighthouse/runs.txt`; the summary in `lighthouse/summary.txt`.

## What changed (`app/globals.css`, `components/discovery/results-shell.tsx`, `components/discovery/atlas-map.tsx`; D-080)

- The side panel's CSS applies from the first paint whenever scripts run and the shell has a map: the server marks the
  shell (`data-has-map`), and "scripts run" is that the page's main has no `noscript > style` (the no-JavaScript
  layout's, on both pages): a `<noscript>`'s content is elements only when scripts are off. No inline script, and no
  dependence on the `scripting` media feature, which Safari before 17 lacks. Without JavaScript the plain layout stays
  (`landscape.spec.ts` checks it; `edges.mjs`).
- **The map lies under the whole shell and the panel over its left side** (after the spec review of 2026-11-20; the
  first version moved the map beside the panel and guessed the page's decisions from the shell's height). The map
  frames its markers beside the panel (`--map-cover-left`, which the desktop landing already used) and recomputes
  that when the view changes. So a change of view (the panel, the full map, the list) shows or hides the panel and
  never moves the map: whatever the page decides after it runs (a taller head, safe-area insets, the landing's
  headline, a List view kept in the session), nothing moves. The look of D-031 is unchanged.
- What the page measures, CSS knows first: the shell's height from what sits above it (the header, 49px, and in demo
  builds the ribbon, one 28px line: `--chrome-h`, `--ribbon-h`); the panel's top from the search row (64px; on the
  landing 68px plus the compact headline's two lines, `2.24 × min(--fs-h3, 2.3vw)`: 97–113px at 568–932px).
- Below a 256px shell the page always opens the full map (the map's 150px clear: `cramp.mjs` found the limit at every
  width), so a container query hides the panel there from the first paint; above it the page may still open the full
  map, which hides the panel and moves nothing.
- A link naming the list (`view=list`) opens the list from the server, as on portrait phones (ticket 101).

## Screenshots (`screenshots/`, `shots.mjs`: scripts held back for the first paint, then the page run and the map ready)

`before-…-1-first-paint` shows the plain layout (search row, count, the map below) that moved; `after-…-1-first-paint`
the panel, the search row, Filters on the map and the first card where they stay; the Map | List switch and the zoom
controls appear when the page runs, without moving anything. 844×390 light (both pages, both builds), 667×375 dark
(Explore) and 844×340 light (the landing's full map), after.

## Left, recorded rather than hidden (`edges.mjs`, 844×390 unless stated)

| Case | Shift | Why |
|---|---|---|
| A notice above the panel (a malformed link, an unknown place) | 0.017–0.023 | The notice's height is known only once drawn; the panel's head moves down by it once. Its text is never clipped to avoid this. |
| A list link on a cramped screen (667×325) | 0.057 | The compact cards of a cramped screen apply when the page has measured it. |
| A List view kept only in the session | one shift | Known to the page only, as on portrait phones (ticket 101). |
| Safe-area insets, a wrapped map credit | one shift where they change the cramped decision | Left to the page's measurement (CSS queries cannot read `env()`). |
| A browser without `:has()` (Safari before 15.4, Chrome before 105, Firefox before 121) | as before | The landscape panel already needed `:has()`. |

All are under the 0.1 target. Real phones (iOS and Android browsers, notches, browser chrome that comes and goes) are
ticket 67's.

## Checks

`landscape.spec.ts` "Explore and the landing load without moving" at seven landscape sizes (sum of every shift under
0.05): red 7 of 7 before the change, green after; the landscape spec on its three projects 47 passed; the shell's specs
on every project (phone-shell, landing, explore, filters, unified-search, audit, chrome, results-first, locate, map,
map-results, map-select, basemap) 817 passed, 0 failed.
