-- Geo-expansion ticket 01 (ADR-0012 §2, §4–§6; D-084 §2, §4, §6; spec §0.3, FR-003, FR-054.3 v1.4): one row per
-- country holds its rules, and the shop write, the import preview, the correction review and publishing read them.
--
-- * `countries`: the postal rule (`place`: format and the place's codes, BE NL LU as before; `review`: format, and a code
--   the gazetteer does not confirm is accepted with a warning for the editor; `format`: format only; `none`: no postal
--   codes, so a code is refused), the pattern a code must match once spaces are removed and letters upper-cased, the
--   part of it compared with the place's codes (`postal_key`, a regular expression; null: the whole code), how it is
--   stored (`postal_display`, a replacement for the pattern; null: as normalised), calling code and trunk prefix (ticket
--   06), distance unit (ticket 12), address format (ticket 12) and the publication authorization.
-- * Publication (ADR-0012 §2): `closed` (every new row: inserting another value is refused) or `public` on production;
--   `test` only on local, CI or a named non-production database, where only labelled synthetic listings publish (demo,
--   or on a fixture-gazetteer or staging-test place). `public` lets only genuine listings publish. No migration sets
--   it: the operator does, with `pnpm countries publication` (atlas_operator, its only write here), audited by the
--   trigger below, which also refuses a change while a published listing there would not be allowed (lowering it
--   before editors suppress them). A change never publishes a draft. Geographic readiness and directory coverage stay
--   derived: nothing else is stored.
-- * check_shop_place reads the rule through shop_place_check, which the import preview (import_check) and the
--   correction review (correction_warnings) call too, so the three agree. A point outside its country's polygon but
--   within the 2 km tolerance is accepted, with the warning `near_border` shown to the editor at the decision
--   (docs/GAZETTEER.md, "Border tolerance review"). A nomination carries neither a postal code nor a point, so it has no
--   warning to show. BE, NL and LU are checked and stored exactly as before (tests/integration/gazetteer.test.ts).
-- * Publishing and restoring (0009's listing_publisher functions) check the authorization of the listing's country, as
--   a wrapper of 0042's change_listing_status (renamed), so every caller (the listing page, a rejected removal request's
--   restore) passes it. The outcome `publication` is audited as `listing.publication_held`.
-- * places.country and coverage_areas.country reference countries: a place exists only in a country with rules.
--
-- Rollback, in a new migration (docs/review/evidence/geo-01-country-rules/rollback.sql, dry-run in a rolled-back
-- transaction): drop correction_warnings; recreate 0034's import_check; drop the wrapper and rename
-- change_listing_status_0042 back, with its grants; restore 0001's check_shop_place; drop shop_place_check,
-- publication_allows, the countries trigger and its function, the two foreign keys, the table and its three types, and
-- the grants below. The audit events stay; the publication values go with the table.

create type public.postal_check as enum ('place', 'review', 'format', 'none');
create type public.publication as enum ('closed', 'test', 'public');
create type public.distance_unit as enum ('km', 'mi');

create table public.countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name_en text not null check (name_en <> ''),
  postal_check public.postal_check not null,
  postal_pattern text check (left(postal_pattern, 1) = '^' and right(postal_pattern, 1) = '$'),
  postal_key text,
  postal_display text,
  calling_code text not null check (calling_code ~ '^[1-9][0-9]{0,2}$'),
  trunk_prefix text check (trunk_prefix ~ '^[0-9]{1,2}$'),
  distance_unit public.distance_unit not null default 'km',
  address_format text not null check (address_format like '%{place}%'),
  publication public.publication not null default 'closed',
  publication_set_on date,
  constraint countries_postal_rule check (
    case when postal_check = 'none' then num_nulls(postal_pattern, postal_key, postal_display) = 3
         else postal_pattern is not null end)
);

-- Today's behaviour (0001's check_shop_place): four digits, one of the place's codes; NL four digits and two letters,
-- compared by its digits and stored "3011 AB". Calling codes as 0026's erased_words; Luxembourg has no trunk prefix
-- (erased_words still reads a leading 0 there as one: ticket 06 reconciles it).
insert into public.countries (code, name_en, postal_check, postal_pattern, postal_key, postal_display, calling_code,
                              trunk_prefix, address_format)
