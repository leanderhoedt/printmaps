# Taxonomy approval pack (2026-11-13)

**For the owner.** Nothing here is approved yet; every term stays a draft until you sign it off, and only approved,
active terms reach production search. The full table of all 36 terms and their exact wording is
`docs/review/TAXONOMY-APPROVAL-2026-11-10.md` §2; this pack is what to decide first, with the wording copied from
`content/taxonomy/` today.

## 1. What unblocks production (ticket 03)

The production sync refuses an active term without an approved definition. These five terms are active in the demo
and need your approval (or "keep inactive") before the atlas can run on real data:

| Term | Label | Definition (exact) |
|---|---|---|
| `digital` | Digital | Professional digital printing offered to clients: printing from digital files on production toner or inkjet presses, without printing plates, mostly on sheets of paper and card. Suited to short runs and personalised items. Owning an office printer does not by itself count. |
| `offset_sheetfed` | Offset (sheetfed) | Offset lithography on separate cut sheets, from printing plates. Suited to medium and long runs. |
| `foil` | Foil | Metallic or coloured foil applied to the print, by hot foil stamping (a heated die and pressure), cold foil (a printed adhesive) or digital foil (toner or a digitally printed adhesive, no die). The label does not say which technique, or which equipment, a shop uses. |
| `die_cutting` | Die cutting | Cutting printed sheets or rolls into custom shapes with a physical cutting die (steel-rule or rotary). |
| `binding` | Binding | Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding. |

**The two groups** (filter groups, `content/taxonomy/groups.yaml`) hold an id, a label and a kind only; the sync does
not check them, and they carry no definition or approval yet (a small schema change first, decision pack §0). An
approved active member makes its group's label public, so their wording comes before their members
(`docs/review/TAXONOMY-APPROVAL-2026-11-10.md` §2b, where these proposals are):

| Group | Label | Proposed definition (not in the files) | Members active in the demo |
|---|---|---|---|
| `offset` | Offset (to approve) | "Offset lithography, on sheets or on reels: the inked image passes from a printing plate to a rubber blanket, then onto the paper." | `offset_sheetfed` |
| `cutting` | Cutting (label approved, Q1) | "Cutting printed material into custom shapes: with a physical die, with a digitally controlled blade, by laser, or through the top layer only (kiss cutting)." | `die_cutting` |

## 2. The disputed wordings

| Term | Your ruling (2026-11-10) | Wording now | Decide |
|---|---|---|---|
| Foil | Hot, cold and digital are distinct; never imply hot-foil equipment | as above | (a) one broad `foil` (recommended now); or (b) later, `hot_foil_stamping`, `cold_foil`, `digital_foil` under a Foil group, so a buyer can ask for hot foil |
| Digital | The commercial service, not an office printer | as above | approve, or revise the sentence on sheets ("mostly on sheets of paper and card", which keeps wide-format, UV, DTF and sublimation inkjet as their own terms) |
| Risograph | Process vs brand vs colloquial "riso"; no unapproved aliases | label "Risograph"; "Printing on a digital stencil duplicator with spot-colour inks, one drum per colour. Suited to zines, posters and short runs. Risograph is one make of duplicator; other makes count." | (a) label "Risograph", the trade's word (recommended); or (b) "Stencil duplicator printing", with "Risograph" as an English alias once English aliases exist |
| Large format | No universal width; a defensible definition | "Printing from rolls or onto rigid boards, rather than on cut sheets, usually on inkjet presses with any ink type, for posters, banners, signs and displays. Defined by how the press takes the material, not by a width. An umbrella term: it overlaps UV inkjet and dye sublimation." | approve or revise (inactive today) |

## 3. Aliases

- **NL and FR:** each alias reaches search only when a native print-trade reviewer signs it off by name (Q6, D-062; per
  alias, no redeploy). None is signed yet. Needed: the reviewer's name, then their sign-off per alias in the files.
- **English synonyms** ("riso", "Risograph" as a make, "cut to shape"): may an `en` alias key be added, reviewed the
  same way? Until you say, search reads English labels only.

## 4. How to answer

Per row: **approve**, **revise** (your words) or **keep inactive**. Claude then writes `approved: { by, date }` on
the approved terms, makes the schema change that lets a group hold its definition and approval, runs the sync, and
records each approval in `docs/DECISIONS.md`. Ticket 03 is marked done only when the production sync passes with the
approved set.
