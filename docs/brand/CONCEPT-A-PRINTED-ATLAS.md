# Concept A — The Printed Atlas

**Status:** Gate A concept, AWAITING HUMAN APPROVAL (see `BRAND-DECISION.md`). Not a public brand. Not PREPTA's identity.
**Prototype:** `docs/brand/prototypes/concept-a-printed-atlas.html` (single file, illustrative, synthetic demo data)
**Screenshots:** `docs/brand/screenshots/concept-a/`
**Implements:** `docs/02-BRAND-SYSTEM.md` § Concept A, with the token changes proposed below.

## 1. Idea

A modern editorial **field guide that is also an atlas**. Every city is a *plate*, every shop an *entry* with a catalogue number, every capability a line in a specimen-style table. Typography carries the brand. The map works like a serious atlas page: neutral and legible, with grid references in the margins and numbered labels instead of teardrop pins. Print production marks (crop marks, registration targets, colour-bar stripes) show up only at the edges, the way they do on a press sheet: around the content, never on top of it.

**Why it fits.** The promise is "find the right print shop, not just the nearest one". Capability evidence matters more than proximity, so the concept treats information design as the hero. Warm paper and ink feel tangible and craft-literate, not like SaaS. Numbered markers and catalogue numbers connect map, list and profile without depending on colour.

**What it must never become:** nostalgic letterpress kitsch, faux-aged paper textures, sepia, or decoration that competes with data.

## 2. Visual references and rights review

| Reference (genre/convention, not a specific work) | What we borrow | Rights position |
|---|---|---|
| Printers' marks: crop marks, registration targets, colour control strips | Shapes at sheet edges, the registration target as the mark's logic | Functional technical conventions. Drawn originally in SVG; nothing copied. |
| Atlas plate conventions: plate numbers, marginal grid references (A–F / 1–5), coordinate ticks | Map framing, plate captions, grid refs | Generic cartographic conventions. Original drawing; no scans of any atlas. |
| Natural-history field guides: numbered entries, specimen tables | Catalogue numbers, the capability table as a "specimen sheet" | Genre convention only. |
| Swiss/International Typographic Style grids | 12-column editorial grid, strong rules, asymmetric balance | Public design tradition. |
| Risograph print culture (vermilion + blue on warm stock) | Two-accent palette on ivory | Colour combinations are not protectable; tokens below are our own proposals. |

**Assets used in the prototype:**
- Space Grotesk (Florian Karsten, SIL OFL 1.1).
- IBM Plex Sans and IBM Plex Mono (IBM, SIL OFL 1.1). Loaded from Google Fonts for the local preview only; production must self-host (for example `next/font`) to avoid third-party IP transfer.
- Icons are inline original SVG paths. Production uses Lucide (ISC licence).
- The basemap is an original fictional illustration, not real geography and not tiles. No photography, stock imagery, third-party logos or PREPTA assets.

**Not used:** StartupMap UI, layout, colours or trade dress. We deliberately avoid the generic map-directory pattern (teardrop pins, dark basemap, floating card carousel, KPI tiles). A human should still do a side-by-side trade-dress check before launch (Gate C).

## 3. Tokens

The spec's provisional tokens are kept, with three additions proposed (an ADR is required at selection):
- `--vermillion-ink` is text-safe.
- `--map-*` are basemap tokens.
- `--panel-2` is a selected-state tint.

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--paper` | `#F7F4ED` | `#151A1D` | Page backdrop |
| `--panel` | `#FFFEFB` | `#222B30` | Cards, sheets, inputs |
| `--panel-2` *(new)* | `#FBF1EA` | `#2A2422` | Selected card tint (always paired with a border, never colour alone) |
| `--ink` | `#192126` | `#F7F4ED` | Main type, unselected markers, rules |
| `--muted` | `#59636A` | `#BAC5CB` | Secondary text (≥ 4.5:1 on paper and panel) |
| `--line` | `#D9D7CF` | `#4A5458` | Hairlines (decorative; never the only boundary of an input) |
| `--vermillion` | `#EC5037` | `#FF7A60` | Selected marker, registration motif, display type ≥ 24px, graphic accents |
| `--vermillion-ink` *(new)* | `#C2381F` | `#FF7A60` | Text-size vermilion, primary button fill (white label) |
| `--cobalt` | `#2B52CE` | `#89A2FF` | Links, location accents, cluster fill |
| `--sage` | `#C7D9CE` | `#31433A` | Low-key bands, parks on map |
| `--focus` | `#205CCB` | `#B7C5FF` | 3px focus ring with 2px offset |
| `--error` | `#B72626` | `#FF9A9A` | Errors only |
| `--map-land` *(new)* | `#F1ECE2` | `#1C2226` | Basemap land |
| `--map-water` *(new)* | `#CFDCEB` | `#1F3044` | Basemap water |
| `--map-street` *(new)* | `#FFFFFF` | `#2C363C` | Minor streets |
| `--map-arterial` *(new)* | `#E9E1D1` | `#3A454C` | Major roads and the ring road |

