# City link preview: approved og-city design vs built

First compared 2026-11-15; changed under the owner's decisions of 2026-11-18 ("Final OG decisions"). Side by side:
`compare-og-city-approved-vs-built.png` (left the approved design, `docs/brand/screenshots/social/og-city-1200x630.png`;
right the built preview, `place-be-ghent-1200x630.png`, live demo data). The same as 1:1 crops at 315 px:
`compare-og-city-approved-vs-built-built-1x1-thumb.png`.

| Element | Approved design | Built | Owner decision (2026-11-18) and state |
|---|---|---|---|
| Card | Ink card, 600 × 514, centred, crop marks | Same | Matches |
| Ground | Light OpenStreetMap street plate of Ghent with pins | Stylised plate: paper and a grid, with the shops' public positions spread across the width (most sit under the card or beyond its edge, as on a map) | **Approved temporarily** while no licensed street tiles exist (ticket 22). Once real tiles are verified, check whether the street plate can come back without a network request while the image renders |
| Markers | Map pins (S1: rounded tile, downward notch) | An exact listing: the S1 ink tile with a 6–7 px downward notch whose tip is the point. A city-level listing: a dashed tile with a ring and **no notch**, so it never reads as a located point (FR-014) | **Restored** (was square tiles). Public positions only: a published exact point, or the place's reference point for a city-level listing; withheld and unpublished listings have none (`plateMarkers`, tested in `tests/integration/og.test.ts`) |
| Eyebrow | `PLATE 01 · GHENT · 51.05° N 3.72° E` | `GHENT · 51.05° N 3.73° E` | **Approved:** no plate number; the coordinates are the gazetteer's reference point for the place, read from `public.places` (tested). A long place name gives way with an ellipsis; the coordinates stay whole |
| Title | "Print shops in Ghent", 74 px, two lines | Same; smaller only for a long place name (`titleFit`) | Matches |
| Figures | "10 demo shops listed · 3 shops print offset or digital in-house" | "14 demo shops listed · 3 shops report offset or digital printing in-house"; without demo data "14 shops listed · …" | **Approved with conditions.** The count is the city page's own query (`placeShops`, public projections). The second figure is Explore's in-house filter on offset sheetfed or digital: a recorded `provision = 'in_house'` (owner-declared, imported from a source, or editor-verified); "report" never upgrades it to a verified claim. It is left out when it is 0 or when the terms are inactive, never shown as "0 shops report" |
| Demo status | "Counts from demo fixtures", "ILLUSTRATIVE · DEMO DATA" | The figure itself says "demo" (as the approved design does), then the same two lines | **Condition met** at full size, in a 360 px chat card and in a 315 px square crop (`qa/sheet-thumbnails.png`). At 140 px only the title is legible in any version, so no label can be read there. A demo preview cannot reach a crawler: demo mode builds and runs only with a local site (`demoModeProblem`), and `pnpm data:guard` refuses demo data anywhere else. Owner option, not built: put "Demo" in the title of demo previews |
| Wordmark | Space Grotesk 700 | Space Grotesk 700 in every preview (city, capability, shop, home) and on the social templates' signature | **Restored** (was 500) |
| Maker credit | "A project by PREPTA", about 12 px inline, grey | Under the wordmark, as on the approved social templates: wordmark 36 px, credit 14 px (cap height 39% of the wordmark's, BRAND-DECISION §6), mark 52 px | **Changed after assessment** (below) |
| Map attribution | "Map data © OpenStreetMap contributors" | None | **Verified** (below): no OpenStreetMap data is shown today; a guard fails if any appears |

## Maker credit readability

`qa/sheet-credit-variants.png` shows four versions in Chrome as a 360 px chat card, a 315 px square crop, a 140 px
square crop and a 140 px feed thumbnail:

- Approved inline, wordmark 30 / credit 12: the credit is about 6 px high text at 315 px, hard to read.
- Inline 35 / 14: about 7 px; the row is near the card's width.
- Stacked 40 / 16: about 8 px, the most legible. But the signature weighs as much as the figures, and the demo stamp
  nearly touches it.
- **Chosen: stacked 36 / 14.** About 7 px at 315 px, legible. The title stays the largest text, and the demo stamp keeps
  its space.

At 140 px no version's credit is legible. The full-size image and the page itself carry it.

## Attribution (OpenStreetMap)

Guidance: OSMF Licence/Attribution Guidelines (osmfoundation.org/wiki/Licence/Attribution_Guidelines, edited
10 September 2026, read 2026-11-18). Credit OpenStreetMap wherever a public work uses its data, near that work. Static
images are credited like maps, with exemptions for fewer than 100 features, areas under 10,000 m² and small thumbnails.
An application that uses an OSM-based geocoder credits OpenStreetMap. Where OSM data covers only part of a work,
credit only the parts that contain it. Suggested text: "Map data from OpenStreetMap" or "© OpenStreetMap contributors".

What the plate shows, and where it comes from:

- **The ground** (paper, grid): drawn by the app; no map data.
- **The eyebrow's coordinates and city-level positions:** the gazetteer's reference points. Locally that is the
  labelled fixture gazetteer, compiled by hand, not from OpenStreetMap (`docs/GAZETTEER.md`, `db/seed.sql`). The
  production gazetteer is not chosen yet (D-009).
- **Exact positions:** each shop's published point. Locally these are synthetic demo fixtures. In production a point
  comes from an import batch's source, an owner or an editor, or a geocoder. No geocoder is chosen yet
  (`GEOCODER_API_KEY`).
- **The coverage boundary** (Natural Earth, public domain) is not drawn.

**Determination:** no OpenStreetMap-derived data appears in any preview today, so no OSM credit is due, and none is
shown. The reason is the data's provenance, not the stylised plate. If a production source is OpenStreetMap (a place's
or an import batch's `sources.source_type = 'osm'`), `pnpm data:guard` now fails and names it (`osmCreditProblems`,
tested in `tests/integration/fixtures.test.ts`). That blocks launch until the credit is shown on the map and on these
previews. An OSM-based geocoder must also be credited in the app; that belongs to the geocoder's ticket.

