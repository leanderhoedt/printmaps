# Owner decision: ADR-0012 approval, revised international rollout and next implementation wave (2026-11-29)

The owner's message of 2026-11-29, recorded verbatim below as the authority for the changes it asks for (D-084). It
amends `docs/adr/0012-geographic-scope-europe-americas.md`, the tickets in `.scratch/geo-expansion/issues/`, the
taxonomy (`content/taxonomy/`), ticket 62 and the product specification. Where this text and an earlier document
disagree, this text wins until the documents are updated through the decision process.

---

# Print Shops Map — ADR-0012 approval, revised international rollout and next implementation wave

I have reviewed:

- `docs/adr/0012-geographic-scope-europe-americas.md`
- All 14 tickets in `.scratch/geo-expansion/issues/`
- Ticket 09 — Globe view
- Ticket 10 — Explore panel
- `docs/01-PRODUCT-SPEC.md`
- `docs/review/TAXONOMY-FIVE-APPROVAL-2026-11-22.md`

I approve the overall international architecture, subject to the following amendments.

The goal is to make Print Shops Map a genuinely useful international print-shop directory and an organic awareness
channel for PREPTA.

Do not turn this into an unnecessarily expensive global data-management project before validating actual demand.

## 1. ADR-0012 — APPROVED WITH AMENDMENTS

The supported long-term geographic scope is Europe and the Americas.

Build the international architecture once, but activate countries individually based on data quality, operational
readiness, actual demand and legal approval.

### Revised rollout priority

**Wave 0 — International foundation**

- Country rules.
- Indexed database place resolution.
- Same-named place disambiguation.
- Reproducible gazetteer loader.
- International phone and address infrastructure.

**Wave 1 — Benelux**

- Belgium.
- Netherlands.
- Luxembourg.

This validates the architecture with a manageable regional dataset.

**Wave 2 — Priority international markets**

- United States.
- United Kingdom.
- Canada.
- Germany.
- France.

These countries do not need to open simultaneously.

The US is particularly important for PREPTA's marketing strategy. Do not make US support depend on completing every
other European country.

**Wave 3 — Remaining Europe**

- Remaining EU/EEA countries.
- Switzerland.
- Applicable small states and territories.
- Albania, Bosnia and Herzegovina, Montenegro, North Macedonia, Serbia, Kosovo, Moldova and Ukraine, subject to
  country-specific review.

These countries are within the long-term architectural scope, but their activation may wait.

**Wave 4 — Latin America and the Caribbean** Retain the proposed architectural support, but treat actual country
activation as a subsequent demand-driven expansion.

Keep Russia and Belarus outside the current operational scope. Turkey and the Caucasus remain deferred.

This is an operational scope decision, not a claim that every excluded country is universally prohibited by sanctions.

Counsel must assess actual applicable restrictions where relevant.

Update ADR-0012, the geographic feature spec, dependency graph and product specification through the established
decision process.

## 2. Separate geographic readiness from directory coverage

The term "covered" currently combines multiple concepts.

Distinguish:

1. Geographic data readiness: places, borders, postal rules and phone rules are available.
2. Publication authorization: legal, moderation and owner gates permit listings to be published.
3. Actual directory coverage: genuine published print shops exist in the country.

These concepts may use the smallest appropriate schema and status representation. Do not introduce unnecessary
complexity.

However:

- A loaded gazetteer does not prove that print shops have been listed.
- A country with no listings must not be presented as comprehensively covered.
- Public counts must always come from actual published shops.
- Do not automatically set Belgium's public authorization simply because a migration creates its country row.
- Preserve D-009, D-010 and the public-launch gates.
- Staging/test authorization must remain separate from production publication authorization.
- Never insert synthetic shops into production.
- Country activation must not automatically publish existing drafts.

Update the landing, Explore, country totals, methodology, API, sitemap and SEO acceptance criteria accordingly.

## 3. Geographic data sources — APPROVED WITH VALIDATION

Approve these candidate sources:

