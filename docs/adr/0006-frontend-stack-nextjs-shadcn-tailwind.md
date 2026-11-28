# ADR 0006 — Frontend stack locked: Next.js, shadcn/ui and Tailwind v4 (D-032)

**Status:** Accepted by the project owner, 2026-10-30, for the stack and rules in "Owner decision (verbatim)". It clarifies the architecture. It does not authorise a redesign, reopen the visual gates, or introduce a second application. The approved brand (ADR-0003, D-025) is unchanged.
The section "Claude's implementation choices" is **not** owner-accepted: Claude made those choices to satisfy the owner's rules, and the owner has not seen them. The owner may veto any of them.
**Date:** 2026-10-30
**Superseded in part:** the data platform (Supabase Postgres, Auth and Storage, quoted below) by ADR-0008 (D-044, 2026-10-31): Neon Postgres + PostGIS and self-hosted Better Auth. The frontend stack is unchanged.
**Supersedes:** the "Web" line of `docs/03-ARCHITECTURE.md` §Stack ("Radix/shadcn patterns"), which did not say whether shadcn/ui is used or imitated. Records D-032.

## Owner decision (verbatim)

> ## Mandatory architecture clarification — Print Shop Atlas
>
> Before generating implementation tickets or continuing implementation, I want to explicitly lock the frontend technology stack.
>
> ### Required stack
>
> - **Next.js App Router** — the sole application framework.
> - **React + strict TypeScript** — all application components.
> - **Tailwind CSS v4** — preferred styling system, using a verified compatible setup.
> - **shadcn/ui** — mandatory primary UI component foundation, using official CLI-generated components.
> - **Radix-based accessible primitives** where compatible with the chosen shadcn/ui setup.
> - **Lucide React** — standard interface icons.
> - **MapLibre GL JS** — interactive mapping, integrated into Next.js.
> - **Supabase PostgreSQL + PostGIS** — database and geographic queries.
> - **Supabase Auth and Storage** — authentication and approved media storage.
> - **pnpm** — package management.
> - **Vitest + Playwright** — automated testing.
>
> ### 1. shadcn/ui is mandatory, not merely inspirational
>
> Update the architecture specification to explicitly require actual shadcn/ui components, not just components that imitate their appearance.
>
> Use shadcn/ui for applicable controls, including buttons, forms, inputs, dialogs, dropdown menus, selects, tabs, sheets, popovers, tooltips, tables, notifications and accessible interactive controls.
>
> Install and configure it through the official shadcn CLI where appropriate.
>
> Keep the generated and customized component source in the repository.
>
> Use custom components for domain-specific functionality such as map markers, clustering, the interactive map, geographic visualizations, shop cards and branded editorial layouts. They should compose shadcn/ui primitives where useful.
>
> Do not force a map or other specialized interaction into an unsuitable generic component.
>
> ### 2. Branding overrides defaults
>
> The approved Printed Atlas brand must remain the single design source of truth.
>
> - Integrate the approved ivory, ink and vermilion tokens into Tailwind and shadcn/ui.
> - Use the approved typography, borders, spacing, radius and interaction states.
> - Do not ship generic shadcn styling or a standard SaaS template.
> - Build reusable branded variants rather than duplicating styling across pages.
> - Ensure desktop, mobile, owner dashboards and moderation interfaces share the same underlying design system.
> - Maintain WCAG-compatible contrast and accessible interactions.
>
> ### 3. Architecture rules
>
> - Use Next.js Server Components by default.
> - Use Client Components only when interaction requires them.
> - Keep MapLibre client-side and dynamically loaded where appropriate.
> - Use Next.js Route Handlers or Server Actions for application operations.
> - Do not introduce a separate Vite/React application or another frontend framework.
> - Avoid a second UI component library unless its specialized functionality is demonstrably necessary.
> - Keep business logic, search, ranking and authorization on the server.
> - Preserve existing Supabase/PostGIS requirements.
>
> Standalone HTML files are acceptable for previously approved design prototypes, but the production application must be implemented in Next.js.
>
> ### 4. Audit and update the specifications
>
> Before proceeding:
>
> 1. Inspect the actual repository and report which stack components are already installed.
> 2. Update `docs/03-ARCHITECTURE.md` to make this stack mandatory.
> 3. Update `docs/02-BRAND-SYSTEM.md` to explicitly define the Tailwind/shadcn integration.
> 4. Update `CLAUDE.md` with these permanent implementation requirements.
> 5. Record the decision in a new ADR.
> 6. Ensure subsequent `/to-tickets` output reflects these requirements.
> 7. If implementation already exists, create focused migration tickets instead of blindly rewriting working components.
> 8. Validate the setup with a genuinely rendered, branded Next.js/shadcn screen.
>
> Continue using the Matt Pocock skills and local Markdown ticket workflow.
>
> **Important:** This is an architectural clarification, not authorization to redesign the approved brand, reopen the visual gates or introduce a second application.
>
> Once verified and documented, continue with the approved implementation workflow without requesting another routine approval.

