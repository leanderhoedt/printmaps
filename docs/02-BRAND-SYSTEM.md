# BRAND-SYSTEM — Print Shop Atlas

**Status:** Direction A (Printed Atlas) approved 2026-10-29 with conditions (ADR-0003). Final tokens: `docs/brand/DESIGN-TOKENS.md`; copy: `docs/brand/COPY.md`. Concept B is kept below as the Gate A record. **Role:** Binding visual/content requirements; do not claim these are PREPTA's existing colors or design assets.

## Brand architecture
- **Master public brand:** `PRINT SHOP ATLAS` (provisional). This is the product users remember and share.
- **Visible maker credit:** `A project by PREPTA` (approved 2026-10-29, ADR-0003; long form in `docs/brand/COPY.md` §2) in footer, About and appropriately in homepage/press/owner areas. PREPTA is the maker, not a hidden sponsor, and not the headline brand.
- **Do not imply:** print shops are PREPTA clients; PREPTA endorses each shop's quality; the atlas is legally or editorially operated by another independent organization.
- **Allowed brand move:** a small `A project by PREPTA` lockup and contextual owner tool promotion. **Disallowed:** PREPTA logos covering marker pins, persistent SaaS trial CTA, fake partner badging, unmarked UTM lead capture, or pay-to-rank.

## Brand strategy
- **Audience:** print buyers and designers first; print-shop owners and production managers as active contributors.
- **Promise:** `Find the right print shop, not just the nearest one.`
- **Territory:** cartography × printmaking × local discovery × quiet technical precision.
- **Personality:** editorial, tactile, confident, curious, contemporary; **not** corporate SaaS, childlike, artificially nostalgic, or overdecorated.
- **Voice:** straightforward; know the difference between process, product and finishing; show uncertainty; celebrate craft; be useful before marketing.
- **Tagline experiments:** `Good print has an address.` / `A field guide to the people who print.` / `Meet the makers behind print.` Choose one for hero, A/B only with real traffic and consent compliant tracking.

## Two visual territories to present at Gate A

### Concept A — The Printed Atlas (preferred initial hypothesis)
A modern editorial field guide. Warm ivory canvas, strong near-black display type, vivid vermilion/cobalt accents, modular print-production tags, subtle crop marks and registration cues. Maps have approachable neutral basemap; markers are little numbered/coordinated labels, not random colored teardrops. Use ample negative space. Strong typography is the main illustration.

### Concept B — The Print Workshop Index
More industrial/minimal. Cool white, carbon and bright signal-yellow; typography reminiscent of industrial indexing and sample labels, bold vertical rail, strong black-and-white production photography. Map UI resembles a precise production control interface without becoming dark admin software.

**Gate output:** two responsive page comps each for (1) landing hero and atlas preview, (2) discover map/list, (3) one shop profile, (4) one Instagram carousel cover. Document why one is selected. Implement the chosen concept consistently, rather than mixing directions.

## Provisional tokens for Concept A (change only with ADR)

| Token | Light | Dark | Usage |
|---|---|---|---|
| `--paper` | `#F7F4ED` | `#151A1D` | Primary page backdrop |
| `--ink` | `#192126` | `#F7F4ED` | Main typography |
| `--vermillion` | `#EC5037` | `#FF7A60` | Graphics and display text ≥ 24px only: halo, stripe, registration motif (fails AA as body text: 3.31:1) |
| `--vermillion-ink` | `#C2381F` | `#FF7A60` | **v1.1 (AM-14, ADR-0003):** brand accent for everything text-sized, primary button fill (white label 5.41:1), selected marker, logo point |
| `--cobalt` | `#2B52CE` | `#89A2FF` | Map interaction and location accents |
| `--sage` | `#C7D9CE` | `#31433A` | Secondary low-key backgrounds |
| `--panel` | `#FFFEFB` | `#222B30` | Cards / sheets |
| `--line` | `#D9D7CF` | `#4A5458` | Hairline borders |
| `--muted` | `#59636A` | `#BAC5CB` | Secondary text |
| `--focus` | `#205CCB` | `#B7C5FF` | Accessible visible focus outline |
| `--error` | `#B72626` | `#FF9A9A` | Error states only |

**AM-14 (v1.1):** `--panel-2`, `--on-accent` (dark `#151A1D` labels on dark accents) and the map tokens `--map-land/water/park/street/arterial/rail/boundary/label` are defined in `docs/brand/DESIGN-TOKENS.md` §1. That file is authoritative for implementation, and `docs/brand/tools/contrast.mjs` checks it.

These are proposed brand colors, **not verified PREPTA colors**. Test WCAG text contrast per use; adjust token pairs, not per-component random tweaks. Avoid making body copy vermilion on paper if it fails contrast. Background noise and halftone must remain low contrast and never interfere with content.

### Type
- Primary display: **Space Grotesk** (open font) with balanced optical sizes, slightly tight tracking for large headings; fallback sans-serif.
- Text: **IBM Plex Sans**; fallback `system-ui, sans-serif`.
- Data chips / coordinates: **IBM Plex Mono** sparingly; never for paragraphs.
- Load via managed optimization or local licensed font assets; respect performance and licensing. Avoid downloading arbitrary commercial typefaces or exporting font files.

