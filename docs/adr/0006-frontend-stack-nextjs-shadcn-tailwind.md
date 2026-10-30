# ADR 0006 — Frontend stack locked: Next.js, shadcn/ui and Tailwind v4 (D-032)

**Status:** Accepted. Project owner, 2026-10-30, "Mandatory architecture clarification — Print Shop Atlas". It clarifies the architecture. It does not authorise a redesign, reopen the visual gates, or introduce a second application. The approved brand (ADR-0003, D-025) is unchanged.
**Date:** 2026-10-30
**Supersedes:** the "Web" line of `docs/03-ARCHITECTURE.md` §Stack ("Radix/shadcn patterns"), which did not say whether shadcn/ui is used or imitated. Records D-032.

## Context
- `docs/03-ARCHITECTURE.md` proposed Next.js, Tailwind and "Radix/shadcn patterns". "Patterns" can be read as hand-written look-alike components. The owner wants the real thing, fixed before `/to-tickets`, so that every ticket builds on one UI foundation.
- **Audit before this lane (2026-10-30).** The repository held Markdown specs, the standalone HTML design prototypes under `docs/brand/` (approved as implementation baselines, D-025), and brand tooling scripts (`.mjs`, `.py`). It had no `package.json`, lockfile, TypeScript, Next.js, Tailwind, shadcn/ui, test runner, `components.json` or app code. No migration was needed.

## Decision
**Locked stack.**

| Layer | Choice | Verified (2026-10-30) |
|---|---|---|
| Framework | Next.js App Router, the sole application framework | next 16.4.3 (Turbopack) |
| UI language | React + strict TypeScript for all application components | react 19.3.0, typescript 5.9.3, `strict`, `allowJs: false` |
| Styling | Tailwind CSS v4, a verified compatible setup | tailwindcss 4.3.3 + `@tailwindcss/turbopack` |
| Components | shadcn/ui, official CLI, source kept in the repo | shadcn 4.23.0, style `radix-nova`, `components.json` |
| Primitives | Radix, where compatible with the shadcn setup | radix-ui 1.8.1 |
| Icons | Lucide React, standard interface icons | lucide-react 1.64.0 |
| Map | MapLibre GL JS in Next.js | documented, not installed |
| Data | Supabase PostgreSQL + PostGIS; Supabase Auth and Storage | documented, not installed |
| Packages | pnpm | 11.21.0, exact versions, lockfile committed |
| Tests | Vitest + Playwright | vitest 5.0.5, @playwright/test 1.64.1, @axe-core/playwright 4.14.0 |

The owner's four groups of requirements, condensed:
1. **shadcn/ui is mandatory, not inspirational.** Real components from the official CLI for buttons, forms, inputs, dialogs, dropdown menus, selects, tabs, sheets, popovers, tooltips, tables, notifications and other accessible controls, with generated and customised source in the repository. Custom components for domain-specific work (map markers, clustering, the map, geographic visualisations, shop cards, editorial layouts) that compose shadcn primitives where useful. No map or other specialised interaction forced into an unsuitable generic component.
2. **The brand overrides defaults.** Approved ivory, ink and vermilion tokens, typography, borders, spacing, radius and interaction states go into Tailwind and shadcn/ui. No generic shadcn styling, no standard SaaS template. Reusable branded variants, not duplicated styling. One design system for desktop, mobile, owner dashboards and moderation. WCAG-compatible contrast and interactions.
3. **Architecture rules.** Server Components by default; Client Components only for interaction; MapLibre client-side and dynamically loaded; Route Handlers or Server Actions for operations; no separate Vite/React app or other frontend framework; no second UI component library unless demonstrably necessary; business logic, search, ranking and authorisation on the server; Supabase/PostGIS requirements preserved. Standalone HTML is acceptable for the approved design prototypes. Production is Next.js.
4. **Audit and update the specifications.** Done in this lane: `docs/03-ARCHITECTURE.md` ("Locked frontend stack"), `docs/02-BRAND-SYSTEM.md` ("Tailwind and shadcn/ui integration"), `CLAUDE.md` ("Implementation stack"), this ADR, and a rendered validation screen.

## What the lane built (`arch-stack-nextjs-shadcn`)
- The app scaffold at the repository root (one app): `create-next-app@16.4.3`, then `shadcn init --base radix --preset nova` and `shadcn add button input label select tabs dialog sheet tooltip popover table sonner`. The first commit holds this output (components and generated config untouched, apart from the package name, the `typecheck` script and `saveExact`). The second restyles it, so the brand customisation is a reviewable diff.
- Brand integration: `app/tokens.css` mirrors DESIGN-TOKENS verbatim (light, dark, system preference); `app/globals.css` maps it into Tailwind `@theme` and shadcn's variables and resets Tailwind's default colours, radii and shadows. `tests/unit/tokens.test.ts` fails if the colour or map tokens drift from DESIGN-TOKENS §1.
- The validation route `/design-system` (Server Component, noindex) and a stack-check root page. Playwright (1440x900 and 390x844, light and dark) checks computed brand styles, fonts, interactions and axe, and writes screenshots. Results, commands and exit codes: `docs/review/stack-validation/README.md`.

