# Taxonomy: final owner-approval table (2026-11-15)

**Nothing here is approved.** Answer each row **approve**, **revise** (your words) or **keep inactive**. Until a row is
approved its term stays inactive in production (the production sync refuses it; ticket 03 stays blocked), and the demo
shows it as a draft. Full background: `docs/review/TAXONOMY-DECISIONS-2026-11-14.md`.

How a term affects search today: an active term becomes a filter chip and a specialty the search box reads (exact
English label; reviewed NL/FR aliases only); a listing matches it only through a capability recorded with an evidence
label ("Owner reported", "Imported", "Editor checked"); nothing is ever shown as verified without an editor's check.

## Capabilities (what a shop makes or does)

| # | Term | Exact proposed definition | Counts | Does not count | Search impact | Recommendation |
|---|---|---|---|---|---|---|
| 1 | Digital (`digital`) | "Professional digital printing offered to clients: printing from digital files on production toner or inkjet presses, without printing plates, mostly on sheets of paper and card. Suited to short runs and personalised items. Owning an office printer does not by itself count." | Production toner or inkjet presses sold as a service | An office printer; wide-format, UV, DTF and dye sublimation (their own terms) | Chip "Digital"; the box reads "digital" | Approve |
| 2 | Offset (sheetfed) (`offset_sheetfed`) | "Offset lithography on separate cut sheets, from printing plates. Suited to medium and long runs." | Sheetfed offset presses | Web (reel) offset (`offset_web`, inactive) | Chip under the Offset group | Approve |
| 3 | Foil (`foil`) | "Metallic or coloured foil applied to the print, by hot foil stamping (a heated die and pressure), cold foil (a printed adhesive) or digital foil (toner or a digitally printed adhesive, no die). The label does not say which technique, or which equipment, a shop uses." | Any of the three techniques | A claim of a specific technique (never implied) | One chip "Foil" | Approve as one broad term now; the three techniques later as their own terms under a Foil group when shops or evidence name them |
| 4 | Die cutting (`die_cutting`) | "Cutting printed sheets or rolls into custom shapes with a physical cutting die (steel-rule or rotary)." | Steel-rule or rotary dies | Laser, digital contour and kiss cutting (their own terms, inactive) | Chip under the Cutting group | Approve |
| 5 | Binding (`binding`) | "Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding." | Any of the listed methods done by the shop | Outsourced binding shows as "outsourced" on the card | Chip "Binding" | Approve |
| 6 | Risograph (`risograph`, inactive) | "Printing on a digital stencil duplicator with spot-colour inks, one drum per colour. Suited to zines, posters and short runs. Risograph is one make of duplicator; other makes count." | Any stencil duplicator, any make | - | Inactive: no chip until listed shops report it | (a) keep the label "Risograph", the trade's word (recommended); or (b) "Stencil duplicator printing" with "Risograph" as an alias |

## Groups (labels and definitions; members filter as one)

| # | Group | Proposed definition | Members | Recommendation |
|---|---|---|---|---|
| 7 | Offset | "Offset lithography, on sheets or on reels: the inked image passes from a printing plate to a rubber blanket, then onto the paper." | Offset (sheetfed) active; offset web inactive | Approve (needs a small schema change first: groups hold no definition yet) |
| 8 | Cutting (label approved, Q1) | "Cutting printed material into custom shapes: with a physical die, with a digitally controlled blade, by laser, or through the top layer only (kiss cutting)." | Die cutting active; contour, kiss and laser cutting inactive | Approve the definition; the label never implies the methods are interchangeable |

## A business attribute, not a capability: "Serves the trade" (ticket 62)

| # | Term | Exact proposed definition | Means | Does not mean | Search impact | Recommendation |
|---|---|---|---|---|---|---|
| 9 | Serves the trade (`trade`, kind `client_type`) | "The shop reports that it prints for other printers, agencies and resellers, who sell the work on under their own name. As reported by the shop or its source; not checked by an editor unless its evidence label says so." | **Customer eligibility**: trade customers are welcome (white-label or resale work) | Trade-only (the shop may serve everyone); a print process or product; anything verified | A separate switch "Serves the trade (as reported)" beside In-house only, never a capability chip; shown only while at least one published listing reports it | Approve as a client type. `trade_print` (an inactive product term) stays out (your ruling Q4: a business model, not a product) |

> **Superseded by D-084 §13 (owner, 2026-11-29; `docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md`).** Row 9's
> definition (white-label or resale work, "sell the work on under their own name") was not approved. The
> owner approved `trade` with this definition: "The business explicitly accepts production work from other print
> businesses, resellers or print-industry intermediaries." Serving the trade is not serving it only; it is an audience,
> not a capability, never inferred from commercial printing, and implies no trade-only eligibility, wholesale pricing,
> confidential white-label fulfilment or in-house production. Shipped by ticket 62 (`content/taxonomy/client-types.yaml`).
> The row is kept as the history of the proposal.

## Aliases

| # | Item | Proposal | Recommendation |
|---|---|---|---|
| 10 | Dutch and French aliases (for example `digitaal drukken`, `impression numérique`, `foliedruk`, `dorure`) | Searched only once a named native print-trade reviewer signs each one off (Q6), recorded per alias in `content/taxonomy/` | Name the reviewer: one Belgian print-trade professional for Dutch and one for French (or one bilingual). Claude cannot propose a person; the owner names them |
| 11 | English synonyms ("riso", "foiling", "cut to shape") | An `en` alias key, reviewed the same way | Allow it; it matters most if row 6 takes option (b) |
| 12 | Brand names as aliases | None stored | Keep them out unless a reviewer approves one as the trade's usual word |
