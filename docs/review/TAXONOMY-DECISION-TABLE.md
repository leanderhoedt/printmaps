# Taxonomy Decision Table

**Date:** 2026-11-09 · **Drafted by:** Claude · **Status:** proposal. Nothing here is approved. It is the review sheet; the owner rulings of 2026-10-31 (the long-form pack §0, D-035) are kept and not reopened.
**Scope:** 36 terms (13 processes, 11 finishing terms, 12 products) and 2 groups: 38 rows to decide. Ids never change. The long-form pack with every alternative and the 2026-10-31 rulings stays in `docs/review/TAXONOMY-DECISION-PACK.md`.

## 1. How to decide

**What approval means.** An editor adds `approved: { by: <name>, date: <YYYY-MM-DD> }` to the term in `content/taxonomy/*.yaml`, in a reviewed lane. That says the definition and the EN label are fit to publish, and the aliases fit to search once the native-speaker check below is done (Q6). It says nothing about any shop. A shop's capability stays **Imported** or **Owner reported** until an editor checks documented evidence against the definition (**Editor checked · {date}**). In-house or outsourced is a separate field (**In-house** / **Outsourced** / **Not confirmed**), never part of a term.

**What stays out of production until then.**
- A term is public only when it is `active` **and** approved. Outside demo mode, `pnpm content:sync` fails on any active term without approval. The five demo terms (`digital`, `offset_sheetfed`, `foil`, `die_cutting`, `binding`) are active, so the production sync fails today, as intended. They run in local demo mode only.
- Approval is not activation. A term is activated only when listed shops report it (spec §3). "Active at launch?" below is a recommendation; no active flag changes in this table.
- Groups: `groups.yaml` cannot store a definition, aliases or an approval yet. The owner approved that schema change in principle, but it is not built. Approve the group rows here; the lane records them once the schema exists. **Order:** groups first, because an approved, active member makes its group label public.

**How to read the rows.**
- **Meaning** is the proposed `definition` text. A shop carries the term when it offers that work, in-house or through a partner (provision is recorded separately). Owning a machine, or a word on a website, is not evidence (spec §3).
- **(Δ)** marks a Meaning that differs from the YAML draft. §4 lists every difference.
- **Synonyms:** EN aliases are all new (the schema has no `aliases.en` yet). NL and FR labels are stored as the first alias until the Dutch/French interface (ticket 74).
- **(check):** not certain as standard Belgian trade usage. **Every NL and FR word needs a check by a native speaker who knows the print trade**, ideally one Flemish and one Brussels/Walloon. The words marked (check) need it most.
- **Decision ☐:** tick to approve as written, or write the change in the row.

**Settled by the owner (2026-10-31, D-035), not reopened except where Q1 and Q3 propose amendments, marked as such:** die cutting, digital contour cutting and kiss cutting are separate capabilities under a broad cutting discovery category; matching never implies machinery a shop has not reported or shown; English aliases and a documented Offset parent category (approved in principle); `large_format` stays the umbrella; `uv_print` narrowed to UV inkjet; "Rotogravure" as the EN label; ambiguous terms stay inactive until approved; the five demo concepts are approved for demo use only, not their definitions.

### Open questions

