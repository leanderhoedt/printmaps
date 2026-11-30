-- Rollback of db/migrations/0049_country_rules.sql (geo-expansion ticket 01), as a new migration would apply it: the
-- functions of 0001, 0034 and 0042 come back exactly as they were (copied from those files), and the country rules go.
-- The audit events of publication changes and of held publications stay. Dry-run (2026-11-30, local scratch database,
-- ticket 01 comments): `begin;`, this file, the checks at the end, `rollback;`.

drop function public.listing_warnings(uuid, text, uuid, text);

drop function public.import_check(uuid, text, jsonb);
create function public.import_check(actor uuid, session_token text, rows jsonb)
returns table (n integer, candidates jsonb, postal_ok boolean, point_problem text, refused jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'rows' using errcode = '22023';
  end if;
  return query
    with input as (
      select (r ->> 'n')::integer as n, r ->> 'website' as website, p.id as place, p.country, p.postal_codes,
             c.boundary, upper(regexp_replace(r ->> 'postal_code', '\s', '', 'g')) as code,
             (r ->> 'lng')::double precision as lng, (r ->> 'lat')::double precision as lat,
             public.business_name_key(r ->> 'name') as key, public.business_host(r ->> 'website') as host,
             case when r ->> 'lng' is not null and r ->> 'lat' is not null
                  then extensions.st_point((r ->> 'lng')::double precision, (r ->> 'lat')::double precision,
                                           4326)::extensions.geography end as point,
             jsonb_build_object('website', r ->> 'website', 'email', r ->> 'email', 'phone', r ->> 'phone',
                                'description', r ->> 'description', 'postal_code', r ->> 'postal_code') as fields
      from jsonb_array_elements(rows) r
      left join public.places p on p.slug = r ->> 'place'
      left join public.coverage_areas c on c.country = p.country
    ),
    listings as materialized (
      select s.id, s.name, s.slug, s.listing_status, s.location_withheld_at, sp.country,
             public.business_name_key(s.name) as key, public.business_host(s.website) as host,
             exists (select from public.erased_details e where e.shop_id = s.id) as erasures
      from public.shops s join public.places sp on sp.id = s.place_id
    ),
    matched as (
      select i.n, l.id, 'website_domain' as reason
      from input i join listings l on l.host = i.host and l.country = i.country
      where i.place is not null
      union all
      select i.n, l.id, 'normalized_name' from input i join listings l on l.key = i.key and l.country = i.country
      where i.place is not null and i.key <> ''
      union all
      select i.n, s.id, 'proximity'
      from input i
      join public.shops s on extensions.st_dwithin(s.location, i.point, 150)
      join public.places sp on sp.id = s.place_id and sp.country = i.country
      where i.place is not null
    ),
    found as (
      select f.* from (
        select m.n, l.id, l.name, l.slug, l.listing_status as status, l.location_withheld_at, l.erasures,
               array_agg(m.reason order by array_position(array['website_domain', 'normalized_name', 'proximity'],
                                                          m.reason)) as reasons,
               row_number() over (partition by m.n order by count(*) desc, l.name, l.id) as rank
        from matched m join listings l on l.id = m.id
        group by m.n, l.id, l.name, l.slug, l.listing_status, l.location_withheld_at, l.erasures
      ) f
      where f.rank <= 20 -- as duplicate_candidates
    ),
    -- Each row's answers, aggregated once (not a subquery per row: a batch has 5,000 rows).
    listed as (
      select f.n, jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'slug', f.slug, 'status', f.status,
                                               'reasons', f.reasons) order by f.name) as candidates
      from found f group by f.n
    ),
    refusals as (
      select x.n, jsonb_agg(x.refusal) as refused
      from (
        select f.n, jsonb_build_object('field', v.key, 'listing', f.id, 'reason', 'erased') as refusal
        from found f join input i on i.n = f.n cross join lateral jsonb_each_text(i.fields) v
        where f.erasures and v.value is not null and public.is_erased(f.id, v.value)
        union all
        select f.n, jsonb_build_object('field', 'point', 'listing', f.id, 'reason', 'town_only')
        from found f join input i on i.n = f.n
        where i.point is not null and f.location_withheld_at is not null
      ) x
      group by x.n
    )
    select i.n, coalesce(l.candidates, '[]'),
           -- check_shop_place's rule: the country's format, and the first four digits among the place's codes.
           case when i.code is null or i.place is null then null
                else (case i.country when 'NL' then i.code ~ '^[0-9]{4}[A-Z]{2}$' else i.code ~ '^[0-9]{4}$' end)
                     and left(i.code, 4) = any (i.postal_codes) end,
           case when i.point is null or i.place is null then null
                when i.boundary is null then 'uncovered'
                when extensions.st_dwithin(i.boundary, i.point, 2000) then null
                when abs(i.lng) <= 90
                     and extensions.st_dwithin(i.boundary,
                                               extensions.st_point(i.lat, i.lng, 4326)::extensions.geography, 2000)
                  then 'swapped'
                else 'outside' end,
           coalesce(r.refused, '[]')
    from input i
    left join listed l on l.n = i.n
    left join refusals r on r.n = i.n
    order by i.n;
