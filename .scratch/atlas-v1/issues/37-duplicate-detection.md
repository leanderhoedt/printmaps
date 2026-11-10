# 37: Duplicate detection

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 32 (Nomination review)
**Sources:** FR-022, FR-020 (published-only hint), FR-049 · TEST-SEAMS S2 (N-DUP, D21, D22)

**What to build:** Likely duplicates are caught before they reach the atlas: submitters see a gentle hint about an existing published listing, and editors see every candidate with its reasons.

**Demo:** Nominate "Demo Print House 01 BV" and see the hint; open the editor queue to see the candidates.

## Boundaries
- **In:** Signals: canonical URL or domain, normalised name, proximity (≤ 150 m when coordinates exist; the same postal code when only a city is given, TEST-SEAMS S2) and country; the public hint "This might already be listed: {shop}. Is it the same business?" names published listings only; the editor queue shows candidates with reasons; reusable by the importer (52).
- **Out:** Automatic merging (always a human decision; merge in 31).

## Acceptance criteria
- [x] N-DUP dedupes against D01; D21 is flagged by proximity; D22 (NL, same name) is not a duplicate.
- [x] The hint never names a pending or suppressed listing (test with D15).
- [x] Editors see candidates and reasons.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S2 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Note from ticket 06 (Claude, 2026-10-31):** D22 has D01's exact name ("Demo Print House 01") and differs only by country (NL, Rotterdam), so the country signal is what keeps it from being a duplicate.
- **Hand-off from ticket 26 (Claude, 2026-10-31):** nominations already hint on the same name in the same place and on the same website host (published listings only), and link an identical pending suggestion through `submissions.possible_duplicate_of`. Add the reasons (`website_domain`, `normalized_name`, `proximity`, country) on top of that link. Before anything fetches a nominated website (canonical URL), resolve the host and refuse private, loopback and link-local addresses at connect time: the form only blocks IP literals and single-label names (docs/05 "SSRF via website URL").
- **Update from ticket 26 (Claude, 2026-10-31):** `submissions.hinted_shop_id` holds the published listing a visitor was shown and said is different. Shared hosts (facebook.com, instagram.com …) give no website hint today.
- **Done (Claude, 2026-11-10, lane `t37-duplicates`):** migration 0028 (`duplicate_finder`, a NOLOGIN owner role with column grants and read policies; rollback noted in the file). `duplicate_candidates` (staff only: `check_listing_staff` first) and `nomination_duplicates` return every listing, whatever its status, with its reasons: `website_domain` (the host without "www." or a user part; shared hosts such as social networks, link pages, site builders and map links, at any subdomain, say nothing), `normalized_name` (accents, case, punctuation and a closing legal form set aside: "BV", "B.V.", "BV BVBA"), `proximity` (150 m between points, or the same postal code without one) and always the same country. Private points are measured inside the function and never returned. The public form's `duplicate_hint` reads `public_shops` only (published listings, public columns): a name in the same place, or a website in the same country, never proximity. Nothing is merged: the editor decides, and merging is ticket 31. `lib/duplicates.ts` is the importer's entry point (ticket 52).
  - Evidence: `tests/integration/duplicates.test.ts` (9: N-DUP → D01 with both reasons; a dotted legal form; D21's point → D01 by proximity, a far point not; the postal code without a point; D22 for the NL name, not D01; a nomination's candidates without the listing made from it; staff only, the public role refused; the hint by name in the same place or website in the country, never D15 or the unpublished D22, never a shared host or a user part), `db/tests/public_access.test.sql` (the role's exact columns and functions), `tests/e2e/add-shop.spec.ts` (the hint for "Demo Print House 01 BV") and `tests/e2e/admin.spec.ts` (the editor's candidate row with status and reasons, axe and widths).
  - Limits: a nomination carries a city only (the form asks for no address), so on the editor's page the signals are the website and the name; proximity applies to shops added with a point or postal code (the importer). Each call scans every shop (`ponytail:` note in 0028): fine one shop at a time; store the keys in indexed columns when ticket 52 checks a batch. An earlier pending suggestion is still linked by its plain normalised name (ticket 26), legal forms kept.
  - The ticket-26 SSRF hand-off is not this ticket's: nothing fetches a shop's website yet. It now points at ticket 64 (`lib/external-link.ts`).
  - Review: two-axis, no critical or high; the medium and low findings were fixed (dotted legal forms, the nomination test, the editor's row in e2e, the hint's place, shared hosts at any subdomain, user parts, the step-up redirect) or written down above (proximity for nominations, the scan).
- **Wave regression (Claude, 2026-11-10, main `8f32e3b`):** the full e2e suite (every width 360/390/768/1280/1440 in light and dark, axe and overflow, WebKit and Firefox journeys, the publishing project) 1200 passed, 0 failed, 833 skipped (once-per-run and journey-only guards); `pnpm check`, integration, pgTAP, budget, `auth:verify` (local), secret scan and dependency audit as in STATUS. The ADR-0006 criterion is checked on that run.
- **Note from ticket 52 (Claude, 2026-11-10):** the CSV dry run applies these rules to a whole batch in `import_check` (migration 0034): the website host, the name with legal forms aside and 150 m of the row's point, as joins (each listing's keys computed once; a GiST index on `shops.location`), so 5,000 rows take about 260 ms (`docs/review/evidence/52-import/batch-scale.md`); this note's ponytail hand-off is done that way, without key columns. A batch does not use the postal code as the proximity signal: in a city centre it names every listing as "close by". `tests/integration/import-preview.test.ts` checks that the batch's candidates equal `duplicate_candidates` for each fixture row.
