# ADR 0004 — Taxonomy and editorial content source of truth

**Status:** Accepted. AM-10, approved by the project owner as part of DP-AM on 2026-10-29.
**Date:** 2026-10-29

## Context
FR-037 put taxonomy and copy in "version-controlled Markdown". Spec §3 called the taxonomy "admin-maintained", and `docs/03` modelled a `taxonomies` table. The growth doc wanted editorial changes "without a developer deploy when possible". These sources conflicted (SPEC-AUDIT C-02).

## Decision
- Taxonomy definitions (ids, labels, definitions, aliases including NL/FR search aliases, sort, active) and editorial copy (city intros, pages, site copy) are canonical in version-controlled files under `content/`.
- A tested, idempotent sync script upserts the taxonomy into the database with stable IDs, so foreign keys from `shop_capabilities` stay valid. The sync fails on unknown keys and on taxonomy/place alias collisions (FR-054).
- A taxonomy value is active only with an approved definition (spec §3 "activates only those represented and correctly understood").
- Business records (shops, capabilities, claims, submissions, media) live in the database.

## Alternatives considered
- **DB-only admin CRUD for taxonomy:** more UI to build and a weaker review trail for definitions that shape search semantics. Rejected for the MVP.
- **Markdown only, no DB rows:** breaks referential integrity for capability rows. Rejected.

## Consequences
- Changing a definition or alias is a reviewed commit (lane + review + land), not a CMS edit. The trade-off is acceptable for the MVP.
- Whether the admin UI later edits taxonomy (writing back to files or to the DB) is open. It would need a new ADR.

## Requirements affected
FR-006, FR-007, FR-037, FR-039, FR-054; spec §3.

## Revisit trigger
Editors need same-day taxonomy changes without engineering involvement.
