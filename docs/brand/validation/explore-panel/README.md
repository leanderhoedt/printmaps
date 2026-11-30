# Explore panel: static validation design (ticket 10)

**Status:** responsive mockups for the owner's visual approval (D-084 §11). Not app code: nothing in `app/`,
`components/`, `lib/` or `db/` changed. Ticket 10 implements whatever the owner approves.
**Every shop, logo and image here is synthetic.** Shop names start with "Demo", positions are invented ("demo
position"), logos were drawn for this file and the two "photographs" are drawn stand-ins, not photography. The top bar
says so on every screen.

The page is the live Explore screen (same header, search row, panel, bottom sheet and landscape split, D-026 and
D-031) with two changes: the **area heading** with a ledger of counts, and **richer cards** with a fixed media frame and a
one-line description. Base components (card, marker, provision mark, evidence label, buttons, empty state) are the
approved `../../system/atlas.css`.

## Look at it

```sh
node docs/brand/validation/explore-panel/capture.mjs --serve
# open http://127.0.0.1:8797/docs/brand/validation/explore-panel/index.html?view=results
#   views: results · cards · selected · empty · headings     theme: add &theme=dark (default: the system setting)
node docs/brand/validation/explore-panel/capture.mjs        # rewrites the 30 screenshots in shots/
```

Installed Chrome through Playwright, WebGL through SwiftShader, `prefers-reduced-motion: reduce`, device scale 1; the
loopback server (`serve.mjs`) serves only `docs/brand/`, `app/fonts/` and MapLibre's `dist/` folder. The last run wrote
30 screenshots and exited 0, with no page or console error.

## Screenshots (`shots/`, named view-viewport-theme)

Every view at `1440x900`, `390x844` and `844x390`, in `light` and `dark`: 30 files.

| View | What it shows |
|---|---|
| `results-*` | Search "Ghent". Heading: source "Searched place", **Ghent**, ledger **12 print shops in Ghent · Total** and **9 in the map view · In view** with "Show all 12". Sort row and the approved sort note. Cards in ranking order: 01 with a **logo**, 02 with a **photo** (desktop shows 01 and the top of 02). Map with the nine markers (09 is the dashed city-level label). Phone: the sheet at half with the heading and the first card. Landscape: the side panel with compact cards. |
| `cards-*` | The list further down: 04 the **very long name** with a logo, 05 **no capabilities** ("Not provided") and **no image** (placeholder), 06 a second photo. Evidence states Owner reported, **Editor checked** and **Imported from Demo Register**; provision **In-house**, **Outsourced** and **Not confirmed**. Phone: the sheet at near-full (List pressed), map strip with the switch, zoom and credit. Landscape: the List view, full cards in two columns (D-031), from card 03 (no image, imported, not confirmed). |
| `selected-*` | Marker 02 selected (vermilion label, ink ring, halo) and card 02 selected (selected tint, 4px vermilion rule, `aria-current`). Desktop adds the popover with the card's compact photo; phone and landscape scroll the card to the top of the sheet or panel. |
| `empty-*` | Filters Foil, Risograph and In-house only: heading **Ghent**, ledger **0 match … · Filtered** above **12 print shops in Ghent without filters · Total**, then the approved empty state (contour field, "No perfect match.", Clear filters, Add a shop). The map shows no markers. |
| `headings-*` | A board of the six heading cases with their rule: Ghent (searched place: total + in view), Flemish Region (map view, in view only), Belgium (searched country, both lines agree), **Belgium and Netherlands** (map view over two countries), **In this view** (neutral fallback), Ghent with two filters (filtered + total). Phone and landscape show the headings without the rule lines. |

## §11 checklist

| §11 item | Where |
|---|---|
| Area heading with an accurate matching count, from the search scope or the visible map area, not the first page | `results-*`, `headings-*` (Ghent, Flemish Region, Belgium, Belgium and Netherlands, In this view). |
| Neutral label where no precise heading is reliable | `headings-*` "In this view"; also the globe's region view. |
| Total vs viewport-limited results labelled differently | Ledger tags **Total**, **In view** (map glyph) and **Filtered** (filter glyph, sage): text and shape, never colour alone. |
| Business name, location, description, up to three capabilities, provision and evidence labels, profile and website actions | Every card. |
| Cards with logos | 01, 04, 07, 09. |
| Cards with photos | 02, 06 (drawn stand-ins; see below). |
| Cards without imagery: branded placeholder | 03, 05, 08: the shop's own seeded contour field (S6) with a location point. |
| Long business name | 04 (wraps; landscape compact cards truncate to one line, as D-031 specifies). |
| Missing capabilities | 05: "Not provided" (FR-015, COPY §7). |
| Different evidence and provision states | 01, 03, 04 (Owner reported, Editor checked, Imported; In-house, Outsourced, Not confirmed). |
| Selected marker and card | `selected-*`. |
| Mobile bottom sheet | `*-390x844-*` (half; near-full in `cards`). |
| Landscape side panel | `*-844x390-*` (split with compact cards; List view in `cards`). |
| Empty results | `empty-*`. |
| Fixed image frame, no layout shift | Every card reserves the same square whatever it holds: 72px desktop, 64px phone, 56px landscape list, 44px landscape compact; images carry `width`, `height` and `loading="lazy"`. |
| Compact logos preferred | Logos sit whole on a fixed paper ground with 9% padding; photographs are cropped into the same square. |
| Never fabricate shop photography | The two photographs are flat drawings labelled as stand-ins in their files and here; no generated or real photo is used. |
| Neutrality: no Featured, sponsored, ratings, hiring; order identical regardless of media | None of those appear. The order is distance from the Ghent centre, then name (city-level shops at the municipality's mean distance, D-028); logos, photos and placeholders interleave (01 logo, 02 photo, 03 none, 04 logo, 05 none, 06 photo…). Every card is the same size class with or without an image. |
| Light and dark; 1440, 390 portrait, 844 landscape | All 30 screenshots. |

## Data, sources and licences

| Data | Source | Licence |
|---|---|---|
| Shops, positions, descriptions, capabilities, dates, "Demo Register" | Invented for this review; websites go nowhere. | - |
| `media/logo-*.svg` (4) | Drawn for this file. Fictional; no real brand. | Part of this repository |
| `media/photo-*.svg` (2) | Drawn stand-ins for an owner-supplied photograph. Not photographs, not a real shop. | Part of this repository |
| Base map: Natural Earth 1:10m layers and the OpenStreetMap Ghent extract | Already in the repository: `../landing/data/` (Natural Earth v5.1.2; OSM extract approved for prototypes by D-030). The extract stands in for the production street tiles, which draw from zoom 11. | Natural Earth public domain; OpenStreetMap ODbL, credited "© OpenStreetMap contributors" on the map |
| Fonts | `app/fonts/` | SIL OFL 1.1 |
| MapLibre GL JS 6.15.0 | `node_modules/maplibre-gl/dist/` | BSD-3-Clause |

Nothing was downloaded for this design. No tile server, glyph server or production Worker is called.

## Files

`index.html` · `explore.css` · `explore.js` (fixtures, cards, views) · `capture.mjs` · `media/` · `shots/`.
Shared with the globe design (`../globe/`): `shell.css` (fonts, shells, heading and ledger), `shell.js` (chrome, tokens,
MapLibre import, the heading builder) and `serve.mjs` (loopback server and screenshot runner).

## Design proposals in these screens (Claude's, for the owner to accept or change)

- **Heading:** a mono source line ("Searched place", "Map view", "· 2 filters"), the area name in Space Grotesk, then a
  ledger: one ruled row per count, the number first, a text tag last. "Show all 12" sits in the In view row.
- **Media frame:** a square at the card's top right, the same size for logo, photo and placeholder.
- **Logos on a fixed paper ground** in both themes (the `--logo-ground` value), so dark logos stay legible in dark mode.
- **Placeholder:** the shop's own contour fingerprint (S6, seeded by its name) and a location point. No text, no crop
  marks, so it cannot be mistaken for the Sheet Point logo.
- **Description:** at most two lines on desktop and phone; hidden in landscape compact cards.

## Questions for the owner

1. **Media frame size:** 72px on desktop (64 phone, 44 compact). Is a photo legible enough there, or should cards show
   logos only and leave photographs to the profile?
2. **Logos in dark mode** on a light paper square, as shown, or on the card's own dark surface?
3. **Placeholder:** the contour fingerprint shown here, or the profile's placeholder (crop marks, point and "No photos
   yet")?
4. **Ledger wording:** "Total", "In view", "Filtered", and "Show all 12" in the In view row. Agree?
5. **Two countries** are named ("Belgium and Netherlands"); **three or more** fall back to "In this view". Agree, or name
   up to three?
6. Keep the **source line** above the heading ("Searched place" / "Map view"), or drop it?
7. Missing capabilities keep the approved **"Not provided"**, or a fuller "No capabilities recorded yet"?
8. Description: **two lines** on desktop and phone, none on landscape compact cards?
9. The designs keep today's lockup **"Print Shop Atlas"** (the Print Shop Map rename is still an inventory only).
