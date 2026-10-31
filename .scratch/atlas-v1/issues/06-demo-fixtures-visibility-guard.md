# 06: Labelled demo fixtures, public visibility guard and demo-mode build guard

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 05 (Place gazetteer)
**Sources:** FR-049 (part), FR-050, FR-015, FR-019 (unpublished → 404) · TEST-SEAMS §2 (fixtures), ground rules · docs/06 demo-mode policy

**What to build:** The full labelled synthetic fixture set exists for every later test, only published listings are ever public, and a production build refuses to run with demo data.

**Demo:** After `db:seed:demo`, open /shops/demo-suppressed-15 and /shops/no-such-shop: identical 404s. Try a production build with `DEMO_MODE=true`.

## Boundaries
- **In:** Shops D01–D22 with capabilities, provisions, evidence, precisions, claim status and listing statuses as TEST-SEAMS §2 specifies (users, claims, media, imports and submissions arrive with their tickets); public projection views exposing only published listings and public columns, read by every public surface; unpublished and unknown slugs return the same 404 for now; `DEMO_MODE` guard (production build and start fail when it is true; a CI check fails when any `is_demo` row is published outside demo mode); demo labelling rules (names start with "Demo", websites `*.example`).
- **Out:** Suppression workflow (25), 308/410 handling (31).

## Acceptance criteria
- [ ] `db:seed:demo` loads D01–D22 deterministically with fixed UUIDs and coordinates; exact-shop order from the Ghent reference point is D01 < D07 < D09 < D03.
- [ ] D15 (suppressed) and D17 (draft) return responses identical to a never-existing slug (status, body, relevant headers).
- [ ] The projection views exclude non-public columns (private contacts, notes, claim and PREPTA fields); a test lists their columns.
- [ ] A production build with `DEMO_MODE=true` fails with a clear message; a published `is_demo` row outside demo mode fails the CI check.
- [ ] A seed lint rejects real-looking business names, domains or emails.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S6 integration test for 404 identity; CI guard test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

**2026-10-30, Claude:** ticket 01 created the first public projections (`public_shops`, `public_shop_capabilities`) because TEST-SEAMS S4 denies anon reads on the base tables. This ticket extends them to the full fixture set and keeps the column allowlist test.

**2026-10-31, Claude (ticket 04):** `DEMO_MODE` is inlined into the app at build time (`next.config.ts` `env`), so every page of a build agrees on the demo ribbon. App code therefore cannot read it at runtime: a start-time guard has to run outside the bundle (for example in the start script or an instrumentation hook that reads the real environment). `pnpm content:sync` reads it at its own runtime and already refuses demo mode against a non-local database (D-035).

- **Hand-off from ticket 05 (Claude, 2026-10-31):** the fixture gazetteer in `supabase/seed.sql` uses the source `Fixture gazetteer (labelled, local only)` (`b0000000-0000-4000-8000-000000000002`). The production guard also fails when any place references that source outside demo mode. Running `supabase db reset --linked` or `db push --include-seed` would load seeds into a hosted project (docs/GAZETTEER.md).
- **Hand-off from D-037 (Claude, 2026-10-31):** sign-in skips the Turnstile check only when `DEMO_MODE=true` and no `TURNSTILE_SECRET_KEY` is set (`lib/auth/captcha.ts`), so the demo-mode production guard also protects sign-in.
