# BRAND-SYSTEM — Print Shop Atlas

**Status:** Direction A (Printed Atlas) approved 2026-10-29 with conditions (ADR-0003). Final tokens: `docs/brand/DESIGN-TOKENS.md`; copy: `docs/brand/COPY.md`. Concept B is kept below as the Gate A record. **Role:** Binding visual/content requirements; do not claim these are PREPTA's existing colors or design assets. **Implementation in code:** Tailwind v4 + shadcn/ui, section "Tailwind and shadcn/ui integration" below (ADR-0006).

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
- Document states (`default`, `hover`, `focus-visible`, `pressed`, `disabled`, `loading`, `empty`, `error`) and responsive behavior. Use design tokens in code: CSS custom properties mapped into Tailwind v4 and shadcn/ui (see "Tailwind and shadcn/ui integration").
- Meet contrast and focus requirements in every color theme; no hidden actions only revealed on hover.

## Tailwind and shadcn/ui integration (ADR-0006)

The approved Printed Atlas brand is the single design source of truth. The app implements it. It does not reinterpret it, and it ships no generic shadcn styling.

**Chain:** `docs/brand/DESIGN-TOKENS.md` (values) → `app/tokens.css` (verbatim mirror, light and dark) → `app/globals.css` (Tailwind `@theme` and shadcn's CSS variables) → `components/ui/*` (shadcn source, customised in place) → domain components. A value that is not upstream may not appear downstream.
- `tests/unit/tokens.test.ts` fails when a colour or map token in `app/tokens.css` differs from DESIGN-TOKENS §1, in the light block, the `[data-theme="dark"]` block or the system-preference block.
- `tests/unit/token-hygiene.test.ts` fails when `app/`, `components/` or `lib/` contain a raw colour, an arbitrary colour/shadow/size/radius utility, Tailwind's default palette, text scale or `sm:` breakpoint, a fixed duration, a numeric z-index (other than an internal `z-10`), a `dark:` override, a ring utility, or `transition-colors`.
- `node docs/brand/tools/contrast.mjs` checks the pairs. `pnpm test:e2e` checks, at every required width and in both themes, the computed brand styles, a 3px focus ring with a 2px offset that is at least 3:1 against what is behind it, the layers, and axe.
- Everything runs in `pnpm check` and `pnpm test:e2e`.

### Token mapping
| Brand (DESIGN-TOKENS) | In code |
|---|---|
| §1 colours: `--paper` `--panel` `--panel-2` `--ink` `--line` `--vermillion` `--vermillion-ink` `--cobalt` `--sage` `--focus` `--error` `--on-accent` | Same names in `app/tokens.css`. Utilities: `bg-paper`, `bg-panel`, `bg-panel-2`, `text-ink`, `border-line`, `bg-vermillion`, `bg-vermillion-ink`, `text-cobalt`, `bg-sage`, `outline-focus`, `text-error`, `text-on-accent`. Light by default; dark follows the system preference (`prefers-color-scheme`). `[data-theme="light"]` and `[data-theme="dark"]` blocks exist as an explicit override hook, as in atlas.css; the app does not set it. There is no theme switch: the approved header (COMPONENT-STATES §6) has none. |
| `--muted` | Stays the secondary text colour (`text-muted-foreground`). shadcn's `muted` background tint is `--hover-tint`. **Never set shadcn's `--muted` variable.** |
| Derived states (from atlas.css) | `--action-hover`, `--action-active`, `--danger-active`, `--field-disabled`, `--hover-tint` and the shadows `--e-pressed`, `--e-invalid`, `--e-rule`, `--e-halo` live in `app/tokens.css`. Utilities: `bg-primary-hover`, `bg-primary-active`, `bg-destructive-active`, `bg-field-disabled`, `bg-accent`, `shadow-pressed`, `shadow-invalid`, `shadow-rule`, `shadow-halo`. Components never write colour or shadow maths. |
| `--map-*` | Plain variables, the source for the MapLibre style (SL2). |
| §2 aliases | `--color-page` → `bg-background` · `--color-surface` → `bg-card`, `bg-popover` · `--color-surface-selected` → `bg-panel-2` · `--color-text` → `text-foreground` · `--color-text-secondary` → `text-muted-foreground` · `--color-border` → `border-border` · `--color-border-strong` → `border-input`, `border-ink` · `--color-action` → `bg-primary` · `--color-action-label` → `text-primary-foreground` · `--color-link` → `text-link` · `--color-focus` → the global focus rule · `--color-danger` → `text-destructive`, `border-destructive`. The marker and cluster aliases stay plain variables for the map components. |
| §3 type | `font-display` Space Grotesk, `font-sans` IBM Plex Sans, `font-mono` IBM Plex Mono, loaded by `next/font` with the variables on `<html>`. Scale utilities `t-display t-h1 t-h2 t-h3 t-lede t-label t-caption t-num`, prefixed `t-` so class merging never mistakes them for colours. Body 17px, 16px on phones. Tailwind's default text scale is reset (`text-sm` generates nothing): component text uses `text-(length:--fs-small)` and its siblings `--fs-body`, `--fs-caption`, `--fs-control` (16, buttons and fields), `--fs-control-sm` (15, labels, tabs, small buttons), `--fs-control-lg` (17), `--fs-title` (24, dialog), `--fs-title-sm` (19, popover and sheet), `--fs-wordmark` (20, 18 on phones); the last five are atlas.css values. |
| §4 space and layout | Tailwind's 4px scale: `--s-N` is spacing N (`p-3` = 12px). `page-container` (max 1440, margin 48/32/16), `max-w-reading` (70ch), `section-head` (2px ink rule). Breakpoints `md` 768, `lg` 1024, `xl` 1280, `2xl` 1440 (Tailwind's `sm` is removed: 640 is not a brand breakpoint). |
| §4 radius | `rounded-sm` marker 4 · `rounded-md` control 8 · `rounded-lg` card 10 · `rounded-xl` sheet 16 · `rounded-full` for chips and pills only. No arbitrary radius. |
| §4 borders | Hairline `border` (1px, line) · control `border-(length:--bw-control) border-input` (1.5px) · section `section-head` or `border-t-2`. |
| §4 elevation, motion | `shadow-e1`, `shadow-e2`. `duration-(--t-fast)`, `duration-(--t-base)`, `duration-(--t-slow)`, `ease-atlas`. State changes use the `t-fade` utility (fast brand fade; it leaves out `outline-color`, so the focus ring never fades in from `currentColor`). `prefers-reduced-motion` turns every animation and transition off (tokens.css). |
| §4 layers | The DESIGN-TOKENS layers, as `z-(--z-…)`: header 20, sheet 30 (shadcn Sheet), popover 40 (select, popover, tooltip), modal 50 (dialog), toast 60. **One exception:** while a modal is open, select, popover and tooltip step to modal + 1 (a `:has()` rule in `app/globals.css`), because anything opened from inside a dialog must sit above it. Map layers (0, 10) belong to the map components. |
| §4 focus | One global rule: `:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px }`, outside the control. Components set no `outline-none` and no ring utilities. `outline-hidden` appears only on overlay containers and on listbox options, whose highlight is the selected tint plus a 3px vermilion rule. The ring must be at least 3:1 against what is behind it: joined segments get a page-coloured halo (`shadow-halo`, raised with `z-10`) so the ring never sits on a neighbouring ink-filled segment. The e2e suite measures this for every control type in both themes. |
| §5 signatures | Custom components, not shadcn: S1 marker, S2 crop frame, S3 plate caption, S4 grid references, S5 catalogue number, S6 contour field, S7 halftone, S8 sample stripe (`sample-stripe`), S9 process icons. They use the same tokens. |
| §6 logo | `components/brand/logo.tsx`: inline Mark 1, sheet follows the theme, point is `--logo-point` (`#C2381F`, fixed). Static files in `public/brand/`. |

