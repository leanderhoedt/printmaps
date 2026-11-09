# 52: CSV import: preview and validation (dry run)

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 16 (Editor MFA and admin shell), 37 (Duplicate detection)
**Sources:** FR-036 (preview, validation, dedupe, field mapping, dry run), FR-054 (3), FR-022 · TEST-SEAMS S10 (valid.csv, invalid.csv) · docs/05 listing source requirements

**What to build:** Editors check a licensed dataset before it touches the atlas: map the columns, see every row's problems and likely duplicates, and nothing changes until they approve.

**Demo:** Upload invalid.csv and valid.csv in /admin and read the dry-run preview.

## Boundaries
- **In:** Admin upload (MFA); field mapping; a dry-run preview with per-row errors (missing name, bad URL, swapped coordinates with the clear message, a point outside BE, postcode/place mismatch, formula cells neutralised); duplicate candidates from 37; required source metadata (source id, URL or licence, acquisition method, date, attribution, allowed-use assessment); no writes.
- **Out:** Approval and rollback (57).

## Acceptance criteria
- [ ] invalid.csv yields one clear error per bad row; the `=HYPERLINK(...)` cell is neutralised.
- [ ] valid.csv previews six rows, with duplicate candidates where they apply.
- [ ] The preview writes nothing (database unchanged, test).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] A value erased from a listing on request (ticket 92, D-052) is refused for that listing, with a clear reason: `public.is_erased(listing, value)` (integration).
- [ ] Every imported text field (name aside: the business's own), not only email, phone and description, is checked with `is_erased`; a row matching an erased value is shown in the preview with that reason and never staged for the listing (integration).
- [ ] A row that would give a listing marked "town only" (`shops.location_withheld_at`, D-059) an exact point is shown with that reason and never staged; an editor clears the mark first (integration).

## Verification
- S10 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 92 (Claude, 2026-11-09, D-052, FR-052.7):** a value erased from a listing on request must not come back through an import. Before a row's email, phone or description is staged or applied to an existing listing, call `public.is_erased(listing, value)` (migration 0026; true when any run of the value's words is a value erased from that listing) and refuse the row's value with a clear reason ("removed from this listing at someone's request"). Owned by `report_reviewer`; grant execute to the import role. Test: an erased email in a CSV row is refused (ticket 92's acceptance criterion "refused … by an import").