**Q1. Cutting group: label and contents (an amendment of the 2026-10-31 ruling, for the owner to accept or refuse).** The group `cutting` holds only the cutting terms, but its label is "Cutting & finishing". It sits in the Finishing filter next to Foil and Binding, which are not members, so the label suggests they are inside.
- (a) Keep "Cutting & finishing" (the ruling's words), cutting terms only.
- (b) **Recommended:** relabel "Cutting" (NL Snijden en stansen (check), FR Découpe); same id, same members, same meaning.
- (c) Make the group cover every finishing term. It would then repeat the Finishing filter.

**Q2. Can a buyer pick one cutting term on its own?** Today a group shows as one filter choice (`lib/discovery/facets.ts`, ticket 13); its members cannot be picked separately in the interface (the API accepts them). A buyer who needs a die cannot filter for die cutting alone, though each result shows only the shop's own terms.
- (a) Group only (current).
- (b) **Recommended:** the group plus its members as separate choices. That needs a small follow-up ticket to ticket 13; nothing changes in the YAML. Offset can work the same way.

**Q3. Laser cutting and the cutting group (an amendment: (a) narrows the ruling's "without a physical die" to a blade; the `digital_contour_cutting` row below is written for (a), so ticking that row also decides Q3).** The ruling defines contour cutting as "digitally controlled cutting without a physical die", which a laser also does. The YAML draft for `laser_cutting` also includes engraving.
- (a) **Recommended:** contour cutting means a digitally controlled **blade**; `laser_cutting` becomes its own member of the cutting group, for cutting only. A shop that only engraves does not qualify.
- (b) As (a), but engraving stays in `laser_cutting`. Shops that only engrave would then appear under Cutting.
- (c) As the YAML now: laser stays outside the group, engraving included.

**Q4. Terms that are not a process, finish or product.** `trade_print` is a client type, `mailing` a service, `white_ink` an ink, `3d_print` fabrication, and `folding` is done by nearly every printer, so it tells a buyer little. Ids are permanent, so none can be deleted.
- (a) **Recommended:** leave these five unapproved and inactive at launch. `trade_print` is never activated: "Serves the trade (as reported)" (ticket 62) covers it. If `mailing` is kept, relabel it "Mailing services".
- (b) Approve them now and activate each one when shops report it.

**Q5. Defaults written into the rows (veto any).** Recommended: keep them all. Each one widens a term to the effect a buyer wants, not to a machine.
- `foil` includes digital foil.
- `banners` includes roll-ups and flags.
- `spot_uv` includes non-UV and raised spot varnish.
- `lamination` includes encapsulation.
- `digital` includes office-class colour printers.
- `textiles` excludes embroidery.
- `signage` includes vehicle graphics and cut vinyl lettering.
- `stickers_labels` stays one term at launch.
- `large_format` keeps "about 60 cm" (check the figure; drop it if not confirmed).
- `risograph` keeps its trademark label, because that is the word people search. The search placeholder "Ghent, risograph, foil…" (COPY §3) names an inactive term; changing the placeholder is the owner's call.

**Q6. What approval covers now.** The interface is English only, so NL and FR words are search aliases for now.
- (a) **Recommended:** approve the definitions and EN labels now. The native-speaker check must finish before unified search (ticket 19) uses the aliases and before ticket 74 shows NL/FR labels. Correcting an alias later is a normal reviewed edit; the definition keeps its approval.
- (b) Wait for the native-speaker check before approving anything.

## 2. Decision tables

### 2.1 Groups (broad discovery categories; not capabilities)

A group selects every shop with any member term (OR). A shop never carries the group itself. A group alias never repeats a member's alias: otherwise "stansen" would select the whole group instead of die cutting.

| ID | EN label | NL label | FR label | Meaning | Synonyms / search aliases | Includes | Excludes | Active at launch? | Decision |
|---|---|---|---|---|---|---|---|---|---|
| `offset` (process facet) | Offset | Offsetdruk | Impression offset | Offset lithography, on sheets or on reels: the inked image passes from a printing plate to a rubber blanket, then onto the paper. (Δ: new) | EN offset, offset printing, litho, offset litho · NL offset, offsetdruk · FR offset, impression offset | `offset_sheetfed`, `offset_web` | Art stone lithography (NL lithografie, FR lithographie, never aliases); digital print sold as "offset quality"; flexo; gravure | Yes, while a member is active (now sheetfed only) | ☐ |
| `cutting` (finishing facet) | Cutting & finishing → Q1: "Cutting" | Snijden en stansen (check) | Découpe | Cutting printed material into custom shapes: with a physical die, with a digitally controlled blade, by laser (if Q3 agrees), or through the top layer only (kiss cutting). (Δ: new) | EN cutting, cut to shape · NL snijden (check: also means trimming) · FR découpe | `die_cutting`, `digital_contour_cutting`, `kiss_cutting`; `laser_cutting` per Q3 | Straight trimming to size (NL snijden op formaat, FR massicotage); creasing; perforating; every other finishing | Yes, while a member is active (now die cutting only) | ☐ |

### 2.2 Processes (production processes: how the image is printed)

| ID | EN label | NL label | FR label | Meaning | Synonyms / search aliases | Includes | Excludes | Active at launch? | Decision |
|---|---|---|---|---|---|---|---|---|---|
| `digital` | Digital | Digitaal drukken | Impression numérique | Printing from digital files on toner or production inkjet presses, without printing plates, mostly on sheets of paper and card. Suited to short runs and personalised items. (Δ) | EN digital print, digital printing, toner print, variable data · NL digitaal drukken, digitaaldruk, digitale druk · FR impression numérique, impression digitale (check) | Dry and liquid toner; sheet-fed production inkjet; office-class colour printers (Q5) | Wide-format inkjet (`large_format`); `uv_print`; `dtf`; `sublimation`; duplicators (`risograph`) | Yes (demo term), once approved | ☐ |
| `offset_sheetfed` | Offset (sheetfed) | Vellenoffset | Offset feuilles | Offset lithography on separate cut sheets, from printing plates. Suited to medium and long runs. | EN sheetfed offset, sheetfed litho · NL vellenoffset · FR offset feuilles | Conventional, waterless, UV and LED-UV offset; any sheet size | `offset_web`; digital presses; art lithography; generic "offset" words (on the group) | Yes (demo term), once approved | ☐ |
| `offset_web` | Offset (web) | Rotatieoffset | Offset rotative | Offset lithography on continuous paper rolls. Suited to long runs such as newspapers, magazines and catalogues. | EN web offset, heatset, coldset · NL rotatieoffset · FR offset rotative | Heatset and coldset | Roll-fed digital inkjet; `flexography`; `gravure` | When a web printer is listed | ☐ |
| `large_format` | Large format | Grootformaat | Grand format | Wide-format inkjet printing on rolls or rigid boards, typically from about 60 cm wide, with any ink type, for posters, banners, signs and displays. An umbrella term: it overlaps UV inkjet and dye sublimation. (Δ) | EN wide format, wide-format printing · NL grootformaat, breedformaat (check: may be Netherlands-only) · FR grand format | Roll-to-roll and flatbed; solvent, eco-solvent, latex, UV and sublimation inks | Large-sheet offset (Dutch also says "groot formaat"); cutting or mounting without printing | When listed shops report it | ☐ |
| `screen_print` | Screen printing | Zeefdruk | Sérigraphie | Ink pressed through a mesh stencil, one screen per colour. Used for textiles, posters and printed objects. | EN silkscreen, serigraphy · NL zeefdruk · FR sérigraphie | Textile, poster, art and industrial screen printing | Pressing bought-in transfers (record as Outsourced); `risograph` | When listed shops report it | ☐ |
| `letterpress` | Letterpress | Boekdruk (check: "letterpress" may now be the usual word) | Impression typographique (check) | Printing with ink from raised type or plates pressed into the paper, often leaving a visible impression. (Δ) | EN relief printing · NL boekdruk, letterpress · FR letterpress, typographie (check: also means type design) | Platen, cylinder and proof presses printing with ink; metal, wood or photopolymer plates | A platen press used only for die cutting, creasing or foil; blind impression without ink (`emboss_deboss`); digital "letterpress look"; woodcut and linocut | When listed shops report it | ☐ |
| `risograph` | Risograph (Q5) | Risografie (check) | Risographie | Stencil printing on a digital duplicator such as a Risograph, with spot-colour inks, one drum per colour. Suited to zines, posters and short runs. (Δ) | EN riso, digital duplicator · NL risografie (check), risodruk (check) · FR risographie | RISO and comparable duplicators | `screen_print`; spot-colour toner (`digital`) | When a studio is listed (placeholder: Q5) | ☐ |
| `flexography` | Flexography | Flexodruk | Flexographie | Relief printing from flexible plates on a rotary press, mainly for labels, flexible packaging and corrugated board. | EN flexo · NL flexodruk, flexografie · FR flexographie | Narrow- and wide-web; UV flexo; post-print on corrugated | Textile "flex" heat-transfer vinyl (NL flexdruk, never an alias); `letterpress` | When listed shops report it | ☐ |
| `gravure` | Rotogravure | Diepdruk | Héliogravure | Intaglio printing from engraved cylinders, for very long runs of packaging, magazines and decorative surfaces. | EN rotogravure · NL diepdruk · FR héliogravure | Industrial rotogravure | Engraving (NL/FR "gravure": never an alias); art intaglio such as etching (Dutch "diepdruk" also means this) | When listed shops report it (unlikely) | ☐ |
| `uv_print` | UV inkjet | UV-inkjet (check) | Impression jet d'encre UV (check) | Inkjet printing with inks cured by ultraviolet light, often directly onto rigid boards, glass, wood or plastics. Not UV or LED-UV offset, UV coating or spot UV. (Δ) | EN UV flatbed, direct-to-object · NL UV-inkjet (check) · FR impression jet d'encre UV (check) | Flatbed, hybrid and roll UV inkjet; small object printers | UV/LED-UV offset (`offset_sheetfed`); UV flexo (`flexography`); `spot_uv`; UV DTF; bare "UV printing", "UV-druk", "impression UV" (ambiguous) | When listed shops report it | ☐ |
| `dtf` | DTF (direct to film) | DTF-transfer (check) | Transfert DTF (check) | Designs printed by inkjet onto PET transfer film coated with adhesive powder, then heat-pressed onto textiles. (Δ) | EN direct-to-film, DTF transfers · NL DTF-transfer (check) · FR transfert DTF (check) | Printing DTF transfers, pressed or supplied | UV DTF; flex and flock vinyl; DTG; pressing bought-in transfers (record as Outsourced) | When listed shops report it | ☐ |
| `sublimation` | Dye sublimation | Sublimatiedruk | Sublimation | Sublimation dyes printed by inkjet, then turned into gas by heat so they bond with polyester fabrics or coated items such as mugs and panels. (Δ) | EN dye-sub · NL sublimatiedruk · FR sublimation | Transfer and direct sublimation; textiles and gift items | Thermal dye-sub photo and ID-card printers; cotton; `dtf` | When listed shops report it | ☐ |
| `3d_print` | 3D printing | 3D-printen | Impression 3D | Objects built up layer by layer from a digital model. | EN additive manufacturing · NL 3D-printen · FR impression 3D | FDM, resin and powder printing | Raised or textured 2D print (`spot_uv`, `emboss_deboss`) | No: not print (Q4) | ☐ |

### 2.3 Finishing (operations after printing)

| ID | EN label | NL label | FR label | Meaning | Synonyms / search aliases | Includes | Excludes | Active at launch? | Decision |
|---|---|---|---|---|---|---|---|---|---|
| `foil` | Foil | Foliedruk | Dorure | Metallic or coloured foil applied to the print: hot foil with a heated die and pressure, cold foil with a printed adhesive, or digital foil on toner or a digitally printed adhesive without a die (Q5). (Δ) | EN foil stamping, foil blocking, hot foil, cold foil, digital foil · NL foliedruk, goudfolie · FR dorure, dorure à chaud, marquage à chaud | Hot, cold and digital foil; foil with embossing | Metallic inks and toners; laminating film (`lamination`); bare NL "folie" (plastic film, never an alias) | Yes (demo term), once approved | ☐ |
| `emboss_deboss` | Embossing and debossing | Preegdruk (check) | Gaufrage | Raised (embossed) or recessed (debossed) relief pressed into the sheet with a die. | EN embossing, debossing, blind emboss · NL preegdruk (check), preeg, blindpreeg · FR gaufrage, embossage | Blind, registered and foil embossing | Thermography (raised ink); raised spot varnish (`spot_uv`); inked letterpress impression | When listed shops report it | ☐ |
| `die_cutting` (group `cutting`) | Die cutting | Stansen | Découpe à la forme | Cutting printed sheets or rolls into custom shapes with a physical cutting die (steel-rule or rotary). (Δ) | EN die-cut, steel-rule die, rotary die cutting · NL stansen · FR découpe à la forme | Flatbed, platen and rotary die cutting | `digital_contour_cutting` (no die); `kiss_cutting` (own term: a shop that kiss-cuts with a die reports both); `laser_cutting`; trimming; creasing alone; "die-cut stickers" in shop copy on its own (§3) | Yes (demo term), once approved | ☐ |
| `digital_contour_cutting` (group `cutting`) | Digital contour cutting | Contoursnijden (check) | Découpe numérique (check) | Cutting printed material into custom shapes with a digitally controlled blade, without a physical die, for example on a flatbed cutting table or a plotter. (Δ, Q3) | EN contour cutting, digital cutting, plotter cutting · NL contoursnijden (check) · FR découpe numérique (check) | Knife and oscillating-knife tables; sign and sticker plotters; sheet-fed digital cutters | `die_cutting`; `laser_cutting` (Q3); `kiss_cutting` (own term); trimming; "digital die cutting" (implies a die, never an alias) | When listed shops report it | ☐ |
| `kiss_cutting` (group `cutting`) | Kiss cutting | Kiss-cut (check) | Découpe mi-chair (check) | Cutting through the top layer of self-adhesive material but not its backing, so shapes peel off a sheet or roll. A cutting depth, done with a die or a digital cutter; it says nothing about which machine a shop uses. | EN kiss cut · NL kiss-cut (check) · FR découpe mi-chair (check) | Sheets and rolls; die or blade | Cutting right through the material; the tool, which the shop reports as its own term (`die_cutting` or `digital_contour_cutting`) | When listed shops report it | ☐ |
| `lamination` | Lamination | Lamineren | Pelliculage | A thin plastic film bonded to one or both sides of the print for protection or feel, for example matt, gloss or soft-touch, including encapsulation (Q5). (Δ) | EN laminating, encapsulation, soft-touch · NL lamineren, plastificeren · FR pelliculage, plastification | Film lamination; encapsulation; overlaminate on large-format prints | Liquid varnish (spot: `spot_uv`; all-over: no term); mounting on board (NL kaschieren, FR contrecollage) | When listed shops report it | ☐ |
| `spot_uv` | Spot UV | Partiële UV-lak | Vernis sélectif | Varnish, usually UV-cured and glossy, applied to selected areas of the print only, flat or raised (Q5). (Δ) | EN spot varnish, raised spot UV · NL partiële UV-lak, spot-UV · FR vernis sélectif | Flat and raised (3D) spot varnish, by screen, plate or inkjet | All-over varnish; UV inkjet printing (`uv_print`); `lamination` | When listed shops report it | ☐ |
| `binding` | Binding | Inbinden | Reliure | Joining pages into booklets or books, for example saddle stitching, perfect binding, wire binding or case binding. | EN bookbinding, saddle stitching, perfect binding, wire-o, case binding · NL inbinden, binden · FR reliure | Machine and hand binding; comb and spiral | Padding notepads; "façonnage" (all post-press, never an alias) | Yes (demo term), once approved | ☐ |
| `folding` | Folding | Vouwen | Pliage | Machine folding of printed sheets, for example letter, Z or gate folds. | EN tri-fold, Z-fold, gate fold · NL vouwen, falsen (check: Netherlands usage) · FR pliage | Machine folding; book sections | Creasing alone (NL rillen, FR rainage) | No: tells a buyer little (Q4) | ☐ |
| `laser_cutting` (group per Q3) | Laser cutting | Lasersnijden | Découpe laser | Cutting shapes with a laser in paper, board, wood or acrylic, printed or not. Engraving alone does not qualify (Q3). (Δ) | EN laser cut · NL lasersnijden · FR découpe laser | Laser cutting of print and sign materials | Engraving only (Q3); blade cutting (`digital_contour_cutting`); `die_cutting`; 3D fabrication | When listed shops report it | ☐ |
| `white_ink` | White ink | Witte inkt | Encre blanche | An extra opaque white layer under or beside the colours, so the print works on coloured, dark or transparent materials. | EN white underbase, white toner · NL witte inkt · FR encre blanche | White on digital presses, UV inkjet, screen and DTF | Printing on white paper | No: an ink, not a finishing (Q4) | ☐ |

### 2.4 Products (product tags: what a shop makes, not how)

| ID | EN label | NL label | FR label | Meaning | Synonyms / search aliases | Includes | Excludes | Active at launch? | Decision |
|---|---|---|---|---|---|---|---|---|---|
| `business_cards` | Business cards | Visitekaartjes | Cartes de visite | Printed business cards on card stock, by any process. Finishes such as foil are separate terms. (Δ) | EN calling cards · NL visitekaartjes · FR cartes de visite | Any process and stock | Plastic and loyalty cards | When listed shops report it (most do; little signal) | ☐ |
| `brochures` | Brochures and leaflets | Brochures en folders | Brochures et dépliants | Folded, stapled or single-sheet promotional print such as brochures, leaflets, flyers and catalogues. | EN leaflets, flyers, catalogues, booklets · NL brochures, folders, flyers · FR brochures, dépliants, flyers | Flat and folded leaflets; stapled booklets; catalogues | Books with a spine (`books`); presentation folders (EN "folder", BE-FR "farde") | When listed shops report it | ☐ |
| `books` | Books | Boeken | Livres | Bound books with a spine, in softcover or hardcover, from single copies to editions. (Δ) | EN book printing, print on demand, photo books · NL boeken · FR livres | Printing and binding as one job, whoever binds | Stapled booklets (`brochures`); blank notebooks | When listed shops report it | ☐ |
| `posters` | Posters | Affiches | Affiches | Posters and art prints on paper. | EN art prints · NL affiches, posters · FR affiches | Any process | Rigid boards and backlit prints (`signage`); flexible banners (`banners`) | When listed shops report it | ☐ |
| `banners` | Banners | Spandoeken | Banderoles et bâches | Large flexible prints such as PVC, mesh or textile banners, including roll-up banners and flags (Q5). (Δ) | EN vinyl banner, mesh banner, roll-up banner, flags · NL spandoeken, banners · FR banderoles, bâches | PVC, mesh, textile; roll-ups; flags | Rigid boards (`signage`) | When listed shops report it | ☐ |
| `signage` | Signage | Signalisatie (check: also means road signs) | Signalétique | Printed signs and display graphics for shops, events, vehicles and wayfinding, including window graphics and cut vinyl lettering (Q5). (Δ) | EN signs, vehicle graphics, window graphics · NL signalisatie, reclameborden, belettering · FR signalétique, enseignes | Printed panels; vehicle graphics; cut vinyl lettering | Non-printed fabrication (building illuminated signs, metal or engraved signs); road signs | When listed shops report it | ☐ |
| `stickers_labels` | Stickers and labels | Stickers en etiketten | Autocollants et étiquettes | Self-adhesive stickers and product labels, on sheets or rolls. | EN decals, roll labels, product labels · NL stickers, etiketten · FR autocollants, étiquettes | Sheets and rolls; one term at launch (Q5) | Woven labels; wet-glue labels; shrink sleeves; any cutting term (the shop reports that separately) | When listed shops report it | ☐ |
| `folding_cartons` | Folding cartons | Vouwdozen | Boîtes pliantes | Printed paperboard boxes and sleeves, cut and creased to fold. | EN folding boxes, paperboard boxes · NL vouwdozen · FR boîtes pliantes, étuis | Cartons, sleeves, small boxes | Rigid boxes (FR coffrets); `corrugated_packaging`; generic "packaging" words | When listed shops report it | ☐ |
| `corrugated_packaging` | Corrugated packaging | Golfkartonverpakking (check) | Emballage en carton ondulé | Printed boxes, trays and displays made from corrugated board. | EN corrugated boxes, shipping boxes · NL golfkarton · FR carton ondulé | Printed boxes, trays, point-of-sale displays | Unprinted stock boxes | When listed shops report it | ☐ |
| `textiles` | Textiles | Textielbedrukking | Impression textile (check) | Garments, bags and fabrics decorated with print, for example by screen printing, DTF, sublimation or heat-transfer vinyl. Embroidery is not print (Q5). (Δ) | EN garment printing, custom T-shirts, merch · NL textiel, textieldruk · FR textile, marquage textile (often includes embroidery) | Garments, bags, fabric by the metre | Embroidery (NL borduren, FR broderie) | When listed shops report it | ☐ |
| `mailing` | Mailing services (Q4) | Mailing (check: also means e-mail) | Mise sous pli (check) | Addressing, enveloping and posting printed mail on a client's behalf. Not e-mail campaigns. (Δ) | EN direct mail, lettershop · NL mailing · FR publipostage, mise sous pli (check) | Physical mail preparation | E-mail campaigns; printing the mail piece itself | No: a service (Q4) | ☐ |
| `trade_print` | Trade print | Drukwerk voor wederverkopers (check) | Impression en marque blanche (check) | Printing for other printers, agencies and resellers, who sell it on under their own name. | EN trade printer, white label · NL — · FR marque blanche (check) | White-label production | Print sold to end clients; brokering without production | Never: a client type; "Serves the trade" (ticket 62) (Q4) | ☐ |

## 3. Distinctions that are easy to confuse

**Cutting (owner ruling: separate capabilities).**

| Term | Tool | Depth | Typical evidence | Not evidence on its own |
|---|---|---|---|---|
| `die_cutting` | Physical die (steel-rule or rotary) in a platen, flatbed or rotary press | Any: through, or the face only (then also `kiss_cutting`) | Die-cut packaging; the shop names its die cutter or die supplier | "Die-cut stickers" in web copy: sticker sellers often use it for plotter-cut shapes |
| `digital_contour_cutting` | Digitally controlled blade: cutting table, plotter | Any: through, or the face only (then also `kiss_cutting`) | Contour-cut stickers, short-run boxes from a cutting table | A die cutter |
| `kiss_cutting` | Die or blade, set to cut the face only | Top layer, backing intact | Sticker sheets, labels on a liner | Says nothing about the tool |
| `laser_cutting` | Laser beam | Through | Laser-cut invitations, acrylic shapes | Engraving only (Q3) |
| (no term) | Guillotine | Straight trims | — | Never counts as any cutting term |

One rule: `die_cutting`, `digital_contour_cutting` and `laser_cutting` name the **tool**, whatever the depth; `kiss_cutting` names the **depth** (the face only). A shop reports each it offers. A kiss-cut sticker made on a plotter carries `kiss_cutting` and `digital_contour_cutting`, not `die_cutting`. The Cutting group finds all of them; a result shows only the terms that shop reported.

**Offset.** The group `offset` is a search shortcut for sheetfed OR web; no shop carries "Offset" itself. UV and LED-UV offset belong to `offset_sheetfed`, not to `uv_print`. Digital print sold as "offset quality" is `digital`. "Lithografie" and "lithographie" usually mean art stone lithography.

**Digital family.** `digital` = sheet-sized presses (toner or production inkjet). `large_format` = wide rolls and boards, any ink (the umbrella). `uv_print` = UV-cured ink on rigid materials and objects, at any width; a UV flatbed shop can carry both `large_format` and `uv_print`. `sublimation` = dye bonded into polyester or coated items. `dtf` = film transfer pressed onto textiles.

**The four meanings of "UV".** UV inkjet → `uv_print`. UV or LED-UV offset → `offset_sheetfed`. UV flexo → `flexography`. Varnish on selected areas → `spot_uv`. The bare words "UV printing", "UV-druk" and "impression UV" map to none of them.

**Stencil and relief.** `screen_print` = a mesh screen per colour, ink pushed through with a squeegee. `risograph` = a duplicator that makes its own stencil, one drum per colour. `letterpress` = inked raised type or plates pressed into paper. `flexography` = flexible relief plates on a rotary press, for packaging and labels.

**Surface effects.** `foil` transfers foil. `emboss_deboss` presses relief, with or without ink. `spot_uv` puts varnish on selected areas, flat or raised. `lamination` covers the whole sheet with film. Dutch "folie" means plastic film, not foil.

**Gravure and engraving.** `gravure` is industrial cylinder printing. Dutch and French "gravure" means engraving, which goes to `laser_cutting` only if Q3 keeps engraving.

**Products and capabilities.** A product tag says what a shop makes, not how. `stickers_labels` implies no cutting term. A book has a spine; a stapled booklet is `brochures`. Paperboard boxes are `folding_cartons`; corrugated board is `corrugated_packaging`.

## 4. Changes from the drafts (`content/taxonomy/*.yaml`)

**Across all terms**
- **EN aliases** are new everywhere. The schema has no `aliases.en` yet (approved in principle, not built).
- **Groups** get a definition, NL and FR labels and aliases for the first time; `groups.yaml` holds only id, label and kind.
- **NL and FR labels** are stored as the first alias. Where a label below is not the YAML's first alias, it is listed per term.
- **No change** to any id, active flag, sort order or approval field.

**Groups**
- `cutting`: EN label "Cutting & finishing" → "Cutting" if Q1 (b) is chosen (the table shows both). `laser_cutting` joins the group if Q3 (a) or (b) is chosen.

**Processes**
- `digital`: "with toner or inkjet" → "on toner or production inkjet presses … mostly on sheets of paper and card". A bare "inkjet" also covered large format, UV, DTF and sublimation. NL alias "digitale druk" and FR "impression digitale (check)" added.
- `large_format`: added "on rolls or rigid boards", "with any ink type" and the umbrella sentence (owner ruling). The 60 cm figure is kept and flagged (Q5).
- `letterpress`: "Relief printing from raised type or plates" → "Printing with ink from raised type or plates". That excludes blind impression and platen presses used only for die cutting. NL alias "letterpress" added; FR label and aliases added (YAML had none).
- `risograph`: "on a Risograph duplicator" → "on a digital duplicator such as a Risograph". Other makers' duplicators do the same work.
- `gravure`: NL label "Diepdruk" added (YAML NL list empty).
- `uv_print`: "Not UV coating, spot UV or UV-cured offset varnish" → "Not UV or LED-UV offset, UV coating or spot UV". The draft did not exclude UV offset printing itself, which is common on sheetfed presses.
- `dtf`: "printed onto transfer film" → "printed by inkjet onto PET transfer film coated with adhesive powder". This separates it from heat-transfer vinyl. NL and FR labels added (YAML lists empty).
- `sublimation`: rewritten to say the dyes are printed by inkjet. The draft did not say it is printing, and it also fitted dye-sub photo printers.
- No change: `offset_sheetfed`, `offset_web`, `screen_print`, `flexography`, `3d_print`.

**Finishing**
- `foil`: names digital foil and how each type is applied (Q5). FR label "Dorure" added: the YAML's first alias, "dorure à chaud", means hot foil only.
- `emboss_deboss`: NL label "Preegdruk (check)" added in front of "preeg".
- `die_cutting`: "printed sheets … with a cutting die" → "printed sheets or rolls … with a physical cutting die (steel-rule or rotary)". Rotary dies cut rolls, and "physical" states the ruling.
- `digital_contour_cutting`: "digitally controlled cutting … without a physical die" → "with a digitally controlled blade, without a physical die" (Q3). The draft also fitted laser cutting.
- `kiss_cutting`: NL "kiss-cut (check)" and FR "découpe mi-chair (check)" added (YAML lists empty).
- `lamination`: "plastic", "one or both sides" and "including encapsulation" added (Q5). The YAML alias "plastificeren" already pointed to encapsulation. FR alias "plastification" added.
- `spot_uv`: "Glossy UV varnish" → "Varnish, usually UV-cured and glossy, … flat or raised" (Q5).
- `binding`: NL label "Inbinden" now comes before "binden" (Dutch "binden" alone just means "to tie").
- `laser_cutting`: "Cutting or engraving shapes" → cutting only, "printed or not"; engraving alone does not qualify (Q3).
- No change: `folding` ("falsen" marked check), `white_ink`.

**Products**
- `business_cards`: "from standard to specialty stocks and finishes" → "on card stock, by any process; finishes are separate terms". The old wording read like a claim about the range of stock a shop offers.
- `brochures`: NL label "Brochures en folders" and FR "Brochures et dépliants" added, to match the EN pair (the YAML's first alias was "brochures").
- `books`: "with a spine" added. It separates books from stapled booklets.
- `banners`: "including roll-up banners and flags" added (Q5). FR label "Banderoles et bâches" added.
- `signage`: "Signs" → "Printed signs", plus window graphics and cut vinyl lettering (Q5). NL alias "belettering" added.
- `stickers_labels`: NL label "Stickers en etiketten" and FR "Autocollants et étiquettes" added.
- `corrugated_packaging`: NL label "Golfkartonverpakking (check)" and FR "Emballage en carton ondulé" added. The YAML's first aliases name the material, not the product.
- `textiles`: rewritten to name the print methods and exclude embroidery (Q5). NL label "Textielbedrukking" added. FR label "Impression textile (check)" and FR alias "marquage textile" added; the label avoids "marquage textile" because it often includes embroidery.
- `mailing`: EN label "Mailing" → "Mailing services" (Q4); "Not e-mail campaigns" added. FR label "Mise sous pli (check)" added in front of "publipostage".
- `trade_print`: NL and FR labels added (both check; YAML lists empty).
- No change: `posters`, `folding_cartons`.

**Records that disagree (not edited; fix in the approval lane)**
- Ticket 03's comment says `laser_cutting` is in the `cutting` group. The YAML and the 2026-10-31 pack §0 say it is not. This table follows the YAML; Q3 decides.
- `docs/review/TAXONOMY-DECISIONS-SUMMARY.md` still recommends widening `die_cutting` with "contoursnijden". The owner's ruling (D-035) overrules that.
