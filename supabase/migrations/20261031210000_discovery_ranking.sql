-- Ticket 08 (FR-006, FR-010, FR-011, FR-032; ADR-0005, ADR-0007; TEST-SEAMS S1): the ranking source, the ranking
-- distance and the place search the Explore list reads.
-- * ranking_reader: a NOLOGIN role without BYPASSRLS that owns the ranking objects. It is the only role besides the
--   service role that reads the stored point, so projection_reader, which owns every public projection, still cannot
--   (supabase/tests/public_access.test.sql test 12, D-028). It sees published shops only.
-- * shop_ranking_source: the only columns ranking may read. No claim, PREPTA, media, completeness or recency column
--   exists here, so none can become an input (FR-011, FR-032). A listing's point appears only when it is exact: city
--   and hidden listings rank by their place's public reference point (ADR-0005 §1), so a hidden point never feeds
--   ranking. No public role reads the view.
-- * expected_distance_factor / ranking_distance_m: ADR-0005 §2. Exact: the great-circle distance to the published point.
--   City and hidden: R·f(d/R), R = √(land area / π), f tabulated at 0.1 steps from docs/review/tools/expected-distance.py
--   (linear interpolation), and u + 1/(8u) from u = 3.
-- * search_shops: published listings by ranking distance from a place's reference point, then normalised name, then id
--   (ADR-0005 §3); without a known place, by name and id alone. At most 50 rows, with the total (FR-046). The anchor is the only argument; text relevance (12), filters (13), the viewport (20) and pagination
--   (15) extend it. Security definer, owned by ranking_reader, empty search path (ADR-0007). It returns ids and
--   distances only; the page reads names and labels from the public projections.
-- Rollback: `drop function public.search_shops(text, integer); drop function public.ranking_distance_m(extensions.geography,
-- public.location_precision, extensions.geography, extensions.geography, double precision); drop function
-- public.expected_distance_factor(double precision); drop view public.shop_ranking_source; drop policy "ranking sees
-- published shops" on public.shops; alter policy "places are public" on public.places to anon, authenticated,
-- projection_reader; revoke all on public.shops, public.places from ranking_reader; revoke usage on schema extensions
-- from ranking_reader; drop role ranking_reader;` (the unaccent extension can stay).

create extension if not exists unaccent with schema extensions;

do $$
begin
  if not exists (select from pg_roles where rolname = 'ranking_reader') then
    create role ranking_reader nologin noinherit;
  end if;
end
$$;
grant ranking_reader to postgres; -- lets the migration role own, replace and drop the ranking objects
grant usage on schema extensions to ranking_reader; -- PostGIS and unaccent
grant select on public.places to ranking_reader;
grant select (id, name, place_id, location_precision, location, listing_status) on public.shops to ranking_reader;
create policy "ranking sees published shops" on public.shops for select to ranking_reader
  using (listing_status = 'published');
alter policy "places are public" on public.places to anon, authenticated, projection_reader, ranking_reader;

create view public.shop_ranking_source with (security_barrier = true) as
select s.id, s.name, s.place_id, s.location_precision,
       case when s.location_precision = 'exact' then s.location end as published_point
from public.shops s
where s.listing_status = 'published';
grant create on schema public to ranking_reader;
alter view public.shop_ranking_source owner to ranking_reader;
revoke all on public.shop_ranking_source from anon, authenticated, service_role;

create function public.expected_distance_factor(u double precision) returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select case
    when u >= 3 then u + 1 / (8 * u)
    else (
      select t[i] + (t[i + 1] - t[i]) * (u * 10 - (i - 1))
      from (select array[0.66667, 0.67166, 0.68662, 0.71141, 0.74586, 0.78967, 0.84248, 0.90381, 0.97305, 1.04939,
                         1.13177, 1.21841, 1.30770, 1.39885, 1.49140, 1.58503, 1.67950, 1.77467, 1.87039, 1.96659,
                         2.06318, 2.16011, 2.25733, 2.35479, 2.45247, 2.55034, 2.64838, 2.74657, 2.84489, 2.94332,
                         3.04186]::double precision[] as t,
                   floor(greatest(u, 0) * 10)::int + 1 as i) tabulated
    )
  end
$$;

create function public.ranking_distance_m(
  anchor extensions.geography,
  listing_precision public.location_precision,
  published_point extensions.geography,
  reference_point extensions.geography,
  land_area_km2 double precision
) returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select case
    when listing_precision = 'exact' then extensions.st_distance(published_point, anchor)
    else sqrt(land_area_km2 * 1e6 / pi())
         * public.expected_distance_factor(extensions.st_distance(reference_point, anchor) / sqrt(land_area_km2 * 1e6 / pi()))
  end
$$;

create function public.search_shops(place_slug text, result_limit integer default 50)
returns table (id uuid, distance_m double precision, total bigint)
language sql stable security definer set search_path = '' as $$
  select ranked.id, ranked.distance_m, ranked.total
  from (
    select r.id,
           case when a.reference_point is not null then
             public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
           -- The normalised name: no accents, lower case, punctuation as spaces, trimmed; byte order, not the locale's.
           trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', r.name)), '[^a-z0-9]+', ' ', 'g'))
             collate "C" as name_key,
           count(*) over () as total
    from public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    left join (select reference_point from public.places where slug = place_slug) a on true
  ) ranked
  order by ranked.distance_m nulls last, ranked.name_key, ranked.id
  -- FR-046: a hard page limit (50); the total says how many match. Ticket 15 pages through the rest.
  limit least(greatest(coalesce(result_limit, 50), 1), 50)
$$;
alter function public.search_shops(text, integer) owner to ranking_reader;
revoke create on schema public from ranking_reader;

revoke execute on function public.expected_distance_factor(double precision),
  public.ranking_distance_m(extensions.geography, public.location_precision, extensions.geography,
                            extensions.geography, double precision)
  from public, anon, authenticated, service_role;
grant execute on function public.expected_distance_factor(double precision),
  public.ranking_distance_m(extensions.geography, public.location_precision, extensions.geography,
                            extensions.geography, double precision)
  to ranking_reader;
revoke execute on function public.search_shops(text, integer) from public, service_role;
grant execute on function public.search_shops(text, integer) to anon, authenticated;