- GeoNames for place names, aliases and postal-code information.
- Natural Earth for world, country and territory boundaries.
- Official open statistical sources for municipality/place land areas.
- Who's On First as a fallback where the specific source licence and entity correspondence are verified.

No paid datasets or commercial gazetteer subscriptions are authorized.

No unreviewed OSM-derived place or boundary database imports.

For each country, document:

- Source and licence.
- Release date/version and checksum.
- Geographic entity type.
- Administrative hierarchy.
- Place coverage and missing entries.
- Postal-code coverage.
- Reference-point provenance.
- Land-area provenance.
- Known limitations and required attribution.

Do not silently join a city point to an unrelated municipality or metropolitan-area figure.

Use stable source identifiers and explicit administrative mappings where possible. Avoid unsafe name-only joins.

A place that fails the existing land-area requirements must remain unavailable until a valid source is established or a
separate distance-model decision is approved.

However, a missing place must not automatically block every other correctly supported place in that country. Document
partial geographic readiness and avoid misleading coverage claims.

Retain the licence review and data-guard protections.

## 4. Border policy — APPROVED

Use Natural Earth's default de facto boundaries for cartographic display, including appropriate disputed-boundary
representation.

Do not present the map as an authoritative political or legal boundary determination.

Keep these separate:

- Display geography.
- Country code and place assignment.
- Publication eligibility.
- Legal jurisdiction.

Verify territory-to-country mappings, particularly overseas regions and disputed areas.

Review the existing two-kilometre border tolerance for international use.

It may accommodate source inaccuracies, but must not silently permit a shop to be assigned to the wrong country.

Borderline discrepancies require appropriate review.

## 5. Tickets 01–04 — APPROVED TO IMPLEMENT

Proceed with:

- 01: Country rules.
- 02: Indexed place lookup in PostgreSQL.
- 03: Same-named place disambiguation.
- 04: Gazetteer loader.

These are the principal architectural foundations.

### Search requirements

Preserve all current working URLs and search behavior.

Support:

- Ghent, Gent and Gand.
- Paris, France versus Paris, Texas.
- Portland, Oregon versus Portland, Maine.
- Repeated region names across different countries.
- Ambiguous postal codes.
- Country-specific postal formats.
- Official and commonly searched alternative place names.
- Unicode names and accents.

Population may determine suggestion ordering but must not silently resolve an ambiguous place.

Preserve stable shop and place URLs across source updates.

Do not load the complete gazetteer into memory on every server instance.

Use indexed queries and measure representative query plans.

Test with the proposed 250,000-place synthetic benchmark, including:

- Name and alias lookups.
- Prefix suggestions.
- Postal searches.
- Nominations.
- CSV import validation.
- Place pages.
- Concurrent requests.

Report actual performance, database size and index size.

### Loader requirements

Use the proposed GitHub-network download workflow.

- Pinned source versions and checksums.
- Dry-run report before applying data.
- Transactional load.
- Idempotent updates.
- No destructive changes to referenced places.
- Explicit licence and attribution validation.
- Safe rollback.
- No production credentials in GitHub artifacts or logs.

I approve implementing a dedicated least-privileged loader role.

Actual production data loads require separate approval. Do not grant broad database-owner privileges to CI.

## 6. Postal-code and address rules

Approve country-specific validation.

Distinguish:

- Valid format.
- Known postal-code association.
- Missing or incomplete source information.
- Countries without postal codes.

Do not treat postal codes as universally equivalent to administrative boundaries.

In particular:

- US ZIP codes can differ from municipal boundaries.
- Canadian FSA data is less precise than a complete postal code.
- Partial postal data cannot prove that a valid business address is incorrect.

Refuse clearly invalid formats.

Where the source is incomplete or a legitimate association is ambiguous, use a warning or manual-review path rather than
automatically rejecting legitimate shops.

Preserve existing Benelux behavior unless a specific defect requires a reviewed correction.

Keep the original scope of not storing street addresses. Do not expand the personal-data model.

## 7. International telephone numbers — APPROVED

Approve `libphonenumber-js`, pinned to an appropriate reviewed version and used server-side only.

Use the country as the default parsing region, while accepting valid international telephone numbers where appropriate.