### Contrast (computed by `node docs/brand/tools/contrast.mjs`, exit 0)

| Pair | Ratio | Allowed use |
|---|---|---|
| ink / paper | 14.86:1 | all text |
| muted / paper · muted / panel | 5.59:1 · 6.09:1 | secondary text |
| muted / sage | 4.17:1 | **large text only.** Use ink on sage for body text. |
| vermillion / paper | 3.31:1 | **graphics and ≥ 24px display only.** It fails for body text. |
| vermillion-ink / paper | 4.93:1 | text-size vermilion |
| white / vermillion-ink | 5.41:1 | primary button label |
| white / vermillion | 3.64:1 | large labels only (the reason `--vermillion-ink` exists) |
| ink / vermillion | 4.48:1 | **large text only** (WCAG large = ≥ 24px, or ≥ 18.66px bold). Marker numbers are smaller, so selected markers use `--vermillion-ink` + white (5.41:1). |
| cobalt / paper · white / cobalt | 5.97:1 · 6.56:1 | links, cluster labels |
| focus / paper | 5.53:1 | focus ring (needs 3:1) |
| Dark theme pairs | all ≥ 6.8:1 | see script output |

## 4. Typography

| Role | Family | Settings |
|---|---|---|
| Display / headings | Space Grotesk 500–700 | Tracking −0.03em at ≥ 56px, −0.015em at 22–48px. Line-height 0.96–1.02 for display, 1.1 for H2/H3. |
| Text / UI | IBM Plex Sans 400/500/600 | 16–18px body, line-height 1.5. Labels 14–15px. Never below 13px. |
| Data / catalogue | IBM Plex Mono 400/500 | Catalogue numbers, coordinates, dates, counts, grid refs. 11–14px, tracking +0.04em, uppercase allowed for overlines. Never paragraphs. Tabular numerals for counts. |

Fluid scale (desktop → 360px mobile): Display `clamp(44px, 6.2vw, 88px)`, H1 profile `clamp(40px, 5vw, 72px)`, H2 `clamp(28px, 3vw, 44px)`, H3 `clamp(20px, 1.8vw, 26px)`, body 17px desktop and 16px mobile, caption 13–14px.

## 5. Layout, spacing, shape

- 4px base. Section spacing 96–120 desktop, 56–72 mobile. Max container 1440, reading width ≤ 70ch.
- 12-column grid, 24px gutters, 48px outer margin desktop, 32px tablet, 16px mobile.
- Radii: 10px cards, 8px inputs and buttons, chips are capsules, map markers are 4px rounded squares. Nothing else is pill-shaped.
- Rules: 1px `--line` hairlines. A 2px `--ink` rule is used only to open a major section (like a page head in a field guide).
- Elevation: almost none. Cards are flat with hairlines; only the map popover and the mobile bottom sheet get a soft shadow (`0 8px 24px rgb(25 33 38 / .14)`).

## 6. Motifs (budgeted)

