# Taxonomy Decision Pack

**Date:** 2026-10-31 · **Drafted by:** Claude · **Status:** proposal for owner approval. The owner's rulings of 2026-10-31 (§0) settle the model for several decisions; no definition is approved yet, and nothing unapproved is synced to production.

## 0a. Owner rulings, third round (2026-11-10, D-062)

Q1–Q6 of `docs/review/TAXONOMY-OPEN-QUESTIONS.md` are ruled (its section "Owner rulings 2026-11-10"). Decision 9 is settled: `laser_cutting` joins the `cutting` group as a separate term (engraving alone does not qualify), and the group is labelled "Cutting". Folding is print finishing. No definition is approved by the rulings: the wording to approve is `docs/review/TAXONOMY-APPROVAL-2026-11-10.md`, and the order below (groups before their members) stands.

## 0. Owner rulings, second round (2026-10-31, D-035)

| Ruling (owner's words, shortened) | Effect on this pack | Applied in `content/taxonomy/` (drafts, inactive unless noted) |
|---|---|---|
| "I do NOT approve treating die cutting, digital contour cutting and kiss cutting as equivalent capabilities." Cutting & finishing is the broad discovery category; die cutting is physical die-based cutting; digital contour cutting is digitally controlled cutting without a physical die; kiss cutting is a cutting-depth technique that different processes can support | Decision 1 is settled against the recommendation: `die_cutting` stays die-only (its definition already says so) and gains no "contoursnijden" alias | New group `cutting` ("Cutting & finishing", finishing) with `die_cutting` (active, demo) and the new drafts `digital_contour_cutting` and `kiss_cutting` (inactive, entries in §3.3). `laser_cutting` is not in the group: the owner has not ruled on it (decision 9), and it overlaps "digitally controlled cutting without a physical die" |
| "Users searching for broadly related concepts may see multiple relevant capabilities, but matching must not imply the shop possesses machinery or production capabilities it has not reported or demonstrated" | A rule for search and display, not for one term | Handed to tickets 13 and 19: a group or broad query is an OR over member terms; a result shows only the terms the shop reported, never a sibling or the group as a capability |
| English aliases and a properly documented Offset parent category: approved in principle | Decisions 3 and 4 settled: schema change for `aliases.en`, and a definition, aliases and approval on groups | Not yet: a schema change in its own lane (handed to ticket 03), before ticket 19 |
| Keep `large_format` as an umbrella concept | Decision 7 settled (the 60 cm figure stays a draft for wording review) | No change |
| Narrow UV printing terminology so UV inkjet is not confused with UV coating or varnishing | Decision 6 settled: narrow, relabel | `uv_print` relabelled "UV inkjet"; "UV-druk" and "impression UV" removed; the definition excludes UV coating, spot UV and UV-cured offset varnish; NL "UV-inkjet" and FR "impression jet d'encre UV" (stored as first aliases, the NL and FR label convention) stay flagged (?) for the trade check (§4.3) |
| "Rotogravure" is acceptable as a more specific English label, subject to consistency with the canonical taxonomy | Decision 8 settled for the EN label; the id stays `gravure` | `gravure` relabelled "Rotogravure"; still inactive |
| Keep ambiguous definitions inactive until approved | Applies to every "needs a decision" and new term | All new and changed terms are inactive, except the demo term `die_cutting` |
| The 19 "ready" definitions still need their actual wording reviewed before final approval | "Ready to approve" below means "drafted, wording review pending", not approval | No `approved` field is set |

Still open for the owner: decisions 2, 5, 9 (including whether `laser_cutting` joins the cutting group), 10, 11 and 12, and the wording of every definition, including the two new cutting drafts. **Order:** the `cutting` and `offset` groups get their definition and approval (the group schema change) before any member term is approved, because an approved active member makes the group label public.

## 1. Purpose and how approval works

This pack reviews the 36 terms in `content/taxonomy/` (13 processes, 12 products, 11 finishing, including the two cutting drafts added after the owner's ruling, §0) and the Offset group before any production taxonomy sync. The owner has approved five concepts for development and demo use (Digital, Offset (sheetfed), Foil, Die cutting, Binding). That covers the concepts, not their definitions. All 34 definitions are still drafts (`approved: null`).

- **Recording approval (D-035, ADR-0004).** An editor sets `approved: { by: <editor>, date: <YYYY-MM-DD> }` on the term in `content/taxonomy/*.yaml`, in a reviewed lane. The pack itself approves nothing; the owner's rulings in §0 were applied to the drafts, and nothing else in the YAML changed. Outside demo mode, `pnpm content:sync` fails on a term that is `active` but not approved. Activation is a separate call: spec §3 activates a term only when shops are represented under it.
- **What approval means.** The definition is correct and fit to publish, and its labels and aliases may be shown and searched. It says nothing about any shop. A shop's capability stays "as reported" (Imported or Owner reported, COPY §6) until an editor checks documented evidence against the definition (**Editor checked · {date}**). In-house or outsourced is a separate provision field (**In-house** / **Outsourced** / **Not confirmed**), never part of a term.
- **So definitions** describe a technique or product class, make no quality claim, and are precise enough to check evidence against. Example: a platen press used only for die cutting is not evidence of letterpress. A keyword on a website is never evidence on its own (spec §3).
- **Schema limits.** The UI is English only (DP-24), and the YAML has no NL or FR label field. The NL and FR labels below are preferred trade terms, stored as the first alias until ticket 74 (decision 2). The YAML has no `en` alias list either, so this pack's own EN synonym examples (such as "litho", "silkscreen", "foil blocking") cannot be stored yet (decision 3).
- **Notation.** `(?)` = trade usage not certain, needs a native or trade check (§6). `(BE)` = Belgian usage, `(NL)` = Netherlands usage. Each entry heading gives the id, kind and EN, NL and FR labels. An overlap is listed once, on one of the two terms.

## 2. Summary

Status: **drafted** (the wording is complete, defaults included, but the owner reviews the actual wording before any approval, 2026-10-31), **ruled** (an owner ruling in §0 settled it; the wording is still reviewed), **needs a decision** (an owner choice changes definition, label or scope), **consider deactivating or merging** (wrong kind, duplicate facet, or unlikely to be represented).

| #   | id                     | kind      | EN / NL / FR label                                                            | Status                           | Note                                                     |
| --- | ---------------------- | --------- | ----------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------------------- |
| 1   | `digital`              | process   | Digital / Digitaal drukken / Impression numérique                             | drafted                          | Sheet-based toner and production inkjet only             |
| 2   | `offset_sheetfed`      | process   | Offset (sheetfed) / Vellenoffset / Offset feuilles                            | drafted                          | Generic "offset" belongs on the group                    |
| 3   | `offset_web`           | process   | Offset (web) / Rotatieoffset / Offset rotative                                | drafted                          | Keep inactive until a web printer is listed              |
| 4   | `large_format`         | process   | Large format / Grootformaat / Grand format                                    | ruled: umbrella (§0)             | A size class, not one process                            |
| 5   | `screen_print`         | process   | Screen printing / Zeefdruk / Sérigraphie                                      | drafted                          | Solid translations                                       |
| 6   | `letterpress`          | process   | Letterpress / Letterpress (boekdruk) / Impression typographique               | needs a decision                 | FR term; equipment is not capability                     |
| 7   | `risograph`            | process   | Risograph / Risodruk (?) / Risographie                                        | needs a decision                 | Trademark label; in the placeholder but inactive         |
| 8   | `flexography`          | process   | Flexography / Flexodruk / Flexographie                                        | drafted                          | Not textile "flex" vinyl                                 |
| 9   | `gravure`              | process   | Rotogravure / Diepdruk / Héliogravure                                         | ruled: "Rotogravure" (§0)        | EN "gravure" reads as engraving in NL/FR; keep inactive  |
| 10  | `uv_print`             | process   | UV inkjet / UV-inkjet (?) / Impression jet d'encre UV (?)                     | ruled: narrowed (§0)             | "UV" has four meanings; narrow to inkjet                 |
| 11  | `dtf`                  | process   | DTF (direct to film) / DTF-transfer (?) / Transfert DTF                       | drafted                          | Excludes UV DTF; DTG missing                             |
| 12  | `sublimation`          | process   | Dye sublimation / Sublimatiedruk / Sublimation                                | drafted                          | Excludes dye-sub photo printers                          |
| 13  | `3d_print`             | process   | 3D printing / 3D-printen / Impression 3D                                      | consider deactivating or merging | Not graphic print                                        |
| 14  | `business_cards`       | product   | Business cards / Visitekaartjes / Cartes de visite                            | drafted                          | Generic, low signal                                      |
| 15  | `brochures`            | product   | Brochures and leaflets / Brochures en folders / Brochures et dépliants        | drafted                          | NL "folder" = leaflet                                    |
| 16  | `books`                | product   | Books / Boeken / Livres                                                       | drafted                          | Binding often outsourced                                 |
| 17  | `posters`              | product   | Posters / Affiches / Affiches                                                 | drafted                          | Many processes                                           |
| 18  | `banners`              | product   | Banners / Spandoeken / Banderoles et bâches                                   | drafted                          | Default: roll-ups and flags included                     |
| 19  | `signage`              | product   | Signage / Signalisatie en belettering / Signalétique et enseignes             | needs a decision                 | Wraps, cut vinyl, fabrication                            |
| 20  | `stickers_labels`      | product   | Stickers and labels / Stickers en etiketten / Autocollants et étiquettes      | needs a decision                 | Sheet stickers vs roll labels                            |
| 21  | `folding_cartons`      | product   | Folding cartons / Vouwdozen / Boîtes pliantes                                 | drafted                          | Future Packaging group                                   |
| 22  | `corrugated_packaging` | product   | Corrugated packaging / Golfkartonverpakking (?) / Emballages en carton ondulé | drafted                          | Excludes unprinted stock boxes                           |
| 23  | `textiles`             | product   | Textiles / Textielbedrukking / Marquage textile                               | needs a decision                 | Garments vs fabric; embroidery                           |
| 24  | `mailing`              | product   | Mailing services / Mailing / Mise sous pli (?)                                | needs a decision                 | A service; also means e-mail campaigns                   |
| 25  | `trade_print`          | product   | Trade print / Drukwerk voor de handel (?) / Marque blanche (?)                | consider deactivating or merging | A client type (ticket 62)                                |
| 26  | `foil`                 | finishing | Foil / Foliedruk / Dorure                                                     | drafted                          | Default: hot, cold and digital foil                      |
| 27  | `emboss_deboss`        | finishing | Embossing and debossing / Preegdruk (?) / Gaufrage                            | drafted                          | Excludes thermography                                    |
| 28  | `die_cutting`          | finishing | Die cutting / Stansen / Découpe à la forme                                    | ruled: die only (§0)             | Contour and kiss cutting are separate terms              |
| 29  | `lamination`           | finishing | Lamination / Lamineren / Pelliculage                                          | drafted                          | Default: encapsulation included                          |
| 30  | `spot_uv`              | finishing | Spot UV / Partiële UV-lak / Vernis sélectif                                   | drafted                          | Default: non-UV spot varnish included                    |
| 31  | `binding`              | finishing | Binding / Inbinden / Reliure                                                  | drafted                          | Wide method range                                        |
| 32  | `folding`              | finishing | Folding / Vouwen / Pliage                                                     | consider deactivating or merging | Generic                                                  |
| 33  | `laser_cutting`        | finishing | Laser cutting / Lasersnijden / Découpe laser                                  | needs a decision                 | Engraving; non-print materials                           |
| 34  | `white_ink`            | finishing | White ink / Witte inkt / Encre blanche                                        | consider deactivating or merging | An ink, not a finishing                                  |
| 35  | `digital_contour_cutting` | finishing | Digital contour cutting / Contoursnijden (?) / Découpe numérique (?)     | new draft (§0)                   | Inactive; overlap with `laser_cutting` open              |
| 36  | `kiss_cutting`         | finishing | Kiss cutting / - (?) / Découpe mi-chair (?)                                   | new draft (§0)                   | A cutting depth; inactive                                |
| G   | `offset` (group)       | process   | Offset / Offset / Offset                                                      | ruled in principle (§0)          | Schema change for definition, aliases, approval pending  |

**Counts (36 terms):** drafted 19 · ruled 4 (`large_format`, `uv_print`, `gravure`, `die_cutting`) · new drafts 2 · needs a decision 7 · consider deactivating or merging 4. Demo terms: `digital`, `offset_sheetfed`, `foil`, `binding` drafted; `die_cutting` ruled die-only. No term is approved.

## 3. Per-term entries

### 3.1 Processes

#### `digital` · process: EN Digital · NL Digitaal drukken · FR Impression numérique

- **Definition:** Printing from digital files on toner or production inkjet presses, without printing plates, mostly on sheets of paper and card. Every sheet can differ, so it suits short runs and personalised (variable data) print.
- **Aliases:** NL digitaal drukken, digitale druk, digitaaldruk (?), digitaal drukwerk · FR impression numérique, impression digitale · EN digital print, digital press, variable data printing
- **Includes / excludes:** Includes dry and liquid toner, production inkjet for documents and commercial print, and office-class colour printers (default). Excludes wide-format inkjet, UV inkjet, DTF, sublimation and duplicators, which have their own terms.
- **Overlaps:** `large_format`, `uv_print`, `dtf`, `sublimation`, `risograph` (all digitally imaged). **Open:** No brand names (Indigo, iGen) as aliases; they describe equipment. **Changed:** added scope line, exclusions and "impression digitale".

#### `offset_sheetfed` · process (group `offset`): EN Offset (sheetfed) · NL Vellenoffset · FR Offset feuilles

- **Definition:** Offset lithography on cut sheets: the inked image passes from a printing plate to a rubber blanket and then onto the paper. Plates take time and money to make, so it suits medium and long runs, in process (CMYK) and spot colours.
- **Aliases:** NL vellenoffset · FR offset feuilles, offset feuille à feuille · EN sheetfed offset, sheetfed litho. Generic "offset", "offsetdruk", "impression offset", "litho" go on the group (decision 4); until groups can hold aliases, they sit here.
- **Includes / excludes:** Includes conventional, waterless and UV or LED-UV offset, any sheet size. Excludes web offset, digital presses sold as "offset quality", and art stone lithography.
- **Overlaps:** `offset_web`; `uv_print` through "UV-druk" (§4.2). **Open:** none. **Changed:** explained the blanket; waterless and UV offset included.

#### `offset_web` · process (group `offset`): EN Offset (web) · NL Rotatieoffset · FR Offset rotative

- **Definition:** Offset lithography on a continuous paper reel, usually folded inline. Heatset web dries the ink with heat for magazines and catalogues; coldset web is used for newspapers.
- **Aliases:** NL rotatieoffset, rotatiedruk (?), heatset, coldset · FR offset rotative, rotative heatset, rotative coldset · EN web offset, rotary offset, heatset, coldset
- **Includes / excludes:** Includes heatset and coldset. Excludes roll-fed digital inkjet, flexo and gravure.
- **Overlaps:** `brochures` (magazines). **Open:** Keep inactive until a web printer is listed. **Changed:** added heatset and coldset.

#### `large_format` · process: EN Large format · NL Grootformaat · FR Grand format

- **Definition:** Digital printing on wide rolls or rigid boards, usually from about 60 cm (24 in) wide, with solvent, eco-solvent, latex, UV-curable or dye-sublimation inks. Used for posters, banners, signs, displays and vehicle graphics.
- **Aliases:** NL grootformaat, grootformaat printen, breedformaat (?, NL) · FR grand format, impression grand format, traceur grand format · EN wide format, wide-format printing, superwide
- **Includes / excludes:** Includes roll-to-roll and flatbed wide-format inkjet of any ink. Excludes large-sheet offset (also called "groot formaat" in Dutch) and cutting without printing.
- **Overlaps:** `uv_print`, `sublimation`, `posters`, `banners`, `signage`. **Open:** A size class, not one method. Keep it as the wide-format umbrella and let `uv_print` and `sublimation` overlap (recommended), or make it a group like Offset? The 60 cm threshold is a convention; confirm or drop it (decision 7). **Changed:** named the ink families; large-sheet offset excluded.

#### `screen_print` · process: EN Screen printing · NL Zeefdruk · FR Sérigraphie

- **Definition:** A squeegee forces ink through a fine mesh, and a stencil on the mesh blocks the areas that should not print, with one screen per colour. Used on textiles, paper, signs and objects, often with thick, opaque or special inks.
- **Aliases:** NL zeefdruk, zeefdrukken, zeefdrukkerij · FR sérigraphie, impression sérigraphique · EN silkscreen, serigraphy
- **Includes / excludes:** Includes textile, poster, art and industrial screen printing, and screen-applied varnish. Excludes pressing bought-in screen-printed transfers (that is transfer application; record printing as outsourced).
- **Overlaps:** `risograph` (stencil), `textiles`, `posters`, `spot_uv`, `white_ink`. **Open:** FR usage note in §4.3. **Changed:** explained stencil and squeegee.

#### `letterpress` · process: EN Letterpress · NL Letterpress (boekdruk) · FR Impression typographique (letterpress)

- **Definition:** Relief printing with ink from raised metal or wood type or from photopolymer plates, pressed directly onto the paper. Today mostly short runs on thick paper, often with a visible impression.
- **Aliases:** NL letterpress, boekdruk · FR impression typographique, letterpress, typographie (?, ambiguous) · EN relief printing
- **Includes / excludes:** Includes platen, cylinder and proof presses used to print with ink, and narrow-web letterpress label presses. Excludes platen presses (Heidelberg "Windmill", NL "degelpers") used only for die cutting, creasing, numbering or foil; blind impression without ink; "letterpress look" digital print; woodcut and linocut.
- **Overlaps:** `flexography`, `emboss_deboss`, `foil`, `die_cutting` (same press type). **Open:** Confirm the FR preferred term; "hoogdruk", "typografie" and "typographie" notes in §4.3. Owning a platen press is not evidence of this term. **Changed:** photopolymer plates and the press exclusion added; FR aliases added.

#### `risograph` · process: EN Risograph · NL Risodruk (?) · FR Risographie

- **Definition:** Printing on a digital stencil duplicator such as a Risograph: the machine cuts a stencil master from the file and pushes ink through it from a drum, one colour per pass. Used for bright spot colours in zines, posters and short runs.
- **Aliases:** NL risografie (?), risodruk (?), risoprint, riso · FR risographie, impression riso, riso · EN riso, stencil duplicator, digital duplicator
- **Includes / excludes:** Includes RISO and comparable duplicators from other makers. Excludes screen printing and spot-colour toner printing.
- **Overlaps:** `books` (zines), `posters`. **Open:** "Risograph" is a RISO trademark; keep it or use "Riso (stencil duplicator)"? COPY §3 uses "risograph" in the search placeholder, but the term is inactive: activate it once a studio is listed, or change the placeholder. **Changed:** generalised from the brand to duplicators.

#### `flexography` · process: EN Flexography · NL Flexodruk · FR Flexographie

- **Definition:** Relief printing from flexible photopolymer plates on a rotary press, with fast-drying fluid inks measured by an anilox roller. Mainly used for roll labels, flexible packaging, paper bags and corrugated board.
- **Aliases:** NL flexodruk, flexografie · FR flexographie, impression flexo · EN flexo
- **Includes / excludes:** Includes narrow-web and wide-web flexo and post-print on corrugated. Excludes textile "flex" vinyl (§4.3).
- **Overlaps:** `stickers_labels`, `corrugated_packaging`, `folding_cartons`. **Open:** Keep inactive unless represented. **Changed:** anilox and paper bags added.

#### `gravure` · process: EN Rotogravure (now "Gravure") · NL Diepdruk · FR Héliogravure

- **Definition:** Intaglio printing from engraved cylinders: tiny cells hold the ink, which transfers directly to the material. Used for very long runs of flexible packaging, decorative papers and some magazines.
- **Aliases:** NL diepdruk, rotatiediepdruk (?), rotogravure (?) · FR héliogravure, rotogravure · EN rotogravure, roto
- **Includes / excludes:** Includes industrial rotogravure. Excludes art intaglio (etching, engraving, NL "ets", FR "taille-douce"), which "diepdruk" can also mean, and engraving of objects.
- **Overlaps:** `laser_cutting` (the word "gravure" in "gravure laser"). **Open:** EN label "Gravure" catches NL and FR searches for engraving (§4.3); rename it "Rotogravure" (id unchanged) and keep the term inactive (decision 8). **Changed:** label rename; "diepdruk" added as NL label.

#### `uv_print` · process: EN UV inkjet (now "UV printing") · NL UV-inkjet (?) · FR Impression jet d'encre UV (?)

- **Definition:** Inkjet printing with inks that harden instantly under UV light, so it can print directly onto rigid or non-absorbent materials such as board, acrylic, glass, wood, metal and finished objects. Usually on flatbed printers.
- **Aliases:** NL UV-printen, UV-flatbed, UV-inkjet (?), direct bedrukken (?) · FR jet d'encre UV (?), impression UV à plat, impression directe sur objet (?) · EN UV flatbed, direct-to-object
- **Includes / excludes:** Includes flatbed, hybrid and roll UV inkjet, and small UV printers for promotional objects. Excludes UV or LED-UV offset, UV flexo, spot UV varnish and UV DTF.
- **Overlaps:** `white_ink`, `signage`, `spot_uv` (shared word), `corrugated_packaging` (direct print on board). **Open:** "UV-druk" and "impression UV" are equally ambiguous (§4.2); both are left out unless search can show more than one chip. Alternative: fold into `large_format` (decision 6). **Changed:** narrowed to inkjet, relabelled, both ambiguous aliases removed.

#### `dtf` · process: EN DTF (direct to film) · NL DTF-transfer (?) · FR Transfert DTF

- **Definition:** A design is printed in pigment inks, with a white layer, onto PET film, which is coated with adhesive powder, cured and heat-pressed onto a garment or fabric. Works on cotton, polyester and blends, light or dark.
- **Aliases:** NL DTF-druk, DTF-transfers · FR transfert DTF, impression DTF · EN direct-to-film
- **Includes / excludes:** Includes printing DTF transfers, and pressing them when the shop prints them itself. Excludes UV DTF, flex and flock vinyl, and DTG (not in the taxonomy).
- **Overlaps:** `textiles`, `white_ink`, `sublimation`, `screen_print` (transfers). **Open:** Pressing bought-in transfers is an outsourced provision. "Transferdruk" covers every transfer method, so it is not an alias. **Changed:** process steps and first aliases added.

#### `sublimation` · process: EN Dye sublimation · NL Sublimatiedruk · FR Sublimation

- **Definition:** Sublimation dyes are printed by inkjet onto transfer paper or directly onto fabric; heat and pressure turn the dye into a gas that bonds with polyester fibres or polymer-coated items such as mugs and aluminium panels. Works only on polyester or coated, light-coloured surfaces.
- **Aliases:** NL sublimatiedruk, sublimatie, sublimeren · FR sublimation, impression par sublimation · EN dye-sub
- **Includes / excludes:** Includes transfer and direct sublimation, wide-format textile (flags, textile frames) and gifts. Excludes thermal dye-sub photo and ID-card printers, and cotton.
- **Overlaps:** `textiles`, `banners`, `signage`. **Open:** none. **Changed:** inkjet step, limits and photo-printer exclusion added.

#### `3d_print` · process: EN 3D printing · NL 3D-printen · FR Impression 3D

- **Definition:** Additive manufacturing: objects are built layer by layer from a 3D model, for example from plastic filament (FDM), resin (SLA) or powder (SLS).
- **Aliases:** NL 3D-printen, 3D-print, additieve productie · FR impression 3D, fabrication additive · EN additive manufacturing
- **Includes / excludes:** Includes 3D printing services. Excludes raised or textured 2D print.
- **Overlaps:** `laser_cutting` (fablabs). **Open:** Not graphic print; activating it lists fablabs. Keep inactive or drop. **Changed:** named the methods.

### 3.2 Products

#### `business_cards` · product: EN Business cards · NL Visitekaartjes · FR Cartes de visite

- **Definition:** Small printed cards with contact details, in Europe usually 85 × 55 mm, on card stock. Finishes such as foil, embossing or rounded corners are tagged under finishing.
- **Aliases:** NL visitekaartjes, naamkaartjes (BE) · FR cartes de visite · EN calling cards
- **Includes / excludes:** Includes any process and stock. Excludes plastic and loyalty cards.
- **Overlaps:** most processes and every finishing term. **Open:** Almost every shop makes them; low signal. **Changed:** dropped the "standard to specialty" range wording.

#### `brochures` · product: EN Brochures and leaflets · NL Brochures en folders · FR Brochures et dépliants

- **Definition:** Promotional and informational print: leaflets and flyers (one sheet, flat or folded) and brochures, magazines and catalogues (several pages, usually stapled or glued).
- **Aliases:** NL brochures, folders, flyers, huis-aan-huisfolder (?) · FR brochures, dépliants, flyers, prospectus, toutes-boîtes (BE) · EN leaflets, catalogues, magazines, booklets
- **Includes / excludes:** Includes flat and folded leaflets, booklets, magazines, catalogues. Excludes presentation folders and books with a spine.
- **Overlaps:** `books` (perfect-bound catalogues), `folding`, `binding`, `mailing`. **Open:** One search box for all three languages is planned (AM-16, ticket 19), so an English "folder" query would land here (§4.3). Presentation folders have no term. **Changed:** leaflets and multi-page items separated; "prospectus", "toutes-boîtes" added.

#### `books` · product: EN Books · NL Boeken · FR Livres

- **Definition:** Bound books with a spine, in softcover or hardcover, from single copies (print on demand) to editions. Includes photo books, bound theses and artists' books.
- **Aliases:** NL boeken, boek drukken, fotoboek · FR livres, impression de livres, livre photo · EN book printing, print on demand
- **Includes / excludes:** Includes printing and binding as one job, whoever binds. Excludes stapled booklets and blank notebooks.
- **Overlaps:** `binding`, `digital`, `offset_sheetfed`. **Open:** A shop can have `books` in-house and `binding` outsourced; provision carries that. **Changed:** "with a spine" and sub-products added.

#### `posters` · product: EN Posters · NL Affiches · FR Affiches

- **Definition:** Single-sheet prints made to be displayed, on paper or poster stock, in any size. Includes art prints and reproductions.
- **Aliases:** NL affiches, posters, kunstprints (?) · FR affiches, posters, reproductions d'art (?) · EN art prints, giclée, fine art prints
- **Includes / excludes:** Includes offset, digital, wide-format, screen, riso and letterpress posters. Excludes backlit films and rigid boards (`signage`).
- **Overlaps:** `signage`. **Open:** Fine-art inkjet (giclée) has no process term (§4.1). **Changed:** poster stock and processes added.

#### `banners` · product: EN Banners · NL Spandoeken · FR Banderoles et bâches

- **Definition:** Large flexible prints for hanging or mounting, on PVC, mesh or fabric, including roll-up banners, flags and beach flags.
- **Aliases:** NL spandoeken, banners, roll-up, vlaggen, beachflag (?) · FR banderoles, bâches, kakémono, roll-up, drapeaux · EN vinyl banner, mesh banner, roll-up banner, flags
- **Includes / excludes:** Includes PVC, mesh and textile banners, roll-ups and flags (default; the owner may move flags to a term of their own). Excludes rigid boards.
- **Overlaps:** `signage`. **Open:** none beyond the flags default. **Changed:** roll-ups, flags and "kakémono" added.

#### `signage` · product: EN Signage · NL Signalisatie en belettering · FR Signalétique et enseignes

- **Definition:** Signs and display graphics for shopfronts, interiors, events, vehicles and wayfinding, including printed panels, window graphics, vinyl lettering and lightbox prints.
- **Aliases:** NL signalisatie (BE), belettering, reclameborden, lichtreclame, autobelettering, raamfolie (?) · FR signalétique, enseignes, lettrage adhésif (?), marquage de véhicules, PLV · EN sign making, vehicle graphics, wayfinding, window graphics
- **Includes / excludes:** Includes printed signs of any process, vehicle graphics and cut vinyl lettering (recommended). Excludes non-printed fabrication (building illuminated signs, metal and engraved signs) and road signs.
- **Overlaps:** `stickers_labels` (decals), `corrugated_packaging` (displays), `laser_cutting`. **Open:** Is vehicle wrapping a trade of its own? Does unprinted cut vinyl count? (decision 9) **Changed:** "belettering" and sign types added.

#### `stickers_labels` · product: EN Stickers and labels · NL Stickers en etiketten · FR Autocollants et étiquettes

- **Definition:** Self-adhesive prints: stickers and decals on sheets or cut to shape, and product labels on rolls for hand or machine application.
- **Aliases:** NL stickers, etiketten, zelfklevers (BE), roletiketten · FR autocollants, étiquettes, étiquettes adhésives, stickers · EN decals, roll labels, product labels
- **Includes / excludes:** Includes sheet and roll stickers and labels. Excludes woven clothing labels, wet-glue labels and shrink sleeves.
- **Overlaps:** `digital`, `kiss_cutting`, `digital_contour_cutting`. **Open:** Roll labels for an applicator and sheet stickers are different trades. One term at launch (recommended) or split? **Changed:** decals and "zelfklevers" added.

#### `folding_cartons` · product: EN Folding cartons · NL Vouwdozen · FR Boîtes pliantes

- **Definition:** Boxes and sleeves made from paperboard (folding boxboard), printed, then die-cut, creased and usually glued, and delivered flat to be folded.
- **Aliases:** NL vouwdozen, vouwkarton (?), kartonnen doosjes · FR boîtes pliantes, étuis, étuis carton · EN folding boxes, paperboard boxes
- **Includes / excludes:** Includes printed cartons, sleeves and small boxes. Excludes rigid set-up boxes (FR "coffrets") and corrugated board.
- **Overlaps:** `die_cutting`, `corrugated_packaging`, `offset_sheetfed`, `digital`. **Open:** Generic "packaging", "verpakking", "emballage", "boxes" and "cartons" (US "cartons" often means corrugated) belong on a future Packaging group (§4.1), not here. FR "cartonnage" also covers rigid boxes, so it is left out. **Changed:** process steps added; generic aliases left out.

#### `corrugated_packaging` · product: EN Corrugated packaging · NL Golfkartonverpakking (?) · FR Emballages en carton ondulé

- **Definition:** Printed boxes, trays and point-of-sale displays made from corrugated board.
- **Aliases:** NL golfkarton, verzenddozen (?), kartonnen displays · FR carton ondulé, caisses en carton, PLV en carton · EN corrugated boxes, shipping boxes
- **Includes / excludes:** Includes printed corrugated boxes and displays. Excludes unprinted stock boxes.
- **Overlaps:** none new. **Open:** Keep inactive unless represented. **Changed:** displays and the stock-box exclusion added.

#### `textiles` · product: EN Textiles · NL Textielbedrukking · FR Marquage textile

- **Definition:** Garments, bags and fabrics decorated with a print, for example by screen printing, DTF, DTG, sublimation or heat-transfer vinyl.
- **Aliases:** NL textiel, textieldruk, textielbedrukking, T-shirts bedrukken, bedrukte kledij (BE) · FR textile, impression textile, marquage textile, textile personnalisé · EN garment printing, merch, custom T-shirts
- **Includes / excludes:** Includes garment and bag decoration and fabric printed by the metre. Excludes embroidery (recommended "print only"; FR "marquage textile" often includes it).
- **Overlaps:** `white_ink`. **Open:** Keep garments and fabric by the metre together? Embroidery in or out? DTG and vinyl transfer have no terms (decision 9). **Changed:** methods named, main trade words added.

#### `mailing` · product (really a service): EN Mailing services (now "Mailing") · NL Mailing · FR Mise sous pli (?)

- **Definition:** Preparing printed mail for posting on a client's behalf: addressing, folding and inserting into envelopes, wrapping, sorting and handing over to the postal operator.
- **Aliases:** NL mailing, adresseren, couverteren (?), direct mail · FR publipostage, mise sous pli, routage (?), mailing · EN direct mail, lettershop
- **Includes / excludes:** Includes physical mail preparation. Excludes e-mail campaigns and printing the piece itself.
- **Overlaps:** `folding`, `digital` (addressing). **Open:** A service, not a product; "mailing" also means e-mail campaigns in BE usage (§4.3). **Changed:** relabelled; e-mail excluded.

#### `trade_print` · product (really a client type): EN Trade print · NL Drukwerk voor de handel (?) · FR Impression en marque blanche (?)

- **Definition (if kept):** Printing sold to other printers, agencies and resellers, who sell it on under their own name (white label).
- **Aliases:** NL wederverkopers (?), white label · FR marque blanche, sous-traitance (?) · EN trade printer, white label
- **Includes / excludes:** Includes white-label production for the trade. Excludes print brokering by a firm that does not produce (an outsourced provision) and printing sold to end clients.
- **Overlaps:** the client-type facet "Serves the trade (as reported)" (ticket 62, spec §3 client type `trade`; the `taxonomy_kind` enum already has `client_type`). **Open:** Who a shop sells to, not what it makes. Keep inactive permanently (decision 5). No standard Flemish or Belgian French term known to me. **Changed:** "white label" added.

### 3.3 Finishing

#### `foil` · finishing: EN Foil · NL Foliedruk · FR Dorure

- **Definition:** Metallic or coloured foil transferred to the print: hot foil with a heated die and pressure, cold foil with an adhesive printed inline, or digital foil applied to toner or to a digitally printed adhesive without a die.
- **Aliases:** NL foliedruk, goudfolie, goudfoliedruk, hotfoil, warmfoliedruk (?), koudfolie (?) · FR dorure, dorure à chaud, marquage à chaud, dorure à froid, dorure numérique · EN foil stamping, hot foil, foil blocking, cold foil, digital foil
- **Includes / excludes:** Includes hot, cold and digital foil (default, because buyers search for the effect; the owner may narrow it to hot foil by dropping the last clause), and foil combined with embossing. Excludes metallic inks and toners, and laminating film.
- **Overlaps:** `emboss_deboss`, `spot_uv` (digital enhancement machines), `lamination` (NL "folie", §4.3). **Open:** none beyond the default. **Changed:** digital foil, "foil blocking" and FR "Dorure" added.

#### `emboss_deboss` · finishing: EN Embossing and debossing · NL Preegdruk (?) · FR Gaufrage

- **Definition:** A raised (embossed) or recessed (debossed) relief pressed into paper or board with a matched die, with or without ink or foil. Without either it is blind embossing.
- **Aliases:** NL preeg, pregen, blindpreeg, reliëfpreeg, droogstempel (?) · FR gaufrage, gaufrage à sec, embossage, gaufrage en creux (?), débossage (?, anglicism) · EN blind emboss
- **Includes / excludes:** Includes blind, registered and foil embossing. Excludes thermography (raised ink, FR "thermogravure"), raised varnish and Braille.
- **Overlaps:** `spot_uv` (raised varnish). **Open:** "gaufrage" before "embossage" (§4.3). **Changed:** matched die, blind embossing and thermography exclusion added.

#### `die_cutting` · finishing: EN Die cutting · NL Stansen · FR Découpe à la forme

- **Definition (ruled, §0):** Cutting printed sheets or rolls into custom shapes with a physical die (steel-rule or rotary), often with creasing or perforating in the same pass.
- **Aliases:** NL stansen, stanswerk · FR découpe à la forme, découpe à l'emporte-pièce · EN die-cut, steel-rule die
- **Includes / excludes:** Includes flatbed, platen and rotary die cutting. Excludes digital contour cutting and kiss cutting, which are separate capabilities (owner ruling), laser cutting and straight guillotine trimming. A shop that kiss-cuts with a die reports both terms.
- **Overlaps:** `digital_contour_cutting`, `kiss_cutting`, `laser_cutting`, `folding` (creasing). **Open:** creasing (NL "rillen", FR "rainage") has no term. **Changed:** narrowed to physical dies after the ruling; "contoursnijden", "kiss cut" and "mi-chair" moved to the new terms.

#### `digital_contour_cutting` · finishing (new draft, §0): EN Digital contour cutting · NL Contoursnijden (?) · FR Découpe numérique (?)

- **Definition (draft):** Digitally controlled cutting of printed material into custom shapes without a physical die, for example on a cutting table or plotter.
- **Aliases:** NL contoursnijden (?) · FR découpe numérique (?) · EN contour cut, digital die cutting (?)
- **Includes / excludes:** Includes knife tables, flatbed cutters and plotters cutting along a printed contour. Excludes die cutting. Laser cutting fits the owner's words ("digitally controlled cutting without a physical die"); whether it stays a separate term or joins this one is open (decision 9).
- **Overlaps:** `die_cutting`, `kiss_cutting`, `laser_cutting`, `stickers_labels`. **Open:** NL and FR terms need the trade check; "digital die cutting" is a marketing phrase that could imply a die. Inactive until approved.

#### `kiss_cutting` · finishing (new draft, §0): EN Kiss cutting · NL - (?) · FR Découpe mi-chair (?)

- **Definition (draft):** Cutting through the top layer of self-adhesive material but not its backing, so shapes peel off a sheet or roll. A cutting depth, done with a die or a digital cutter; it says nothing about which machine a shop uses.
- **Aliases:** NL none yet (trade check; "kiss-cut" is used in Dutch) · FR découpe mi-chair (?) · EN kiss cut
- **Includes / excludes:** Includes kiss cutting on dies, cutting tables and plotters. Excludes through-cutting (die or contour cutting). A shop reports the cutting method as well, if it wants it shown.
- **Overlaps:** `die_cutting`, `digital_contour_cutting`, `stickers_labels`. **Open:** NL term; whether buyers search it at all. Inactive until approved.

#### `lamination` · finishing: EN Lamination · NL Lamineren · FR Pelliculage

- **Definition:** A thin plastic film bonded to one or both sides of a print for protection or feel, such as matt, gloss or soft-touch. Includes encapsulation in sealed film and overlaminates on large-format prints.
- **Aliases:** NL lamineren, plastificeren (BE), cellofaneren, soft-touch · FR pelliculage, plastification, lamination · EN laminating, encapsulation, overlaminate
- **Includes / excludes:** Includes film lamination, encapsulation (default, since "plastificeren" already pointed here) and overlaminating. Excludes all-over liquid varnish and coatings (no term) and mounting on board (NL "kaschieren", FR "contrecollage").
- **Overlaps:** `spot_uv` (often over soft-touch). **Open:** An all-over "UV-lak" search may land on `spot_uv`. **Changed:** encapsulation and exclusions added.

#### `spot_uv` · finishing: EN Spot UV · NL Partiële UV-lak · FR Vernis sélectif

- **Definition:** A varnish, usually UV-cured, applied only to selected areas of a print, typically gloss over a matt surface. Applied by screen, plate or inkjet; inkjet systems can build it up into a raised (3D) effect.
- **Aliases:** NL partiële UV-lak, selectieve UV-lak, spot-UV, 3D-lak (?) · FR vernis sélectif, vernis UV sélectif, vernis 3D, vernis relief · EN spot varnish, spot gloss, raised spot UV
- **Includes / excludes:** Includes flat and raised spot varnish, UV-cured or not (default, because buyers want the effect), by any method. Excludes all-over varnish and UV printing.
- **Overlaps:** none new. **Open:** Relabel "Spot varnish (spot UV)" if the owner wants the label to match the default. **Changed:** methods, raised varnish and non-UV varnish added.

#### `binding` · finishing: EN Binding · NL Inbinden · FR Reliure

- **Definition:** Joining sheets or folded sections into booklets or books, for example saddle stitching, perfect (glued), sewn, wire or spiral binding and case (hardcover) binding. Includes hand bookbinding.
- **Aliases:** NL inbinden, boekbinden, boekbinderij, nieten, garenloos gebonden, PUR-binding, gebrocheerd, draadgenaaid, spiraalbinding, thesis inbinden, masterproef (?, local) · FR reliure, brochage, piqûre à cheval, dos carré collé, dos carré cousu, reliure spirale · EN bookbinding, saddle stitching, perfect binding, PUR, wire-o, case binding
- **Includes / excludes:** Includes machine, hand and office-style comb or spiral binding. Excludes padding of notepads and book restoration.
- **Overlaps:** `folding` (sections). **Open:** One term from copy-shop spiral to craft hardcover; a per-capability method note later beats splitting. Check the local thesis aliases ("masterproef" is the UGent word) with editors. **Changed:** sewn, spiral and hand binding added; NL "binden" replaced by "inbinden".

#### `folding` · finishing: EN Folding · NL Vouwen · FR Pliage

- **Definition:** Folding printed sheets by machine, for example half, letter (tri-fold), Z (accordion), gate and cross folds, including book sections.
- **Aliases:** NL vouwen, plooien (BE, ?), falsen (NL) · FR pliage, pli roulé, pli accordéon · EN tri-fold, Z-fold, gate fold
- **Includes / excludes:** Includes machine and hand folding. Excludes creasing on its own.
- **Overlaps:** none new. **Open:** Nearly every printer folds; keep inactive, or merge into "Folding and creasing" if demand shows (map folding, for example). **Changed:** fold names added; "falsen" marked NL.

#### `laser_cutting` · finishing: EN Laser cutting · NL Lasersnijden · FR Découpe laser

- **Definition:** Cutting shapes with a laser instead of a die, in paper and board for print, and in wood, acrylic or textile for signs and objects. Includes laser engraving.
- **Aliases:** NL lasersnijden, lasercutten, lasergraveren · FR découpe laser, gravure laser · EN laser cut, laser engraving
- **Includes / excludes:** Includes laser cutting and engraving of printed and unprinted sheet material (recommended). Excludes 3D fabrication and laser marking of metal parts.
- **Overlaps:** none new. **Open:** Keep engraving in? Accept non-paper materials (sign shops use them) but keep inactive until a print-focused shop needs it (decision 9). **Changed:** "instead of a die"; print and non-print uses split.

#### `white_ink` · finishing (proposed: not a finishing): EN White ink · NL Witte inkt · FR Encre blanche

- **Definition:** A white ink or toner printed as an opaque layer under or beside colours, so a print works on transparent, coloured, dark or metallic materials.
- **Aliases:** NL witte inkt, witte toner, wit onderdruk (?) · FR encre blanche, sous-couche blanche (?), blanc de soutien (?) · EN white underbase, white toner
- **Includes / excludes:** Includes white on digital presses, UV inkjet, screen printing and DTF. Excludes printing on white paper.
- **Overlaps:** `digital` (white toner). **Open:** A colour applied while printing, not a finishing. Keep inactive; later a "special inks" facet or the materials trait of spec §3 (decision 11). **Changed:** toner and metallic materials added.

### 3.4 Group `offset`

- **Labels:** EN Offset · NL Offset (offsetdruk) · FR Offset (impression offset). **Members:** `offset_sheetfed`, `offset_web` (selecting the group selects both).
- **Definition:** Offset lithography, on sheets or on reels. **Aliases (proposed):** offset, offsetdruk, impression offset, litho, offset litho.
- **Open:** `groups.yaml` has only `id`, `label` and `kind`: no definition, aliases or approval. While `offset_web` is inactive, the group equals sheetfed; show the "Offset" chip anyway, so its label does not change later (decision 4).

## 4. Critical review

### 4.1 Summary of findings

- **Wrong kind:** `white_ink` (an ink), `trade_print` (a client type), `mailing` (a service), `3d_print` and part of `laser_cutting` (fabrication). See the entries.
- **Offset family:** generic "offset" and "litho" belong on the group; "lithografie" and "lithographie" usually mean art stone lithography and are not aliases.
- **Large format:** a size class, not a process; kept as the wide-format umbrella (`large_format` entry).
- **Textiles:** `dtf` and `sublimation` are processes that also decorate hard goods; neither equals textile printing (`textiles` entry).
- **Merges, groups, launch:** deactivate `trade_print`; keep `white_ink`, `folding`, `3d_print`, `gravure` inactive; group the two packaging terms as "Packaging", like Offset; possible later splits of `stickers_labels`, `textiles`, `binding`. `risograph` appears in the COPY §3 placeholder but is inactive.
- **Gaps (not proposed):** DTG, embroidery, heat-transfer vinyl (flex, flock), creasing and perforating, all-over varnish, mounting, fine-art inkjet (giclée), photo printing, plan and CAD plotting as a product, thermography, presentation folders, course notes ("cursussen").

### 4.2 The four meanings of "UV"

| What the user means         | Term              | Typical words                               |
| --------------------------- | ----------------- | ------------------------------------------- |
| UV inkjet on boards/objects | `uv_print`        | UV-printen, UV flatbed, impression UV à plat |
| UV or LED-UV offset         | `offset_sheetfed` | LED-UV, offset UV                           |
| UV flexo for labels         | `flexography`     | UV-flexo                                    |
| Varnish on chosen areas     | `spot_uv`         | spot-UV, partiële UV-lak, vernis sélectif   |

"UV-druk" and "impression UV" fit at least two rows, so neither is mapped to one term (decision 6).

### 4.3 Risky or wrong translations

| Word                         | Risk                                                                            | Proposal                                                     |
| ---------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| zeefdruk / sérigraphie       | Correct. FR is sometimes used loosely for any print on objects                  | Keep; editors check the method, not the word                 |
| boekdruk / hoogdruk          | "Boekdruk" is letterpress; "hoogdruk" is all relief printing, flexo included    | Keep "boekdruk", do not add "hoogdruk"                       |
| typographie (FR)             | Letterpress in the trade, typography in design                                  | Prefer "impression typographique"; keep it as a second alias |
| typografie (NL)              | Means typography, not printing                                                  | Do not add                                                   |
| héliogravure                 | Correct FR for industrial gravure; also an old photomechanical art process      | Keep                                                         |
| gravure (NL, FR)             | Means engraving                                                                 | Rename EN label to "Rotogravure"                             |
| diepdruk (NL)                | Normal trade name for industrial gravure; also covers art intaglio              | NL label; exclude art intaglio in the definition             |
| lithografie / lithographie   | Usually art stone lithography                                                   | Do not add to offset                                         |
| dorure à chaud               | Hot foil only                                                                   | FR label "Dorure"; keep as alias                             |
| folie (NL)                   | Usually plastic film (laminate, vinyl)                                          | Never alias the bare word; "foliedruk" is fine               |
| pelliculage / plastification | Film lamination vs encapsulation                                                | Both under `lamination`                                      |
| lamineren / plastificeren    | BE "plastificeren" is usually pouch encapsulation                               | Both under `lamination`                                      |
| vernis sélectif              | Spot varnish, UV or not                                                         | Keep                                                         |
| gaufrage / embossage         | "Gaufrage" is the print term; "embossage" leans to cards and Braille            | Keep both, "gaufrage" first                                  |
| débossage                    | Anglicism                                                                       | Keep flagged                                                 |
| rainage / rillen             | Creasing, not folding or cutting                                                | No term today; do not alias to `folding`                     |
| façonnage                    | All post-press finishing                                                        | Do not alias to `binding`                                    |
| brochage                     | Softcover binding                                                               | Alias of `binding`                                           |
| folder (NL) / farde (BE-FR)  | NL "folder" is a leaflet; EN "folder" and BE-FR "farde" are document holders    | Keep NL "folders"; presentation folders are a gap            |
| flexdruk (NL textile)        | Heat-transfer vinyl, not flexography                                            | Do not alias to `flexography`                                |
| UV-druk / impression UV      | UV offset or UV inkjet                                                          | Leave out of `uv_print` (§4.2)                               |
| mailing (NL, FR)             | Often means an e-mail campaign                                                  | Label "Mailing services"; exclude e-mail                     |
| signalisatie (BE)            | Also road signs                                                                 | Keep, with "belettering" next to it                          |

## 5. Decisions needed from the owner

1. **Die cutting (demo term):** include digital contour and kiss cutting? Recommended: yes. **Ruled (§0): no; three separate capabilities under "Cutting & finishing".**
2. **NL and FR labels:** first alias now (DP-24), or label fields now (schema change, ADR, ahead of ticket 74)? Recommended: first alias.
3. **English aliases:** add an `en` alias list to the YAML schema and sync before ticket 19? Recommended: yes. **Approved in principle (§0).**
4. **Offset group:** allow aliases and an approved definition on groups, and show the chip while only sheetfed is active? Recommended: yes. **Approved in principle (§0).**
5. **`trade_print`:** keep inactive permanently; use the client-type facet (ticket 62)? Recommended: yes.
6. **`uv_print`:** narrow to UV inkjet and drop "UV-druk" and "impression UV", or fold into `large_format`? Recommended: narrow. **Ruled (§0): narrowed.**
7. **`large_format`:** keep as the umbrella; keep or drop the 60 cm figure? Recommended: keep the term, drop the number if in doubt. **Ruled (§0): umbrella; the figure goes to the wording review.**
8. **`gravure`:** relabel "Rotogravure", keep inactive? Recommended: yes. **Ruled (§0): yes.**
9. **Scope:** `textiles` (embroidery; garments and fabric together), `signage` (wraps, cut vinyl), `stickers_labels` (one term), `laser_cutting` (engraving), `3d_print` (in scope at all).
10. **Labels:** `risograph` (trademark; placeholder), `letterpress` FR term, `mailing` relabel.
11. **`white_ink` and `folding`:** keep inactive at launch? Recommended: yes.
12. **Defaults in the drafted terms (veto if wanted):** digital foil in `foil`, flags in `banners`, non-UV spot varnish in `spot_uv`, encapsulation in `lamination`, office-class printers in `digital`. Then the owner reviews the actual wording of the 19 drafts (owner, 2026-10-31); approval follows that review, demo terms first, after the §6 check.

## 6. Sources and confidence

- Drafted from general print-industry knowledge, with no external verification: no trade glossaries, standards or Belgian printers' sites, and no citations.
- I am fairly confident in the EN definitions. The 60 cm wide-format threshold, the 85 × 55 mm card size, digital foil and UV DTF most need a trade check.
- Every `(?)` alias needs a native speaker who knows the trade. **Flemish vs Netherlands Dutch:** "naamkaartjes", "zelfklevers", "kledij", "signalisatie", "plastificeren", "plooien" (BE) against "breedformaat", "huis-aan-huisfolder", "couverteren", "falsen", "risografie" and "risodruk", which may be NL-only; confirm "vellenoffset", "rotatieoffset" and "diepdruk" for Flanders. **Belgian French:** "toutes-boîtes", "farde", "routage", "blanc de soutien", "sous-couche blanche", "jet d'encre UV", "gaufrage en creux", and "impression digitale" next to "impression numérique".
- Who should check: an editor from a Flemish print shop or bindery, and one from a Brussels or Walloon one. The summary table and §4.3 cover most of the risk.
- Nothing here is approved. Approval is an editor setting `approved: { by, date }` in `content/taxonomy/*.yaml` in a reviewed lane (D-035).
