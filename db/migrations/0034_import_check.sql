-- Ticket 52 (FR-036, FR-054.3, FR-022; TEST-SEAMS S10): the CSV import's dry run checks every row against the atlas
-- without writing anything. For each row (already parsed and validated by the app, lib/imports): the listings it may
-- duplicate; its postal code and map point as a shop write would take them; the values a candidate listing had erased
-- on request (ticket 92, D-052: `is_erased`, every imported text field but the name, which is the business's own); and
-- a point for a candidate marked "town only" (D-059: `location_withheld_at`). A row that would bring an erased value or
-- a withheld point back is shown with that reason and never staged (57).
-- - Duplicates: ticket 37's rules (0028 duplicate_candidates: the same website host, the same name with legal forms
--   aside, within 150 m, the same country), as joins over the whole batch: each listing's keys are computed once, and
--   a GiST index on shops.location serves the 150 m test, so 5,000 rows fit the app's 2-second statement limit
--   (0028's ponytail note). Not the postal code, which for a nomination stands in for a point but in a batch would
--   name every listing of a city centre as "close by". tests/integration/import-preview.test.ts compares the answers
--   with duplicate_candidates.
-- - Postal code and point: check_shop_place's rules (0001: the place's codes; its country's area within 2 km, swapped
--   coordinates told apart), the same test compares them with a shop write.
-- Staff only (check_listing_staff), as its own NOLOGIN owner, catalogue_importer, which ticket 57 extends.
-- Rollback, in a new migration: drop the function, the index, the policies and grants below, and the role.

do $$
begin
  if not exists (select from pg_roles where rolname = 'catalogue_importer') then
    create role catalogue_importer nologin noinherit;
  end if;
end
$$;
grant catalogue_importer to current_user;

create policy "importer reads listings" on public.shops for select to catalogue_importer using (true);
create policy "importer reads places" on public.places for select to catalogue_importer using (true);
grant select (id, slug, country, postal_codes) on public.places to catalogue_importer;
create policy "importer reads coverage" on public.coverage_areas for select to catalogue_importer using (true);
grant select (country, boundary) on public.coverage_areas to catalogue_importer;
grant usage on schema extensions to catalogue_importer;
grant select (id, name, slug, listing_status, website, location, location_withheld_at, place_id) on public.shops
  to catalogue_importer;
grant execute on function public.check_listing_staff(uuid, text), public.is_erased(uuid, text),
  public.business_name_key(text), public.business_host(text), public.fold_text(text) to catalogue_importer;
create index shops_location on public.shops using gist (location);
-- Which listings have an erased value at all (never the values): is_erased runs only for those.
create policy "importer reads erasures" on public.erased_details for select to catalogue_importer using (true);
grant select (shop_id) on public.erased_details to catalogue_importer;

-- `rows`: an array of { n, name, website, place (a gazetteer slug), postal_code, lng, lat, email, phone, description },
-- at most 5000. One answer per row: its candidates (with reasons and status, as ticket 37 gives them to staff); whether
-- its postal code is one of the place's (null without one); its point's problem ('uncovered': no coverage area for the
-- place's country yet, 'swapped', 'outside'; null when fine or absent); the fields refused for a candidate listing
-- ({ field, listing, reason: 'erased' | 'town_only' }).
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
