# The five active terms: compact owner-approval pack (2026-11-22)

**Approved by the owner on 2026-11-29 (D-084), die cutting with the clarification below; recorded in `content/taxonomy/`.** Before that, nothing here was approved. These are the five terms marked `active: true` with `approved: null` in
`content/taxonomy/`. A non-demo database refuses them (`pnpm content:sync`, D-035 and D-074), so staging and
production have no capabilities until the owner answers. The definitions are quoted exactly from the YAML files. The
inclusions and exclusions are from the owner table of 2026-11-15 (`TAXONOMY-OWNER-APPROVAL-2026-11-15.md`, rows 1–5),
unchanged.

Answer each row **approve**, **revise** (with your words) or **keep inactive**. An approval is recorded in the YAML as
`approved: { by: <name>, date: <YYYY-MM-DD> }`; the next sync then makes the term a filter chip and a specialty the
search box reads (its English label). It does not approve the NL and FR aliases, which need a native reviewer first
(D-062 Q6), and it does not decide "Serves the trade" (ticket 62).

| # | Term (id) | Exact definition | Counts | Does not count | Proposal |
|---|---|---|---|---|---|
| 1 | Digital (`digital`) | "Professional digital printing offered to clients: printing from digital files on production toner or inkjet presses, without printing plates, mostly on sheets of paper and card. Suited to short runs and personalised items. Owning an office printer does not by itself count." | Production toner or inkjet presses sold as a service | An office printer; wide-format, UV, DTF and dye sublimation (their own terms) | Approve |
| 2 | Offset (sheetfed) (`offset_sheetfed`) | "Offset lithography on separate cut sheets, from printing plates. Suited to medium and long runs." | Sheetfed offset presses | Web (reel) offset (`offset_web`, inactive) | Approve |
| 3 | Foil (`foil`) | "Metallic or coloured foil applied to the print, by hot foil stamping (a heated die and pressure), cold foil (a printed adhesive) or digital foil (toner or a digitally printed adhesive, no die). The label does not say which technique, or which equipment, a shop uses." | Any of the three techniques | A claim of a specific technique (never implied) | Approve as one broad term now; the three techniques later as their own terms |
| 4 | Die cutting (`die_cutting`) | "Cutting printed sheets or rolls into custom shapes with a physical cutting die (steel-rule or rotary)." | Steel-rule or rotary dies | Laser and digital contour cutting (their own terms, inactive). Kiss cutting is a depth, not excluded: a shop may hold both (owner 2026-11-29) | Approve |
| 5 | Binding (`binding`) | "Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding." | Any of the listed methods done by the shop | Outsourced binding shows as "outsourced" on the card | Approve |

A shop matches a term only through a capability recorded with an evidence label ("Owner reported", "Imported",
"Editor checked"); nothing is shown as verified without an editor's check.

## The owner's answers (2026-11-29, D-084)

All five approved; recorded as `approved: { by: owner, date: 2026-11-29 }` in `content/taxonomy/`
(`docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md` §12).

- **Digital:** approved as written. Professional production toner or inkjet printing offered as a service; an office
  printer alone does not count; wide format and the other processes stay separate terms.
- **Offset (sheetfed):** approved as written; sheetfed and web offset stay separate.
- **Foil:** approved as written, the broad term. Hot, cold and digital foil count; the term never implies a technique,
  equipment or in-house provision. Specific foil methods may become their own terms later.
- **Die cutting:** approved with a clarification. A physical cutting die, steel-rule or rotary. Laser and digital contour
  cutting are other methods and do not count. **Revised exclusion wording:** kiss cutting is a cutting depth, not a
  method, and can be done with a die; die cutting and kiss cutting are not mutually exclusive, and a shop may hold both
  where evidence supports each.
- **Binding:** approved as written. Outsourced binding is recorded only with the outsourced provision label, never as
  in-house.

The definitions' approval does not approve the NL and FR aliases (they still need a native reviewer, D-062 Q6), and does
not by itself authorise a deployment. The evidence labels (owner reported, imported, editor checked) and the provision
labels (in-house, outsourced, unknown) stay as they are.
