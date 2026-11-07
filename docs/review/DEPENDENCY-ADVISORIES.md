# Dependency advisories (owner request 2026-11-07)

`pnpm audit:deps` (`pnpm audit --audit-level high`) exits 0 and reports two advisories below that level. Assessed on 2026-11-07 against `main` at `e837ace`; neither package is upgraded blindly.

| Advisory | Package and version | Reaches us through | Exploitability here | Production relevance | Remediation |
|---|---|---|---|---|---|
| [GHSA-gcqx-w48m-w2h4](https://github.com/advisories/GHSA-gcqx-w48m-w2h4) (low): `mergeObject()` allows prototype poisoning of the returned object | `deepmerge` 4.3.1 (fixed in 4.3.2) | `shadcn` 4.23.0 (the component CLI) → `@shadcn/registry` | Needs attacker-controlled objects merged by the CLI. The CLI runs only on a developer's machine when adding components from the pinned shadcn registry | **None.** Not bundled: no `deepmerge` module in `.next/server` or `.next/static` (checked; the word appears only as a Better Auth helper name in a source map). `shadcn` sits in `dependencies` only because ADR-0006 pins the CLI in the repo | Take the fix with the next `shadcn` release that depends on `deepmerge` ≥ 4.3.2; no override (a forced transitive version could break the CLI) |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) (moderate): denial of service through glob-part amplification | `minimatch` 10.2.6 (fixed in 11.0.1) | `shadcn` → `ts-morph`; `eslint-config-next` → `@typescript-eslint/typescript-estree` | Needs attacker-controlled glob patterns. The patterns come from our own ESLint and TypeScript configuration and the CLI | **None.** Development tooling only; not bundled (checked as above) | Wait for `eslint-config-next` / `@typescript-eslint` and `shadcn` to move to `minimatch` ≥ 11.0.1. An override to 11.x is a major version under those packages and is not taken |

**Decision:** no change now; the high/critical gate stays. Re-run `pnpm audit:deps` whenever `shadcn`, `eslint-config-next` or `@typescript-eslint` are updated, and update this table.