values ('BE', 'Belgium', 'place', '^[0-9]{4}$', null, null, '32', '0', '{place}, {postal} · {country}'),
       ('LU', 'Luxembourg', 'place', '^[0-9]{4}$', null, null, '352', null, '{place}, {postal} · {country}'),
       ('NL', 'Netherlands', 'place', '^([0-9]{4})([A-Z]{2})$', '^[0-9]{4}', '\1 \2', '31', '0',
        '{place}, {postal} · {country}');

alter table public.places add constraint places_country_fkey foreign key (country) references public.countries (code);
alter table public.coverage_areas
  add constraint coverage_areas_country_fkey foreign key (country) references public.countries (code);

-- Whether a listing may be published under a publication value: `public` genuine listings only, `test` labelled
-- synthetic ones only (demo, or on a place of the fixture gazetteer, db/seed.sql, or the staging test data,
-- db/staging-test.sql: scripts/data-guard.ts and lib/staging-test.ts hold the same two ids), `closed` (or no row) none.
create function public.publication_allows(publication public.publication, is_demo boolean, place_source uuid)
returns boolean language sql immutable set search_path = '' as $$
  select case publication when 'public' then not synthetic when 'test' then synthetic else false end
  from (select coalesce(is_demo, false)
               or coalesce(place_source in ('b0000000-0000-4000-8000-000000000002',
                                            'e0000000-0000-4000-8000-000000000001'), false) as synthetic) s
$$;

-- A shop write with these values, as the trigger, the import preview and the correction review read it: the postal code
-- as it is stored; why the code is refused ('association': not one of the place's codes, under `place` also a code in
-- the wrong format; 'format'; 'none': the country has no postal codes); why the point is ('uncovered': no polygon for
-- the country yet; 'swapped'; 'outside', beyond the tolerance); and what the editor reviews ('postal_unconfirmed',
-- 'near_border'). Writers' rights, as check_shop_place (D-034).
create function public.shop_place_check(place uuid, postal_code text, location extensions.geography)
returns table (postal text, postal_problem text, point_problem text, warnings text[])
language plpgsql stable set search_path = '' as $$
declare
  p public.places;
  c public.countries;
  normalized text;
  area extensions.geography;
  lng float;
  lat float;
  tolerance constant float := 2000; -- metres, for the generalised boundary (docs/GAZETTEER.md)
begin
  warnings := '{}';
  select * into p from public.places where id = place;
  if not found then
    postal := postal_code; -- the foreign key reports the unknown place
    return next;
    return;
  end if;
  if postal_code is not null then
    select * into c from public.countries where code = p.country;
    normalized := upper(regexp_replace(postal_code, '\s', '', 'g'));
    if c.code is null or c.postal_check = 'none' then
      postal_problem := 'none';
    elsif normalized !~ c.postal_pattern then
      postal_problem := case when c.postal_check = 'place' then 'association' else 'format' end;
    elsif not coalesce(substring(normalized from c.postal_key), normalized) = any (p.postal_codes) then
      if c.postal_check = 'place' then
        postal_problem := 'association';
      elsif c.postal_check = 'review' then
        warnings := warnings || 'postal_unconfirmed'::text;
      end if;
    end if;
    if postal_problem is null then
      postal := case when c.postal_display is null then normalized
                     else regexp_replace(normalized, c.postal_pattern, c.postal_display) end;
    end if;
  end if;
  if location is not null then
    select boundary into area from public.coverage_areas where country = p.country;
    if area is null then
      point_problem := 'uncovered';
    elsif not extensions.st_dwithin(area, location, tolerance) then
      lng := extensions.st_x(location::extensions.geometry);
      lat := extensions.st_y(location::extensions.geometry);
      point_problem := case when abs(lng) <= 90
                                 and extensions.st_dwithin(area, extensions.st_point(lat, lng, 4326)::extensions.geography,
                                                           tolerance)
                            then 'swapped' else 'outside' end;
    elsif not extensions.st_intersects(area, location) then
      warnings := warnings || 'near_border'::text;
    end if;
  end if;
  return next;
end
$$;

-- 0001's trigger, with the rules from shop_place_check. Its messages for BE, NL and LU are unchanged.
create or replace function public.check_shop_place() returns trigger
language plpgsql set search_path = '' as $$
declare
  place public.places;
  country_name text;
  checked record;
  lng float;
  lat float;
