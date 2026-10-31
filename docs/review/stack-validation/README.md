# Stack validation: Next.js + Tailwind v4 + shadcn/ui in the Printed Atlas brand

**Date:** 2026-10-30 (rebuilt after the two-axis code review) · **Lane:** `arch-stack-nextjs-shadcn` · **Decision:** ADR-0006 (D-032)
**What this proves:** the locked frontend stack installs, formats, type-checks, lints, builds and renders a **branded, accessible, interactive** screen from a fresh production build, at 360, 390, 768, 1280 and 1440 wide in light and dark. It is a stack check, not a feature. Route: `/design-system` (noindex), linked from the stack-check root page `/`.

## Reproduce
```bash
nvm use                          # Node 24 (.nvmrc); supported ^22.12 || ^24
pnpm install --frozen-lockfile
pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm test:e2e                    # always rebuilds, serves production on :3100, 8 projects; screenshots go to test-results/
pnpm test:e2e:evidence           # the same, and the only run that rewrites the PNGs in this folder
pnpm check                       # format:check + typecheck + lint + unit tests + docs/brand/tools/contrast.mjs
```
`pnpm test:e2e` uses the installed Google Chrome (`channel: "chrome"`). Without Chrome, run `pnpm exec playwright install chromium` and drop `channel` in `playwright.config.ts`. It never reuses a running server (`reuseExistingServer: false`), so a stale build cannot pass.

## Environment
macOS (Darwin 25.6.0) · Google Chrome 156.0.8078.74 · pnpm 11.21.0 (the existing global install, no download) · Node 24.14.1 (authoritative run) and 25.9.0 (the machine default, second run).

| Package | Version | | Package | Version |
|---|---|---|---|---|
| next | 16.4.3 | | tailwindcss, @tailwindcss/turbopack | 4.3.3 |
| react, react-dom | 19.3.0 | | shadcn (CLI + `shadcn/tailwind.css`) | 4.23.0 |
| typescript | 5.9.3 (`strict`) | | radix-ui | 1.8.1 |
| eslint, eslint-config-next | 9.39.5, 16.4.3 | | lucide-react | 1.64.0 |
| prettier | 3.9.10 | | sonner | 2.0.8 |
| vitest | 5.0.5 | | cn, class-variance-authority, tw-animate-css | 0.5.0, 0.7.1, 1.4.0 |
| @playwright/test | 1.64.1 | | @axe-core/playwright | 4.14.0 |

All versions are exact in `package.json` and `pnpm-lock.yaml` (`saveExact` in `pnpm-workspace.yaml`). `next-themes` is not installed: there is no theme switch and the colour scheme follows the system.

## Where things are
| Path | What |
|---|---|
| `app/tokens.css`, `app/globals.css` | Brand tokens (mirror of DESIGN-TOKENS plus atlas.css derived states), then the Tailwind `@theme` and shadcn variable mapping |
| `app/layout.tsx`, `app/page.tsx`, `app/design-system/page.tsx` | Fonts, tooltip provider, toaster, skip link, chrome; stack-check root page; the validation screen |
| `components/ui/*` | shadcn/ui, CLI-generated (13 components), restyled in place |
| `components/brand/*` | Mark 1 lockup, header and footer, segmented control (aria-pressed buttons built from shadcn `toggle`) |
| `components/design-system/` | Client islands for the validation screen: toast, segmented control and disabled-button demos |
| `lib/toast.tsx`, `lib/field-control.ts` | The only toast API; the shared form-field box (input, native select, select trigger) |
| `public/brand/` | Favicon set (wired in `app/layout.tsx`) and the master, 32px and reversed mark SVGs, staged for OG and press use |
| `tests/unit/`, `tests/e2e/`, `vitest.config.mts`, `playwright.config.ts` | Token parity and token hygiene tests; branded-screen e2e with axe |
| `components.json`, `next.config.ts`, `eslint.config.mjs`, `tsconfig.json`, `pnpm-workspace.yaml`, `.prettierrc.json`, `.nvmrc`, `AGENTS.md` | Tool configuration. `AGENTS.md` is the block `next dev` writes (version-matched Next.js docs pointer) |