### Component map
| shadcn/ui | Brand pattern (COMPONENT-STATES) | Notes |
|---|---|---|
| `button` | Actions §1, as drawn in atlas.css | `default` primary · `secondary` · `ghost` text link · `destructive` danger · `outline` icon/neutral · `link`. Heights 48, `sm` 40 (44 on touch), `lg` 56, `icon` 44; label 16px/600 (15 and 17 for `sm` and `lg`); 1px borders. Disabled is `aria-disabled="true"` plus visible reason text, 40% opacity, no hover; the component blocks activation itself, so the button stays focusable. Loading is `aria-busy` plus the `spinner` utility. |
| `input`, `label` | Search and forms §2, §5 | Visible label always. 48px, 1.5px ink border. Invalid: `aria-invalid` plus a message linked by `aria-describedby`. Disabled: dashed border. |
| `native-select` | Sort select §2 (`size="sm"`), form select | The **Sort** control is a native `<select>` (COMPONENT-STATES §2): 40px, hairline border, 15px/500. The default size is a form field like `input`. |
| `select` | Form fields (Radix listbox) | The trigger shares the form field box (`lib/field-control.ts`). Not for Sort. The listbox is the suggestions list: 48px rows, selected tint plus a 3px vermilion rule. |
| `toggle` | Segmented control §2 | `components/brand/segmented-control.tsx` builds the List \| Map switch from `Toggle` buttons: a `group` of `aria-pressed` buttons, one pressed (none in the D-031 landscape split view, where both views show: COMPONENT-STATES §2 and §3a), **not** a tablist and not shadcn `toggle-group` (Radix gives that radio semantics). |
| `tabs` | Real tabbed content | Nav underline only: the active tab carries a 2px `--vermillion-ink` rule. |
| `dialog` | Modal §6 | Focus trap, Esc, focus returns to the trigger (Radix). |
| `sheet` | Filter sheet §2, mobile menu §6 | Page-coloured, ink edge, `rounded-xl` on free corners. |
| `popover` | Detail popover | Dialog role: give the content `aria-labelledby` or `aria-label`. The MapLibre marker popup is a custom component. |
| `tooltip` | Evidence tooltip §4 | Ink fill. Wording from COPY.md §6 only. On the profile the same ink-fill note is a `popover` from a button, so it opens on tap too (D-042). |
| `table` | Capability, legend and moderation tables §4 | Mono caps heads. A table that scrolls sideways sits in a focusable, named region. The capability table stacks on phones. |
| `sonner` | Toast §6 | Raise toasts only through `lib/toast.tsx` (ESLint blocks importing `sonner` elsewhere). Ink fill, bottom-left on desktop and bottom-centre on phones (up to 767px), auto-dismiss after 5s, `role="status"`. Errors are a panel with an `--error` border and icon, `role="alert"`, and stay until closed. |

