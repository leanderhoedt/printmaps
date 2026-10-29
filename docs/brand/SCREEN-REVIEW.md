# Screen Review — Gate A visual evidence

**Date:** 2026-10-29 · **Scope:** Gate A brand prototypes only. No application exists yet. All screens are **ILLUSTRATIVE CONCEPT · DEMO DATA**.
**Renderer:** installed Google Chrome, driven by Playwright CLI 1.56.1 (`--channel=chrome`). Exact per-file commands are in each concept's `REVIEW.md`.

## 1. Evidence inventory

| Artifact | Files | Verified |
|---|---|---|
| Concept A screenshots | `screenshots/concept-a/*.png` (15) | PNG signature + IHDR dimensions checked by script. IG cover **1080×1350** exactly. |
| Concept B screenshots | `screenshots/concept-b/*.png` (15) | Same check. IG cover **1080×1350** exactly. |
| Mark board | `screenshots/marks-board-1440.png` | 1440 px wide, no horizontal overflow (fixed from a 1604 px first render) |
| Widths covered | 1440, 1280, 768, 390, 360 (+ 1080×1350 artboard, + dark 1440) | Both concepts |

## 2. Automated checks (actually run)

| Check | Command / harness | Concept A | Concept B |
|---|---|---|---|
| Token contrast | `node docs/brand/tools/contrast.mjs` | exit 0 | exit 0 (yellow-on-white fails by design; never used without a carbon edge) |
| Horizontal overflow | Each concept agent's harness (`scrollWidth` vs viewport) at 360/390/768/1280/1440 | none | none |
| axe-core 4.10.2 (wcag2a/aa, 21a/aa, 22aa, best-practice), same harness for both: playwright-core + Chrome, 13 views each | scratch `pw/axe-both.mjs` (not committed) | **0 violations** | **0 violations** after a markup-only fix. The first run found 24 violation types: landmark nesting from the comp-board wrapper, 1 serious marker contrast in the states sheet, an empty table header, and a missing phone h1. Re-verified by Claude with the same harness on 2026-10-29. Only `states-1440.png` changed pixels. |

## 3. Director review of the actual renders

**Concept A — Printed Atlas**
- **Strong:**
  - Hero hierarchy: the promise, geography and maker are all visible above the fold.
  - The map plate reads as an atlas page (grid refs, crop marks, plate caption).
  - The "Browse by process" index with dotted leaders, and the "Free to use. Never for sale." trust band.
  - Profile: two **separate** status cards, the capability sheet, "Sources & freshness", and a city-level area instead of a pin.
- **Weak:**
  - The Instagram cover is elegant but quiet in a feed.
  - The cobalt cluster pulls the eye away from the selected marker on the hero plate.
  - Demo names ("Demo Copy Shop 07") clash with list-position numbers (02). This is a fixture artifact; real names remove it.
  - The bright vermilion survives mainly as an accent after the AA fix.

**Concept B — Workshop Index**
- **Strong:**
  - The rail, the index sheet and the ruled map are a coherent, ownable system.
  - The ticket cards scan very fast.
  - The capability ledger and source log are the clearest provenance tables in the set.
  - The Instagram cover is the strongest single asset.
- **Weak:**
  - The yellow "ADDRESS." block and the cover read as **Yellow Pages / Gouden Gids**.
  - The dense uppercase filter panel.
  - At 1440, the profile's left column ends far above the right column (empty band).
  - The 72px rail tightens the map at 1280 and below.

## 4. 02 "Brand QA and design vetoes" checklist

| Veto | A | B |
|---|---|---|
| Generic dashboard hero / floating KPI cards | none | none |
| Lorem ipsum, fake testimonials, made-up metrics, sample logos posing as real shops | none (all counts computed from labelled demo fixtures) | none |
| Stock gradient blobs, three-column feature-card fatigue, unconsidered rounded corners | none (numbered editorial list) | none (numbered rows, square geometry) |
| Emoji as UI icons | none (inline SVG) | none (inline SVG) |
| Checked at 1440/1280/768/390/360 against intended hierarchy | yes | yes |
| Map attribution visible; illustrative basemap labelled | yes | yes |
| Maker disclosure visible (hero, footer) | yes | yes |

## 5. Not verified (honest)

- Real interaction: filtering, search, clustering, sheet detents, export. These are static comps.
- Keyboard traversal and focus return in sheets and dialogs.
- Screen-reader output, forced-colours mode, 200% zoom.
- Real tile styles.
- Production fonts (both previews load Google Fonts; production must self-host).

All of these belong to S3/S7 in `docs/review/TEST-SEAMS.md`.