begin
  select * into place from public.places where id = new.place_id;
  if not found then
    return new; -- the foreign key reports the unknown place
  end if;
  select * into checked from public.shop_place_check(new.place_id, new.postal_code, new.location);
  if checked.postal_problem = 'association' then
    raise exception 'Postal code % is not in %.', new.postal_code, place.name_en
      using errcode = 'check_violation', hint = 'Use a postal code of this place, or choose the right place.';
  elsif checked.postal_problem is not null then
    select c.name_en into country_name from public.countries c where c.code = place.country;
    if checked.postal_problem = 'format' then
      raise exception 'Postal code % is not a postal code of %.', new.postal_code, country_name
        using errcode = 'check_violation', hint = 'Check the postal code against the address.';
    end if;
    raise exception '% has no postal codes, so a shop there has none.', coalesce(country_name, place.country)
      using errcode = 'check_violation', hint = 'Leave the postal code empty.';
  end if;
  new.postal_code := checked.postal;
  if checked.point_problem is null then
    return new;
  end if;
  lng := extensions.st_x(new.location::extensions.geometry);
  lat := extensions.st_y(new.location::extensions.geometry);
  if checked.point_problem = 'uncovered' then
    raise exception '% (%) is outside the coverage countries, so a shop there cannot have a map point yet.',
      place.name_en, place.country
      using errcode = 'check_violation', hint = 'Leave the map point empty, or add the country to coverage_areas.';
  end if;
  if tg_op = 'UPDATE' then
    if new.location is not distinct from old.location then
      raise exception 'The stored map point is outside %.', place.country
        using errcode = 'check_violation', hint = 'Correct the map point together with the place.';
    end if;
  end if;
  if checked.point_problem = 'swapped' then
    raise exception 'Latitude and longitude look swapped: latitude %, longitude % is outside %, but the other way round it is inside.',
      lat, lng, place.country
      using errcode = 'check_violation', hint = 'Swap latitude and longitude.';
  end if;
  raise exception 'The map point (latitude %, longitude %) is outside %.', lat, lng, place.country
    using errcode = 'check_violation', hint = 'Check the coordinates against the address.';
end
$$;

-- A country starts closed; a change of its publication is audited, dated, and refused while a published listing there
-- would not be allowed under the new value. Runs as listing_publisher, which reads listings and writes audit events.
create function public.country_publication_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  blocking integer;
begin
  if tg_op = 'INSERT' then
    if new.publication <> 'closed' or new.publication_set_on is not null then
      raise exception 'A country is created closed (%): only the operator sets its publication.', new.code
        using errcode = 'check_violation', hint = 'pnpm countries publication <code> <closed|test|public>';
    end if;
    return new;
  end if;
  if new.publication = old.publication then
    new.publication_set_on := old.publication_set_on;
    return new;
  end if;
  -- The lock every publication takes (0042, and the gate below): a listing published at this moment is counted.
  perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
  select count(*) into blocking
  from public.shops s join public.places p on p.id = s.place_id
  where p.country = new.code and s.listing_status = 'published'
    and not public.publication_allows(new.publication, s.is_demo, p.source_id);
  if blocking > 0 then
    raise exception '% has % published listing% that % would not allow. Editors suppress %, then set it again.',
      new.code, blocking, case when blocking = 1 then '' else 's' end, new.publication,
      case when blocking = 1 then 'it' else 'them' end
      using errcode = 'check_violation';
  end if;
  new.publication_set_on := current_date;
  insert into public.audit_events (actor, action, details)
  values (coalesce(nullif(current_setting('app.actor', true), ''), session_user), 'country.publication_changed',
          jsonb_build_object('country', new.code, 'from', old.publication, 'to', new.publication));
  return new;
end
$$;
create trigger countries_publication before insert or update on public.countries
  for each row execute function public.country_publication_check();