### Hierarchy
- Display 56–88px desktop (fluid), 38–52px mobile; hero line-height 0.95–1.03 depending rendering.
- H1 editorial, tight; H2 34–48; H3 22–30; base 16–18; helper 13–14 but never illegibly small.
- Layout rhythm: 4px base; sectional spacing 64–120 desktop and 48–72 mobile.
- Max container 1440px, content reading width 65–75ch; map/list may use full viewport.
- Border radii: mostly 8–16px, NOT pill everything. Chips can be capsules; image radius 10–12.
- Thin rules, bold section labels, a few highly intentional geometric shapes.

### UI motifs
- **Registration marks** on social graphics and selective banners (not interactive affordances).
- **Catalog number labels** for city/category counts and shop index, based on real data only.
- **Print sample stripes** as small accent, never rainbow gradient backgrounds.
- **Simple 1px grid** as optional background in illustrations; obey reduced motion.
- **Marker language:** selected = vermilion with high contrast ring; unselected = ink/cobalt; clusters show real counts; color must not be sole differentiator.
- **Cards:** a little asymmetry permitted in editorial sections; directory cards remain disciplined and scan-friendly.
- **Map:** serious cartographic legibility first. Keep attribution visible, reduce visual competition with site chrome, never imply tiles are the atlas's own creation.

## Logo requirements
Create 3 original vector explorations. Prioritize simple wordmark `PRINT SHOP ATLAS` plus a custom mark based on sheet registration / map grid / printer's alignment—not literal printer clip art. Must work at 24px, in 1 color, and with paper-dark inversion. Provide SVG source in repo; test favicon at 16/32px. **Do not recreate StartupMap's logo or trade dress.** Avoid using PREPTA's identity without supplied official assets. Logo decision documented in `docs/adr/`.

## Visual assets and photography
- Favor authentic process photography, materials, close-up finishing techniques, printed matter, machinery, owner-authorized portraits.
- For real shops, only display media with rights recorded and alt text; never generate images implying a real shop owns equipment it has not confirmed.
- Image placeholders: branded abstract editorial patterns, paper/registration illustrations; always clearly generic.
- Generate share graphics from data and permitted media with deterministic layouts; avoid thin, unreadable type on mobile.
- Store image origin, photographer/rights, license, attribution, release requirements and takedown state. No hotlinked random web images or unsourced Google Street View screenshots.

## Required components with visual variants
- Buttons (primary, secondary, ghost, danger, disabled, loading), accessible badges (evidence provenance, processes), icon+label, input, search and suggestions, combobox, filter sheet, pills, city link, directory card, selected/hover card, marker, clusters, mobile map sheet, empty state, toast, modals, list pagination, skeleton, image placeholder, file upload, moderation status, claim progress, source/date citation, editorial heading, PREPTA maker credit, social export preview.
- Document states (`default`, `hover`, `focus-visible`, `pressed`, `disabled`, `loading`, `empty`, `error`) and responsive behavior. Use design tokens in code, preferably CSS custom properties mapped to Tailwind.
- Meet contrast and focus requirements in every color theme; no hidden actions only revealed on hover.

## Page-by-page art direction
1. **Homepage:** dramatic but plain-language headline, large map crop/preview, category explorer, selected real places if available, section about why the map exists, subtle PREPTA maker credit. Hero must feel like a product, not a SaaS ad.
2. **Explore:** delightful filter chips, efficient results list, ample map space, strong selected states, restrained sticky UI; phone list/map switch and accessible filter drawer.
3. **Shop profile:** confident masthead, name/location/website, capability table with `in-house/outsourced`, provenance labels, studio-like picture field, claim/correct/share affordances. Make shop the hero.
4. **City/capability landing:** editorial SEO page with map and curated explanatory paragraph; not a generic programmatic heading with no useful content.
5. **Owner area:** calmer utilitarian design built on same typography/colors; actionable confirmation, no growth hacking.
6. **Admin:** efficiency and distinction of pending/published/rejected; still same identity.
7. **Social:** social card shares a distinctive brand motif, shop/city information and subtle `Print Shop Atlas · A project by PREPTA`, with excellent typography at 1080px width.

## Copy examples
- H1: `Great print starts with the right people.`
- Subhead: `Discover local printers by place, process and craft.`
- Search label: `Search a city, print shop or specialty`.
- Filter hint: `Find a shop that handles [process] in-house` (only when data supports it).
- Owner CTA: `Is this your shop? Claim this profile`.
- Nomination CTA: `Know a shop we missed? Add it`.
- Evidence label: `Owner reported · updated 12 Oct 2026` (date from data).
- Bad empty state: `No perfect match. Try fewer filters—or suggest a printer.`
- Footer: `Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation.`

## Brand QA and design vetoes
- No generic dashboard hero with three floating KPI cards; no pointless charts on landing.
- No lorem ipsum in final UI, fake testimonials, made-up metrics or sample logos presented as genuine shops.
- No stock gradient blobs, repetitive three-column feature-card fatigue, or unconsidered rounded corners.
- No emoji as primary UI icon system; use polished accessible vector iconography.
- Check at desktop 1440/1280, tablet 768, mobile 390/360; compare intended hierarchy against actual screenshots.
- At Gate A request brand direction selection; do not publicly launch on a provisional identity.

## Deliverables
- `docs/brand/BRAND-DECISION.md`, `docs/brand/DESIGN-TOKENS.md`, `docs/brand/COMPONENT-STATES.md`, `docs/brand/COPY.md`, `docs/brand/SCREEN-REVIEW.md` (create when planning starts).
- Original vector master mark and favicon; CSS tokens; social design template; screenshot-based visual QA review.
- A small PREPTA maker lockup that remains legible but subordinate to the product name. If PREPTA brand assets are not available, use the PREPTA name in text only.
