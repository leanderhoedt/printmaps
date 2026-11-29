# Ticket 101: the phone shell moved after load; measured before and after

Claude, 2026-11-19. Local production build of main `69fac5c6` (before) and of the lane `t101-phone-shell-cls` on it
(after), `next start -p 3300`, the labelled demo data, no street tiles (the e2e TileJSON is not served outside the
tests). Lighthouse 13.6.0 (`pnpm dlx`), mobile, default simulated throttling (150 ms RTT, 1.6 Mbps, 4× CPU), Moto G
screen 412×823 at 1.75×, Google Chrome headless, three runs per page, host load average 3–4. The same conditions as
`../65-lighthouse/LIGHTHOUSE-2026-11-18.md`. Both builds with the e2e configuration's `NEXT_PUBLIC_SITE_URL` and
street-tile URL (the tiles are not served, so the map draws its base sheet in both). Summaries by
`lighthouse-summary.mjs`; the first run of each page, before and after, is kept in `lighthouse/` (gzipped JSON).

## Lighthouse, mobile (median of three; every run gave the same CLS)

| Page | | Performance | LCP | CLS | TBT |
|---|---|---|---|---|---|
| `/` | before | 91 | 1.06 s | **0.198** | 52 ms |
| | after | **100** | 1.06 s | **0.000** | 54 ms |
| `/explore?place=ghent` | before | 77 | 0.92 s | **0.735** | 51 ms |
| | after | **100** | 0.92 s | **0.000** | 53 ms |

**LCP.** Before, Explore's largest paint was the inline filter form's help text ("Only shops that do this work
themselves…"), drawn by the server and hidden once the page ran; after, it is the results head's line ("3 more further
away…"), which stays. Its phases: time to first byte 3 ms, element render delay 75 ms (under simulated throttling the
report's 0.92 s is the lab model's projection). The landing's is its headline at 1.06 s. The 3.83 s of the 2026-11-18
record for Explore was not reproduced on this tree before the change (0.92 s, three runs); its JSON was not kept, so the
difference cannot be traced.

## Scripts and the map's loading order (the kept reports)

| | Before, Explore | After, Explore | After, landing |
|---|---|---|---|
| Script boot (Lighthouse `bootup-time`, 4× CPU) | 512 ms | 522 ms | 584 ms |
| Main-thread work | 816 ms | 812 ms | 964 ms |
| Scripts | 17 files, 524 KB | 17 files, 525 KB | 17 files, 523 KB |
| Map data (`/map/*.geojson`) requested | 0.32–0.36 s | 0.32–0.36 s | 0.33–0.38 s |
| Time to interactive (simulated) | 5.7 s | 5.7 s | 6.0 s |

From the first run of each, the reports in `lighthouse/`. The change moves no script and no request: the map's data and the street-tile style load after the scripts as
before, and the largest paint is text from the server, so neither waits for them. The two largest scripts (about
300 ms and 250 ms of evaluation under throttling) are the framework and the map; time to interactive is that work on a
4× slower CPU. Explore also asks `/api/search/suggest?q=Ghent` at load (its search box opens on the place's name),
a request no visitor asked for; small (1 KB) and outside this ticket.

## What moved, in a browser (`layout-shifts.mjs`, every `layout-shift` entry; `first-paint.mjs`, the server's layout with the scripts held back)

Before, Explore at 412×823: the inline filter form (229 px, the no-JavaScript layout) stood above the shell until the
page ran and swapped it for the 48 px Filters button, so the shell jumped up 241 px (0.458); then the sheet animated
from its default height (half the shell) to the measured half (another 0.27 in seven steps). The landing: the plate's
rulers (24 px) showed until the page ran, then the sheet animated (0.198 in all).

The change:
- The Filters button is drawn by the server; the CSS media feature `scripting` decides between it and the inline form
  (`scripted:` variant), so with JavaScript the button is there from the first paint and without it the form.
- The sheet's top edge starts at the map band the half sheet leaves (45.5% of the screen from 812 px tall, 40.5% below,
  the shell's own rule), which is where the page puts it whenever the first card is taller than the half sheet.
- The plate's phone layout (no rulers, full bleed) applies from the first paint when scripts run.
- The sheet takes its first measured height without the height transition.

The trade-offs, recorded rather than hidden:
- On a phone with JavaScript, in the moment before the page runs (under 0.1 s here unthrottled, longer on a slow
  phone), the Filters button is there but opens nothing yet; before, the inline form stood there and worked as a plain
  form. If a phone's scripts never load, its filters are unavailable (as the map and the sheet's handle already are);
  the list, the cards and their links still work. docs/02 rule 9 is amended for this (phones before hydration).
- A browser without the `scripting` media feature (Safari before 17, Chrome before 120) keeps the old behaviour: the
  inline form until the page runs, then the Filters button (the hydration switch stays as the fallback), and its
  layout shift.
- A link that names the list (`view=list`) opens near-full from the server too (`data-list-link`); a List view kept
  only in the session is known after the page runs, so that one case still moves once.

After, every layout shift while the page loads and its map gets ready:

| Size | Theme | Explore before | after | Landing before | after |
|---|---|---|---|---|---|
| 412×823 | light | 0.735 | **0** | 0.198 | **0** |
| 412×823 `view=list` | light | — | **0** | | |
| 360×780 `view=list` | dark | — | **0** | | |
| 390×844 | light | 0.726 | **0** | 0.200 | **0** |
| 390×844 | dark | — | **0** | — | **0** |
| 360×780 | light | 0.761 | **0** | 0.155 | 0.008 |
| 360×780 | dark | — | **0** | — | 0.008 |
| 430×932 | light | — | **0** | — | 0.011 |
| 375×560 | light | — | **0** | — | **0** |
| 768×1024 | light | — | **0** | — | **0** |

The landing's remaining 0.008–0.011: where its first card is shorter than the band, the page sets the half sheet
lower than the band, once, without animation.

## Not fixed here: landscape phones (ticket 103)

| Size | Explore before | after | Landing before | after |
|---|---|---|---|---|
| 844×390 | 0.273 | 0.395 | 0.452 | 0.333 |
| 740×360 | 0.786 | 0.786 | 0.481 | 0.347 |

The side panel (D-031) is laid out only once the page runs (`data-land`, `data-view`, and the panel's measured
`--panel-top`), and on short screens the page then chooses the full map when the panel is cramped, which no CSS can
know before. Both before and after miss the 0.1 target; the change moves Explore at 844×390 from 0.27 to 0.40 and the
landing from 0.45 to 0.33. Ticket 103.

## Checks

The regression test `phone-shell.spec.ts` "Explore and the landing load without moving" sums every layout shift at the
four phone projects (360 and 390, light and dark) and fails at 0.05. The phone-shell, landing, landscape, filters,
explore, unified-search and audit specs ran on every project (results in ticket 101's comments).
