# Stack validation: Next.js + Tailwind v4 + shadcn/ui in the Printed Atlas brand

**Date:** 2026-10-30 · **Lane:** `arch-stack-nextjs-shadcn` · **Decision:** ADR-0006 (D-032)
**What this proves:** the locked frontend stack installs, type-checks, lints, builds and renders a **branded, accessible, interactive** screen from a production build. It is a stack check, not a feature. Route: `/design-system` (noindex), linked from the stack-check root page `/`.

## Reproduce
```bash
nvm use                          # Node 24 (.nvmrc); supported ^22.12 || ^24
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm test:e2e                    # builds, serves production on :3100, runs 4 projects, rewrites the PNGs in this folder
pnpm check                       # typecheck + lint + unit tests + docs/brand/tools/contrast.mjs
```
`pnpm test:e2e` uses the installed Google Chrome (`channel: "chrome"`). Without Chrome, run `pnpm exec playwright install chromium` and drop `channel` in `playwright.config.ts`.

## Environment
macOS (Darwin 25.6.0) · Google Chrome 156.0.8078.74 · pnpm 11.21.0 (the existing global install, no download) · Node 24.14.1 (authoritative run) and 25.9.0 (the machine default, second run).

| Package | Version | | Package | Version |
|---|---|---|---|---|
| next | 16.4.3 | | tailwindcss, @tailwindcss/turbopack | 4.3.3 |
| react, react-dom | 19.3.0 | | shadcn (CLI + `shadcn/tailwind.css`) | 4.23.0 |
| typescript | 5.9.3 (`strict`) | | radix-ui | 1.8.1 |
| eslint, eslint-config-next | 9.39.5, 16.4.3 | | lucide-react | 1.64.0 |
| vitest | 5.0.5 | | sonner, next-themes | 2.0.8, 0.4.6 |
| @playwright/test | 1.64.1 | | cn, class-variance-authority, tw-animate-css | 0.5.0, 0.7.1, 1.4.0 |
| @axe-core/playwright | 4.14.0 | | @types/node | 22.20.5 |

All versions are exact in `package.json` and `pnpm-lock.yaml` (`saveExact` in `pnpm-workspace.yaml`).

## Where things are
| Path | What |
|---|---|
| `app/tokens.css`, `app/globals.css` | Brand tokens (mirror of DESIGN-TOKENS), then the Tailwind `@theme` and shadcn variable mapping |
| `app/layout.tsx`, `app/page.tsx`, `app/design-system/page.tsx` | Fonts, providers, skip link, chrome; stack-check root page; the validation screen |
| `components/ui/*` | shadcn/ui, CLI-generated, restyled in place |
| `components/brand/*`, `components/theme-*.tsx`, `components/design-system/` | Mark 1 lockup, header and footer, theme provider and toggle, the toast demo island |
| `public/brand/` | Favicon set (wired in `app/layout.tsx`) and the master, 32px and reversed mark SVGs, staged for OG and press use |
| `tests/unit/`, `tests/e2e/`, `vitest.config.mts`, `playwright.config.ts` | Token parity test; branded-screen e2e with axe |
| `components.json`, `next.config.ts`, `eslint.config.mjs`, `tsconfig.json`, `pnpm-workspace.yaml`, `.nvmrc`, `AGENTS.md` | Tool configuration. `AGENTS.md` is the block `next dev` writes (version-matched Next.js docs pointer) |

## Results (exit codes, run by Claude on 2026-10-30)
| Command | Node 24.14.1 (fresh `node_modules`, clean `.next`) | Node 25.9.0 |
|---|---|---|
| `pnpm install --frozen-lockfile` | exit 0 | exit 0, with `Unsupported engine` warning |
| `pnpm typecheck` (`next typegen && tsc --noEmit`, strict) | exit 0 | exit 0 |
| `pnpm lint` | exit 0, no warnings | exit 0 |
| `pnpm test` (Vitest) | exit 0, 23 tests | exit 0 |
| `pnpm build` | exit 0, 3 static routes | exit 0 |
| `pnpm test:e2e` (Playwright + axe) | exit 0, 32 tests | exit 0, 32 tests |
| `pnpm contrast` (`docs/brand/tools/contrast.mjs`) | exit 0 | exit 0 |
| `pnpm check` | exit 0 | exit 0 |

Raw tails: `commands-node24.txt`, `commands-node25.txt`. `pnpm dev` was also loaded once (dark scheme, theme toggle clicked): no console warnings or errors, `data-theme` switched dark to light.

## What the tests prove
- **Unit (`tests/unit/tokens.test.ts`):** all 21 colour and map tokens in `app/tokens.css` equal DESIGN-TOKENS §1, in the light block, the `[data-theme="dark"]` block and the system-preference block. The logo point is `#C2381F` and never changes in dark.
- **E2E, per project (1440x900 light, 1440x900 dark, 390x844 light, 390x844 dark):**
  - computed styles: page background and text, primary button fill and label (`#C2381F` on white; `#FF7A60` on `#151A1D` in dark), 8px control radius, 48px button and input height, ink input border;
  - next/font loaded Space Grotesk, IBM Plex Sans and IBM Plex Mono, and the page uses them;
  - no horizontal overflow, no console errors, axe (WCAG 2.0 to 2.2 A/AA + best practice) clean on the page and on each open overlay;
  - tabs (both variants, arrow keys), select, dialog, sheet (focus returns to the trigger on Escape), popover, tooltip, success and error toasts.