-- Publishing and restoring (0042's wrapper, renamed): the listing's country must allow it. The privacy gate's lock first
-- (0042: before any row lock), which a change of publication takes too: the two are decided one after the other, so a
-- change counts this listing, or this reads the new value.
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  rename to change_listing_status_0042;
revoke execute on function
  public.change_listing_status_0042(uuid, text, uuid, public.listing_status, public.listing_status, text)
  from atlas_app, report_reviewer;
create function public.change_listing_status(actor uuid, session_token text, shop uuid,
                                             seen public.listing_status, target public.listing_status,
                                             reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  listing record;
  authorized public.publication;
begin
  perform public.check_listing_staff(actor, session_token);
  if target = 'published' then
    perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
    select p.country, s.is_demo, p.source_id into listing
    from public.shops s join public.places p on p.id = s.place_id where s.id = shop;
    if found then
      select c.publication into authorized from public.countries c where c.code = listing.country;
      if not public.publication_allows(authorized, listing.is_demo, listing.source_id) then
        insert into public.audit_events (actor, action, details)
        values (actor::text, 'listing.publication_held',
                jsonb_build_object('shop', shop, 'gate', 'publication', 'country', listing.country,
                                   'publication', coalesce(authorized, 'closed')));
        return 'publication';
      end if;
    end if;
  end if;
  return public.change_listing_status_0042(actor, session_token, shop, seen, target, reason);
end
$$;

-- The import preview (0034's import_check) with the country rules: the postal code and point as a shop write takes them
-- (shop_place_check), the reason a code is refused, and the warnings the editor sees. The columns 0035's import_apply
-- reads keep their meaning.
drop function public.import_check(uuid, text, jsonb);
create function public.import_check(actor uuid, session_token text, rows jsonb)
returns table (n integer, candidates jsonb, postal_ok boolean, point_problem text, refused jsonb, postal_problem text,
               warnings text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'rows' using errcode = '22023';
  end if;
  return query
    with input as (
      select (r ->> 'n')::integer as n, r ->> 'website' as website, p.id as place, p.country,
             r ->> 'postal_code' as code,
             public.business_name_key(r ->> 'name') as key, public.business_host(r ->> 'website') as host,
             case when r ->> 'lng' is not null and r ->> 'lat' is not null
                  then extensions.st_point((r ->> 'lng')::double precision, (r ->> 'lat')::double precision,
                                           4326)::extensions.geography end as point,
             jsonb_build_object('website', r ->> 'website', 'email', r ->> 'email', 'phone', r ->> 'phone',
                                'description', r ->> 'description', 'postal_code', r ->> 'postal_code') as fields
      from jsonb_array_elements(rows) r
      left join public.places p on p.slug = r ->> 'place'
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
           case when i.code is null or i.place is null then null else c.postal_problem is null end,
           case when i.point is null or i.place is null then null else c.point_problem end,
           coalesce(r.refused, '[]'),
           case when i.place is not null then c.postal_problem end,
           case when i.place is not null then c.warnings else '{}' end
    from input i
    left join lateral public.shop_place_check(i.place, i.code, i.point) c on true
    left join listed l on l.n = i.n
    left join refusals r on r.n = i.n
    order by i.n;
end
$$;

-- The correction review: what the editor should know before approving a postal code (a code the gazetteer does not
-- confirm, under `review`). Staff only; nothing for another kind of report.
create function public.correction_warnings(actor uuid, session_token text, report uuid)
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return coalesce((
    select c.warnings
    from public.reports r
    join public.shops s on s.id = r.shop_id
    cross join lateral public.shop_place_check(s.place_id, r.suggested_value, null) c
    where r.id = report and r.kind = 'correction' and r.field = 'postal_code' and r.suggested_value is not null
  ), '{}');
end
$$;

-- Who reads the rules: the public; the operator (its command lists them); every role whose writes run
-- check_shop_place; the publisher, for the gate and the trigger.
alter table public.countries enable row level security;
create policy "countries are public" on public.countries for select
  to atlas_public, atlas_operator, listing_publisher, nomination_reviewer, report_reviewer, catalogue_importer
  using (true);
create policy "operator sets publication" on public.countries for update to atlas_operator using (true)
  with check (true);
grant select on public.countries
  to atlas_public, atlas_operator, listing_publisher, nomination_reviewer, report_reviewer, catalogue_importer;
grant update (publication) on public.countries to atlas_operator;

grant execute on function public.shop_place_check(uuid, text, extensions.geography)
  to nomination_reviewer, report_reviewer, catalogue_importer;
grant execute on function public.publication_allows(public.publication, boolean, uuid) to listing_publisher;
-- The gate and the trigger read a listing's place and whether it is a demo.
grant select (is_demo) on public.shops to listing_publisher;
grant select (country, source_id) on public.places to listing_publisher;

grant create on schema public to listing_publisher, catalogue_importer, report_reviewer;
alter function public.country_publication_check() owner to listing_publisher;
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  owner to listing_publisher;
alter function public.import_check(uuid, text, jsonb) owner to catalogue_importer;
alter function public.correction_warnings(uuid, text, uuid) owner to report_reviewer;
revoke create on schema public from listing_publisher, catalogue_importer, report_reviewer;
grant execute on function
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  to atlas_app, report_reviewer;
grant execute on function public.import_check(uuid, text, jsonb), public.correction_warnings(uuid, text, uuid)
  to atlas_app;