Store canonical E.164 values and display properly formatted international numbers.

Do not confuse format validity with proof that a phone number belongs to a shop.

Preserve D-042 contact-publication restrictions.

Most importantly, ensure the international phone normalization does not invalidate existing personal-data erasure
hashes.

Add regression coverage for:

- Existing Belgian, Dutch and Luxembourg formats.
- NANP.
- Italy's retained leading zero.
- UK national and international formats.
- Alternate formatting of previously erased numbers.
- Log redaction.

Where normalization must change, explicitly design backward-compatible suppression matching before migrating existing
data.

No erased contact information may return through imports or corrections.

## 8. Miles and international units — APPROVED

Use miles for:

- United States.
- United Kingdom.
- Puerto Rico and US Virgin Islands, as proposed.

Use kilometres for Canada and other countries unless a future country-specific rule establishes otherwise.

Approve the distance steps:

- 10 miles.
- 20 miles.
- 40 miles.
- Everywhere.

Keep the existing kilometre steps elsewhere.

Storage, ranking and the existing `radiusKm` API remain in kilometres.

The unit changes display and the selected radius, not the underlying ranking formula.

For searches spanning multiple countries, choose a deterministic unit based on the search anchor or explicit user
preference.

Add a user preference only if it is useful; do not complicate the initial interface unnecessarily.

## 9. Language and moderation

English remains the only full interface language initially.

International place names and Unicode search must work correctly.

Do not require a complete website translation before adding geographic support.

Keep separately reviewed search aliases for printing terminology.

Do not automatically translate industry definitions and mark them reviewed.

For Greek and Cyrillic scripts, select a compatible fallback font if the approved brand fonts lack suitable glyphs.
Produce a visual comparison before finalizing the fallback.

Implement Ticket 08's country-specific moderation and import context.

Country activation requires adequate capability to review:

- Listing accuracy.
- Ownership evidence.
- Corrections.
- Privacy requests.
- Relevant source material.

Do not invent editors or claim language expertise that is not available.

A qualified reviewer may use translation assistance, but consequential legal or evidentiary decisions need appropriate
human verification.

## 10. Ticket 09 — Globe direction APPROVED; visual design pending

I approve building toward the interactive world-globe experience.

The globe must remain useful, fast and distinctive.

Preserve:

- Approved ivory/ink/vermilion identity.
- Sheet Point icon.
- Existing brand typography and cartographic design.
- Light and dark themes.
- No starfield.
- No glowing atmosphere.
- No flag pills or StartupMap clone.

### Geographic interaction

Support:

- World-level country counts.
- Country/region-level clusters or aggregates where useful.
- Individual shop markers at suitable zoom levels.
- Smooth globe-to-flat-map transition.
- Clicking a country count to explore that country.
- Keyboard-accessible equivalent navigation.
- Reduced-motion behavior.
- Stable map/list synchronization.

Only count published shops.

Do not expose private coordinates or suppressed listings through aggregates.

Clearly distinguish filtered counts from total counts.

Handle:

- Antimeridian and wrapped longitudes.
- Alaska and Hawaii.
- Multi-country viewports.
- Countries outside the supported tile region.
- Polar areas without street detail.
- Excessively broad bounding boxes.

Do not try to load every shop or query an unbounded viewport when the globe is displayed.

Use a lightweight world dataset appropriate to low zoom.

Do not request street tiles below their intended zoom threshold.

Preserve existing first-load JS budgets and the recent CLS improvements.

### Design approval

Create the actual static validation designs before substantial visual implementation.

Show:

- World globe.
- Country view.
- Intermediate regional view.
- Transition to the existing flat map.
- Desktop.
- Mobile portrait.
- Mobile landscape.
- Light and dark themes.

Use clearly labelled synthetic counts.

Provide actual screenshots for my visual approval. The current Markdown ticket is not a visual mockup.

You may implement independent geographic groundwork while preparing the designs.

## 11. Ticket 10 — Richer Explore panel direction APPROVED

I approve the functional proposal for richer search-result cards.

### Geographic heading

