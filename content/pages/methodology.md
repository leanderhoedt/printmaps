# Methodology

How listings get in, how results are ordered, what every label means, and where the atlas is approximate.

## How shops get in

A shop enters the atlas in one of two ways. Anyone can suggest it, and an editor reviews the suggestion before it is published. Or it comes from licensed data: an editor previews each import batch, checks it for duplicates and approves it, and every imported listing records its source and date.

Once a shop is listed, its owner can claim the listing: an editor approves the link between the owner's account and the shop. Listing is always free, and a shop can be listed without ever using PREPTA.

## Coverage and sources {#coverage}

The atlas starts in Belgium. It is not complete: many shops are not listed yet, and a shop's absence says nothing about it. Every capability says where its information comes from (see the labels below), and imported listings name their source and date. Place names, postcodes and town reference points come from a gazetteer whose source and licence are recorded with the data.

## How results are ordered {#ranking}

Listings are free, sorted by relevance, distance and name, and never by payment or by whether a shop uses PREPTA. The map and the list use the same ranking, and the inputs below are the complete list. Adding an input needs a recorded architecture decision first.

With a search text:

1. An exact match on the shop's name or one of its known names.
2. Then a match on the start of the name or a known name.
3. Then a match on the start of a word in the name or a known name ("riso" finds "Demo Riso Studio").
4. Then names that are similar to the search text (trigram similarity of at least 0.3).
5. Then distance to the search anchor: the place you searched for, or the centre of the map.
6. Then the shop's name, and finally a fixed identifier, so equal results always come in the same order.

Accents and capitals are ignored ("Démo" matches "Demo"), and a search text lists only the shops it matches.

Without a search text, results are ordered by distance to the anchor, then by name, then by the identifier.

**Which shops a place search includes.** Searching for a place lists every shop in that place and every shop whose distance, the same distance used for the order, is within 15 km of the place's centre. You can widen the search to 30 km, then 60 km, then everywhere; each step keeps the same order and adds the shops beyond the previous radius. A step that would add no shop is skipped. A shop listed at city level is placed by its expected distance, never by its private address.

**Never an input:** payment of any kind, claim status and who owns a shop, any relationship with PREPTA, how a capability is evidenced (editor checked, owner reported or imported), photos and other media, how complete a listing is, how many capabilities a shop reports, and how recently a listing changed.

## What the labels mean {#labels}

Each capability on a profile carries two labels: who does the work, and how we know.

| Label | Meaning |
|---|---|
| In-house | Production happens at this shop, as reported. |
| Outsourced | The shop arranges this through a partner. |
| Not confirmed | No source says who does this work. |
| Editor checked · date | An editor reviewed documented evidence for this capability on that date. Not a quality guarantee. |
| Owner reported · date | The shop's representative reported this. Not independently checked. |
| Imported from source · date | Recorded by a data source. Not checked by us. |
| Owner claimed · since date | An editor approved this account's association with the business. Not a seal of quality or capability. |
| Capabilities reviewed: n of m · date | How many listed capabilities an editor has checked; the date is the latest editor check. |

A shop's own description of what it offers stays "as reported" until an editor has checked evidence. We never show a bare "verified" mark.

## Editorial spotlights {#spotlights}

When editors feature shops in a spotlight, they choose them on editorial grounds, and a shop appears only with its permission. A commercial relationship, with PREPTA or anyone else, is never considered.

## Distance for shops listed at city level {#distance}

Some shops prefer not to publish their exact address. They are listed at city level: the atlas shows the town, never a hidden exact point. Shops that hide their location completely are ranked the same way and have no marker.

For ranking and for the distance you see, such a shop gets its expected distance. The town is modelled as a disc with the same land area as the municipality, centred on the town's public reference point. The distance shown is the average distance from your anchor to a point spread evenly over that disc. It is marked "approximate (city-level location)", and it never implies where the shop really is.

This model has limits:

- A municipality is not a disc. For irregular or off-centre towns, the estimate is better from some directions than from others.
- Large municipalities carry large uncertainty. A shop that is really downtown can rank behind downtown shops with an exact address. That is the price of privacy, and on average it is fair.
- On the map, a city-level shop joins the results for the visible area only when the town's reference point is in view and the visible area is at least a quarter of the town's land area. Closer in, the list says so and offers to zoom out: counts never drop the shop silently. A normal search always includes it when it is within the search's reach, at any zoom.

## Corrections and removal {#corrections}

Anyone can suggest a correction to a listing: name the field, give the right value and, if you can, a link to evidence. Anyone can also report a problem. No account is needed. An editor reviews every change before it is published; nobody can overwrite a listing directly. Edits that owners propose for their claimed listings are reviewed the same way.

A shop or a person can ask to access, correct, restrict or remove information about them. Removal and privacy requests get priority, and an editor can hide a listing at once while such a request is decided.

_The correction, report and removal forms are being built; until they are live, these requests cannot yet be sent from the site._

## Who builds Print Shop Atlas {#who-builds}

Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation. The [about page](/about#who-builds) says more about PREPTA and the atlas.
