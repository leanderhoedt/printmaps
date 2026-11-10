# Taxonomy approval: the remaining English definitions and Q5

**Date:** 2026-11-10 · **Drafted by:** Claude · **Status:** for the owner. Your rulings of 2026-11-10 on Q1–Q6 are recorded in `docs/review/TAXONOMY-OPEN-QUESTIONS.md` ("Owner rulings 2026-11-10") and D-062. **No definition is approved yet** (every term has `approved: null`), so ticket 03 stays open and the production taxonomy sync still refuses to run. Nothing is activated by this document.

**How to approve.** Reply per row: **approve** (the wording as shown), **revise** (with your words), or **defer**. Claude then writes `approved: { by, date }` on the approved terms in a reviewed lane; a term becomes public only when it is also active (spec §3: active when listed shops report it). Approval covers the English label and definition only (Q6); NL and FR aliases wait for the native print-trade check and are never searched before it.

## 1. Q5: the ten default clauses, with Claude's proposed decision

The "Q5 draft" column is the wording proposed in the decision table (the default clause in bold); the "Proposed" column applies your principles of 2026-11-10. The wording in `content/taxonomy/*.yaml` today is in section 2.

| Term | Q5 draft | Proposed decision | Proposed wording |
|---|---|---|---|
| `foil` | "Metallic or coloured foil applied to the print: hot foil with a heated die and pressure, cold foil with a printed adhesive, **or digital foil on toner or a digitally printed adhesive without a die**." | **Revise** (hot, cold and digital foil are distinct; the label must never imply hot-foil equipment) | "Metallic or coloured foil applied to the print. Covers hot foil stamping (a heated die and pressure), cold foil (a printed adhesive) and digital foil (toner or a digitally printed adhesive, no die). The label does not say which technique, or which equipment, a shop uses." Also proposed: three separate draft terms in a Foil group, `hot_foil_stamping`, `cold_foil` and `digital_foil`, so a buyer who needs hot foil can choose it; inactive until you approve them. |
| `digital` | "Printing from digital files on toner or production inkjet presses, without printing plates, mostly on sheets of paper and card. Suited to short runs and personalised items." (**office-class colour printers count**) | **Revise** (the commercial service, not owning a machine) | "Professional printing from digital files on production toner or inkjet presses, without printing plates, offered to clients as a service. Suited to short runs and personalised items. An office printer used only for the shop's own paperwork does not count." |
| `spot_uv` | "Varnish, **usually** UV-cured and glossy, applied to selected areas of the print only, **flat or raised**." | **Accept** | As drafted. |
| `lamination` | "A thin plastic film bonded to one or both sides of the print for protection or feel, for example matt, gloss or soft-touch, **including encapsulation**." | **Accept** (NL "plastificeren" waits for the native check) | As drafted. |
| `banners` | "Large flexible prints such as PVC, mesh or textile banners, **including roll-up banners and flags**." | **Accept** | As drafted. |
| `textiles` | "Garments, bags and fabrics decorated with print, for example by screen printing, DTF, sublimation or heat-transfer vinyl. **Embroidery is not print.**" | **Accept** | As drafted. |
| `signage` | "Printed signs and display graphics for shops, events, vehicles and wayfinding, **including window graphics and cut vinyl lettering**." | **Revise** (cut vinyl is unprinted; "Printed signs" then misleads) | "Signs and display graphics for shops, events, vehicles and wayfinding: printed panels and films, window graphics and cut vinyl lettering. It implies no cutting capability." |
| `stickers_labels` | "Self-adhesive stickers and product labels, on sheets or rolls." (**one term**) | **Accept** | As drafted. |
| `large_format` | "Wide-format inkjet printing on rolls or rigid boards, **typically from about 60 cm wide**, with any ink type, for posters, banners, signs and displays. An umbrella term: it overlaps UV inkjet and dye sublimation." | **Revise** (no width as an industry boundary) | "Printing on rolls or rigid boards larger than sheet-fed presses take, usually on wide-format inkjet presses of any ink type, for posters, banners, signs and displays. An umbrella term: it overlaps UV inkjet and dye sublimation." |
| `risograph` | **Label "Risograph"** · "Stencil printing on a digital duplicator such as a Risograph, with spot-colour inks, one drum per colour. Suited to zines, posters and short runs." | **Revise** the definition; **defer** the aliases (process, make and colloquial word kept apart) | Label "Risograph" · "Stencil printing on a digital duplicator, with spot-colour inks, one drum per colour. Risograph is the best-known make; other duplicators count. Suited to zines, posters and short runs." NL "risografie" and "risodruk" wait for the native check; the colloquial English "riso" is not an alias until Q6's wording covers English synonyms (section 3). |