Show a useful area heading with an accurate matching count.

The heading must reflect the actual geographic search scope or visible map area, not merely the first page of results.

Examples:

- Ghent.
- Flemish Region.
- Belgium.
- Belgium and Netherlands.
- In this view.

Use a neutral label where a precise geographic heading cannot be established reliably.

Clearly distinguish total matching results from viewport-limited results.

### Shop cards

Include:

- Business name.
- Location.
- Approved logo or photograph.
- Concise description where available.
- Up to three relevant recorded capabilities.
- Appropriate provision and evidence labels.
- Existing profile and website actions.

Prefer compact logos in ordinary result cards.

Keep a branded placeholder for businesses without approved images.

Do not fabricate shop photography.

Use a fixed image frame to avoid layout shift.

### Media permission — OWNER DECISION

Introduce an explicit allowed-use value for directory cards, such as `directory_card`.

Do not automatically extend existing profile-only media permission.

Preserve the approved private storage and withdrawal model.

Implement a small card-sized derivative and lazy loading.

Measure the additional R2 reads, Vercel function invocations, image transfer and browser performance for a
representative results page.

Avoid unnecessary per-card requests where the existing architecture can safely reduce them.

Do not introduce caching that bypasses media withdrawal.

### Neutrality

No:

- Featured paid slots.
- Sponsored positioning.
- Ranking benefits for imagery.
- PREPTA customer advantages.
- Larger promotional cards for selected businesses.
- Ratings, hiring or unrelated marketplace functionality.

The ranking order must remain identical regardless of media, descriptions, ownership and commercial affiliation.

### Design approval

Produce actual responsive validation mockups showing:

- Cards with logos.
- Cards with photos.
- Cards without imagery.
- Long business names.
- Missing capabilities.
- Different evidence/provision states.
- Selected marker/card.
- Mobile bottom sheet.
- Landscape side panel.
- Empty results.

Do not perform a broad visual redesign before I approve these mockups.

## 12. Five taxonomy definitions — OWNER APPROVAL

I have reviewed the exact definitions in `TAXONOMY-FIVE-APPROVAL-2026-11-22.md`.

Approve the following:

### Digital (`digital`)

APPROVE the exact proposed definition.

Professional production toner or inkjet printing offered as a service. Office-printer ownership alone does not qualify.
Keep wide-format and other separately defined processes distinct.

### Offset sheetfed (`offset_sheetfed`)

APPROVE the exact proposed definition.

Keep sheetfed and web offset separate.

### Foil (`foil`)

APPROVE the exact proposed broad definition.

Hot foil, cold foil and digital foil may qualify under the broad Foil category.

Never infer the specific production technique, equipment or in-house provision from the broad category.

Specific foil methods may become separate approved terms later.

### Die cutting (`die_cutting`)

APPROVE WITH CLARIFICATION.

The term means cutting with a physical cutting die, including steel-rule and rotary methods.

Laser and digital contour cutting remain separate methods.

Kiss cutting describes cutting depth. It can be performed using different technologies, including a physical die.

Therefore, die cutting and kiss cutting must not be treated as inherently mutually exclusive capabilities. A shop can
hold both where supported by appropriate evidence.

Revise the exclusion wording accordingly before recording approval.

### Binding (`binding`)

APPROVE the exact proposed definition.

Saddle stitching, perfect binding, wire binding and case binding are within scope.

Outsourced binding may be recorded only with the appropriate outsourced provision label.

Do not imply in-house production.

### Approval process

Record these decisions using the existing canonical taxonomy approval process and stable IDs.

Preserve the distinction between:

- Owner reported.
- Imported.
- Editor checked.
- In-house.
- Outsourced.
- Unknown.

Approval of the definition does not approve Dutch or French aliases, and does not independently authorize a production
deployment.

Perform the appropriate taxonomy sync verification in an authorized environment.

Do not activate other unapproved terms automatically.

## 13. Ticket 62 — Serves the trade APPROVED AS A CONCEPT

Approve the `trade` customer-type attribute with this definition:

"The business explicitly accepts production work from other print businesses, resellers or print-industry
intermediaries."

