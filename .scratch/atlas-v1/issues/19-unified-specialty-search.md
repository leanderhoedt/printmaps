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
- [x] "zeefdruk Antwerpen" resolves to Antwerp plus a screen-print chip and returns D12 (S1).
- [x] "Gand risograph" resolves to Ghent plus risograph; "Demo Riso" offers the shop as a name suggestion.
- [x] Ambiguous input yields suggestions, never an automatic match.
- [x] A match never changes evidence labels or implies verification (test compares labels).
- [ ] The combobox meets the COMPONENT-STATES §2 accessibility rules; axe is clean.
- [x] Suggestion requests are debounced (250 ms, COMPONENT-STATES §2); the server stays the source of results (FR-006).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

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
- **Implemented (Claude, 2026-11-10, lane `t19-unified-search`):** `readSearch` (`lib/discovery/query.ts`) reads the box's text left to right, the longest run of up to four words first: a place (exact name, alias, slug or postal code of one place), else a specialty (an active term's or group's exact EN label, or a reviewed NL/FR alias), else name text. Never fuzzy, never a part of a word: "Demo Riso", "risographs" and "Screen Print" stay names. A run that is both a place and a specialty, or names several places, is never chosen; its places are suggested. Joining words beside the parts ("in", "à", "te") are dropped; more than 100 characters is not read. Specialties become the same filter keys the filter form sets (pills with "Remove … filter"); a notice offers the same words as a shop name (`match=name`, also carried by a read link's leftover name text so a link reads the same again). `/api/shops` reads `q` the same way. Suggestions (`GET /api/search/suggest`, `lib/discovery/suggest.ts`): places, specialties and up to four shops, keeping a place or specialty read before the last word ("Gent dig" → "Digital, Ghent"). The combobox (`components/ui/command.tsx`, shadcn Command through the pinned CLI, cmdk 1.1.1, restyled; on `/design-system`): a visible `<label for>`, `aria-expanded` following the list, `aria-controls`/`aria-activedescendant` only while shown, the first option searching the text and chosen again with every key, arrows, Enter, Esc, Home/End on the caret, "No match. Add a shop?" as an option, debounce 250 ms; without JavaScript the form submits the same text.
  - Evidence: unit `tests/unit/discovery-query.test.ts` (readSearch: S1 parser cases with test facets, joining words, the 100-character cap and its 400 on the API, ambiguous places beside a specialty, the name-search alternative, the round trip of a read link), `tests/unit/suggest.test.ts`, `tests/unit/facet-options.test.ts` (unreviewed aliases never reach search); integration `tests/integration/unified-search.test.ts` (explicit activation of `screen_print` and `risograph`: "zeefdruk Antwerpen" → Antwerp + screen printing → D12, equal to the filter link and to the API; "Gand risograph" → Ghent + risograph → D02; the card's capability row equals the profile's row, provision and evidence level), `tests/integration/taxonomy-sync.test.ts` (aliases stored with their review, collisions with places and other terms refused); e2e `tests/e2e/unified-search.spec.ts` (no-JavaScript place + specialty with a removable filter, the name search, API parity, the suggestion keyboard path including "Demo Riso" → its profile, axe and widths with the list open).
  - **Departure, for the owner (COMPONENT-STATES §2):** parsed parts are not chips inside the field: the place is the box's text and the searched place, specialties are the applied pills under the box. The owner's 2026-11-09 wording ("removable chips") is met by the pills; chips inside the field would give one box two editing models.
  - **What waits for taxonomy decisions** (`docs/review/TAXONOMY-OPEN-QUESTIONS.md`, "Update 2026-11-10"): NL/FR aliases are stored but searched only once `aliases_reviewed: { by, date }` is set (Q6; migration 0029, so ticket 92's business-word guard still reads them). "zeefdruk Antwerpen" needs Q6 and `screen_print`'s approval and activation; "Gand risograph" needs Q5 and `risograph`'s; the group word "cutting" follows Q1; laser follows Q3; English synonyms such as "riso" need Q6's wording and an `en` alias key. Until then those words search shop names.
  - Rate limiting: like `/api/shops`, the suggest endpoint has no application limit; handed to ticket 64's platform rule.
  - Review: two-axis, three high findings (unbounded reading of long text; a long `q` naming a place answered 200 instead of 400; `aria-expanded` always true) and the medium ones fixed in the second commit set; the low ones fixed, except old suggestions staying until the next answer (on purpose: no flicker while typing). Re-review before landing.
