# Design Tokens: Print Shop Atlas (Direction A: Printed Atlas)

**Status:** Direction A approved by the project owner on 2026-10-29 (ADR-0003). The colour, type, space and signature tokens are final for validation designs and implementation; changing them needs an ADR and owner approval. **Logo tokens (§6) stay provisional until the mark validation is approved (D-025).**
**Not PREPTA's identity.** These are Print Shop Atlas tokens, not verified PREPTA colours.
**Contrast evidence:** `node docs/brand/tools/contrast.mjs` (exit 0) checks every semantic and social pair in this file, light and dark (section "Approved A"). Any new pair must be added there.

"Printed Atlas" is the name of the visual direction. The product's working name stays **Print Shop Atlas**.

## 1. Colour: raw tokens

| Token | Light | Dark | Rule |
|---|---|---|---|
| `--paper` | `#F7F4ED` | `#151A1D` | Page backdrop |
| `--panel` | `#FFFEFB` | `#222B30` | Cards, sheets, inputs |
| `--panel-2` | `#FBF1EA` | `#2A2422` | Selected tint. Always paired with a border/rule, never colour alone. |
| `--ink` | `#192126` | `#F7F4ED` | Text, unselected markers, rules |
| `--muted` | `#59636A` | `#BAC5CB` | Secondary text (≥ 4.5:1 on paper/panel) |
| `--line` | `#D9D7CF` | `#4A5458` | Decorative hairlines only |
| `--vermillion` | `#EC5037` | `#FF7A60` | **Graphics only, plus display text ≥ 24px:** halo rings, stripe, headline accent words, registration motif |
| `--vermillion-ink` | `#C2381F` | `#FF7A60` | **Brand accent for everything text-sized:** primary button fill (white label), selected marker fill (white numeral), current step, the logo point |
| `--cobalt` | `#2B52CE` | `#89A2FF` | Links, location accents. Clusters are ink since the D-025 P1 round (S1). |
| `--sage` | `#C7D9CE` | `#31433A` | Applied-filter pills, calm bands, parks. Ink text only on sage. |
| `--focus` | `#205CCB` | `#B7C5FF` | Focus ring |
| `--error` | `#B72626` | `#FF9A9A` | Errors only |
| `--on-accent` | `#FFFFFF` | `#151A1D` | Labels on `--vermillion-ink` / `--cobalt` fills. Dark is a **dark** label: white on the dark accents would be 2.56:1 / 2.42:1. |

### Map tokens (MapLibre style source)
| Token | Light | Dark | Layer |
|---|---|---|---|
| `--map-land` | `#F1ECE2` | `#1C2226` | background / land |
| `--map-water` | `#CFDCEB` | `#1F3044` | water, rivers |
| `--map-park` | `#DCE6DD` | `#22302A` | parks, forest |
| `--map-street` | `#FFFFFF` | `#2C363C` | minor roads |
| `--map-arterial` | `#E9E1D1` | `#3A454C` | major roads, ring roads |
| `--map-rail` | `#9AA1A5` | `#5E686E` | rail (dashed) |
| `--map-boundary` | `#B9B3A6` | `#56606A` | admin boundaries (dotted) |
| `--map-label` | `#59636A` | `#BAC5CB` | place labels (Plex Sans) |

### High-impact palettes (social, OG, campaign moments)
These keep B's ambition inside A's language. They are the **only** places full-bleed colour is allowed.

| Palette | Ground | Primary type | Accent | Checked pairs |
|---|---|---|---|---|
| **Ink plate** | `--ink` `#192126` | `--paper` `#F7F4ED` | `#EC5037` display ≥ 24px · `#89A2FF` | paper/ink 14.86:1 · `#EC5037`/ink 4.48:1 (display only) |
| **Vermilion field** | `--vermillion-ink` `#C2381F` | `--paper` `#F7F4ED` / `#FFFFFF` | ink rules and markers | paper/`#C2381F` 4.93:1 · white/`#C2381F` 5.41:1 |
| **Paper plate** (default) | `--paper` | `--ink` | `--vermillion-ink`, `--cobalt` | see §1 |

## 2. Semantic aliases (what components use)

