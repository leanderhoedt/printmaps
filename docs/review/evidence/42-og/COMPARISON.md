# City link preview: approved og-city design vs built (2026-11-15)

Side by side: `compare-og-city-approved-vs-built.png` (left the approved design,
`docs/brand/screenshots/social/og-city-1200x630.png`; right the built preview, `place-be-ghent-1200x630.png`, live demo
data). The 1:1 thumbnail a chat or Reddit preview may crop to: `compare-og-city-approved-vs-built-built-1x1-thumb.png`.

| Element | Approved design | Built (ticket 42 and this follow-up) | Status |
|---|---|---|---|
| Card | Ink card, 600 × 514, centred, crop marks | Same | Matches |
| Ground | Light OpenStreetMap street plate of Ghent, shop markers | Stylised plate: paper, grid, the shops' public positions (an exact listing's point, a city-level one's place, dashed), as the social templates draw it | **Approval item.** Technical reason: no map data or tile provider is approved yet (ticket 22, D-057); a street plate needs licensed tiles and their attribution. Swap in the real plate once tiles are approved |
| Eyebrow | `PLATE 01 · GHENT · 51.05° N 3.72° E` | `GHENT · 51.05° N 3.73° E` (the gazetteer's reference point) | **Approval item:** no plate number: "Plate 01" is the social series' issue number and means nothing on a live page; the coordinates are the gazetteer's point (the mock-up used another centre) |
| Title | "Print shops in Ghent", 74 px, two lines | Same words and size; smaller only when a place name is long (`titleFit`) | Matches |
| Figures | "10 demo shops listed · 3 shops print offset or digital in-house" | "14 print shops listed in Ghent · 3 report offset or digital in-house": the page's own count line, then the same search with Explore's in-house filter (offset sheetfed or digital) | **Approval item (wording):** "report" because the figure includes capabilities no editor checked (the D-025 re-review's rule for the social cards); "demo" is said by the next two lines |
| Demo note and stamp | "Counts from demo fixtures", "ILLUSTRATIVE · DEMO DATA" | Same, shown in demo mode or when a counted listing is a demo one | Matches |
| Signature | Mark, wordmark, "A project by PREPTA" in grey | Same, the grey from the dark theme's muted token | Matches |
| Map attribution | "Map data © OpenStreetMap contributors" | None: the stylised plate holds no map data | Follows the plate |

**Accuracy:** every figure is the database's at request time (no cache; ADR-0007 amendment); the in-house figure is
tested against the public projections (`tests/integration/og.test.ts`). **Readability:** the title, both figures and the
credit stay legible in a 315 px square thumbnail. **Rendering:** the plate adds about 15 elements and at most 50
markers to the card; no external fetch. **Capability pages** use the same card and plate; the approved set has no
capability design, so its eyebrow ("Process"/"Finishing") and single figure stay as built.