| Motif | Where | Limit |
|---|---|---|
| Crop marks | Outside the corners of the map plate, profile masthead, social artwork | Max one framed object per viewport |
| Registration target | Brand mark logic, social artwork, empty states | Never as an interactive control |
| Catalogue numbers (`No. 001`, `01`) | List cards ↔ map markers ↔ profile | Must come from data (list position or stable shop index), never decorative fake numbers |
| Grid references (A–F / 1–5) | Map plate margins, desktop only | Decorative and `aria-hidden`; real coordinates go in text |
| Sample stripe (ink · vermilion · cobalt · sage blocks) | Footer and social artwork only | Never a gradient, never rainbow |
| 1px grid background | Empty and placeholder illustrations | Opacity ≤ 6%; respects reduced motion (static) |

## 7. Map language

- **Basemap:** warm `--map-land`, cool `--map-water`, sage parks, white streets, ring road in `--map-arterial`. Labels in Plex Sans 11–12px `--muted`. No terrain shading, no saturated POIs, and **provider attribution stays visible bottom-right at every size**.
- **Marker (unselected):** 28×22 rounded-square label, `--ink` fill, white mono number (the list position). Number + shape carry meaning, so colour is not the only differentiator.
- **Marker (hover/focus):** 2px `--paper` inner ring + 3px `--focus` outer ring. Number unchanged.
- **Marker (selected):** 34×26, `--vermillion-ink` fill, **white** number (5.41:1), 3px `--ink` outline, a downward notch, and a `#EC5037` halo ring as the graphic accent. A pulse ring is shown only when `prefers-reduced-motion: no-preference`. (Corrected 2026-10-29 after axe flagged the earlier "ink on `#EC5037`" spec at 4.48:1.)
- **Cluster:** `--cobalt` circle, white mono count (the real count from the server), diameter scales in 3 steps (32/40/48). Activating it zooms to its expansion. At max zoom it opens a list popover (for co-located shops).
- **Popover:** panel card, 280px, name + city + top 2 capabilities + "View profile". Content is escaped text only.
- **Controls:** zoom +/−, optional "Use my location" (asks permission only on press), "Update results when the map moves" checkbox. All 44px targets, keyboard reachable, no focus trap.

## 8. Components and states

| Component | Default | Hover | Focus-visible | Pressed / selected | Disabled | Loading | Empty / error |
|---|---|---|---|---|---|---|---|
| Primary button | `--vermillion-ink` fill, white label, 8px radius | darken 8% | 3px `--focus` ring, 2px offset | inset 1px ink | 40% opacity + `aria-disabled`, no hover | label → "Searching…" + 16px spinner, width locked | — |
| Secondary button | panel fill, 1px ink border | paper fill | focus ring | ink fill, paper label | as above | as above | — |
| Ghost / link button | ink label, underline on hover | underline | focus ring | — | muted label | — | — |
| Danger (admin) | `--error` border + label | `--error` fill, white label | focus ring | — | — | — | — |
| Filter chip (facet) | panel, 1px line, capsule | ink border | focus ring | ink fill, paper label, ✓ glyph (`aria-pressed=true`) | muted, dashed border | — | "No shops yet" count 0 → disabled with reason |
| Applied pill | sage fill, ink label, ✕ button (named "Remove Offset filter") | ✕ darkens | focus ring on ✕ | — | — | — | — |
| Provision mark | ● In-house (filled) · ○ Outsourced (hollow) · ◌ Not confirmed (dashed) | — | — | — | — | — | Always paired with the text label |
| Evidence label | mono 12px: `EDITOR CHECKED · 03 SEP 2026`, `OWNER REPORTED · 12 OCT 2026`, `IMPORTED · <source>` | tooltip explains what was checked | focusable trigger | — | — | — | — |
| Directory card | panel, hairline, 10px radius, catalogue number | ink border | focus ring around the whole card link | `--panel-2` + 4px vermilion left rule + `aria-current="true"` | — | skeleton: 3 grey bars, no shimmer under reduced motion | — |
| Search input | panel, 1.5px ink border, visible label above | — | focus ring | — | — | inline spinner, debounced 250ms | suggestion list "No match — add a shop?" |
| Toast / live status | ink fill, paper text, bottom-left | — | — | — | — | — | `role="status"` for results counts, `role="alert"` for errors |
| Claim progress | 4 steps (Requested → Evidence → Editor review → Approved), mono step numbers | — | — | current step `--vermillion-ink` with white numeral | — | — | rejected shows the reason text |
| Suppression notice (admin only) | sage band, "Hidden from public · reason · date" | — | — | — | — | — | Public visitors only ever get a generic 404 |
| Image placeholder | paper, crop marks, registration target, "No photos yet" | — | — | — | — | — | Never fake shop photography |
| PREPTA maker credit | text only: "built by PREPTA", Plex Sans 13–14px muted | underline if a configured link exists | focus ring | — | Link omitted when `NEXT_PUBLIC_PREPTA_URL` is unset | — | — |

