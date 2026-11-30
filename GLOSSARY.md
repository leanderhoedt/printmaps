# Print Shop Atlas — Ubiquitous Language

Use these terms consistently in code, tickets, specs and UI.

| Term | Precise meaning | Do NOT confuse with |
|---|---|---|
| Atlas | Free public product/directory built by PREPTA | PREPTA's own SaaS app |
| Listing / Shop | The public directory record of a print business | A user account or paid customer |
| Location | Physical business point that can be mapped when publicly appropriate | Service area / user location |
| Capability | A specific print process/product/finishing a shop reports or which an editor checked | Certified print quality |
| Provision | In-house / outsourced / unknown production relationship for a capability | Whether the business offers it at all |
| Taxonomy term | A process, product, finishing or client type with a permanent id, label, definition and NL/FR search aliases, kept in `content/taxonomy` (ADR-0004) | A shop's capability (a term the shop reports) |
| Client type | Who a shop accepts work from, a taxonomy term of kind `client_type`. `trade`: "The business explicitly accepts production work from other print businesses, resellers or print-industry intermediaries." (owner, 2026-11-29). Shown with its evidence, never with a provision | A capability; trade-only eligibility, wholesale pricing, white-label fulfilment or in-house production |
| Taxonomy group | Terms that one filter choice selects together, e.g. "Offset" = sheetfed or web (spec §3) | A kind (process / product / finishing) |
| Approved definition | A term definition an editor approved, recorded as `approved: { by, date }`; only active terms with one are public outside demo mode (D-035) | A drafted definition (`approved: null`) |
| Source | Origin and timestamp of a data point (site, shop, OSM, manual) | Fact verification |
| Claim | Request to associate authenticated account with a shop | Independent verification of processes |
| Owner membership | Approved user-to-shop permission | Ownership proof beyond the scope reviewed |
| Nomination | Proposal for a new public listing | Automatically published shop |
| Correction | Proposed edit to an existing listing | Direct public modification |
| Moderation | Human decision to accept, reject or change submission | Algorithmic trust score |
| Evidence level | Per-capability source strength: `imported` < `owner_declared` < `editor_verified` (public: Imported / Owner reported / Editor checked) | A Claim (ownership) or a ranking input |
| Editor checked | `evidence_level=editor_verified`: a specific capability checked against recorded evidence on a date | Guaranteed ongoing quality |
| Location precision | `exact` / `city` / `hidden` display rule for a shop's point | Data accuracy |
| Country rules | A country's `countries` row: its postal rule (`place`, `review`, `format`, `none`), calling code, distance unit, address format and publication authorization (ADR-0012 §5) | Proof that the country is covered |
| Geographic readiness | Derived, never stored: a country has its rules, its polygon and places that passed the load checks, so a shop can reference a place and a point can be checked (ADR-0012 §2) | Publication authorization; directory coverage |
| Publication authorization | `countries.publication`, set per database by the operator: `closed` (default) publishes nothing; `public` (production, after the owner's go) genuine listings only; `test` (local, CI or a named non-production database only) labelled synthetic listings only. Never set by a migration; setting it publishes no draft | Geographic readiness; a claim that shops are listed there |
| Directory coverage | Derived from published listings only: the shops actually listed in a country. Every public count and coverage claim comes from it (ADR-0012 §2) | A loaded gazetteer; an authorized country with no listings |
| Synthetic listing | A labelled test listing: `is_demo`, or on a fixture-gazetteer or staging-test place. Publishes only under `test`; never exists in the production database | A real business |
| Place (gazetteer) | Authoritative municipality/postal record with aliases used for search and pages (FR-054) | A shop's address text |
| Reference point | A place's public, documented town-centre point. The marker position and distance origin for city-level listings (ADR-0005). | A shop's hidden location |
| Ranking distance | Distance used for ordering: exact listings use the true distance; city-level/hidden listings use the expected distance over the municipality, R·f(d/R) (ADR-0005) | A claim about where the shop is |
| Freshness | Last editor check, last owner update (an approved owner edit, D-054) and owner-confirmed date (the owner confirmed the details are current, D-058) | Proof data remains accurate now |
| Published | Publicly visible listing after approval | Eligible for paid ranking |
| Suppressed | Listing intentionally invisible publicly | Permanently deleted underlying audit record |
| Filter facet | Process, product, finishing, place, provision, trade | Free-text search |
| Ranking | Transparent relevance/geography deterministic order | Commercial placement |
| Maker disclosure | Clear statement that PSA is a project by PREPTA (canonical short form "A project by PREPTA", ADR-0003) | Vague 'community project' camouflage; map/source attribution |
| Shop share asset | Downloadable graphic representing a real listing with rights-cleared data | Fabricated testimonial or endorsement |
| Production dataset | Real rights-cleared moderated business records | Demo fixtures |
| Integration branch | `main`, reached by landing approved GitButler lanes (ADR-0002) | Automatically authorized deploy |
| Lane | One GitButler branch holding exactly one change or ticket; never a worktree (ADR-0002) | A long-lived feature branch mixing changes |
| Release gate | Explicit sign-off/verification before public launch | Automatic after a passing unit test |