`--color-page: var(--paper)` · `--color-surface: var(--panel)` · `--color-surface-selected: var(--panel-2)` · `--color-text: var(--ink)` · `--color-text-secondary: var(--muted)` · `--color-border: var(--line)` · `--color-border-strong: var(--ink)` · `--color-action: var(--vermillion-ink)` · `--color-action-label: var(--on-accent)` · `--color-link: var(--cobalt)` · `--color-focus: var(--focus)` · `--color-danger: var(--error)` · `--marker-bg: var(--ink)` · `--marker-fg: var(--paper)` · `--marker-selected-bg: var(--vermillion-ink)` · `--marker-selected-fg: var(--on-accent)` · `--marker-selected-halo: var(--vermillion)` · `--cluster-bg: var(--ink)` · `--cluster-fg: var(--paper)`. Danger hover label: `var(--panel)` (both themes).

## 3. Typography

| Token | Value |
|---|---|
| `--font-display` | "Space Grotesk", system-ui, sans-serif (500, 700); Greek and Cyrillic, which it lacks, in IBM Plex Sans (500, 700) |
| `--font-text` | "IBM Plex Sans", system-ui, sans-serif (400, 500, 600) |
| `--font-mono` | "IBM Plex Mono", ui-monospace, monospace (400, 500); Greek, which it lacks, in IBM Plex Sans (400, 500) |
| `--fs-display` | `clamp(44px, 6.2vw, 88px)` · lh 0.98 · tracking −0.03em |
| `--fs-h1` | `clamp(40px, 5vw, 72px)` · lh 1.0 · −0.025em |
| `--fs-h2` | `clamp(28px, 3vw, 44px)` · lh 1.08 · −0.015em |
| `--fs-h3` | `clamp(20px, 1.8vw, 26px)` · lh 1.15 · −0.01em |
| `--fs-body` | 17px desktop / 16px ≤ 767px · lh 1.5 |
| `--fs-small` | 14–15px · lh 1.45 |
| `--fs-label` | 12–13px mono, uppercase, tracking +0.06em |
| `--fs-caption` | 13px. Readable text never goes below 12px. Decorative `aria-hidden` grid references (S4) may use 11px. |

Numerals: `font-variant-numeric: tabular-nums` for counts, dates and catalogue numbers.
Licences: all SIL OFL 1.1. Production self-hosts (`next/font/local` or `next/font/google` self-hosting). The social and OG renderer embeds static TTF instances.

## 4. Space, shape, depth, motion, layers

| Group | Tokens |
|---|---|
| Space (4px base) | `--s-1: 4px` `--s-2: 8px` `--s-3: 12px` `--s-4: 16px` `--s-5: 20px` `--s-6: 24px` `--s-8: 32px` `--s-10: 40px` `--s-12: 48px` `--s-16: 64px` `--s-20: 80px` `--s-24: 96px` `--s-30: 120px` |
| Layout | max container 1440 · reading width 70ch · 12 columns · gutter 24 · outer margin 48 (≥ 1280) / 32 (768–1279) / 16 (≤ 767) |
| Radius | `--r-marker: 4px` · `--r-control: 8px` · `--r-card: 10px` · `--r-sheet: 16px` · `--r-pill: 999px` (chips and pills only) |
| Borders | `--bw-hair: 1px` (line) · `--bw-control: 1.5px` (ink, inputs) · `--bw-section: 2px` (ink, section heads) |
| Elevation | `--e-0: none` · `--e-1: 0 8px 24px rgb(25 33 38 / .14)` (popover, sheet) · `--e-2: 0 24px 64px rgb(25 33 38 / .22)` (modal) |
| Motion | `--t-fast: 120ms` · `--t-base: 200ms` · `--t-slow: 320ms` · easing `cubic-bezier(.2,.7,.2,1)`. Under `prefers-reduced-motion: reduce`, all durations are 0 and the pulse is off. |
| Layers | map 0 · map-controls 10 · sticky header 20 · sheet 30 · popover 40 · modal 50 · toast 60 |
| Focus | `outline: 3px solid var(--focus); outline-offset: 2px` on every interactive element |
| Breakpoints | 360 · 390 · 768 · 1024 · 1280 · 1440 |

## 5. Brand signatures: recognisable without the logo

These are the identity. Use them consistently, and only from data.