## 9. Comps in the prototype

All comps are labelled **ILLUSTRATIVE CONCEPT · DEMO DATA**. All shops are fictional `Demo …` fixtures with `.example` websites and city-level locations.

1. **Home hero.**
   - Left column: overline "A field guide to print shops — starting in Belgium", the display H1 "Great print starts with the right people.", subhead, labelled search with a primary button, process chips, and the maker line under the search.
   - Right column: the **map plate** with crop marks, grid refs and numbered markers, captioned like an atlas plate.
   - Below: a process index with catalogue numbers and the honest status "Building the atlas, one shop at a time."
2. **Explore (desktop).** 40/60 split. The left panel has the sticky filter bar, applied pills, a plain-language AND/OR hint, a result count with a "how sorting works" link, and cards. The right side is the map with a selected marker and popover. The selected card and marker are synchronised.
3. **Explore (mobile).**
   - Sticky search plus "Filters (2)" and a List | Map segmented control.
   - List state shows cards.
   - Map state shows a peeking bottom sheet with the selected shop.
4. **Shop profile.**
   - Masthead: catalogue number, name, location precision, and actions (website, share, suggest correction).
   - Two separate status signals: *Owner claimed* and *Capabilities reviewed (1 of 5)*.
   - Capability sheet: capability, group, provision, evidence and date.
   - Missing data stated as missing, a city-level mini plate, contact visibility, a media placeholder, a provenance/freshness note, and the share panel.
5. **Instagram 4:5 cover (1080×1350).** "The Print Map — No. 01 / Where do people print in Ghent?". It includes the map plate, one data point computed from the demo fixtures, a crop-mark frame and the maker lockup "Print Shop Atlas · built by PREPTA".

## 10. Mobile strategy

- *(Superseded 2026-10-30 by D-026: phones open map-first with a half-height results sheet; results stay first in focus order.)* Results first. `/explore` opens on **List** on phones (the list is the accessible equivalent). The map is one tap away and the segmented control is always visible.
- The search + filter bar is sticky, 56px tall, with ≥ 44px touch targets.
- The filter drawer is a full-height sheet with grouped chips, a live count on the apply button ("Show 5 shops"), and Reset. Focus is trapped while open and returns to the trigger.
- Map: cooperative gestures (two-finger pan) so the page never gets trapped. The bottom sheet has three detents (peek 120px / half / full). The sheet content is a normal list item, so the same focus order applies.
- Profile: actions collapse to a sticky bottom bar (Website · Share), and the capability table becomes stacked definition rows.
- Display type drops to 44px at 360px. Catalogue numbers and grid refs are hidden below 768px; crop marks stay.

## 11. Social templates (direction)

- **4:5 cover:** paper, crop-mark frame at 40px inset, mono series label, Space Grotesk headline ≤ 3 lines at ~110px, a map plate inset, one true data point, maker lockup bottom-left, demo/illustrative watermark until real data exists.
- **Story 1080×1920:** same system with 250px top and bottom safe areas; the link CTA sits outside the safe areas.
- **OG 1200×630:** plate number + name + city + up to 3 confirmed capabilities, with no contact data.
- Fonts must be embedded as TTF/OTF for the server renderer (Satori does not read WOFF2).

## 12. Strengths and risks

- **Strengths:** reads as print-literate and editorial. Calm enough for owner and admin screens. The numbered marker language is distinctive and accessible. Mixed-case type handles long Dutch/French words well.
- **Risks:**
  - Ivory + grotesk + vermilion is a fashionable 2020s editorial look, so distinctiveness depends on the cartographic details actually shipping.
  - Space Grotesk is common in tech branding.
  - Vermilion must be disciplined (two tokens) to stay AA.
