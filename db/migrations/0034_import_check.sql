-- Ticket 52 (FR-036, FR-054.3, FR-022; TEST-SEAMS S10): the CSV import's dry run checks every row against the atlas
-- without writing anything. For each row (already parsed and validated by the app, lib/imports): the listings it may
-- duplicate (ticket 37's duplicate_candidates: website, name with legal forms aside, within 150 m of the row's point,
-- the country; not the postal code, which for a nomination stands in for a point but in a batch would name every
-- listing of a city centre as "close by"); its postal code and map point as a shop write would take them (check_shop_place, 0001: the place's postal
-- codes; the place's coverage area within 2 km, swapped coordinates told apart); the values a candidate listing had
-- erased on request (ticket 92, D-052: `is_erased`, every imported text field but the name, which is the business's
-- own); and a point for a candidate marked "town only" (D-059: `location_withheld_at`). A row that would bring an erased
-- value or a withheld point back is shown with that reason and never staged (57).
-- Staff only (check_listing_staff), as its own NOLOGIN owner, catalogue_importer, which ticket 57 extends.
-- Rollback, in a new migration: drop the function, the policies and grants below, and the role.

do $$
begin
  if not exists (select from pg_roles where rolname = 'catalogue_importer') then
    create role catalogue_importer nologin noinherit;
  end if;
end
$$;
grant catalogue_importer to current_user;

create policy "importer reads listings" on public.shops for select to catalogue_importer using (true);
grant select (id, location_withheld_at) on public.shops to catalogue_importer;
create policy "importer reads places" on public.places for select to catalogue_importer using (true);
grant select (id, slug, country, postal_codes) on public.places to catalogue_importer;
create policy "importer reads coverage" on public.coverage_areas for select to catalogue_importer using (true);
grant select (country, boundary) on public.coverage_areas to catalogue_importer;
grant usage on schema extensions to catalogue_importer;
grant execute on function public.check_listing_staff(uuid, text), public.is_erased(uuid, text),
  public.duplicate_candidates(uuid, text, text, text, uuid, text, double precision, double precision)
  to catalogue_importer;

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
      select (r ->> 'n')::integer as n, r ->> 'name' as name, r ->> 'website' as website, p.id as place,
             p.country, p.postal_codes, c.boundary, r ->> 'postal_code' as postal_code,
             upper(regexp_replace(r ->> 'postal_code', '\s', '', 'g')) as code,
             (r ->> 'lng')::double precision as lng, (r ->> 'lat')::double precision as lat,
             jsonb_build_object('website', r ->> 'website', 'email', r ->> 'email', 'phone', r ->> 'phone',
                                'description', r ->> 'description', 'postal_code', r ->> 'postal_code') as fields
      from jsonb_array_elements(rows) r
      left join public.places p on p.slug = r ->> 'place'
      left join public.coverage_areas c on c.country = p.country
    ),
    found as (
      select i.n, d.id, d.name, d.slug, d.status, d.reasons
      from input i
      cross join lateral public.duplicate_candidates(actor, session_token, i.name, i.website, i.place, null, i.lng,
                                                     i.lat) d
      where i.place is not null
    )
    select i.n,
           coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'slug', f.slug,
                                                         'status', f.status, 'reasons', f.reasons) order by f.name)
                     from found f where f.n = i.n), '[]'),
           -- check_shop_place's rule: the country's format, and the first four digits among the place's codes.
           case when i.code is null or i.place is null then null
                else (case i.country when 'NL' then i.code ~ '^[0-9]{4}[A-Z]{2}$' else i.code ~ '^[0-9]{4}$' end)
                     and left(i.code, 4) = any (i.postal_codes) end,
           case when i.lng is null or i.lat is null or i.place is null then null
                when i.boundary is null then 'uncovered'
                when extensions.st_dwithin(i.boundary, extensions.st_point(i.lng, i.lat, 4326)::extensions.geography,
                                           2000) then null
                when abs(i.lng) <= 90
                     and extensions.st_dwithin(i.boundary,
                                               extensions.st_point(i.lat, i.lng, 4326)::extensions.geography, 2000)
                  then 'swapped'
                else 'outside' end,
           coalesce((select jsonb_agg(x.refusal)
                     from (
                       select jsonb_build_object('field', v.key, 'listing', f.id, 'reason', 'erased') as refusal
                       from found f cross join lateral jsonb_each_text(i.fields) v
                       where f.n = i.n and v.value is not null and public.is_erased(f.id, v.value)
                       union all
                       select jsonb_build_object('field', 'point', 'listing', f.id, 'reason', 'town_only')
                       from found f join public.shops s on s.id = f.id
                       where f.n = i.n and i.lng is not null and s.location_withheld_at is not null
                     ) x), '[]')
    from input i
    order by i.n;
end
$$;

grant create on schema public to catalogue_importer;
alter function public.import_check(uuid, text, jsonb) owner to catalogue_importer;
revoke create on schema public from catalogue_importer;
grant execute on function public.import_check(uuid, text, jsonb) to atlas_app;
