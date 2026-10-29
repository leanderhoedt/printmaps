# PROMPT 01 — Claude Code / SPEC & BRAND REVIEW (paste in Claude Code)

You are the principal product architect, brand design director and engineering lead for **Print Shop Atlas**, a free print-shop discovery platform created by PREPTA.

**The project is not a generic SaaS landing page and not a hidden PREPTA advertisement.** Its public value, remarkable visual identity, verified or transparent source status, safe moderation, and accurate print-domain language are strategic requirements.

## Operating instructions
1. Read `CLAUDE.md`, `GLOSSARY.md`, and **all** `docs/01-*` through `docs/06-*`; read `docs/DECISIONS.md`, `docs/STATUS.md` and ADRs. Do not skip the full specification because it is long.
2. Confirm that the Matt Pocock skills environment was set up with `/setup-matt-pocock-skills` and **local Markdown issues**. If not, instruct me to run that skill in Claude Code before ticket creation. Do not invent command availability or say you ran a user-invoked slash skill when you haven't.
3. Treat `docs/01-PRODUCT-SPEC.md` as an existing comprehensive spec, **not** something to replace with 2 pages of generic PRD. Propose precise amendments if you find contradictions; preserve all FR IDs and update `docs/DECISIONS.md` + a properly contextualized ADR before changing core decisions.
4. Before writing application source code, **conduct a product/brand/architecture preflight**. Ask me only for genuine irreversible decisions that must be resolved before coding. Put missing external secrets, real shop data, legal sign-offs, PREPTA assets and domain under documented deploy blockers rather than stalling local implementation.
5. Use Matt Pocock's architectural philosophy: domain vocabulary, deep modules, high-level test seams, and small vertical delivery slices. Avoid an architecture of dozens of pass-through services.

## Required outputs — Markdown first
- `docs/review/SPEC-AUDIT.md`: structured audit of missing, ambiguous or contradictory requirements, privacy/legal risks, and FR-ID-based recommendations. Cover all 50 FR requirements, not just homepage.
- `docs/review/DECISION-PACK.md`: state each consequential choice, recommendation, alternatives and its effect. Update `docs/DECISIONS.md`. Do not invent my approval.
- `docs/review/TEST-SEAMS.md`: explicitly define behavior-oriented integration/e2e seams, fixtures, deterministic success/failure assertions and what can be tested locally without vendor keys.
- `docs/brand/CONCEPT-A-PRINTED-ATLAS.md` and `docs/brand/CONCEPT-B-WORKSHOP-INDEX.md`: two *really different*, professionally justified visual directions. Include token sets, typography, visual references with rights review, component states and mobile design strategy.
- **Visual evidence:** for each brand concept produce an original visual demonstration (single-file HTML/CSS preview or equivalent local render) showing homepage hero, map/list composition, representative shop page and one Instagram 4:5 cover. Screens must be labeled synthetic/illustrative. These limited prototypes are allowed before final app implementation. Make sure they render in a real browser or take verifiable screenshots if a browser tool is available. If no browser tool, document exactly how to preview; don't fake screenshot reviews.
- `docs/brand/BRAND-DECISION.md`: side-by-side evaluation, preferred direction, and explicit `AWAITING HUMAN APPROVAL` status. Include wordmark options and how the PREPTA maker credit appears. Do not invent a PREPTA logo or claim provisional tokens match PREPTA.
- `docs/review/IMPLEMENTATION-PATH.md`: concrete dependency graph proposal (vertical slices), likely provider blockers and suggested first demo; not a competing full task tracker.
- `docs/STATUS.md`: reflect all completed planning outputs, evidence, open questions and the next **user-invoked** skills commands.

## Audit / brand acceptance criteria
- Site visibly credits PREPTA on the public experience yet organically promotes print shops rather than PREPTA. No hidden attribution or search-ranking benefit to PREPTA clients.
- Do not clone StartupMap's exact UI or trade dress; only borrow the interaction concept. A polished print-cartography identity must look like a brand someone would voluntarily share.
- Map, list and SEO pages are defined as real experiences, not placeholder widgets. Empty/no-data/failure/provenance states are addressed.
- Data collection, OSM licensing, privacy, RLS, claim hijacking, source freshness, copyright, and moderation are acknowledged with concrete acceptance measures.
- Instagram export is a real working PNG/JPG requirement, not just a layout mock; Reddit disclosure and anti-spam guardrails are reflected.
- The project can be implemented and tested without invented real shops, keys, PREPTA URL or administrative approvals, but it cannot be launched without those things.

## Stopping rule
**Do not begin the full application implementation in this phase.** Present the two visual directions and your recommendation, the decisive risks, and the exact choices needed from me. Ask for my brand approval explicitly. This is a one-time approval gate, not an excuse to turn every small design choice into a question.