end
$$;
grant create on schema public to catalogue_importer;
alter function public.import_check(uuid, text, jsonb) owner to catalogue_importer;
revoke create on schema public from catalogue_importer;
grant execute on function public.import_check(uuid, text, jsonb) to atlas_app;

drop function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text);
alter function public.change_listing_status_0042(uuid, text, uuid, public.listing_status, public.listing_status, text) rename to change_listing_status;
grant execute on function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text) to atlas_app, report_reviewer;

create or replace function public.check_shop_place() returns trigger
language plpgsql set search_path = '' as $$
declare
  place public.places;
  code text;
  area extensions.geography;
  lng float;
  lat float;
  tolerance constant float := 2000; -- metres, for the generalised boundary (coverage_areas)
begin
  select * into place from public.places where id = new.place_id;
  if not found then
    return new; -- the foreign key reports the unknown place
  end if;
  if new.postal_code is not null then
    code := upper(regexp_replace(new.postal_code, '\s', '', 'g'));
    if not (case place.country when 'NL' then code ~ '^[0-9]{4}[A-Z]{2}$' else code ~ '^[0-9]{4}$' end)
       or not left(code, 4) = any (place.postal_codes) then
      raise exception 'Postal code % is not in %.', new.postal_code, place.name_en
        using errcode = 'check_violation', hint = 'Use a postal code of this place, or choose the right place.';
    end if;
    new.postal_code := case place.country when 'NL' then left(code, 4) || ' ' || right(code, 2) else code end;
  end if;
  if new.location is null then
    return new;
  end if;
  select boundary into area from public.coverage_areas where country = place.country;
  lng := extensions.st_x(new.location::extensions.geometry);
  lat := extensions.st_y(new.location::extensions.geometry);
  if area is null then
    raise exception '% (%) is outside the coverage countries, so a shop there cannot have a map point yet.',
      place.name_en, place.country
      using errcode = 'check_violation', hint = 'Leave the map point empty, or add the country to coverage_areas.';
  end if;
  if extensions.st_dwithin(area, new.location, tolerance) then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.location is not distinct from old.location then
      raise exception 'The stored map point is outside %.', place.country
        using errcode = 'check_violation', hint = 'Correct the map point together with the place.';
    end if;
  end if;
  if abs(lng) <= 90
     and extensions.st_dwithin(area, extensions.st_point(lat, lng, 4326)::extensions.geography, tolerance) then
    raise exception 'Latitude and longitude look swapped: latitude %, longitude % is outside %, but the other way round it is inside.',
      lat, lng, place.country
      using errcode = 'check_violation', hint = 'Swap latitude and longitude.';
  end if;
  raise exception 'The map point (latitude %, longitude %) is outside %.', lat, lng, place.country
    using errcode = 'check_violation', hint = 'Check the coordinates against the address.';
end
$$;

drop trigger shops_authorized_publication on public.shops;
drop function public.check_shop_publication();
drop function public.shop_place_check(uuid, text, extensions.geography);
drop trigger countries_publication_audit on public.countries;
drop function public.audit_country_publication();
drop trigger countries_publication on public.countries;
drop function public.country_publication_check();
alter table public.places drop constraint places_country_fkey;
alter table public.coverage_areas drop constraint coverage_areas_country_fkey;
revoke select (is_demo) on public.shops from listing_publisher;
revoke select (country, source_id) on public.places from listing_publisher;
drop table public.countries;
drop function public.publication_allows(public.publication, boolean, uuid);
drop function public.synthetic_source(uuid);
drop type public.postal_check;
drop type public.publication;
drop type public.distance_unit;
