# The five active terms: compact owner-approval pack (2026-11-22)

**Nothing here is approved.** These are the five terms marked `active: true` with `approved: null` in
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
| 4 | Die cutting (`die_cutting`) | "Cutting printed sheets or rolls into custom shapes with a physical cutting die (steel-rule or rotary)." | Steel-rule or rotary dies | Laser, digital contour and kiss cutting (their own terms, inactive) | Approve |
| 5 | Binding (`binding`) | "Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding." | Any of the listed methods done by the shop | Outsourced binding shows as "outsourced" on the card | Approve |

A shop matches a term only through a capability recorded with an evidence label ("Owner reported", "Imported",
"Editor checked"); nothing is shown as verified without an editor's check.
