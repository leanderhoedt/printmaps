# Lighthouse, local production build (ticket 65, 2026-11-18)

Conditions: Lighthouse 13.6.0 (`pnpm dlx lighthouse@13.6.0`, not a project dependency), mobile form factor, simulated
throttling (the default), Google Chrome 157 headless, a production build (Next.js 16.4.5) of the workspace at about
16:44 UTC on 2026-11-18: main `19a4ca29` with the lanes `t42-og-owner-decisions`, `t64-gap-tests`,
`deps-next-16-4-5`, `t66-smtp-monitoring` and `t65-audit` applied (all landed since, in main `db727d30`, with later
review fixes; the map's focus-ring fix came after these runs), served by `next start -p 3100` on this machine, the labelled demo data, no street tiles (the e2e TileJSON is not
served outside the tests, so the map draws its base sheet). Host load average 4–9 during the runs. Three runs per
page; the median is shown, with the range where it differs. Only this summary is kept (the JSON reports were not
committed).

Command, per page and run:
`pnpm dlx lighthouse@13.6.0 http://localhost:3100<page> --chrome-path=<Google Chrome> --chrome-flags=--headless=new
--only-categories=performance,accessibility,best-practices,seo --output=json`

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 90 (83–90) | 100 | 96 | 66 | 1.06 s | **0.198** | 55 ms |
| `/explore?place=ghent` | **65** | 100 | 96 | 66 | **3.83 s** | **0.735** | 52 ms |
| `/shops/demo-print-house-01` | 100 (97–100) | 100 | 96 | 66 | 1.06 s | 0 | 55 ms |
| `/places/be/ghent` | 100 | 100 | 100 | 66 | 0.92 s | 0 | 10 ms |
| `/about` | 100 (91–100) | 100 | 100 | 66 | 0.90 s (0.90–3.52) | 0 | 6 ms |

Targets (ticket 65): performance 90+, accessibility 95+, LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms (INP needs a real
interaction; Lighthouse's lab TBT is shown instead).

- **Misses, not rounded up:** Explore's performance (65), LCP (3.83 s) and CLS (0.735); the landing's CLS (0.198).
  Lighthouse names the same element for every shift: the phone shell's results sheet (`[data-sheet]`). Its height
  and the shell's are set by script after the page loads (`--shell-h`, `--sheet-h` in `results-shell.tsx`), so the
  server-rendered layout moves when they arrive. Follow-up: ticket 101.
- **SEO 66 everywhere is the demo build:** the one failing audit is "Page is blocked from indexing" (`is-crawlable`),
  because a demo build is not indexable by design. To be measured again on staging without demo mode.
- **Best practices 96:** two audits. The console logs a 404 for `/e2e-tiles/streets.json` (the test TileJSON, not
  served outside the tests), and production builds ship no source maps (`valid-source-maps`; a choice, not a defect).
