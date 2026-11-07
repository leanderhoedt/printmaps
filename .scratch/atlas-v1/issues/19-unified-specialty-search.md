# 19: Unified specialty search (AM-16)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** ready-for-agent
**Blocked by:** 12 (Text search), 13 (Capability filters)
**Sources:** FR-006 (AM-16), FR-037 (aliases) · D-023 · COPY §3, §5 · COMPONENT-STATES §2 (search combobox, chips, suggestions) · TEST-SEAMS S1 ("zeefdruk", "Antwerpen")

**What to build:** One search box understands places, processes, finishes and shop names in English, Dutch and French. Recognised specialties become removable chips that filter by recorded capabilities without implying verification.

**Demo:** Type "zeefdruk Antwerpen" and "Gand risograph" in the search field and use the suggestions by keyboard.

## Boundaries
- **In:** Parse precedence place → taxonomy alias → name text; EN/NL/FR aliases and synonyms from `content/`; chips inside the field ("Ghent ✕", "Risograph ✕"); a token that is both a shop name and a taxonomy term offers the shop as a suggestion beside the chip; unrecognised input falls back to name search with suggestions; a suggestions combobox (shadcn command/combobox through the pinned CLI) with type labels, arrow keys, Enter and Esc, and `aria-activedescendant`; GET still works without JavaScript.
- **Out:** Filter semantics stay as built in 13.

## Acceptance criteria
- [ ] "zeefdruk Antwerpen" resolves to Antwerp plus a screen-print chip and returns D12 (S1).
- [ ] "Gand risograph" resolves to Ghent plus risograph; "Demo Riso" offers the shop as a name suggestion.
- [ ] Ambiguous input yields suggestions, never an automatic match.
- [ ] A match never changes evidence labels or implies verification (test compares labels).
- [ ] The combobox meets the COMPONENT-STATES §2 accessibility rules; axe is clean.
- [ ] Suggestion requests are debounced (250 ms, COMPONENT-STATES §2); the server stays the source of results (FR-006).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 unit (parser) and integration tests; e2e keyboard path.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Note from ticket 06 (Claude, 2026-10-31):** "zeefdruk antwerpen" (D12), "riso" (D02) and the other facet queries use inactive terms until D-035 approves them; test with explicit activation.
- **Owner ruling, 2026-10-31 (D-035):** a broad query ("cutting", "snijden", "découpe") may surface several capability chips, but matching must not imply machinery or production a shop has not reported or shown: die cutting, digital contour cutting and kiss cutting stay separate. English aliases and group aliases come from the schema lane handed to ticket 03.
- **Hand-off from ticket 13 (Claude, 2026-11-07):** a specialty chip from the search must set the same link keys the filter form sets (`process`, `product`, `finishing` with option ids from `getFacetOptions`, where a group such as Offset is one id), so pills, counts and the phone sheet follow it; `parseQuery` drops unknown ids and reports them.
