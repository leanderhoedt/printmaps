# 12: Text search: name and alias ranking with accent folding

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 08 (Explore list)
**Sources:** FR-006, FR-011 (with text) · TEST-SEAMS S1 · fixtures D11 (accents), D12 and D13 (aliases)

**What to build:** Typing a shop name finds it reliably: exact matches first, then prefixes, then close spellings, with the same deterministic tie-breakers everywhere.

**Demo:** Search "Démo Imprimerie" and a misspelt shop name on /explore.

## Boundaries
- **In:** Exact name/alias > name/alias prefix > trigram similarity ≥ 0.3 on name/alias, then distance to the anchor, normalised name, id; accent and case folding ("Démo" = "Demo"); aliases; query length cap and wildcard-abuse rejection; one module for page and API.
- **Out:** Taxonomy aliases and chips (19).

## Acceptance criteria
- [ ] S1 table: exact beats prefix beats trigram; D11 is found through its alias "Démo Imprimerie"; a misspelling within the threshold matches and one below it does not.
- [ ] Ties resolve by distance, then name, then id, identically across runs.
- [ ] The page and `/api/shops` return the same order (one module).
- [ ] Over-long queries and SQL wildcard abuse are rejected (test).
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 15 (Claude, 2026-11-07):** the text-relevance tier is the first order key (ADR-0005 §3), so it must join the cursor: add it to `search_shops`' keyset tuple and to `Cursor` (`lib/discovery/query.ts`), and only then do Relevance and Distance differ (today both use `by: "distance"`). `/api/shops` rejects `q` as unsupported until this ticket adds it to `API_PARAMS` and `API_HELP` in `lib/discovery/query.ts` (`parseApiQuery`) with the TEST-SEAMS cap (≤ 100 characters, 101 → 400).
