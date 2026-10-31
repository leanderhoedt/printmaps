# Taxonomy Decisions: Owner Summary

**Date:** 2026-10-31 · **Drafted by:** Claude · **Source:** `docs/review/TAXONOMY-DECISION-PACK.md` §5 (the numbers below match it) · **Status:** for owner review; nothing here is approved.

This is a short view of the 12 open taxonomy decisions, with Claude's recommendation and what each choice does to search results. It approves nothing. A term is approved only when an editor sets `approved: { by, date }` on it in `content/taxonomy/*.yaml`, in a reviewed lane (D-035). Until then every term stays `approved: null` and the production `pnpm content:sync` keeps failing on active terms.
The owner's 2026-10-31 ruling allows development and demo use of five concepts (Digital, Offset (sheetfed), Foil, Die cutting, Binding). It does not approve their definitions.

**Terms used.** Unified search (ticket 19, not built yet) matches query words against term labels and aliases. A _false positive_ is a shop shown for a query it does not fit. A _false negative_ is a fitting shop that is missed. "Check" marks a recommendation that waits on a native-speaker or trade check (pack §6).


**Owner rulings, 2026-10-31 (second round):** decision 1 is settled the other way: die cutting, digital contour cutting and kiss cutting are separate capabilities under a broad "Cutting & finishing" category, and matching never implies machinery a shop has not reported. Decisions 3 and 4 are approved in principle, and 6, 7 and 8 are settled. Every definition still needs its wording reviewed. The full table is in TAXONOMY-DECISION-PACK.md §0. Still open: 2, 5, 9 (except cutting), 10, 11 and 12.

## A. Decide before launch (affects search results or the demo terms)

**1. `die_cutting` (demo term).** Include digital contour cutting (knife table, plotter) and kiss cutting?

- **Recommend:** yes: widen the drafted definition (which names only steel-rule and rotary dies) as pack §3.3 proposes under "Open", with NL alias "contoursnijden".
- **Search:** shops that cut stickers or short-run boxes digitally then match "die cutting", "stansen" and "découpe à la forme". Without it they are missed (false negatives), though the buyer wants the shape, not the tool. Cost: a buyer who needs a steel-rule die for a long run also sees plotter-only shops. One term cannot tell them apart.
- **Change:** definition and alias in YAML. No schema change.

**3. English aliases.** Add an `en` alias list to the YAML schema and sync, before ticket 19?

- **Recommend:** yes.
- **Search:** AM-16 promises English terms and industry synonyms. The schema stores only `nl` and `fr` aliases, so "litho", "silkscreen", "foil blocking", "sheetfed offset", "kiss cut" and "perfect binding" match no term and fall through to name search (false negatives on English queries). Decision 10 also depends on it if the risograph label changes.
- **Change:** small schema ticket: `aliases.en` in `scripts/content-sync.ts`, an `aliases_en` column next to `aliases_nl` and `aliases_fr`, and the place-alias collision check over the new list. Land it before ticket 19.

**4. Offset group.** Let groups hold a definition, aliases and approval, and show the "Offset" chip while only sheetfed is active?

- **Recommend:** yes. Group aliases: offset, offsetdruk, impression offset, litho, offset litho. Not "lithografie" or "lithographie": they usually mean art stone lithography (false positives).
- **Search:** a generic "offset" query should select both offset terms. Until groups take aliases, the pack proposes putting these words on `offset_sheetfed` (today it has only "vellenoffset" and "offset feuilles"). That is correct while `offset_web` is inactive, but web printers will be missed once it is active, unless the words move. Showing the chip now keeps its label stable.
- **Change:** the same schema ticket as 3. `groups.yaml` allows only `id`, `label` and `kind`, so today the group has no definition or approval to review.

**10 (risograph part).** Keep the trademark label "Risograph" or use "Riso (stencil duplicator)"? The search placeholder (COPY §3: "Ghent, risograph, foil…") names a term that is inactive.

- **Recommend:** the pack leaves this open. Options: activate `risograph` once a studio is listed, or change the placeholder until then.
- **Search:** while the term is inactive, the placeholder invites a query that gives no chip, only name search. If the label changes, "risograph" stays searchable only as an alias, which needs the `en` list (decision 3). Ticket 19's demo queries ("Gand risograph", "zeefdruk Antwerpen") need `risograph` and `screen_print` active. Both are inactive drafts and outside the five approved demo concepts.
- **Check:** NL "risodruk" and "risografie" may be Netherlands-only.

**12. Defaults in the drafted terms (veto any; the wording of all 19 is reviewed before approval).** Digital foil in `foil`, flags in `banners`, non-UV spot varnish in `spot_uv`, encapsulation in `lamination`, office-class colour printers in `digital`.

- **Recommend:** keep all five. Then approve the 19 ready terms in one lane after the §6 check, demo terms first.
- **Search:** each default widens a term to the effect buyers search for, not the machine. More fitting shops are found, and results are more mixed. For the demo terms, "foil" or "dorure" also returns digital-foil shops, which a buyer who needs hot foil may not want, and "digital" includes copy shops with office-class printers. A veto narrows the term and turns those shops into misses.
- **Check:** digital foil needs a trade check.

## B. Decide before the term goes live

These terms are inactive today, so search does not change until one is activated.

**6. `uv_print`.** Narrow to UV inkjet and drop "UV-druk" and "impression UV", or fold into `large_format`?

