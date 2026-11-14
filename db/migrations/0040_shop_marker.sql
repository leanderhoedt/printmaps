-- Ticket 21 (FR-014; ADR-0005 §1, §4; D-028 clarification 2): where a published listing's profile mini-map puts its
-- marker, by the same rule as the search's markers (0007): an exact listing at its published point; a city-level
-- listing at its place's public reference point, never its stored point; a hidden listing nowhere (no row). The public
-- role has no PostGIS, so this runs as ranking_reader, which reads the published ranking projection and the places.
-- Rollback, in a new migration: drop the function.
create function public.shop_marker(shop uuid)
returns table (lng double precision, lat double precision)
language sql stable security definer set search_path = '' as $$
  select extensions.st_x(m.point::extensions.geometry), extensions.st_y(m.point::extensions.geometry)
  from (
    select case r.location_precision
             when 'exact' then r.published_point
             when 'city' then p.reference_point
           end as point
    from public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    where r.id = shop
  ) m
  where m.point is not null
$$;
grant create on schema public to ranking_reader;
alter function public.shop_marker(uuid) owner to ranking_reader;
revoke create on schema public from ranking_reader;
revoke execute on function public.shop_marker(uuid) from public;
grant execute on function public.shop_marker(uuid) to atlas_public;
