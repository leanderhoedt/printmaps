# 12: Text search: name and alias ranking with accent folding

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 08 (Explore list)
**Sources:** FR-006, FR-011 (with text) · TEST-SEAMS S1 · fixtures D11 (accents), D12 and D13 (aliases)

**What to build:** Typing a shop name finds it reliably: exact matches first, then prefixes, then close spellings, with the same deterministic tie-breakers everywhere.

**Demo:** Search "Démo Imprimerie" and a misspelt shop name on /explore.

## Boundaries
- **In:** Exact name/alias > name/alias prefix > trigram similarity ≥ 0.3 on name/alias, then distance to the anchor, normalised name, id; accent and case folding ("Démo" = "Demo"); aliases; query length cap and wildcard-abuse rejection; one module for page and API.
- **Out:** Taxonomy aliases and chips (19).

## Acceptance criteria
- [x] S1 table: exact beats prefix beats trigram; D11 is found through its alias "Démo Imprimerie"; a misspelling within the threshold matches and one below it does not.
- [x] Ties resolve by distance, then name, then id, identically across runs.
- [x] The page and `/api/shops` return the same order (one module).
- [x] Over-long queries and SQL wildcard abuse are rejected (test).
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 15 (Claude, 2026-11-07):** the text-relevance tier is the first order key (ADR-0005 §3), so it must join the cursor: add it to `search_shops`' keyset tuple and to `Cursor` (`lib/discovery/query.ts`), and only then do Relevance and Distance differ (today both use `by: "distance"`). `/api/shops` rejects `q` as unsupported until this ticket adds it to `API_PARAMS` and `API_HELP` in `lib/discovery/query.ts` (`parseApiQuery`) with the TEST-SEAMS cap (≤ 100 characters, 101 → 400).
- **Lane `t12-text-search` (Claude, 2026-11-09, Node 24.14.1). Evidence per criterion:**
  - **S1 table:** migration 0022 `text_tier`: 0 whole name or alias, 1 its start, 2 the start of one of its words (D-056, ADR-0005 §3 amendment), 3 trigram similarity ≥ 0.3 (`pg_trgm`), after accent and case folding (`fold_text`). Shops get `aliases` (at most 10), read only through `shop_ranking_source`; D11's alias "Démo Imprimerie" is in the seed. Tests: `tests/integration/discovery.test.ts` "Text search (ticket 12)": exact beats prefix beats word start beats trigram; an exact alias is tier 0; D11 by its alias with and without the accent; "Demo Drukkerj" (0.58) matches and "Dmeo Drkkrj" (0.08) does not.
  - **Ties:** distance, then normalised name, then id, identical across runs (same test, with two city-level twins of one name).
  - **One module:** the Explore box sends `q`; `readText` (lib/discovery/query.ts) makes text that names a place the place (FR-006 precedence) on the page and on `/api/shops` alike; the parity test compares six links, including `q=Ghent`, `q=Bruxelles`, `q=Antwerpen`. The tier joins the keyset and the cursor (`by: "relevance"`): text pages concatenate without a repeat or a gap in every order (integration and `tests/e2e/api.spec.ts`). The scope counts and a view's city-level notes take the text.
  - **Limits:** text over 100 characters or without two letters or digits is dropped on the page and a 400 on the API (`tests/unit/discovery-query.test.ts`, `tests/e2e/api.spec.ts`); the database compares the text as a value (no `LIKE`), and `%`, `_` and a lone letter match nothing there too (integration).
  - **Migration:** 0022 carries its rollback; no new table; the pgTAP allowlists name the new column and signatures; `atlas_public` can run only the three re-signed search functions.
  - **Explore:** the label "Shop name, city or postal code", a text count, a text sort note, place suggestions for text that could be a place, and an empty state with **Clear search** (Claude's drafts, COPY §5). `tests/e2e/explore.spec.ts`: the alias journey to the profile (`@journey`, WebKit and Firefox too), suggestions, the empty state, wildcards.
  - **Timing:** `docs/review/evidence/12-text-search/search-scale.md`: 129–250 ms at 20,000 shops.
- **Results:** see LANE-LOG `t12-text-search`.
- **FR states:** FR-006 name, alias, city and postal-code search done (taxonomy aliases and chips: 19; debounced live suggestions: 19); FR-011 "with text" done.
- **Hand-offs:** aliases have no editing path yet (editor listing page, corrections and imports: 31, 52); the methodology example and unified search (19) must keep "place → taxonomy alias → name text"; a trigram index past 50,000 shops (search-scale.md).