- **Recommend:** narrow, and relabel "UV inkjet".
- **Search:** "UV" has four meanings: UV inkjet, UV offset, UV flexo and spot UV (pack §4.2). The current YAML maps "UV-druk" and "impression UV" to this term, which sends UV-offset buyers to inkjet shops (false positives). Without them, those two words fall back to name search (misses for UV-inkjet buyers) until search can offer more than one chip for a word. Folding into `large_format` would tag small object printers as wide format.
- **Check:** NL "UV-inkjet" and FR "jet d'encre UV" are flagged.

**7. `large_format`.** Keep it as the wide-format umbrella? Keep the 60 cm figure?

- **Recommend:** keep the umbrella, overlapping with `uv_print` and `sublimation`. Drop the number if the trade check does not confirm it.
- **Search:** a UV-flatbed or textile-sublimation shop appears under both chips (intended overlap). The definition excludes large-sheet offset (Dutch "groot formaat"), so those printers are not tagged. The 60 cm figure only guides editors' evidence checks; an unverified number can wrongly exclude a shop.
- **Check:** the 60 cm threshold; "breedformaat" may be NL-only.

**8. `gravure`.** Relabel "Rotogravure" (id unchanged) and keep it inactive?

- **Recommend:** yes, with NL label "diepdruk".
- **Search:** in Dutch and French, "gravure" means engraving. With the label "Gravure", queries such as "gravure laser" would chip industrial gravure (false positives); that word belongs to `laser_cutting`. The new label removes the collision. "Diepdruk" also means art intaglio, which the definition excludes.
- **Check:** "diepdruk" for Flanders.

**9. Scope of five terms.** The recommendations come from the pack's term entries.

- **`textiles`:** print only (embroidery out); garments, bags and fabric by the metre in one term. Search: "borduren" and "broderie" find nothing, and FR buyers may expect embroiderers under "marquage textile". DTG and vinyl transfer have no terms of their own, but `textiles` names them as methods, so those shops are still found. Search matches labels and aliases only, so a "DTG" query gets no chip unless DTG is added as an alias.
- **`signage`:** vehicle graphics and cut vinyl lettering in; non-printed fabrication out. Search: "belettering" and "autobelettering" find vinyl lettering shops, as buyers expect. Still open: is vehicle wrapping a trade of its own?
- **`stickers_labels`:** one term at launch. Search: a brand that needs roll labels for an applicator also gets sheet-sticker shops (false positives). A later split means a new id and re-tagging shops.
- **`laser_cutting`:** engraving in; printed and unprinted sheet material in; inactive until a print-focused shop needs it. Search: "lasergraveren" and "gravure laser" match, and sign shops and fablabs appear.
- **`3d_print`:** keep inactive (or drop). Search: if active, any "3D" query lists fablabs, not printers.

**10 (letterpress and mailing part).**

- **`letterpress` FR term:** "impression typographique" first, "typographie" as a second alias. Do not add "hoogdruk" (it pulls in flexo) or NL "typografie". Search: "typographie" also means design typography, so it gives some false positives while it stays an alias. Check: the FR preferred term.
- **`mailing`:** relabel "Mailing services" and exclude e-mail campaigns. Search: in Belgium "mailing" often means an e-mail campaign. The label makes the chip clear, but the alias "mailing" still matches those queries. Check: FR "mise sous pli" and "routage".

## C. Can wait

**2. NL and FR labels.** First alias now, or label fields now (schema change and ADR, ahead of ticket 74)?

- **Recommend:** first alias. No change: the UI is English only at launch (DP-24).
- **Search:** no effect. A word matches whether it is stored as a label or an alias; this only decides the text on a chip. Revisit at ticket 74 (P2).
- **Check:** every `(?)` label, and "vellenoffset" and "rotatieoffset" for Flanders.

**5. `trade_print`.** Keep it inactive permanently and use the client-type facet "Serves the trade (as reported)" (ticket 62)?

- **Recommend:** yes. This is the current state.
- **Search:** no product chip for "trade print". Who a shop sells to stays a filter labelled "as reported". Words such as "white label" give no chip. No schema change: the `taxonomy_kind` enum already has `client_type`.

**11. `white_ink` and `folding`.** Keep both inactive at launch?

- **Recommend:** yes. This is the current state.
- **Search:** "witte inkt" or "folding" gives no chip. A folding chip would match nearly every printer, so it carries no signal. White ink can return later as a special-inks facet or as the materials trait of spec §3.

## If you approve all recommendations

One reviewed lane edits `content/taxonomy/*.yaml`. It brings in the pack's revised definitions and aliases, relabels `uv_print` ("UV inkjet"), `gravure` ("Rotogravure") and `mailing` ("Mailing services"), drops "UV-druk" and "impression UV", and adds "contoursnijden" and "diepdruk". A small schema ticket, landed before ticket 19, adds `en` aliases to terms and a definition, aliases and `approved` to groups; the generic offset words then move to the group. A native-speaker and trade check (pack §6) clears every `(?)` word and the flagged figures.

After that an editor can approve the demo terms first: `digital`, `offset_sheetfed`, `foil` and `binding`, then `die_cutting` once decision 1 is in the YAML, and the Offset group. The other 15 ready terms follow in the same lane. Terms covered by decisions 5 to 11 can be approved once their YAML matches the choice; most stay inactive. `risograph` still waits for the owner's label and placeholder choice. Approval does not activate a term (spec §3 activates a term only when shops are represented), and it verifies no shop. Production sync stays blocked until `approved` is set.
