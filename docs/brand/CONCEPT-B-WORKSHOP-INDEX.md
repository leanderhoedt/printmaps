# Concept B — The Workshop Index

**Status:** Gate A concept, AWAITING HUMAN APPROVAL (see `BRAND-DECISION.md`). Not a public brand. Not PREPTA's identity.
**Prototype:** `docs/brand/prototypes/concept-b-workshop-index.html` (single file, illustrative, synthetic demo data)
**Screenshots:** `docs/brand/screenshots/concept-b/`
**Implements:** `docs/02-BRAND-SYSTEM.md` § Concept B (the spec gives direction only; tokens and type below are new proposals).

## 1. Idea

The atlas as a **production index**: the look of a well-run print floor's job tickets, sample labels, parts catalogues and press control strips.
- Cool white sheets and carbon type, plus one signal yellow that means "this one / selected / attention".
- A bold vertical carbon **rail** anchors every screen.
- Capabilities are boxed process **codes** (`OFF-S`, `DIG`, `RISO`), like the labels on a sample shelf.
- The map behaves like a precise control surface (ruler ticks, crosshair, coordinate readout) while staying light, not a dark admin console.

**Why it fits.** Trade printers and production managers think in processes, specs and codes. B speaks their language directly and is unusually scannable. Condensed type packs a lot of index information into small space.

**What it must never become:** dark "ops dashboard" software, hazard-tape kitsch, or a parody of industrial design.

## 2. Visual references and rights review

| Reference (genre/convention, not a specific work) | What we borrow | Rights position |
|---|---|---|
| Job tickets, card-index systems, sample/specimen labels | Ruled rows, index numbers, boxed codes | Generic office/production conventions. Drawn originally. |
| Press control strips and densitometer readouts | Strip of solid/tint blocks as a section divider; mono readouts | Functional conventions. Our own colour blocks. |
| Engineering rulers, graticules, crosshairs on technical drawings | Map edge ticks, crosshair, coordinate readout | Generic technical conventions. |
| Industrial wayfinding (condensed grotesk, high-contrast yellow/black for attention) | Condensed uppercase index headings, yellow "selected" signal | Convention. **Risk: see §12 (Yellow Pages / hazard associations).** |
| Black-and-white production photography | Photo slots (halftone placeholders only) | **No photos are included.** Future photography must be rights-cleared per `docs/05`. |

**Assets used in the prototype:**
- Archivo (Omnibus-Type, SIL OFL 1.1), a variable font with a width axis of 62–125.
- Martian Mono (Evil Martians, SIL OFL 1.1).
- Both are loaded from Google Fonts for the local preview only; production self-hosts.
- Icons are inline original SVG; production uses Lucide (ISC).
- The basemap is an original fictional illustration. No stock images, logos or PREPTA assets.

**Not used:** StartupMap UI or trade dress. The same Gate C trade-dress check applies as for A.

## 3. Tokens (all new proposals)

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--sheet` | `#F1F3F4` | `#0E1113` | Page backdrop (cool white) |
| `--panel` | `#FFFFFF` | `#171B1F` | Tickets, cards, inputs |
| `--tint` | `#E4E8EA` | `#20262B` | Filter bar, table header rows |
| `--carbon` | `#121518` | `#EEF1F2` | Type, rail, rules, unselected markers |
| `--graphite` | `#3B4248` | `#C3CAD0` | Secondary text |
| `--steel` | `#5F6870` | `#97A1A9` | Muted labels (≥ 4.5:1 on sheet, panel and tint) |
| `--rule` | `#C8CED2` | `#2E353B` | Hairlines |
| `--signal` | `#FFD400` | `#FFD400` | Selected marker, highlight bar, primary CTA fill. **Never text on white, never without a carbon edge on light backgrounds.** |
| `--error` | `#C42B1C` | `#FF8A7A` | Errors only |
| `--focus` | `--carbon` 3px + `--signal` 2px halo | `--signal` 3px | Double ring is visible on white, yellow and carbon |
| `--map-land` | `#E8ECEE` | `#161B1F` | Basemap land |
| `--map-water` | `#C9D3D9` | `#1E2A33` | Basemap water |
| `--map-park` | `#D8DFD8` | `#1A231E` | Parks |
| `--map-street` | `#FFFFFF` | `#262E35` | Streets |

