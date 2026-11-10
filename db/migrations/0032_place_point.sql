-- Ticket 90 (FR-005): an empty scope on Explore marks the searched place on the static plate, so the page needs a place's
-- public reference point (the gazetteer's, never a shop's). The public role has no PostGIS (no usage on `extensions`),
-- so this runs as ranking_reader, which reads places for the search functions (0008).
-- Rollback, in a new migration: drop the function.
create function public.place_point(place_slug text)
returns table (lng double precision, lat double precision)
language sql stable security definer set search_path = '' as $$
  select extensions.st_x(p.reference_point::extensions.geometry), extensions.st_y(p.reference_point::extensions.geometry)
  from public.places p where p.slug = place_slug
$$;
grant create on schema public to ranking_reader;
alter function public.place_point(text) owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.place_point(text) to atlas_public;