## 2. Every term: the exact English wording to approve

36 terms, none approved. The Q3 and Q4 rows reflect your rulings of 2026-11-10 as drafts (`digital_contour_cutting`, `kiss_cutting`, `laser_cutting`, `folding`, `mailing`); the Q5 rows show today's file wording, which section 1 proposes to replace. The group `cutting` is now labelled "Cutting" (Q1, approved).

| Id | File | Label | Definition (exact) | State | Aliases (await the native check) |
|---|---|---|---|---|---|
| `digital` | processes | Digital | Printing straight from digital files with toner or inkjet, without printing plates. Suited to short runs and personalised items. | active (demo) | NL digitaal drukken, NL digitaaldruk, FR impression numérique |
| `offset_sheetfed` | processes | Offset (sheetfed) (group: Offset) | Offset lithography on separate cut sheets, from printing plates. Suited to medium and long runs. | active (demo) | NL vellenoffset, FR offset feuilles |
| `offset_web` | processes | Offset (web) (group: Offset) | Offset lithography on continuous paper rolls. Suited to long runs such as newspapers, magazines and catalogues. | inactive | NL rotatieoffset, FR offset rotative |
| `large_format` | processes | Large format | Wide-format inkjet printing, typically from about 60 cm wide, for posters, banners, signs and displays. | inactive | NL grootformaat, NL breedformaat, FR grand format |
| `screen_print` | processes | Screen printing | Ink pressed through a mesh stencil, one screen per colour. Used for textiles, posters and printed objects. | inactive | NL zeefdruk, FR sérigraphie |
| `letterpress` | processes | Letterpress | Relief printing from raised type or plates pressed into the paper, often leaving a visible impression. | inactive | NL boekdruk |
| `risograph` | processes | Risograph | Stencil printing on a Risograph duplicator with spot-colour inks, one drum per colour. Suited to zines, posters and short runs. | inactive | NL risografie, NL risodruk, FR risographie |
| `flexography` | processes | Flexography | Relief printing from flexible plates on a rotary press, mainly for labels, flexible packaging and corrugated board. | inactive | NL flexodruk, NL flexografie, FR flexographie |
| `gravure` | processes | Rotogravure | Intaglio printing from engraved cylinders, for very long runs of packaging, magazines and decorative surfaces. | inactive | FR héliogravure |
| `uv_print` | processes | UV inkjet | Inkjet printing with inks cured by ultraviolet light, often directly onto rigid boards, glass, wood or plastics. Not UV coating, spot UV or UV-cured offset varnish. | inactive | NL UV-inkjet, FR impression jet d'encre UV |
| `dtf` | processes | DTF (direct to film) | Designs printed onto transfer film, then heat-pressed onto textiles. | inactive | none |
| `sublimation` | processes | Dye sublimation | Heat turns dye into gas that bonds with polyester fabrics or coated surfaces such as mugs and panels. | inactive | NL sublimatiedruk, FR sublimation |
| `3d_print` | processes | 3D printing | Objects built up layer by layer from a digital model. | inactive | NL 3D-printen, FR impression 3D |
| `business_cards` | products | Business cards | Printed business cards, from standard to specialty stocks and finishes. | inactive | NL visitekaartjes, FR cartes de visite |
| `brochures` | products | Brochures and leaflets | Folded, stapled or single-sheet promotional print such as brochures, leaflets, flyers and catalogues. | inactive | NL brochures, NL folders, NL flyers, FR brochures, FR dépliants, FR flyers |
| `books` | products | Books | Bound books in softcover or hardcover, from single copies to editions. | inactive | NL boeken, FR livres |
| `posters` | products | Posters | Posters and art prints on paper. | inactive | NL affiches, NL posters, FR affiches |
| `banners` | products | Banners | Large flexible prints such as PVC, mesh or textile banners. | inactive | NL spandoeken, NL banners, FR banderoles, FR bâches |
| `signage` | products | Signage | Signs and display graphics for shops, events, vehicles and wayfinding. | inactive | NL signalisatie, NL reclameborden, FR signalétique, FR enseignes |
| `stickers_labels` | products | Stickers and labels | Self-adhesive stickers and product labels, on sheets or rolls. | inactive | NL stickers, NL etiketten, FR autocollants, FR étiquettes |
| `folding_cartons` | products | Folding cartons | Printed paperboard boxes and sleeves, cut and creased to fold. | inactive | NL vouwdozen, FR boîtes pliantes, FR étuis |
| `corrugated_packaging` | products | Corrugated packaging | Printed boxes, trays and displays made from corrugated board. | inactive | NL golfkarton, FR carton ondulé |
| `textiles` | products | Textiles | Printed garments, bags and fabrics. | inactive | NL textiel, NL textieldruk, FR textile |
| `mailing` | products | Mailing services | Addressing, enveloping and posting printed mail on a client's behalf. Not e-mail campaigns. | inactive | NL mailing, FR publipostage |
| `trade_print` | products | Trade print | Printing for other printers, agencies and resellers, who sell it on under their own name. | inactive | none |
| `foil` | finishing | Foil | Metallic or coloured foil applied with heat and pressure (hot foil) or with adhesive (cold foil). | active (demo) | NL foliedruk, NL goudfolie, FR dorure à chaud, FR marquage à chaud |
| `emboss_deboss` | finishing | Embossing and debossing | Raised (embossed) or recessed (debossed) relief pressed into the sheet with a die. | inactive | NL preeg, NL blindpreeg, FR gaufrage, FR embossage |
| `die_cutting` | finishing | Die cutting (group: Cutting) | Cutting printed sheets into custom shapes with a cutting die. | active (demo) | NL stansen, FR découpe à la forme |
| `digital_contour_cutting` | finishing | Digital contour cutting (group: Cutting) | Cutting printed material into custom shapes with a digitally controlled blade or knife, without a physical die, for example on a flatbed cutting table or a plotter. | inactive | NL contoursnijden, FR découpe numérique |
| `kiss_cutting` | finishing | Kiss cutting (group: Cutting) | Cutting through the top layer of self-adhesive material but not its backing, so shapes peel off a sheet or roll. A cutting depth, done with a die, a digitally controlled blade or a laser; it says nothing about which tool a shop uses. | inactive | none |
| `lamination` | finishing | Lamination | A thin film applied to the print for protection or feel, for example matt, gloss or soft-touch. | inactive | NL lamineren, NL plastificeren, FR pelliculage |
| `spot_uv` | finishing | Spot UV | Glossy UV varnish applied to selected areas of the print only. | inactive | NL partiële UV-lak, NL spot-UV, FR vernis sélectif |
| `binding` | finishing | Binding | Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding. | active (demo) | NL binden, NL inbinden, FR reliure |
| `folding` | finishing | Folding | Machine folding of printed sheets, for example letter, Z or gate folds. Creasing or scoring alone, hand folding of a few sheets, and folded items bought in ready-made do not count. | inactive | NL vouwen, NL falsen, FR pliage |
| `laser_cutting` | finishing | Laser cutting (group: Cutting) | Cutting shapes with a laser in paper, board, wood or acrylic, printed or not. Engraving alone does not qualify. | inactive | NL lasersnijden, FR découpe laser |
| `white_ink` | finishing | White ink | An extra opaque white layer under or beside the colours, so the print works on coloured, dark or transparent materials. | inactive | NL witte inkt, FR encre blanche |

## 3. Still open for you

- **English synonyms** (Q6 covers NL and FR aliases): may an `en` alias key be added for colloquial words such as "riso" and "cut to shape", approved with the definition or reviewed like NL and FR? Until you say, the files hold none and search reads English labels only.
- **Foil terms**: whether to add `hot_foil_stamping`, `cold_foil` and `digital_foil` as separate drafts (section 1).
- **The five active demo terms** (`digital`, `offset_sheetfed`, `foil`, `die_cutting`, `binding`): their approval lets the production sync run (ticket 03).
