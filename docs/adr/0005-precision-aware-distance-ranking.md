# ADR 0005 — Precision-aware distance for city-level listings (D-028)

**Status:** Accepted. The project owner approved the principle on 2026-10-30. Later that day, at the D-025 re-review, the owner confirmed Claude's formula (§2) and the viewport inclusion rule (§5), with six clarifications (quoted below).
**Date:** 2026-10-30 (revised the same day after review: the first draft used an RMS formula that mildly penalised city-level listings).

## Owner decision (verbatim)
> I approve D-028 — Public city centre for distance ranking when a shop's precise location is intentionally private. Additional requirements:
> 1. Use the public, documented city reference coordinates for city-level listings.
> 2. Never use hidden exact coordinates for public search ranking, map markers, clustering, distance calculations or API responses.
> 3. Publicly located businesses may use their accurate published business coordinates.
> 4. Label distances derived from city centres as approximate. Never imply that these represent the shop's actual location.
> 5. Ensure city-level listings cannot systematically gain an unfair ranking advantage from geographic approximation. Define explicit tie-breaking and relevance rules.
> 6. Keep organic ranking deterministic, transparent and independent of PREPTA affiliation, paid relationships or listing ownership.
> 7. Use the same geographic reference logic across map, list, search and profile pages.
> 8. Add automated tests for privacy, distance calculations, stable ordering and city-level versus precise-location listings.
> 9. Document the methodology and its limitations in Markdown and on the public methodology page.

## Owner confirmation (verbatim, 2026-10-30)
> I approve both D-028 proposals (the mean-distance formula and the 25% municipality viewport rule), with the following clarifications:
> 1. **Search visibility:** City-level shops must remain discoverable in normal search results, regardless of zoom level. The 25% rule applies only to viewport-specific results, map representation and the "in this view" count.
> 2. **Location transparency:** Never imply an exact location for city-level shops. Clearly distinguish approximate city-level locations from precise shop locations, including on map markers and profiles.
> 3. **Distance accuracy:** The mean-distance formula is an approximation based on municipality geometry, not the shop's actual distance. Label it accordingly and document the assumptions.
> 4. **Fair ranking:** City-level shops must not gain artificial ranking advantages. Preserve deterministic, neutral ranking regardless of PREPTA affiliation.
> 5. **UX:** When city-level shops are excluded from the current viewport, provide a clear, accessible indication and a one-tap way to zoom out. Avoid misleading result counts.
> 6. **Testing:** Add automated tests for viewport thresholds, zoom transitions, distance calculations, privacy and consistent search behavior.
> Record these clarifications in ADR-0005, FR-011 and TEST-SEAMS S1. No additional approval round is needed if these conditions are incorporated without changing the agreed behavior.

How they are met:
- **1:** §5, viewport-specific results only.
- **2:** §1 and §4: dashed marker, "Shown at city level. The exact address isn't public.", no pin, no area circle, on markers and profiles.
- **3:** the displayed value is labelled "approximate (city-level location)". The disc-model assumptions are under Limitations and on `/methodology`.
- **4:** §3: precision only selects the public geometry; it is never a weighting input.
- **5:** §5 note row with a one-tap Zoom out.
- **6:** Consequences, tests.

## Context
FR-014 lets a listing hide its exact location (`location_precision=city` or `hidden`). Ranking such a listing by its private point would leak location through the order (req. 2). Ranking it by the raw city reference point gives it a free distance of 0 in its own city, so it would always sort first (violates req. 5).

## Decision
1. **Public geography only** (reqs 1–3, 7).
   - `exact` listings use their published point.
   - `city` and `hidden` listings use their place's public **reference point**: the documented town-centre point from the gazetteer, or the centroid only when the source has none.
   - Hidden coordinates never feed ranking, markers, clustering, distances or API responses.
   - City-level markers sit on the reference point. `hidden` listings have no marker.
2. **Ranking distance** (req. 5):
   - exact: great-circle distance `d` to the published point;
   - city/hidden: the **expected (mean) distance** from the anchor to a point uniformly distributed over the municipality, modelled as a disc of radius `R = √(land_area/π)` centred on the reference point: `R·f(d/R)`.
   - `f(u)` is the mean distance to a uniform unit disc: f(0) = 2/3, f(1) = 32/(9π) ≈ 1.1318, f(u) ≈ u + 1/(8u) for u > 3. It is tabulated at 0.1 steps (linear interpolation) and self-checked in `docs/review/tools/expected-distance.py`.
   - Land area must be > 0 (constraint + test); otherwise the listing cannot be city-level.
   - The rule is unbiased in expectation under the model and gives no free distance of 0. At the centre it equals 2R/3; far away it converges to `d`.