## Context
- `docs/03-ARCHITECTURE.md` proposed Next.js, Tailwind and "Radix/shadcn patterns". "Patterns" can be read as hand-written look-alike components. The owner wants the real thing, fixed before `/to-tickets`, so that every ticket builds on one UI foundation.
- **Audit before this lane (2026-10-30).** The repository held Markdown specs, the standalone HTML design prototypes under `docs/brand/` (approved as implementation baselines, D-025), and brand tooling scripts (`.mjs`, `.py`). It had no `package.json`, lockfile, TypeScript, Next.js, Tailwind, shadcn/ui, test runner, `components.json` or app code. No migration was needed.

## Decision: the locked stack
The rows are the owner's. The right column is what the lane verified.

| Layer | Owner's requirement | Verified (2026-10-30) |
|---|---|---|
| Framework | Next.js App Router, the sole application framework | next 16.4.5 (Turbopack); 16.4.3 until 2026-11-18 (security patch, below) |
| UI language | React + strict TypeScript, all application components | react 19.3.0, typescript 5.9.3, `strict`, `allowJs: false` |
| Styling | Tailwind CSS v4, a verified compatible setup | tailwindcss 4.3.3 + `@tailwindcss/turbopack` (see choice 1) |
| Components | shadcn/ui, official CLI, source kept in the repo | shadcn 4.23.0, `components.json`, 13 components |
| Primitives | Radix, where compatible with the shadcn setup | radix-ui 1.8.1 |
| Icons | Lucide React, standard interface icons | lucide-react 1.64.0 |
| Map | MapLibre GL JS in Next.js | `maplibre-gl` 6.15.0 since ticket 11 (2026-11-07): a client leaf loaded with `next/dynamic`, its worker emitted by the build (`setWorkerUrl(new URL(…, import.meta.url))`) |
| Data | Supabase PostgreSQL + PostGIS; Supabase Auth and Storage | documented, not installed |
| Packages | pnpm | 11.21.0, exact versions, lockfile committed |
| Tests | Vitest + Playwright | vitest 5.0.5, @playwright/test 1.64.1, @axe-core/playwright 4.14.0 |

The remaining owner rules (shadcn is mandatory and real; the brand overrides defaults; Server Components by default; Route Handlers or Server Actions; no second application; avoid a second UI library; server-side logic; Supabase/PostGIS preserved) are written into `docs/03-ARCHITECTURE.md` ("Locked frontend stack"), `docs/02-BRAND-SYSTEM.md` ("Tailwind and shadcn/ui integration") and `CLAUDE.md` ("Implementation stack").

## What the lane built (`arch-stack-nextjs-shadcn`)
- The app scaffold at the repository root (one app): `create-next-app@16.4.3`, then `shadcn init --base radix --preset nova` and `shadcn add button input label select tabs dialog sheet tooltip popover table sonner`, later `native-select toggle`. Generated files are committed before they are restyled, so each brand customisation is a reviewable diff.
- Brand integration: `app/tokens.css` mirrors DESIGN-TOKENS verbatim (light, dark, system preference) and adds the derived states of atlas.css; `app/globals.css` maps it into Tailwind `@theme` and shadcn's variables and resets Tailwind's default colours, radii, shadows, text scale and `sm` breakpoint.
- Checks that keep it honest: `tests/unit/tokens.test.ts` (tokens equal DESIGN-TOKENS §1), `tests/unit/token-hygiene.test.ts` (no raw colours, arbitrary utilities or default scales in components), and Playwright with axe at 360, 390, 768, 1280 and 1440 wide in light and dark (computed brand styles, focus-ring contrast, layers, toasts, interactions).
- The validation route `/design-system` (Server Component, noindex) and a stack-check root page. Results, commands and exit codes: `docs/review/stack-validation/README.md`.