## Accuracy and rendering

Every figure is the database's at request time (no cache, ADR-0007 amendment). The in-house figure is tested against
the public projections. The figure's two-line capacity is measured on the renders: 38 characters take 468 px at 26 px.
The plate adds about 15 elements and at most 50 markers; nothing is fetched while it renders. Capability previews use
the same card and plate. The approved set has no capability design, so their eyebrow ("Process"/"Finishing") and single
figure stay as built.

## QA set (`qa/`, made by `OG_EVIDENCE=<folder> vitest … tests/integration/og.test.ts`)

Live, from the local demo database: `place-be-ghent`, `capability-digital`, `home`, `shop-demo-print-house-01`.

Made-up text and positions, named `qa-…`:

| File | Case |
|---|---|
| `qa-ghent-not-demo` | Ghent's counts as a non-demo deployment would word them |
| `qa-long-name`, `qa-long-name-demo` | Ottignies-Louvain-la-Neuve; Sint-Lievens-Houtem with 11 of 12 in-house |
| `qa-one-shop` | One city-level shop, figure omitted at 0 |
| `qa-none` | A capability with no shop |
| `qa-approximate-several`, `qa-approximate-several-demo` | Several city-level listings at four places' reference points |
| `qa-fit-probe` | The longest demo figure set whole |
| `qa-shop-long-name` | A two-line shop name |

`qa/sheet-thumbnails.png` shows each one in Chrome 157 at 360 px, as 315 px and 140 px square crops, and as a 140 px
feed thumbnail. Checked by eye: no overflow, clipping or overlap in any case. The figure is never cut mid-line.