## Setup facts and deviations (recorded, not silent)
1. **Tailwind plugin.** `create-next-app@16.4.3` wires Tailwind through `@tailwindcss/turbopack`; Next's bundled CSS guide still shows `@tailwindcss/postcss`. We kept the template default. Builds are Turbopack-only. A webpack build is not supported by this config.
2. **Caching defaults.** The template enables `cacheComponents` and `partialPrefetching`. Kept as the framework default. The data-access/caching ADR may confirm or turn them off.
3. **shadcn CLI 4.23.0 defaults.** It writes `cn` (the shadcn-ui class-merge engine, 0.5.0, replacing clsx and tailwind-merge) and makes `shadcn` a runtime dependency (`shadcn/tailwind.css` supplies the custom variants). Both are accepted as CLI defaults. `cn` is new, so it is pinned by the lockfile.
4. **Name clash.** shadcn's `--muted` is a background tint. The brand's `--muted` is secondary text. The brand name is kept. shadcn's `muted` colour maps to `--hover-tint`, and shadcn's `--muted` variable is never defined.
5. **Radius and layers.** `rounded-sm/md/lg/xl` equal the brand marker, control, card and sheet radii. Radix overlays share `z-50` so a popover can open inside a dialog. The DESIGN-TOKENS popover layer (40) belongs to the MapLibre marker popover.
6. **Secondary button border** is 1.5px, as COMPONENT-STATES §1 states. `atlas.css` draws 1px. Flagged for the brand owner to reconcile.
7. **Fonts.** `next/font/google` self-hosts at build time (no runtime request to Google) but needs network during `next build`. TEST-SEAMS expects bundled fonts for offline runs: switch to `next/font/local` with OFL files in SL3.
8. **Tool versions.** ESLint 9.39.5 and TypeScript 5.9.3 follow the template (npm marks ESLint 9 as maintenance; ESLint 10 and TypeScript 7 exist but are not verified with `eslint-config-next@16.4.3`). Upgrade each in its own ticket.
9. **Node.** Vitest 5 declares `^22.12 || ^24 || >=26` and axe-playwright `>=22.12`. `engines` is `^22.12 || ^24` and `.nvmrc` is 24. The owner's default Node 25.9.0 is outside that range: pnpm warns, and the suite also passes there (see the evidence README).
10. **`AGENTS.md`.** `next dev` writes it when it detects an AI agent. It is committed as generated. It points to the version-matched Next.js docs in `node_modules/next/dist/docs/`, which matter because Next 16 differs from older versions.
11. **Not added yet:** Prettier and `format:check` (docs/06), MapLibre, Supabase, `native-select` for the Sort control. `pnpm check` is typecheck, lint, unit tests and the contrast tool.

## Alternatives considered
- **shadcn-style hand-written components.** Rejected by the owner: real CLI-generated components are required.
- **Vite/React SPA or another meta-framework.** Rejected: one Next.js app only.
- **Another component library** (MUI, Chakra, Mantine, Headless UI). Rejected: a second UI library only with a demonstrated need and an ADR.
- **shadcn on Base UI** (`--base base`). Rejected: the owner asked for Radix primitives where compatible.
- **Tailwind v3 or a `tailwind.config` file.** Rejected: v4 is required and tokens live in CSS.
- **Adopting shadcn's default look and tuning it.** Rejected: the brand, not shadcn, is the design source.

## Consequences
- Every UI ticket uses `components/ui` (shadcn) or a custom domain component that composes it. A new shadcn component is restyled to the brand and added to `/design-system` in the same lane.
- The prototypes in `docs/brand/` stay as the approved visual references. Production re-implements them as shadcn variants and custom components through tickets. Nothing is copied wholesale from prototype JavaScript.
- Upgrading Next.js, Tailwind or shadcn is a deliberate ticket with the checks in `docs/review/stack-validation/README.md`.
- `/design-system` is a stack check. It stays noindex and is removed or replaced by the SL3 brand foundation before public release.

## Ticket requirements (for `/to-tickets`, `/implement`)
Every UI ticket's acceptance criteria include:
- built from shadcn/ui components added with the official CLI, or from custom domain components that compose them; no hand-written look-alikes and no second UI library;
- styled only through the brand tokens (no raw hex, no default Tailwind palette or shadcn look); a shared branded variant when a pattern appears on two screens;
- Server Components by default, `"use client"` only for real interaction, MapLibre loaded dynamically with the list-only fallback;
- search, ranking and authorisation on the server, through Route Handlers or Server Actions;
- states from COMPONENT-STATES at 1440, 768 and 390, light and dark; axe clean; keyboard and focus-visible checked; touch targets at least 44px on phones;
- `pnpm check` and, for browser behaviour, `pnpm test:e2e` pass; a new shadcn component also appears on `/design-system`.

## Requirements affected
No FR text changes. Constrains the implementation of FR-001–004 (landing, navigation, accessibility), FR-005 and FR-009 (map and list), FR-014–018 (profile and share), FR-024–029 (claim and owner area), FR-030–031 (maker credit and PREPTA panel), FR-040–041 (social and OG), FR-043–044, and the test strategy in `docs/06` and `docs/review/TEST-SEAMS.md` (Vitest, Playwright, axe, `pnpm check`).

## Approval and revisit
Accepted by the project owner on 2026-10-30. Revisit on a Next.js, Tailwind or shadcn major release, a Node LTS change, a failing token-parity or axe check that points at the stack rather than the code, or a specialised feature that shadcn/Radix cannot cover.
