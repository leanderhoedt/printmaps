# 03: Taxonomy from `content/` with an idempotent sync

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** blocked
**Blocked by:** 01 (Walking skeleton)
**Sources:** FR-037 · spec §3 (filter taxonomy) · ADR-0004 · D-018 · TEST-SEAMS S8 · COPY §6

**What to build:** Editors maintain processes, products and finishing in version-controlled files; a tested sync puts them into the database with stable IDs, and profiles show labels from the synced data.

**Demo:** Edit a label in `content/taxonomy`, run `pnpm content:sync` twice (the second run reports no change) and reload a profile.

## Boundaries
- **In:** `content/taxonomy` files with ids, labels, definitions, NL/FR aliases, sort order and active flag; the Offset group (offset_sheetfed + offset_web); `pnpm content:sync` (idempotent, stable IDs, fails on unknown keys and on active values without an approved definition); profile capability names from the synced taxonomy.
- **Out:** Place-alias collision check (05), search use of aliases (19), capability pages (41).

## Owner blockers
- Review the decision pack of all 36 definitions (34 when written; two cutting drafts added by the owner's ruling, D-035) (`docs/review/TAXONOMY-DECISION-PACK.md`), then approve (or edit) them in `content/taxonomy/` by adding `approved: { by, date }` to each approved term. The five demo concepts (Digital, Offset (sheetfed), Foil, Die cutting, Binding) are approved for development and demo use only (owner, 2026-10-31); their definitions are not approved. Until then, active drafts go live in demo mode only and the production sync fails (D-035, spec.md §8).

## Acceptance criteria
- [ ] The candidate processes, product tags and finishing tags of spec §3 exist; only values with an approved definition are active. *(Owner-blocked: every term exists, and outside demo mode the sync enforces the rule, but no definition is approved yet; see Owner blockers.)*
- [x] A second `pnpm content:sync` run changes nothing (test).
- [x] Unknown keys and active values without a definition fail the sync with a clear message (test).
- [x] Renaming a label keeps the id stable (test).
- [x] Group metadata lets "Offset" mean sheetfed OR web (consumed by 13).
- [x] Profile capability names come from the synced taxonomy.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- Integration tests for idempotency and failure modes (S8).
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

- **Lane `t03-taxonomy-content-sync` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **Content:** `content/taxonomy/` holds the 13 processes, 12 products and 9 finishing terms of spec §3, plus the Offset group. Each term has a label, a definition, NL and FR search aliases (left empty where no exact term is certain), a sort order and the active flag. The definitions are Claude's drafts (`approved: null`), worded without capability claims.
  - **Active only when approved (owner-blocked):**
    - Outside demo mode `pnpm content:sync` fails on any active term without `approved: { by, date }`, listing each one.
    - In demo mode the active drafts go live, with a warning, and the sync refuses demo mode against any database that is not local (D-035). A shell `NEXT_PUBLIC_SUPABASE_URL` with a remote host exits 1 even with `DEMO_MODE=true` in `.env.local`.
    - Tests: "outside demo mode, fails …", "puts active drafts live only in demo mode …", and "content:sync target".
  - **Idempotent:** a second run reports no change (every term and group). Test: "is idempotent".
  - **Failures:** each writes nothing and its message names the file, the entry and the key:
    - an empty entry, an unknown or missing key, an impossible approval date, a group of another kind, a removed term (ids are permanent), a duplicate id, unparsable YAML, a missing file;
    - also checked: a wrong type, a changed kind, sort outside 0 to 2³¹;
    - tests: nine `it.each` cases check the message and that the database is unchanged.
  - **Stable ids:** a renamed label keeps the id and the capability rows, and the profile projection `public_shop_capabilities` shows the new label. Test: "keeps the id when a label is renamed …".
  - **Groups:** `taxonomy_groups` holds the Offset group (kind `process`). A composite foreign key keeps a term in a group of its own kind. A group is public only while one of its terms is active. Test: "groups sheetfed and web offset under Offset …".
  - **Profile labels:**
    - Profiles read labels through `public_shop_capabilities`, which joins the synced `taxonomy_terms`.
    - The cache: profile data is cached with `"use cache"`, whose keys include the build ID, so a taxonomy change reaches cached profiles with the next build. Every taxonomy change is a reviewed commit and a deploy (ADR-0004). Locally, restart `pnpm dev` or `pnpm start` after `pnpm content:sync`, then reload the profile.
    - Deviation from the ticket demo: no in-build invalidation; tag invalidation is ticket 25.
  - **Migration:** `20261031130000_taxonomy_content.sql` carries its rollback; the new table has RLS; the pgTAP allowlist names the new columns; `projection_reader` gets no new grant. Tests: `tests/integration/taxonomy-sync.test.ts` (16 tests, fixtures derived from the real content) covers S8.
  - **Wiring:**
    - `pnpm db:reset` runs the sync after the seed, and `pnpm bootstrap` writes `.env.local` (`DEMO_MODE=true`) before the reset.
    - The seed's five taxonomy rows are inactive placeholders for the capability foreign keys, so if the sync does not run, profiles show no capabilities rather than undefined ones.
    - The script runs on Node 22.12 (with `--experimental-strip-types`) and on Node 24.
- **Results:** `pnpm check` exit 0 · `pnpm test:integration` exit 0 (31) · `pnpm test:db` PASS (13) · `pnpm db:advisors` exit 0 · `pnpm test:e2e` exit 0 · `pnpm budget` exit 0. Details: LANE-LOG.
- **FR states:**
  - FR-037: taxonomy part done except the owner's approval of definitions.
  - Editorial copy (city intros, pages) follows with its tickets (17, 40, 41).
  - The NL and FR aliases are stored for search (ticket 19). The alias collision check with places is ticket 05.

- **Owner, 2026-10-31 (D-035):**
  - Approved for development and demo only: Digital printing, Offset (sheetfed), Foil, Die cutting, Binding.
  - This approves neither the drafted definitions nor publication as verified production taxonomy. Every term keeps `approved: null`, so the production sync still fails, as intended.
  - Before a production sync, the owner reviews `docs/review/TAXONOMY-DECISION-PACK.md` (all 36 definitions).
  - Status stays `blocked` on that review. Unrelated tickets proceed.
- **Owner rulings, 2026-10-31 (D-035, pack §0):** applied to the drafts: group `cutting` ("Cutting & finishing") with `die_cutting`, `laser_cutting` and two new inactive drafts, `digital_contour_cutting` and `kiss_cutting`; `uv_print` relabelled "UV inkjet" (UV-druk and impression UV removed); `gravure` relabelled "Rotogravure". Approved in principle, still to build in their own lane before ticket 19: an `aliases.en` list (schema, sync, collision check) and a definition, aliases and approval on groups (the Offset parent category). No definition is approved; production sync stays blocked.
- **Decision table (Claude, 2026-11-09):** `docs/review/TAXONOMY-DECISION-TABLE.md` puts all 36 terms and both groups in one owner-readable sheet (ids; EN/NL/FR labels; meaning; synonyms; includes and excludes; process, finishing, product or group; recommended launch state; a decision box) with six open questions up front. The NL and FR words need a native-speaker check (marked "(check)"). The owner's rulings of 2026-10-31 are kept. Status stays `blocked` on the owner's review.
- **Owner rulings 2026-11-10 (D-062):** Q1–Q6 ruled (`docs/review/TAXONOMY-OPEN-QUESTIONS.md`). Q1, Q3 and Q4 are in the files as drafts; no definition is approved, so this ticket stays open and the production sync still refuses. The wording to approve: `docs/review/TAXONOMY-APPROVAL-2026-11-10.md`.
- **Q6 follow-up (Claude, 2026-11-10):** aliases activated one by one (each alias marked reviewed on its own, not a whole entry) and a taxonomy sync that reaches the running site without a redeploy (the facet cache follows within an hour). Built in lane `alias-activation` under this ticket.
