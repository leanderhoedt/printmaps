# ADR 0005 — Precision-aware distance for city-level listings (D-028)

**Status:** Principle accepted by the project owner on 2026-10-30. **The specific formula and the inclusion rule below are Claude's design implementing the owner's requirements 4 and 5**, and owner confirmation is requested at the D-025 re-review.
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
   - Precision is **not a weighting input**. It only selects which public geometry is measured.
   - Claims, PREPTA relationship, payment, media and ownership are never inputs.
4. **Display** (req. 4): the shown distance equals the ranking distance, so displayed numbers are in sort order. For city/hidden listings it reads "≈ X km · approximate (city-level location)". It never implies the shop's own position. There is no area circle.
5. **Inclusion** (revised 2026-10-30 after the D-025 re-review; part of the proposal awaiting owner confirmation):
   - A city-level or hidden listing is in a map viewport only while (1) its reference point is inside the unobstructed visible map and (2) that visible area is at least **25% of the listing's land area**.
   - Closer in, the listing gets no marker and isn't counted. The list shows one note instead: "1 more shop in {place} is listed at city level. Zoom out to include it."
   - Why: with the first rule ("in view when its reference point is"), a city-level marker at street zoom sat on one block, which implies a location (req. 4). It also appeared in every old-town view, which is a visibility advantage from approximation (req. 5). The 25% threshold follows the same uniform-disc model as the distance: the listing is shown where it is reasonably likely to be.
   - The radius facet compares the ranking distance. Place searches without a map (no JS, map unavailable) include the listing by place, as before.
   - Spec v1.2 (FR-011 "Inclusion") and TEST-SEAMS S1 still state the first rule. They change only if the owner confirms this revision; the validation prototype already shows it so it can be judged.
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
  - viewport inclusion threshold (in at city zoom; out, with the note, once the visible area is < 25% of the land area), if confirmed;
  - same-place ties resolved by name, then `id`;
  - **perturbation test** (moving a hidden point changes no public output);
  - map/list/API order equality;
  - displayed = ranking distance;
  - methodology content.

## Requirements affected
FR-011, FR-014, FR-032, FR-043, FR-046, FR-049, FR-054.

## Revisit trigger
Municipality polygons become available: use the mean distance over the real polygon, the same statistic. Or user research shows the approximation misleads.