## Claude's implementation choices (not owner decisions)
The owner did not see these. Each follows from the owner's rules, and each is recorded so it can be vetoed.
1. **Tailwind plugin.** `create-next-app@16.4.3` wires Tailwind through `@tailwindcss/turbopack`; Next's bundled CSS guide still shows `@tailwindcss/postcss`. We kept the template default. Builds are Turbopack-only. A webpack build is not supported by this config.
2. **Caching defaults.** The template enables `cacheComponents` and `partialPrefetching`. Kept as the framework default. The data-access/caching ADR should confirm or turn them off.
3. **shadcn preset and base.** `--base radix --preset nova` (style `radix-nova`, icon library Lucide). Radix because the owner asked for Radix primitives. Colour, radius, type and spacing from the preset are all replaced by brand tokens, so the preset only decides the structure of the generated components.
4. **Theme handling.** The colour scheme follows `prefers-color-scheme`. There is no theme switch, because the approved header (COMPONENT-STATES §6) has none, and `next-themes` is not installed. `[data-theme]` blocks stay in `app/tokens.css` as an explicit override hook (as in atlas.css); the app does not set it.
5. **Layers.** The DESIGN-TOKENS z-layers are used as written: header 20, sheet 30, popover 40 (select, popover, tooltip), modal 50, toast 60. One addition: while a modal is open, select, popover and tooltip step to modal + 1 (a `:has()` rule in `app/globals.css`), because anything opened from inside a dialog must sit above it.
6. **shadcn CLI 4.23.0 defaults.** It writes `cn` (the shadcn-ui class-merge engine, 0.5.0, replacing clsx and tailwind-merge) and makes `shadcn` a runtime dependency (`shadcn/tailwind.css` supplies the custom variants). Accepted as CLI defaults. `cn` is new, so the lockfile pins it.
7. **Token plumbing.** shadcn's `--muted` is a background tint and the brand's `--muted` is secondary text: the brand name is kept, shadcn's `muted` colour maps to `--hover-tint`, and shadcn's `--muted` variable is never defined. `rounded-sm/md/lg/xl` equal the brand marker, control, card and sheet radii. Hover, pressed, disabled, invalid and halo values are derived tokens.
8. **Where the approved rendering and the written spec differ.** The button follows `docs/brand/system/atlas.css` (what D-025 approved): 1px borders, 16px label, ink-mix hover and pressed, always-underlined ghost. COMPONENT-STATES §1 says otherwise in five places and is to be reworded. Other small additions: a page-coloured focus halo on joined segments (keeps the ring at least 3:1), `rounded-sm` on listbox rows (the prototype's 6px has no token), toast placement, and the Sort control as a native select.
9. **Semantics.** The segmented control is a group of `aria-pressed` toggle buttons (shadcn `toggle`), as COMPONENT-STATES §2 says, not shadcn `toggle-group` (Radix gives that radio semantics) and not tabs. Tabs are the nav underline, for real tabbed content. A disabled button is `aria-disabled` with reason text and the component blocks activation.
10. **Toasts.** Raised only through `lib/toast.tsx` (ESLint blocks importing `sonner` elsewhere): 5s auto-dismiss, errors stay until closed, `role="status"` or `role="alert"` on the message, bottom-left on desktop and bottom-centre on phones.
11. **Fonts.** `next/font/google` self-hosts at build time (no runtime request to Google) but needs network during `next build`. TEST-SEAMS expects bundled fonts for offline runs: switch to `next/font/local` with OFL files in SL3. *Done in ticket 02 (2026-10-31): `app/fonts`, Latin subsets; the build needs no network.*
12. **Tool versions.** ESLint 9.39.5 and TypeScript 5.9.3 follow the template (npm marks ESLint 9 as maintenance; ESLint 10 and TypeScript 7 exist but are not verified with `eslint-config-next@16.4.3`). Prettier 3.9.10 with `pnpm format:check` (docs/06). Node `^22.12 || ^24` and `.nvmrc` 24: Vitest 5 declares `^22.12 || ^24 || >=26` and axe-playwright `>=22.12`, so the owner's default Node 25.9.0 is outside the range (pnpm warns; the suite also passed there).
13. **Test setup.** Playwright always rebuilds and never reuses a running server. A normal run writes screenshots to `test-results/`; only `pnpm test:e2e:evidence` rewrites the tracked PNGs. Widths are the ones CLAUDE.md requires (360, 390, 768, 1280, 1440).
14. **`AGENTS.md`.** `next dev` writes it when it detects an AI agent. It is committed as generated and points to the version-matched Next.js docs in `node_modules/next/dist/docs/`, which matter because Next 16 differs from older versions.

## Deferred to SL3
shadcn components that the validation screen does not need yet are not installed: form, field, textarea, checkbox, radio, switch, badge, skeleton, dropdown menu, combobox/command, pagination, alert, avatar, breadcrumb, and any other the product needs. SL3 (brand foundation) adds them with the same rules. MapLibre and Supabase are installed by the slices that first use them (SL2, SL0/SL4), and the first map slice must verify `next/dynamic` loading under Turbopack.

## Alternatives considered
- **shadcn-style hand-written components.** Rejected by the owner: real CLI-generated components are required.
- **Vite/React SPA or another meta-framework.** Rejected: one Next.js app only.
- **Another component library** (MUI, Chakra, Mantine, Headless UI). Rejected: avoid a second UI library unless its specialised functionality is demonstrably necessary.
- **shadcn on Base UI** (`--base base`). Rejected: the owner asked for Radix primitives where compatible.
- **Tailwind v3 or a `tailwind.config` file.** Rejected: v4 is required and tokens live in CSS.
- **Adopting shadcn's default look and tuning it.** Rejected: the brand, not shadcn, is the design source.
- **A theme switch with `next-themes`.** Rejected: the approved header has none, and the system preference already drives the tokens.

## Consequences
- Every UI ticket uses `components/ui` (shadcn) or a custom domain component that composes it. A new shadcn component is restyled to the brand and added to `/design-system` in the same lane.
- The prototypes in `docs/brand/` stay as the approved visual references. Production re-implements them as shadcn variants and custom components through tickets. Nothing is copied wholesale from prototype JavaScript.
- Upgrading Next.js, Tailwind or shadcn is a deliberate ticket with the checks in `docs/review/stack-validation/README.md`.
- `/design-system` is a stack check. It stays noindex and is removed or replaced by the SL3 brand foundation before public release.

## Ticket requirements (for `/to-tickets`, `/implement`)
Every UI ticket's acceptance criteria include:
- built from shadcn/ui components added with the pinned CLI (`pnpm exec shadcn add <name>`), or from custom domain components that compose them; no hand-written look-alikes; a second UI library only with a demonstrated need and an ADR;
- styled only through the brand tokens (no raw hex, arbitrary colour or shadow, default Tailwind palette or shadcn look); a shared branded variant when a pattern appears on two screens;
- Server Components by default, `"use client"` only for real interaction, MapLibre loaded dynamically with the list-only fallback;
- search, ranking and authorisation on the server, through Route Handlers or Server Actions;
- states from COMPONENT-STATES at 360, 390, 768, 1280 and 1440 wide, light and dark; axe clean; keyboard and focus-visible checked; touch targets at least 44px on phones; toasts only through `lib/toast.tsx`;
- `pnpm check` and, for browser behaviour, `pnpm test:e2e` pass; a new shadcn component also appears on `/design-system`.

## Requirements affected
No FR text changes. Constrains the implementation of FR-001–004 (landing, navigation, accessibility), FR-005 and FR-009 (map and list), FR-014–018 (profile and share), FR-024–029 (claim and owner area), FR-030–031 (maker credit and PREPTA panel), FR-040–041 (social and OG), FR-043–044, and the test strategy in `docs/06` and `docs/review/TEST-SEAMS.md` (Vitest, Playwright, axe, `pnpm check`).

## Approval and revisit
The stack and rules were accepted by the project owner on 2026-10-30. Claude's implementation choices await the owner's review. Revisit on a Next.js, Tailwind or shadcn major release, a Node LTS change, a failing token-parity, hygiene or axe check that points at the stack rather than the code, or a specialised feature that shadcn/Radix cannot cover.

**Amendment 2026-11-18 (security patch, Claude, ticket 64):** next and eslint-config-next 16.4.3 → 16.4.5. `pnpm audit` listed GHSA-mfr8-8qww-v76h and GHSA-vc7v-qv4w-wrv8 (moderate: cache leaks across root params in `use cache`; fixed in 16.4.5, released 2026-11-03), and `next build` refused to run on 16.4.3. A patch release in the same minor line; the stack is unchanged.

**Amendment 2026-11-28 (Node 26, the owner's request):** Node 26, the Active LTS since October 2026 and Vercel's default, replaces 24 as the version the repository runs on (`.nvmrc` 26, `engines` `^24 || ^26`; Vercel follows `engines`). Every pinned dependency accepts it (Vitest `^22.12 || ^24 || >=26`, @axe-core/playwright `>=22.12`, Next.js `>=20.9`, sharp `>=20.9`). Node 25 and later ship without Corepack: locally pnpm is a standalone install; on Vercel `ENABLE_EXPERIMENTAL_COREPACK=1` pins pnpm 11.21.0, checked at the first build. The checks run on 26.13.1: STATUS, 2026-11-28. The stack is unchanged.