## Screenshots (32 PNGs, this folder)
Name: `<viewport>-<theme>-<state>.png`. Viewports `1440x900`, `390x844`; themes `light`, `dark`.

| State | Files |
|---|---|
| Full page | `1440x900-light-page.png`, `1440x900-dark-page.png`, `390x844-light-page.png`, `390x844-dark-page.png` |
| Select open | `<viewport>-<theme>-select.png` |
| Dialog open | `<viewport>-<theme>-dialog.png` |
| Filter sheet open | `<viewport>-<theme>-sheet.png` |
| Popover open | `<viewport>-<theme>-popover.png` |
| Tooltip on keyboard focus | `<viewport>-<theme>-tooltip.png` |
| Success toast, error toast | `<viewport>-<theme>-toast.png`, `<viewport>-<theme>-toast-error.png` |

Visual review by Claude (screenshots read, light and dark, both widths, plus 2x section crops): ivory/ink/vermilion palette, Space Grotesk headings, IBM Plex text and mono labels, Mark 1 lockup with a theme-following sheet and a fixed vermilion point, ink-bordered controls, segmented and underline tabs, mono-caps table heads, ink toast and panel error toast. No default zinc/slate colour, Geist font or generic rounded SaaS look remains. **This is Claude's review, not an owner sign-off.**

## Found and fixed during validation
1. `page-container` (a `margin-inline: auto` box) shrank to its content as a flex item, so the 390px page was 531px wide. Fixed with `width: 100%`. The first overflow check missed it: under mobile emulation `window.innerWidth` grows with the content, so the test now compares `scrollWidth` with `clientWidth`.
2. Popover content is a `dialog` with no name (axe `aria-dialog-name`). The page labels it with `aria-labelledby`. The ADR and brand doc require a name on every popover.
3. A table wider than the phone made a scroll region that keyboards cannot reach (axe `scrollable-region-focusable`). The demo table now fits at 390px. The Table comment and the brand doc require a focusable, named region for tables that do scroll.
4. axe sampled half-faded overlays and failed on contrast. The test now waits for open and close transitions to finish.
5. While a Radix select is open, Radix hides the rest of the page, so page-level axe rules (`landmark-one-main`, `page-has-heading-one`, `aria-hidden-focus`, `region`) report that state. The test scopes axe to the open listbox or tooltip, and checks the whole page when nothing is open.
6. A warm Turbopack build once served CSS without a just-edited `@utility` property (a clean `.next` fixed it; a repeat edit did not reproduce it). All evidence above is from clean builds. If CSS looks stale locally, delete `.next`.

## Customisation of the generated shadcn components
The first commit on the lane is the CLI output (components and generated config untouched, apart from the package name, the `typecheck` script and `saveExact`; `create-next-app@16.4.3`, `shadcn init --base radix --preset nova`, `shadcn add button input label select tabs dialog sheet tooltip popover table sonner`). Diff the second commit against it to see every restyle. Changes per component, all through brand tokens: `button` (variants, heights, hover and pressed mixes), `input`, `label`, `select` (trigger and listbox), `tabs` (segmented and underline), `dialog`, `sheet`, `popover`, `tooltip`, `table`, `sonner`. `table` also lost `"use client"` (no hooks). Mapping tables: `docs/02-BRAND-SYSTEM.md`, "Tailwind and shadcn/ui integration".

## Known gaps and decisions needing a human look
- **Secondary button border:** 1.5px (COMPONENT-STATES §1) vs 1px in `atlas.css`. The app follows the spec text. The brand owner should reconcile the two documents.
- **Fonts need network at build time** (`next/font/google`, self-hosted output). TEST-SEAMS wants bundled fonts for offline runs: `next/font/local` in SL3.
- **Vitest 5 and axe-playwright exclude Node 25** in their `engines`. The suite passed on 25.9.0 anyway. `.nvmrc` pins 24.
- **ESLint 9** is marked deprecated by npm and TypeScript 7 exists. Both stay at the Next 16.4.3 template majors until a dedicated upgrade ticket.
- **MapLibre and Supabase are documented, not installed** (no keys, no data). First use must verify `next/dynamic` loading under Turbopack.
- **No Prettier / `format:check` yet** (docs/06 lists it). `pnpm check` runs typecheck, lint, tests and contrast.
- **`cacheComponents` and `partialPrefetching` are on** because the template enables them. The data-access ADR should confirm or turn them off.
- **The tooltip, popover, select, dialog and sheet were checked by Playwright and by eye, not by a screen reader.** VoiceOver and real-device checks stay with SL14.