### Contrast (computed by `node docs/brand/tools/contrast.mjs`, exit 0)

| Pair | Ratio | Allowed use |
|---|---|---|
| carbon / sheet · carbon / panel | 16.46:1 · 18.32:1 | all text |
| graphite / sheet | 9.16:1 | secondary text |
| steel / sheet · steel / panel · steel / tint | 5.10 · 5.67 · 4.60:1 | muted labels (tint is close to the limit, so don't lighten either token) |
| carbon / signal | 12.80:1 | labels on yellow (CTA, selected marker number) |
| signal / carbon | 12.80:1 | yellow on the rail |
| **signal / sheet** | **1.29:1** | **Fails by design.** Yellow shapes on light backgrounds always need a 2px carbon edge to meet 3:1 for UI. |
| error / sheet | 5.09:1 | error text |
| Dark theme pairs | all ≥ 6.5:1 | see script output |

## 4. Typography

| Role | Family | Settings |
|---|---|---|
| Index display | Archivo, `font-stretch` 62–68%, weight 800–900, UPPERCASE | Tracking −0.01em, line-height 0.86–0.92. Headlines, index numbers, shop names on profile masthead. |
| UI / text | Archivo 100% width, weight 400/500/600 | 16–17px body, line-height 1.5. Mixed case for paragraphs (uppercase only for labels ≤ 4 words). |
| Codes / readouts | Martian Mono 400/500 | 11–13px, tracking +0.02em, uppercase. Process codes, coordinates, dates (`2026-09-03`), counts. Never paragraphs. |

Fluid scale: index display `clamp(56px, 9vw, 148px)`, profile name `clamp(44px, 7vw, 112px)`, H2 `clamp(28px, 3.4vw, 48px)` condensed, body 17/16px, labels 12–13px mono.

Process code set (proposed, admin-maintained with the taxonomy):
`OFF-S` offset sheetfed · `OFF-W` offset web · `DIG` digital · `LF` large format · `SCR` screen print · `LP` letterpress · `RISO` risograph · `FLX` flexography · `GRV` gravure · `UV` UV print · `DTF` direct-to-film · `SUB` sublimation · `3D` 3D print.
Codes always appear with the full name nearby or as accessible text. Never as code-only meaning.
The prototype also uses illustrative finishing codes (`BIND`, `FOIL`, `DIE`). If B is chosen, the full finishing and product code sets are defined with the taxonomy files.
The prototype uses **stable per-shop entry numbers** (shared by ticket, marker and profile) instead of list positions. This is an implementation detail decided at S1/S2.

## 5. Layout, spacing, shape

- 4px base. Section spacing 80–112 desktop, 48–64 mobile.
- **Rail:** 72px carbon column fixed to the left on ≥ 1024px.
  - It carries the mark, a vertical wordmark and the section index numbers.
  - Below 1024px it becomes a 52px carbon top bar.
- 12-column grid after the rail, 24px gutters, 40px outer margin.
- Radii: **0–2px**. B is square on purpose. Exceptions: the focus ring follows the element, and touch targets are padded, not rounded.
- Rules: 1px `--rule` hairlines; 2px carbon rules for table heads and the ticket top edge.
- Elevation: none except the map popover and mobile sheet (`0 6px 0 rgb(18 21 24 / .12)`, a hard offset shadow like stacked paper).

## 6. Motifs (budgeted)

| Motif | Where | Limit |
|---|---|---|
| Vertical rail with index numbers | Global chrome | One per screen |
| Boxed process codes | Cards, profile ledger, filter keys | Always with a provision state and a text label |
| Ruler ticks + crosshair + coordinate readout | Map edges, map preview, social artwork | Decorative ticks are `aria-hidden`; the coordinates are real text |
| Control strip (carbon / graphite / steel / rule / signal blocks) | Section dividers, footer, social artwork | Never a gradient |
| Halftone photo slot | Profile media, empty states | Clearly labelled placeholder, never fake photography |
| Index numbers (big condensed) | List rows ↔ map markers ↔ profile | Data-derived only |

## 7. Map language

- **Basemap:** cool grey land, grey-blue water, desaturated parks, white streets. Labels Archivo 11px `--steel`. Ruler ticks every 10% along the top and left edges, with a mono coordinate readout top-right (`51.05N 3.72E · Z13`). **Provider attribution is visible bottom-right at every size.**
- **Marker (unselected):** 24×24 carbon square with a white mono number.
- **Marker (hover/focus):** yellow 2px halo + carbon 3px ring.
- **Marker (selected):** 32×32 `--signal` square with a 2.5px carbon edge, carbon number, and a crosshair tick extending 6px on all four sides.
- **Cluster:** carbon square with a double border (2px carbon, 2px white gap, 1px carbon) and a mono count. Steps 32/40/48.
- **Popover:** a white "ticket" with a 2px carbon top rule and hard offset shadow, showing name + codes + "Open profile".
- **Controls:** square 44px keys (zoom, locate on press only, "Follow map" toggle).

## 8. Components and states

| Component | Default | Hover | Focus-visible | Pressed / selected | Disabled | Loading | Empty / error |
|---|---|---|---|---|---|---|---|
| Primary button | `--signal` fill, carbon label, 2px carbon border, square | carbon fill, yellow label | double ring | 2px inset | `--tint` fill, steel label, dashed border | "SEARCHING…" mono + 3-bar progress (static under reduced motion) | — |
| Secondary button | panel fill, 2px carbon border | tint fill | double ring | carbon fill, white label | as above | as above | — |
| Ghost / link | carbon label, 2px underline offset 3px | yellow underline | double ring | — | steel | — | — |
| Danger (admin) | error border + label | error fill, white label | double ring | — | — | — | — |
| Filter key (facet) | square key, 2px carbon border, mono code + name | tint fill | double ring | carbon fill, white label, `aria-pressed=true` | dashed border, steel, reason text | — | count 0 → disabled with reason |
| Applied pill | carbon fill, white mono label, ✕ | ✕ yellow | double ring | — | — | — | — |
| Provision code box | **In-house:** solid carbon box, white code · **Outsourced:** 2px outline box · **Not confirmed:** dashed outline, steel | — | — | — | — | — | Always followed by the word (`IN-HOUSE` / `OUTSOURCED` / `NOT CONFIRMED`) |
| Evidence readout | mono 11px: `EDITOR CHECKED 2026-09-03`, `OWNER REPORTED 2026-10-12`, `IMPORTED · <SOURCE>` | tooltip | focusable | — | — | — | — |
| Ticket card | panel, 2px carbon top rule, big index number | tint background | double ring around the card link | 8px yellow left block + carbon outline + `aria-current` | — | skeleton bars, no animation under reduced motion | — |
| Search input | panel, 2px carbon border, mono label above | — | double ring | — | — | inline mono "…" | "NO MATCH — ADD A SHOP?" |
| Status / live region | carbon strip, white mono text | — | — | — | — | — | errors: error-colour strip with a text prefix `ERROR:` |
| Claim progress | 4 numbered stations on a rail | — | — | current station yellow with carbon edge | — | — | rejection reason shown |
| Suppression notice (admin) | dashed carbon box `HIDDEN FROM PUBLIC · REASON · DATE` | — | — | — | — | — | public gets a generic 404 |
| PREPTA maker credit | text only `BUILT BY PREPTA` mono 11–12px, steel | underline when linked | double ring | — | link omitted without a configured URL | — | — |

## 9. Comps in the prototype

All comps are labelled **ILLUSTRATIVE CONCEPT · DEMO DATA**, with the same fictional fixtures as Concept A for a fair comparison.

1. **Home hero.**
   - Rail on the left.
   - Condensed uppercase headline "GOOD PRINT HAS AN ADDRESS." (a tagline from `02-BRAND-SYSTEM.md`; the copy is interchangeable between concepts).
   - Plain subhead with geography and maker; a job-ticket search panel with a mono label and a yellow CTA.
   - On the right, an **index sheet**: process codes with counts computed from the demo fixtures, plus a ruled map preview with square markers.
   - A control strip divider, then the honest status line.
2. **Explore (desktop).**
   - Rail, plus a header with search and parsed query chips.
   - Left 38%: a filter key panel (process keys, IN-HOUSE ONLY toggle, sort), applied pills, the AND/OR hint, a result count with "how sorting works", and ticket cards.
   - Right: the ruled map with crosshair, readout, selected yellow marker and ticket popover.
3. **Explore (mobile).** Carbon top bar, search, horizontally scrolling filter keys, and a LIST | MAP control. The list state shows tickets; the map state shows a bottom sheet with a yellow handle.
4. **Shop profile.**
   - Huge condensed name and code line (`BE-GNT · COMMERCIAL PRINTER · 9000 GHENT · CITY-LEVEL`).
   - A halftone photo slot (placeholder), and two separate status stations (OWNER CLAIMED / CAPABILITIES REVIEWED 1 OF 5).
   - A **capability ledger** (code / capability / provision / evidence / date).
   - "NOT PROVIDED" rows for missing data, a city-level map sheet, contact visibility, a provenance log, and share actions.
5. **Instagram 4:5 cover (1080×1350).**
   - Full-bleed signal yellow with carbon type: "THE PRINT MAP / 01", "GHENT", "WHERE PEOPLE PRINT".
   - An index of process codes with demo counts, ruler ticks and a registration target.
   - Maker lockup "PRINT SHOP ATLAS · BUILT BY PREPTA" and the demo watermark.

## 10. Mobile strategy

- List first. The rail collapses into a 52px carbon top bar. Search is sticky. Filter keys scroll horizontally in one row with a "FILTERS (2)" key that opens the full sheet.
- LIST | MAP control is full-width and square, 48px tall.
- The bottom sheet has a yellow handle bar and the same three detents as A. Map cooperative gestures prevent scroll trapping.
- Condensed display text scales to 52px at 360px. Uppercase is limited to short labels so long Dutch/French words don't overflow (tested with `ZEEFDRUKKERIJ` and `GROOTFORMAATDRUK`).
- Touch targets ≥ 44px. Square keys get extra padding instead of rounding.

## 11. Social templates (direction)

- **4:5 cover:** yellow full bleed, carbon type, ruler-tick frame, control strip footer, index of codes with true counts, maker lockup, demo watermark until real data exists.
- **Story 1080×1920:** the same layout with 250px safe areas. The tall format suits the rail.
- **OG 1200×630:** carbon rail left with the mark, name in condensed caps, code boxes for up to 3 confirmed capabilities.
- Archivo variable must be exported as static TTF instances for the server renderer.

## 12. Strengths and risks

- **Strengths:** extremely scannable; speaks trade and production language; very strong, instantly recognisable social artwork; square geometry is simple to implement consistently; good dark mode.
- **Risks:**
  - **Yellow + black + directory strongly evokes Yellow Pages / Gouden Gids.** That means paid listings, which is exactly the ad-marketplace perception the spec wants to avoid.
  - Yellow/black also reads as hazard or construction.
  - Condensed uppercase hurts long-text readability, so it needs discipline.
  - Code boxes add a learning curve for designers and casual buyers (always pair codes with names).
  - The rail costs 72px of horizontal space on the map page.
