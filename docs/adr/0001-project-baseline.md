# ADR 0001 — Product and workflow baseline

**Status:** Proposed, pending project review  
**Date:** 2026-10-29

## Context
We want a brand-forward, free print-shop atlas that can generate real utility and awareness for PREPTA without operating as stealth marketing. Implementation should be spec-first and controlled with readable Markdown docs and Matt Pocock engineering skills.

## Decision
- Keep public directory discovery free and ungated.
- Show PREPTA as maker, but keep organic listings/ranking independent of commercial affiliation.
- Launch with a Belgium pilot and data provenance instead of pretending to cover every shop.
- Separate `owner claimed` from `editorial capability evidence`.
- Use the product spec, brand rules, trust policies and Markdown issue graph as sources of truth.
- Require brand review before app-wide design implementation and human go-live approval.

## Alternatives considered
- PREPTA-branded sales microsite: rejected because it undermines organic utility and shareability.
- Anonymous, undisclosed PREPTA project: rejected because disclosure and trust matter.
- Fully automated scraped directory: rejected due to unreliable capabilities, terms, privacy and licensing concerns.
- Large quote brokerage: out of MVP, misaligned with independent discovery.

## Consequences
More editorial work, more trustworthy product, and a slower but more credible real-world launch. Local demo can be complete without falsely representing production data or approvals.

## Requirements affected
FR-001–050, especially FR-011, FR-014–016, FR-020–033, FR-036 and FR-043.

## Approval and revisit
Needs explicit human approval at Gate A. Revisit if the audience/revenue model changes; do not silently change ranking neutrality.