3. **Order** (reqs 5–6): text-relevance tier, then ranking distance, then normalised name, then `id`.
   - *Text tiers (amended 2026-11-09, ticket 12, migration 0022):* 0 the whole name or an alias, 1 its start, 2 the start of one of its words, 3 trigram similarity ≥ 0.3, each after accent and case folding (`name_key`). Tier 2 refines FR-011's "prefix" for names that do not begin with the word typed ("studio" finds "Demo Riso Studio 02", which whole-name similarity, 0.25, misses); it widens what text lists as well as the order, D-056; it adds no input (the name and aliases already are) and ranks below a whole-name prefix, so exact > prefix > trigram holds. With text, only matching listings are listed and counted. The text is compared as a value (never a `LIKE` pattern), at least 2 and at most 100 characters after folding.
   - Precision is **not a weighting input**. It only selects which public geometry is measured.
   - Claims, PREPTA relationship, payment, media and ownership are never inputs.
4. **Display** (req. 4): the shown distance equals the ranking distance, so displayed numbers are in sort order. For city/hidden listings it reads "≈ X km · approximate (city-level location)". It never implies the shop's own position. There is no area circle.
5. **Inclusion** (revised after the D-025 re-review; confirmed 2026-10-30):
   - **Viewport-specific results only.** A city-level or hidden listing joins viewport results, the map and the "in this view" count only while (1) its reference point is inside the unobstructed visible map and (2) that visible area is at least **25% of the listing's land area**.
   - **Normal search results always include it,** at every zoom level (owner clarification 1). That covers place and text searches not limited to the viewport, list fallbacks and the search API without a bbox. *(Amended 2026-11-06, D-045, ticket 89: a place search now has a geographic scope, the searched place plus a radius by ranking distance, widened on request; within that scope a city-level or hidden listing is always included, at every zoom level, by its expected distance. The scope applies to every precision alike, so it gives approximation neither an advantage nor a disadvantage, and zoom still never drops a listing.)*
   - **Phones:** the phone list always follows the view, so a new search, a `select=` link or picking a city-level shop frames the map so matching city-level listings are included. Only a manual zoom-in past the threshold drops a listing, and then the note row keeps it discoverable.
   - Closer in, the listing gets no marker and isn't counted. The list shows one accessible note instead, with a one-tap Zoom out that goes straight to a zoom where the listing counts again: "1 more shop in {place} is listed at city level. Zoom out to include it." Counts never drop it silently (clarification 5).
   - Why: with the first rule ("in view when its reference point is"), a city-level marker at street zoom sat on one block, which implies a location (req. 4). It also appeared in every old-town view, which is a visibility advantage from approximation (req. 5). The 25% threshold follows the same uniform-disc model as the distance: the listing is shown where it is reasonably likely to be.
   - The radius facet compares the ranking distance. Place searches without a map (no JS, map unavailable) include the listing by place, as before.
   - Recorded in spec FR-011 (v1.3) and TEST-SEAMS S1.
6. **Documentation** (req. 9): `/methodology` explains the rule in plain language (FR-043), with the limits below.

## Limitations (stated publicly)
- A municipality is approximated by a disc. Irregular or off-centre shapes bias the estimate for some anchor directions.
- Large municipalities (Ghent ≈ 156 km², R ≈ 7 km) carry large uncertainty. A shop that is truly downtown can rank behind exact downtown shops. That is the price of privacy, and it is fair in expectation.
- Land area comes from the licensed gazetteer source (D-009/DP-15); the fixtures use documented values.

## Alternatives considered
- **Raw reference-point distance:** always sorts first in its city (violates req. 5).
- **Private exact point:** leaks location (violates req. 2).
- **RMS `√(d² + R²/2)`** (first draft): overstates the mean by up to about 10%, a systematic penalty.
- **Sort city-level last:** penalises privacy.
- **Distance buckets for all:** coarser for everyone.

## Consequences
- The gazetteer stores the reference point and land area (FR-054). One SQL function computes the ranking distance; the table is a migration constant. Tests compare against oracle values from the Python generator.
- Tests (req. 8, TEST-SEAMS S1):
  - formula values (u = 0, 1, 3);
  - land area > 0 constraint;
  - city-level vs exact ordering;
  - viewport inclusion threshold (in at city zoom; out, with the note, once the visible area is < 25% of the land area);
  - zoom transitions (zooming in removes the listing from viewport results with the note; the one-tap Zoom out restores it; counts stay consistent);
  - consistent search behaviour (a non-viewport search returns the listing at any zoom);
  - same-place ties resolved by name, then `id`;
  - **perturbation test** (moving a hidden point changes no public output);
  - map/list/API order equality;
  - displayed = ranking distance;
  - methodology content.

## Requirements affected
FR-011, FR-014, FR-032, FR-043, FR-046, FR-049, FR-054.

## Revisit trigger
Municipality polygons become available: use the mean distance over the real polygon, the same statistic. Or user research shows the approximation misleads.
