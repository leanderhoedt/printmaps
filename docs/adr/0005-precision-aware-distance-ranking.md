# ADR 0005 — Precision-aware distance for city-level listings (D-028)

**Status:** Accepted. Project owner, 2026-10-30 ("Public city centre for distance ranking when a shop's precise location is intentionally private", with nine requirements).
**Date:** 2026-10-30

## Context
- FR-014 lets a listing hide its exact location (`location_precision=city`) for privacy, e.g. a sole trader working from home.
- FR-011 ranks by distance to an anchor.
- Validation showed that ranking such a listing by its private point would leak location through the result order. Ranking it by the raw city-centre point gives it an artificial distance of 0 for its own city, so it would always sort first.
- The owner required both privacy and "no systematic unfair advantage", with explicit tie-breaking.

## Decision
1. **One public geography per listing.**
   - `exact` listings use their published business point.
   - `city` listings use their place's public, documented reference point (FR-054).
   - Hidden exact coordinates are never used for public ranking, markers, clustering, distance calculations or API responses.
2. **Ranking distance** (FR-011 distance input):
   - exact: great-circle distance `d` from the anchor to the published point;
   - city: **expected distance under uniform uncertainty inside the municipality**, `√(d² + R²/2)`. Here `d` is the distance from the anchor to the place reference point, and `R = √(area_km²/π)` is the radius of the municipality's area-equivalent disc.
   - This is the root-mean-square distance from the anchor to a uniformly random point in that disc. It is deterministic, uses only public data, removes the free distance of 0 at the centre (minimum is `R/√2`), and converges to `d` far away.
3. **Order:** text-relevance tier (FR-011), then ranking distance, then normalised name, then `id`. There are no other inputs. Claims, PREPTA relationship, media and precision itself are not ranking inputs.
4. **Display:** distances for city-level listings read "≈ X km from the city centre". They never imply the shop's actual position. Markers use the approximate-marker style (COMPONENT-STATES §3).
5. **One logic everywhere:** map, list, search API, sitemap and profile all use the same projection, so their orders agree.
6. **Documentation:** the methodology page explains the rule and its limits. The municipality disc is an approximation, and large rural municipalities get a large `R`.

## Alternatives considered
- **Raw city-centre distance:** privacy-safe, but city-level listings always sort first in their city, which the owner rejected.
- **Private exact point:** fair order, but the order leaks approximate location. Rejected (05 privacy).
- **Always sort city-level listings last:** penalises shops for protecting their privacy. Rejected.
- **Distance buckets for everyone:** coarser for all users. Rejected.

## Consequences
- The gazetteer stores the area per place (FR-054). The DB function computes the effective distance in SQL.
- New tests (TEST-SEAMS S1): formula unit tests; ordering of a city-level listing relative to exact ones; **perturbation test** (changing a city-level listing's private point changes no public output); identical order across map and list endpoints; "≈" labels.

## Requirements affected
FR-011, FR-014, FR-032, FR-043 (methodology), FR-046, FR-049, FR-054.

## Revisit trigger
Municipality polygons become available (use the expected distance over the real polygon), or user research shows the approximation misleads.