| # | Signature | Spec |
|---|---|---|
| S1 | **Numbered label marker** | 4px rounded square with a 6px downward notch; mono numerals. Default 28×22 (`--marker-bg`). Selected 34×26 (`--marker-selected-bg`) + 3px ink outline + 4px `--vermillion` halo. Clusters are ink circles 32/40/48 with real counts in paper (D-025 P1 #5). On touch screens the hit area grows to 44×44 while the drawn marker keeps its size. Never teardrops. |
| S2 | **Crop-mark frame** | 12px marks, 8px outside each frame corner, 1.5px ink, never touching the frame. Frames map plates, profile mastheads and social artboards; one framed object per viewport. |
| S3 | **Plate caption** | Mono 12px uppercase: `PLATE 01: GHENT · 51.05° N 3.72° E`. Real coordinates are city-level (2 decimals). |
| S4 | **Grid references** | A–F / 1–5 in the margins of map plates, mono 11px, `aria-hidden`. Desktop and social; on the phone map as subtle rulers at 70% opacity: A–F along the top, 1–5 along the left edge, the 1–5 ruler dropped on short maps (D-025 P1 #5). |
| S5 | **Catalogue number** | `No. 001`, a stable per-listing number on profile and social. List and map use list position (01, 02…) for lookup. |
| S6 | **Contour field** | A geographic pattern of 6–9 nested, slightly irregular closed paths, 1px `--line` (light) or 1px paper at 12% (dark), for heroes, empty states and social grounds. Generated deterministically per city (seeded by the city slug), so each city has its own fingerprint. |
| S7 | **Halftone density** | A dot grid at 8px pitch with radius 0.6–2.2px scaled by real shop density. Social and OG only, and only from data. Decorative with no data → contour field instead. |
| S8 | **Sample stripe** | 4 blocks: ink · `#EC5037` · cobalt · sage, each 24×6px. Footer, social and press only. |
| S9 | **Process icons** | Custom 24px line set, 1.5px stroke, square caps, 2px padding. Pictograms drawn from press mechanics (cylinders, screens, type, rolls). **Not Lucide or stock.** Lucide is allowed only for generic UI glyphs (search, close, chevrons). |

## 6. Logo tokens

See `docs/brand/logo/` (added in the `brand-system-validation` lane) once validated.

| Token | Value |
|---|---|
| Mark | Mark 1 "Sheet Point": ink sheet + outward crop marks + one location point, **always `#C2381F` in every theme** (owner instruction, ADR-0003; not the theme-switching `--vermillion-ink` token). Geometry and files: `docs/brand/logo/` (validated master; the nav uses `psa-mark-32`, the favicon uses `favicon.svg`). |
| Clear space | ≥ the crop-mark length on all sides |
| Minimum sizes | **Owner decision 2026-10-30 (D-029):** full Sheet Point with crop marks at **≥ 32px**. At **16–24px**, the optically optimised **tickless** small-size variant (ink sheet + `#C2381F` point). Lockup with wordmark ≥ 120px wide. Responsive usage table: `docs/brand/logo/LOGO-SPEC.md`. |
| Logo grounds | `--logo-ground` `#F7F4ED` and `--logo-ground-ink` `#192126` (the light theme's paper and ink), **fixed in every theme**, like the files: the grounds the press kit shows each file on. *(Claude, 2026-10-31, ticket 46, D-041; existing values, no new colour; the owner may veto)* |
| Wordmark | "Print Shop Atlas", Space Grotesk 700, −0.02em, mixed case |
| Attribution | **"A project by PREPTA"**: Plex Sans 13–14px `--muted`. Cap height ≤ 40% of the wordmark's. Never above or before the product name. Text only until official PREPTA assets are supplied. |

## 7. Social and preview artboards

| Format | Size | Safe area | Notes |
|---|---|---|---|
| Instagram 4:5 feature | 1080×1350 | 64px margins | Ink plate or vermilion field for impact. Paper plate for calm editorial. |
| Instagram 9:16 story / Reel cover | 1080×1920 | 250px top + 250px bottom kept clear of key text; centre 1080×1420 | The Reel cover's profile-grid crop shows the centre ~1080×1350. Keep the headline inside it. |
| Open Graph / link preview | 1200×630 | 60px margins → key content inside the centre 1080×510 | Reddit and chat apps may crop thumbnails toward the centre. No text in the outer 60px. |

Every artboard carries: the source of any number ("Counts from …"), `A project by PREPTA` (small), and **no** contact data. Until real data exists, artboards say `ILLUSTRATIVE · DEMO DATA`.