Serving the trade does not necessarily mean serving the trade exclusively.

Treat it as a customer/service audience attribute, not a print-production capability.

Do not infer it merely because a company offers commercial printing.

Do not imply:

- Trade-only eligibility.
- Wholesale pricing.
- Confidential white-label fulfillment.
- In-house production.

Those are separate claims and require evidence.

Check the actual Ticket 62 specification against this ruling.

Update the terminology and implement the unblocked work using the established approval process.

## 14. Legal review and actual listing data

Do not treat my architectural approval as legal approval.

Keep D-010 and the legal controller decision open until explicitly established.

Prepare jurisdiction-specific questions for counsel without attempting to resolve them on my behalf.

Preserve:

- Source and licence provenance.
- No scraping of Google Maps or other prohibited sources.
- No unauthorized bulk business imports.
- No fabricated business information.
- No unauthorized personal-contact publication.
- Correction and removal workflows.
- Existing privacy and erasure safeguards.

Geographic data and business listing data are separate workstreams.

A successful GeoNames import does not create a usable print-shop directory.

Prepare a concrete plan for obtaining an initial, rights-compliant real print-shop dataset.

Prioritize data accuracy and useful local density rather than superficial international coverage.

No real business-data acquisition or production import beyond existing authorization.

## 15. Cost and infrastructure boundaries

Keep the project compatible with the approved low-cost architecture.

Measure:

- Neon storage and indexes.
- Gazetteer lookup latency.
- Map asset size.
- Worker requests and CPU usage.
- R2 storage and operations.
- Application function invocations.
- Additional requests from image-rich cards.

Check current free-tier allowances before large hosted imports.

Do not subscribe to paid plans or provision additional paid infrastructure without approval.

Keep Porkbun as DNS provider.

Confirm the canonical registered domain before changing any domain-specific configuration.

Do not modify PREPTA or Ella infrastructure.

## 16. Execution order and parallel work

Use at most two active implementation workstreams at a time.

Start with:

**Workstream A — Geographic foundation** Ticket 01 and Ticket 02, coordinated to avoid conflicting database or query
changes. Then Ticket 03 and Ticket 04.

**Workstream B — Product decisions and design**

- Record the five taxonomy approvals.
- Resolve Ticket 62.
- Prepare the actual globe and richer Explore panel validation designs.

Preserve the current working hosted/staging environment and operational work.

Confirm the current status of the tile workflow and retention schedule before introducing overlapping changes.

Do not interrupt those processes unnecessarily.

After the groundwork:

- Validate Benelux.
- Prepare North America and priority European markets.
- Continue other countries according to readiness.

Do not implement every country in the ADR simultaneously.

## 17. Existing quality requirements

Preserve all existing product, architecture, security and privacy contracts.

Continue:

- GitButler-only workflow.
- Matt Pocock TDD and code-review skills.
- Unique lane and commit titles.
- Two-axis review and re-review.
- Markdown tickets, ADRs and status evidence.
- Database permission tests.
- Browser regression.
- Accessibility and responsive validation.
- Performance and JavaScript budgets.

Retire old Ticket 77 as superseded, preserving its history and replacement references.

Keep the previously approved product specification requirements unless explicitly amended here.

Do not weaken launch gates to accelerate international expansion.

## 18. Next report

The next report should contain:

1. Updated ADR and ticket dependency graph.
2. Confirmed geographic rollout priorities.
3. Taxonomy approval and Ticket 62 status.
4. Tickets 01–04 implementation progress.
5. Actual place-search benchmark results.
6. Estimated and measured data-storage requirements.
7. Globe validation designs.
8. Explore panel validation designs.
9. Rights-compliant starter-listing acquisition proposal.
10. Current tiles and retention status.
11. Remaining concrete blockers and owner decisions.

Do not ask me to reapprove decisions already explicitly settled in this prompt.

Continue autonomously with approved implementation.

The goal is a beautiful, scalable international print-shop discovery platform that can expand gradually, while remaining
accurate, inexpensive, editorially neutral and genuinely useful to both buyers and print shops.
