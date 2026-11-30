# Taxonomy decision table (2026-11-14)

**For the owner.** Nothing here is approved. Each row gives the exact wording in `content/taxonomy/` today (or, for the
groups, the proposal: groups hold no definition until a small schema change), Claude's recommendation, and any
conflict with an earlier ruling (D-035, D-062 Q1–Q6). Answer per row: **approve**, **revise** (your words) or **keep
inactive**. Claude then writes `approved: { by, date }`, runs the sync, and records each in `docs/DECISIONS.md`. Until
then the production sync refuses the five active terms (ticket 03 stays blocked); the demo shows them as drafts.

## 1. The five terms active in the demo

| Term | Label | Exact definition | Recommendation | Conflict with earlier rulings |
|---|---|---|---|---|
| `digital` | Digital | "Professional digital printing offered to clients: printing from digital files on production toner or inkjet presses, without printing plates, mostly on sheets of paper and card. Suited to short runs and personalised items. Owning an office printer does not by itself count." | Approve. | None: it follows your ruling (the commercial service, not an office printer; wide-format, UV, DTF and sublimation stay their own terms through "mostly on sheets"). |
| `offset_sheetfed` | Offset (sheetfed) | "Offset lithography on separate cut sheets, from printing plates. Suited to medium and long runs." | Approve. | None. |
| `foil` | Foil | "Metallic or coloured foil applied to the print, by hot foil stamping (a heated die and pressure), cold foil (a printed adhesive) or digital foil (toner or a digitally printed adhesive, no die). The label does not say which technique, or which equipment, a shop uses." | Approve as one broad term now (see §3). | None: it keeps the three techniques distinct and never implies hot-foil equipment (your ruling). |
| `die_cutting` | Die cutting | "Cutting printed sheets or rolls into custom shapes with a physical cutting die (steel-rule or rotary)." | Approve. | None: separate from laser, digital contour and kiss cutting (D-035, Q3). |
| `binding` | Binding | "Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding." | Approve. | None. |

## 2. The two groups (a schema change first, then approval before their members go public)

| Group | Label | Proposed definition | Members | Recommendation | Conflict |
|---|---|---|---|---|---|
| `offset` | Offset | "Offset lithography, on sheets or on reels: the inked image passes from a printing plate to a rubber blanket, then onto the paper." | `offset_sheetfed` (active), `offset_web` (inactive) | Approve the label and definition. | None. |
| `cutting` | Cutting (label approved, Q1) | "Cutting printed material into custom shapes: with a physical die, with a digitally controlled blade, by laser, or through the top layer only (kiss cutting)." | `die_cutting` (active), `digital_contour_cutting`, `kiss_cutting`, `laser_cutting` (inactive) | Approve the definition. | None: the label never implies the methods are interchangeable (Q1); engraving alone is not laser cutting (Q3). |

## 3. Foil and its techniques

| Option | Wording | Recommendation |
|---|---|---|
| (a) One broad term | `foil` as in §1 | **Recommended now**: shops rarely publish which technique they use, and the label says it names none. |
| (b) Later, three terms under a Foil group | `hot_foil_stamping` "Foil applied with a heated die and pressure." · `cold_foil` "Foil laid onto a printed adhesive, without heat or a die." · `digital_foil` "Foil applied to toner or a digitally printed adhesive, without a die." | When owners or evidence start naming techniques: a buyer who needs hot foil can then ask for it. A broad search would show the Foil chip, a specific one its own chip, never both (Q2). |

## 4. Commercial digital printing, large format and risograph

| Term | Label | Exact definition | Status | Recommendation | Conflict |
|---|---|---|---|---|---|
| `digital` | Digital | as in §1 | active, draft | Approve (§1). Optional revision if you prefer: drop "mostly on sheets of paper and card" and list the excluded processes instead ("wide-format, UV, DTF and dye sublimation are their own terms"). | None. |
| `large_format` | Large format | "Printing from rolls or onto rigid boards, rather than on cut sheets, usually on inkjet presses with any ink type, for posters, banners, signs and displays. Defined by how the press takes the material, not by a width. An umbrella term: it overlaps UV inkjet and dye sublimation." | inactive, draft | Approve; it stays inactive until listed shops report it. | None: no universal width (your ruling). |
| `risograph` | Risograph | "Printing on a digital stencil duplicator with spot-colour inks, one drum per colour. Suited to zines, posters and short runs. Risograph is one make of duplicator; other makes count." | inactive, draft | (a) Keep the label "Risograph", the trade's word, as written (recommended); or (b) label "Stencil duplicator printing" with "Risograph" as an English alias once English aliases exist. | **Possible tension** with your ruling on "process vs brand vs colloquial 'riso'": (a) uses a make as the label, though the definition names the process and says other makes count. (b) avoids it but is a term few buyers type. |

## 5. Synonyms and aliases

| Item | State today | Recommendation |
|---|---|---|
| NL and FR aliases | In the files for most terms (for example `digitaal drukken`, `impression numérique`, `foliedruk`, `dorure`), **not searched**: each alias reaches search only when a named native print-trade reviewer signs it off (Q6, D-062; per alias, no redeploy). None is signed. | Name the reviewer (one for NL, one for FR, or one for both); Claude then records each sign-off in the files. |
| English synonyms ("riso", "Risograph" as a make, "cut to shape", "foiling") | No `en` alias key exists; search reads English labels only. | Allow an `en` alias key, reviewed the same way (a named reviewer per alias). It matters most if you choose (b) for risograph. |
| Brand names as aliases | None stored (Q6: no unapproved aliases). | Keep brand names out unless a reviewer approves one as the trade's usual word (as "Risograph" itself). |

## 6. Client type for ticket 62 ("Serves the trade (as reported)")

Ticket 62 filters by a reported client type. The taxonomy has the `client_type` kind but no term yet, so the filter
needs one, approved like any other term (D-035: a term is public only when it is active and approved). `trade_print` (products, inactive) stays
as it is: the owner ruled it a business model, not a print product (Q4).

| Term | Kind | Label | Proposed definition | Filter label | Recommendation |
|---|---|---|---|---|---|
| `trade` | client_type | Serves the trade | "The shop reports that it prints for other printers, agencies and resellers, who sell the work on under their own name. As reported by the shop or its source; not checked by an editor unless its evidence label says so." | Serves the trade (as reported) (COPY §5) | Approve. Until then ticket 62 is blocked: Claude builds the switch, the search parameter and its tests once the term is approved, and the filter shows only while at least one published listing reports it. |

> **Superseded by D-084 §13 (owner, 2026-11-29; `docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md`).** The
> definition proposed here (white-label or resale work, "sell the work on under their own name") was not approved. The
> owner approved `trade` with this definition: "The business explicitly accepts production work from other print
> businesses, resellers or print-industry intermediaries." Serving the trade is not serving it only; it is an audience,
> not a capability, never inferred from commercial printing, and implies no trade-only eligibility, wholesale pricing,
> confidential white-label fulfilment or in-house production. Shipped by ticket 62 (`content/taxonomy/client-types.yaml`).
> The row is kept as the history of the proposal.