### Rules
1. **Only brand values exist.** `app/globals.css` resets Tailwind's default colours, radii, shadows and text scale and drops the `sm` breakpoint, so `bg-zinc-100` or `text-sm` generate nothing. No raw hex, arbitrary colour, shadow, size or radius in components: hover, pressed, disabled, invalid and halo values are derived tokens (see the token table). The one literal brand constant, the logo point, lives in `--logo-point`. `tests/unit/token-hygiene.test.ts` enforces this.
2. **Reusable branded variants.** A pattern used on two screens becomes a `cva` variant in `components/ui/*` or a component in `components/brand/` or `components/shared/`. Pages do not repeat long class strings.
3. **One system everywhere.** Desktop, mobile, owner dashboard and moderation screens use the same tokens and components. They differ in density and layout, never in palette or component set.
4. **Dark mode comes from the tokens.** No `dark:` colour utilities in components. Adjust the token pair instead. Showing or hiding an icon per theme is fine.
5. **After `pnpm exec shadcn add <name>`** (the CLI pinned in `package.json`): replace the default sizes, rings, shadows, durations, z-index and `dark:` classes; map it with the tables above; check the generated source for plain `var(--…)` uses; add the component to `/design-system`. Never run `shadcn init` or `shadcn apply`: they overwrite `app/globals.css`. A select, popover or tooltip opened inside a dialog works because of the layer rule above; keep its `data-slot` names.
6. **Accessibility is part of the variant.** Contrast pairs come only from DESIGN-TOKENS. Touch targets are at least 44px on phones. Labels are visible. No state is colour-only. Axe (WCAG 2.0 to 2.2 A/AA plus best practice) must be clean in light and dark at 360, 390, 768, 1280 and 1440 wide.
7. **The rendered prototype wins where text and CSS differ.** D-025 approved what `docs/brand/system/atlas.css` draws, so the button follows it (1px borders, 16px label, hover and pressed mixes, always-underlined ghost). COMPONENT-STATES §1 is to be reworded to match. Known additions on purpose: the focus halo on joined segments, `rounded-sm` (4px) on listbox rows where the prototype uses 6px (no 6px token exists), and list rows at 48px.
8. **Deferred to SL3** (same rules when they arrive): form, field, textarea, checkbox, radio, switch, badge, skeleton, dropdown menu, combobox/command, pagination, alert, avatar, breadcrumb, and any other shadcn component the product needs.
9. **Filters without JavaScript (ticket 13, 2026-11-07): progressive enhancement, not an exception.** Once the page runs, the Explore filters are shadcn components: each value a `toggle` (`variant="chip"`, `aria-pressed`, as COMPONENT-STATES §2 specifies) with its value in a hidden field, and in-house the `switch` (added with the pinned CLI, restyled to atlas.css `.switch`). Radix controls are buttons that do nothing without JavaScript, but the filters must also work as a plain GET form (FR-010, ticket 13). So before hydration, and without JavaScript, the same form renders native checkboxes in their place, drawn from the same tokens: `facetChip` (`lib/field-control.ts`) and the `switch-track` utility (`app/globals.css`, ported from atlas.css `.switch`, which is a native input there too). That fallback has checkbox semantics instead of `aria-pressed`, the right semantics for a native control. *(Amended for phones by ticket 101, 2026-11-19, D-079, **approved by the owner on 2026-11-19** on the conditions D-079 lists: where the browser runs scripts, a phone shows the Filters button from the first paint instead of the inline form, chosen by the CSS `scripting` media feature, so the map shell does not move when the page runs; the button opens its sheet once the page has run. Without JavaScript, and in browsers without that media feature until the page runs, phones keep the inline form as described here. Evidence: `docs/review/evidence/101-cls/README.md`.)*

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
- Original vector master mark and favicon; CSS tokens (`docs/brand/system/atlas.css` for the prototypes, `app/tokens.css` and `app/globals.css` for the app); social design template; screenshot-based visual QA review (`docs/review/stack-validation/` for the Next.js/shadcn screen).
- A small PREPTA maker lockup that remains legible but subordinate to the product name. If PREPTA brand assets are not available, use the PREPTA name in text only.
