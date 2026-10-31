# 06: Labelled demo fixtures, public visibility guard and demo-mode build guard

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 05 (Place gazetteer)
**Sources:** FR-049 (part), FR-050, FR-015, FR-019 (unpublished → 404) · TEST-SEAMS §2 (fixtures), ground rules · docs/06 demo-mode policy

**What to build:** The full labelled synthetic fixture set exists for every later test, only published listings are ever public, and a production build refuses to run with demo data.

**Demo:** After `db:seed:demo`, open /shops/demo-suppressed-15 and /shops/no-such-shop: identical 404s. Try a production build with `DEMO_MODE=true`.

## Boundaries
- **In:** Shops D01–D22 with capabilities, provisions, evidence, precisions, claim status and listing statuses as TEST-SEAMS §2 specifies (users, claims, media, imports and submissions arrive with their tickets); public projection views exposing only published listings and public columns, read by every public surface; unpublished and unknown slugs return the same 404 for now; `DEMO_MODE` guard (production build and start fail when it is true; a CI check fails when any `is_demo` row is published outside demo mode); demo labelling rules (names start with "Demo", websites `*.example`).
- **Out:** Suppression workflow (25), 308/410 handling (31).

## Acceptance criteria
- [x] `db:seed:demo` loads D01–D22 deterministically with fixed UUIDs and coordinates; exact-shop order from the Ghent reference point is D01 < D07 < D09 < D03.
- [x] D15 (suppressed) and D17 (draft) return responses identical to a never-existing slug (status, body, relevant headers).
- [x] The projection views exclude non-public columns (private contacts, notes, claim and PREPTA fields); a test lists their columns.
- [x] A production build with `DEMO_MODE=true` fails with a clear message; a published `is_demo` row outside demo mode fails the CI check.
- [x] A seed lint rejects real-looking business names, domains or emails.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S6 integration test for 404 identity; CI guard test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

**2026-10-30, Claude:** ticket 01 created the first public projections (`public_shops`, `public_shop_capabilities`) because TEST-SEAMS S4 denies anon reads on the base tables. This ticket extends them to the full fixture set and keeps the column allowlist test.

**2026-10-31, Claude (ticket 04):** `DEMO_MODE` is inlined into the app at build time (`next.config.ts` `env`), so every page of a build agrees on the demo ribbon. App code therefore cannot read it at runtime: a start-time guard has to run outside the bundle (for example in the start script or an instrumentation hook that reads the real environment). `pnpm content:sync` reads it at its own runtime and already refuses demo mode against a non-local database (D-035).

- **Hand-off from ticket 05 (Claude, 2026-10-31):** the fixture gazetteer in `supabase/seed.sql` uses the source `Fixture gazetteer (labelled, local only)` (`b0000000-0000-4000-8000-000000000002`). The production guard also fails when any place references that source outside demo mode. Running `supabase db reset --linked` or `db push --include-seed` would load seeds into a hosted project (docs/GAZETTEER.md).
- **Hand-off from D-037 (Claude, 2026-10-31):** sign-in skips the Turnstile check only when `DEMO_MODE=true` and no `TURNSTILE_SECRET_KEY` is set (`lib/auth/captcha.ts`), so the demo-mode production guard also protects sign-in.
- **Lane `t06-demo-fixtures-guard` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **Fixtures:** `supabase/seed.sql` holds D01–D22 as TEST-SEAMS §2 specifies: fixed UUIDs (`d0000000-…-0000000000NN`) and points, capabilities, provisions, evidence, precisions, claim status and listing statuses.
    - D15 is suppressed; D16 and D20 are archived (D20's merge and 308 come with ticket 31); D17 and D22 are drafts.
    - D10 and D14 are at city level. D22 is in Rotterdam without a point, because NL is not a coverage country.
    - `pnpm db:seed:demo` reloads them (a local `db reset`).
    - `tests/integration/fixtures.test.ts`: ids, labels and `is_demo`; the exact-shop order from the Ghent reference point is D01 < D07 < D09 < D03 within 2.5 km; anon sees exactly the published fixtures.
    - Users, claims, media, imports, submissions, D23 and D24 arrive with their tickets. D11's alternative name comes with text search (ticket 12).
  - **404 identity:** `tests/e2e/shop-profile.spec.ts` compares status, body, `content-type` and `cache-control` for a never-existing slug against D15, D16, D17, D20 and D22. All are identical, and all are no-store.
  - **Projection columns:** the exact column allowlist for every role (`supabase/tests/public_access.test.sql`) and over REST (`tests/integration/public-read-boundary.test.ts`, now against all published fixtures). Unpublished shops never appear in the projections or through embedding.
  - **Production guard:**
    - `next.config.ts` refuses to build or start with `DEMO_MODE=true` unless `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_SUPABASE_URL` are local (`lib/demo-mode.ts`, unit-tested; D-039 records this reading of FR-050). Real runs with `DEMO_MODE=true NEXT_PUBLIC_SITE_URL=https://atlas.example`: `next build` and `next start` both exit 1 with the message.
    - `pnpm data:guard` (`scripts/data-guard.ts`) checks every database except the local demo. `DEMO_MODE=true` from `.env.local` alone never skips the check. It fails on any published demo shop or fixture place, and only on those.
    - Tested in `tests/integration/fixtures.test.ts`: the decision for each environment, plus the CLI's exit 0 on the local demo and exit 1 with the list for a non-local site.
    - CI runs in local demo mode, so it runs these tests rather than the guard itself. The deployment pipeline runs `pnpm data:guard` (ticket 66).
    - Sign-in's offline bot-check exception needs the same local conditions (D-037).
  - **Seed lint:** `tests/unit/seed-lint.test.ts` lints every row of every shops insert, whatever its id. It rejects names not labelled "Demo …", rows not `is_demo`, web addresses outside `.example`, and email addresses with a real domain; its self-test covers each case. The integration test also checks that every seeded shop in the local database is labelled and `is_demo`.
  - **More fixture properties tested:** D18 and D19 share a point; D21 is about 80 m from D01; every Ghent shop is inside the S1 box and Liège's is not. D22 has D01's exact name, so only the country tells them apart (ticket 37).
  - **Inactive terms:** 8 of the 13 terms the fixtures use are inactive, because only five concepts are approved for development and demo (D-035). Capabilities on those terms (D02, D04, D05, D06, D08, D12, D09's large format) stay hidden publicly until the terms are activated. Their TEST-SEAMS purposes for facets and search (tickets 13, 19) apply from then on.
  - **Migrations:** none in this ticket (seed and scripts only).
- **FR states:** FR-050 demo guards done (the CI workflow runs the tests; the deployment checklist is ticket 66). FR-049 fixture part done. FR-015 and FR-019 unpublished → 404 identity done.