## Results (exit codes, run by Claude on 2026-10-30)
| Command | Node 24.14.1 (fresh `node_modules`, clean `.next`) | Node 25.9.0 |
|---|---|---|
| `pnpm install --frozen-lockfile` | exit 0 | exit 0, with `Unsupported engine` warning |
| `pnpm format:check` (Prettier) | exit 0 | exit 0 |
| `pnpm typecheck` (`next typegen && tsc --noEmit`, strict) | exit 0 | exit 0 |
| `pnpm lint` | exit 0, no warnings | exit 0 |
| `pnpm test` (Vitest) | exit 0, 35 tests | exit 0, 35 tests |
| `pnpm build` | exit 0, 3 static routes | exit 0 |
| `pnpm test:e2e` (Playwright + axe, 8 projects) | exit 0, 88 tests | exit 0, 88 tests |
| `pnpm test:e2e:evidence` (rewrites this folder's PNGs) | exit 0, 88 tests | not run (one evidence run only) |
| `pnpm contrast` (`docs/brand/tools/contrast.mjs`) | exit 0 | exit 0 |
| `pnpm check` | exit 0 | exit 0 |

Raw tails: `commands-node24.txt`, `commands-node25.txt`. A normal `pnpm test:e2e` leaves the tracked PNGs untouched (checked: no PNG shows as modified after the Node 25 run).

## What the tests prove
- **Unit, tokens (`tests/unit/tokens.test.ts`, 23 tests):** all 21 colour and map tokens in `app/tokens.css` equal DESIGN-TOKENS §1 in the light block, the `[data-theme="dark"]` block and the system-preference block. The logo point is `#C2381F` and never changes in dark.
- **Unit, hygiene (`tests/unit/token-hygiene.test.ts`, 12 tests):** `app/`, `components/` and `lib/` contain no raw colour, arbitrary colour/shadow/size/radius utility, Tailwind default palette, text scale or `sm:` breakpoint, fixed duration, numeric z-index (other than an internal `z-10`), `dark:` override, ring utility, `transition-colors` or `transition-all`.
- **E2E, 11 tests per project, projects 1440x900 light and dark, 1280x800 light, 768x1024 light, 390x844 light and dark, 360x780 light and dark (CLAUDE.md widths):**
  - computed brand styles: page colours, primary button (fill, label, 8px radius, 16px/600, 48px), 1px secondary border, always-underlined ghost, input and Sort heights, header layer 20, next/font families;
  - **focus ring** on ten control types (buttons, input, native select, select trigger, tab, pressed and unpressed segment): 3px solid, 2px offset, and at least 3:1 against what is actually behind it, in both themes;
  - no horizontal overflow, no console errors, axe (WCAG 2.0 to 2.2 A/AA + best practice) clean on the page and on each open overlay;
  - tabs with arrow keys, Home and End; segmented control is a `group` of `aria-pressed` buttons and has no `tab` role;
  - Sort is a native `<select>`; the role select is a Radix button (layer 40);
  - disabled button: `aria-disabled`, reason text as its description, opacity 0.4, focusable, and Enter, Space and click never activate it;
  - dialog on layer 50 with a select inside it opening on layer 51, hit-tested above the dialog; sheet on layer 30; popover and tooltip on layer 40; Escape closes and focus returns;
  - toasts: bottom-left on desktop and bottom-centre on phones, layer 60, `role="status"` and `role="alert"`, success gone after about 5s (4.8s to 7s measured), error stays until its close button is used.

## Screenshots (44 PNGs, this folder)
Name: `<viewport>-<theme>-<state>.png`. Written only by `pnpm test:e2e:evidence`.

| Where | Files |
|---|---|
| Every state, at 1440x900 and 390x844, light and dark (40) | `page`, `select`, `dialog`, `dialog-select` (a Radix select open inside the dialog), `sheet`, `popover`, `tooltip`, `toast`, `toast-error`, `focus` (the segmented control with keyboard focus) |
| Full page only (4) | `1280x800-light-page.png`, `768x1024-light-page.png`, `360x780-light-page.png`, `360x780-dark-page.png` |

Visual review by Claude (final PNGs read, light and dark, phone and desktop; the page, the dialog with a nested select, the focus halo, the phone toasts): ivory/ink/vermilion palette, Space Grotesk headings, IBM Plex text and mono labels, Mark 1 lockup with a theme-following sheet and a fixed vermilion point, ink-bordered controls, joined segmented control with a visible focus ring, underline tabs, mono-caps table heads, ink toast and panel error toast. No default zinc/slate colour, Geist font or generic rounded SaaS look remains. **This is Claude's review, not an owner sign-off.**

## Code review round (two axes) and what changed
| Finding | Change |
|---|---|
| Focus ring inside the ink-filled segment (about 2.7:1 light, 1.5:1 dark) | Ring is outside (3px, 2px offset). Joined segments get a page-coloured halo, so the ring never sits on a neighbour. e2e measures the ring on ten control types in both themes. |
| Segmented control was a tablist | It is a group of `aria-pressed` buttons (shadcn `toggle`). shadcn `toggle-group` was not used: Radix gives it radio semantics. Tabs are underline-only, for real tabbed content. |
| Sort demo was a Radix select | Sort is shadcn `native-select`, styled to the tokens. The Radix select is labelled "Your role at the business". |
| Disabled pattern | `aria-disabled` plus reason text, 40% opacity, no hover; the button blocks activation. Tested. |
| Toast rules | `lib/toast.tsx` is the only API (ESLint blocks `sonner` elsewhere): 5s, errors persist with a close button, roles, bottom-centre on phones. Tested. |
| Arbitrary colours and shadows in components | Derived tokens in `app/tokens.css` (`--action-hover`, `--e-pressed`, `--e-invalid`, ...). `token-hygiene.test.ts` enforces it. |
| Leftover shadcn defaults | `duration-(--t-…)`, no `sm:`, `rounded-sm` tokens, type from `--fs-*`. Tailwind's text scale and `sm` breakpoint are reset. |
| z-50 everywhere | DESIGN-TOKENS layers, plus one `:has()` rule so a select inside a dialog sits above it. |
| Widths | e2e now covers 360, 390, 768, 1280 and 1440. |
| Theme toggle in the header | Removed, with `next-themes`. The scheme follows the system. |
| Test hygiene | Evidence PNGs only with `pnpm test:e2e:evidence`; a fresh server every run; Prettier and `format:check` in `pnpm check`. |
| Button vs COMPONENT-STATES | Button now matches atlas.css exactly (1px secondary border). COMPONENT-STATES §1 needs rewording to match (text handed to the coordinator). |

## Found and fixed while validating
1. `page-container` (a `margin-inline: auto` box) shrank to its content as a flex item, so the 390px page was 531px wide. Fixed with `width: 100%`. The first overflow check missed it (under mobile emulation `window.innerWidth` grows with the content), so the test compares `scrollWidth` with `clientWidth`.
2. Popover content is a `dialog` with no name (axe `aria-dialog-name`). The page labels it with `aria-labelledby`; the docs require a name on every popover.
3. A table wider than the phone made a scroll region that keyboards cannot reach (axe `scrollable-region-focusable`). The demo table fits at 390px; the Table comment and brand doc require a focusable, named region for tables that do scroll.
4. axe sampled half-faded overlays and failed on contrast. The test waits for open and close transitions first.
5. While a Radix select is open, Radix hides the rest of the page, so page-level axe rules report that state. The test scopes axe to the open listbox or tooltip, and checks the whole page when nothing is open.
6. Tailwind's `transition-colors` includes `outline-color`, so the focus ring faded in from `currentColor` (white on the primary button) for 120ms. All state transitions now use the `t-fade` utility, and the hygiene test bans `transition-colors`.
7. A warm Turbopack build once served CSS without a just-edited `@utility` property (a clean `.next` fixed it; a repeat edit did not reproduce it). The evidence above is from clean builds. If CSS looks stale locally, delete `.next`.

## shadcn components: how they were added and customised
The CLI is pinned in `package.json` (shadcn 4.23.0), so use `pnpm exec shadcn`, not `pnpm dlx shadcn@latest`.
- Added with `pnpm exec shadcn add <name>` (13 components: button, input, label, select, tabs, dialog, sheet, tooltip, popover, table, sonner, native-select, toggle). `shadcn init --base radix --preset nova` ran once; never run `init` or `apply` again, they overwrite `app/globals.css`.
- The lane commits each CLI output unmodified first (`kyt`, `vyy`), then restyles it in later commits, so `git diff` between them shows every customisation. `pnpm exec shadcn add <name> --diff` compares a component with the registry.
- Restyled through brand tokens only: `button` (atlas.css variants, derived hover and pressed tokens, `aria-disabled` guard), `input`, `label`, `native-select` (Sort), `select` (trigger and listbox), `toggle` (segment variant), `tabs` (underline), `dialog`, `sheet`, `popover`, `tooltip`, `table` (no `"use client"`: no hooks), `sonner` (ink toast, responsive placement, only through `lib/toast.tsx`). Mapping tables: `docs/02-BRAND-SYSTEM.md`, "Tailwind and shadcn/ui integration".

## Known gaps and decisions needing a human look
- **COMPONENT-STATES §1** still describes the button differently from the approved rendering (atlas.css). Reword it; the app follows atlas.css.
- **Fonts need network at build time** (`next/font/google`, self-hosted output). TEST-SEAMS wants bundled fonts for offline runs: `next/font/local` in SL3. *Resolved in ticket 02: bundled OFL files in `app/fonts`.*
- **Vitest 5 and axe-playwright exclude Node 25** in their `engines`. The suite passed on 25.9.0 anyway. `.nvmrc` pins 24.
- **ESLint 9** is marked deprecated by npm and TypeScript 7 exists. Both stay at the Next 16.4.3 template majors until a dedicated upgrade ticket.
- **MapLibre and Supabase are documented, not installed** (no keys, no data). First use must verify `next/dynamic` loading under Turbopack.
- **Components not installed yet** (form, field, textarea, checkbox, radio, switch, badge, skeleton, dropdown menu, combobox, pagination, alert, avatar, breadcrumb): SL3.
- **Toast roles sit on the message element**, because Sonner has no per-toast role. The Sonner region is also a polite live region, so a screen reader may announce an error twice. Not tested with a screen reader.
- **A select, popover or tooltip inside a dialog** relies on the `:has()` layer rule in `app/globals.css`, which matches the shadcn `data-slot` names. Keep them when restyling.
- **`cacheComponents` and `partialPrefetching` are on** because the template enables them. The data-access ADR should confirm or turn them off.
- **Checked by Playwright and by eye, not by a screen reader.** VoiceOver and real-device checks stay with SL14.
