-- Geo-expansion ticket 01 (ADR-0012 §2, §4–§6; D-084 §2, §4, §6; spec §0.3, FR-003, FR-054.3 v1.4): one row per
-- country holds its rules, and the shop write, the import preview, the editor's review screens and publishing read them.
--
-- * `countries`: the postal rule (`place`: format and the place's codes, BE NL LU as before; `review`: format, and a code
--   the gazetteer does not confirm is accepted with a warning for the editor; `format`: format only; `none`: no postal
--   codes, so a code is refused), the pattern a code must match once spaces are removed and letters upper-cased, the
--   part of it compared with the place's codes (`postal_key`, a regular expression; null: the whole code), how it is
--   stored (`postal_display`, a replacement for the pattern; null: as normalised), calling code and trunk prefix (ticket
--   06), distance unit (ticket 12), address format (ticket 12) and the publication authorization.
-- * places.country and coverage_areas.country reference countries: a country's row comes before its places and polygon
--   (tickets 02 and 04 insert it first).
-- * Publication (ADR-0012 §2): `closed` (every new row: inserting another value is refused) or `public` on production;
--   `test` only on local, CI or a named non-production database, where only labelled synthetic listings publish (demo,
--   or on a place whose source synthetic_source names: the fixture gazetteer, the staging test data). `public` lets only
--   genuine listings publish. No migration sets it: the operator does, with `pnpm countries publication`
--   (atlas_operator, its only write here). A change is dated, audited with the operator as writer (`db_role`), and
--   refused while a published listing there would not be allowed under the new value. A change never publishes a draft.
--   Geographic readiness and directory coverage stay derived: nothing else is stored.
-- * Every write that makes a listing published (a publish, a restore, an insert as published, a move to another place)
--   needs its country's authorization: the trigger shops_authorized_publication, which fires before
--   shops_catalogue_number, so a refused publication takes no catalogue number. change_listing_status (0042's, renamed
--   `_0042`, wrapped) answers `publication` for it, audited as `listing.publication_held`, only when the listing would
--   otherwise have been published: a stale or impossible change, a privacy gate or a closed listing's restore answers
--   as before. A publication and a change of publication take the privacy gate's lock, so one waits for the other.
-- * check_shop_place reads the rule through shop_place_check, which the import preview (import_check) and the editors'
--   listing_warnings call too, so they agree. A point outside its country's polygon but within the 2 km tolerance is
--   accepted with the warning `near_border` (docs/GAZETTEER.md, "Border tolerance review"); it is shown in the import
--   preview, again on the listing's page where an editor publishes it, and a publication despite a warning is recorded
--   (`listing.published_with_warnings`). A nomination carries neither a postal code nor a point, so it has no warning to
--   show. BE, NL and LU are checked, stored and worded exactly as before (tests/integration/gazetteer.test.ts).
--
-- Rollback, in a new migration (docs/review/evidence/geo-01-country-rules/rollback.sql, dry-run in a rolled-back
-- transaction): drop listing_warnings; recreate 0034's import_check; drop the wrapper and rename
-- change_listing_status_0042 back, with its grants; drop the publication trigger on shops; restore 0001's
-- check_shop_place; drop shop_place_check, the countries triggers and their functions, publication_allows,
-- synthetic_source, the two foreign keys, the table and its three types, and the grants below. The audit events stay;
-- the publication values go with the table.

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

-- The places of synthetic data, by their source: the labelled fixture gazetteer (db/seed.sql) and the staging test data
-- (db/staging-test.sql). The one definition: publication_allows and `pnpm data:guard` (syntheticShops) read it, and
-- tests/integration/country-rules.test.ts ties it to the ids of scripts/data-guard.ts and lib/staging-test.ts.
create function public.synthetic_source(source uuid) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(source in ('b0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001'), false)
$$;

-- Whether a listing may be published under a publication value: `public` genuine listings only, `test` labelled
-- synthetic ones only (demo, or on a synthetic source's place), `closed` (or no row) none.
create function public.publication_allows(publication public.publication, is_demo boolean, place_source uuid)
returns boolean language sql immutable set search_path = '' as $$
  select case publication when 'public' then not synthetic when 'test' then synthetic else false end
  from (select coalesce(is_demo, false) or public.synthetic_source(place_source) as synthetic) s
$$;

-- A shop write with these values, as the trigger, the import preview and the correction review read it: the postal code
-- as it is stored; why the code is refused ('format': not the country's format; 'association': not one of the place's
-- codes, under `place`; 'none': the country has no postal codes); why the point is ('uncovered': no polygon for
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
      postal_problem := 'format';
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
  rule public.postal_check;
  checked record;
  lng float;
  lat float;
begin
  select * into place from public.places where id = new.place_id;
  if not found then
    return new; -- the foreign key reports the unknown place
  end if;
  select * into checked from public.shop_place_check(new.place_id, new.postal_code, new.location);
  if checked.postal_problem is not null then
    select c.name_en, c.postal_check into country_name, rule from public.countries c where c.code = place.country;
    -- Under `place` (BE, NL, LU) both refusals keep 0001's words.
    if checked.postal_problem = 'association' or (checked.postal_problem = 'format' and rule = 'place') then
      raise exception 'Postal code % is not in %.', new.postal_code, place.name_en
        using errcode = 'check_violation', hint = 'Use a postal code of this place, or choose the right place.';
    elsif checked.postal_problem = 'format' then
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

-- A country starts closed; a change of its publication is dated and refused while a published listing there would not
-- be allowed under the new value. Runs as listing_publisher, which reads listings; the audit event is written by the
-- next trigger, with the writer's rights, so `db_role` names the operator (0001).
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
  -- The lock every publication takes (0042): a listing published at this moment is counted, or waits for this change.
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
  return new;
end
$$;
create trigger countries_publication before insert or update on public.countries
  for each row execute function public.country_publication_check();

-- The audit event of a change, with the writer's rights (as 0001's audit_change): actor and db_role are the operator's.
create function public.audit_country_publication() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.audit_events (actor, action, details)
  values (coalesce(nullif(current_setting('app.actor', true), ''), session_user), 'country.publication_changed',
          jsonb_build_object('country', new.code, 'from', old.publication, 'to', new.publication));
  return null;
end
$$;
create trigger countries_publication_audit after update of publication on public.countries
  for each row when (old.publication is distinct from new.publication)
  execute function public.audit_country_publication();

-- The country's authorization, for every write that makes a listing published. Writers' rights: the only role that
-- publishes is listing_publisher (it reads places and countries). Its name sorts before shops_catalogue_number.
create function public.check_shop_publication() returns trigger
language plpgsql set search_path = '' as $$
declare
  listing record;
begin
  if new.listing_status <> 'published'
     or (tg_op = 'UPDATE' and old.listing_status = 'published' and old.place_id = new.place_id) then
    return new;
  end if;
  select p.country, p.source_id, c.publication into listing
  from public.places p left join public.countries c on c.code = p.country where p.id = new.place_id;
  if not found then
    return new; -- the foreign key reports the unknown place
  end if;
  if not public.publication_allows(listing.publication, new.is_demo, listing.source_id) then
    raise exception 'Publication in % is %, which does not allow this listing (ADR-0012 §2).', listing.country,
      coalesce(listing.publication, 'closed')
      using errcode = 'GP001', hint = 'The operator sets a country''s publication: pnpm countries.';
  end if;
  return new;
end
$$;
create trigger shops_authorized_publication before insert or update of listing_status, place_id on public.shops
  for each row execute function public.check_shop_publication();

-- Publishing and restoring (0042's wrapper, renamed): 0042 and the functions it wraps decide the change as before; when
-- it would publish a listing its country does not authorize, shops_authorized_publication refuses the write, nothing
-- of it stays, and the answer is `publication`. A publication despite a review warning is recorded.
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
  outcome text;
  held record;
  warnings text[];
begin
  perform public.check_listing_staff(actor, session_token);
  begin
    outcome := public.change_listing_status_0042(actor, session_token, shop, seen, target, reason);
  exception when sqlstate 'GP001' then
    select p.country, coalesce(c.publication, 'closed') as publication into held
    from public.shops s join public.places p on p.id = s.place_id
    left join public.countries c on c.code = p.country where s.id = shop;
    insert into public.audit_events (actor, action, details)
    values (actor::text, 'listing.publication_held',
            jsonb_build_object('shop', shop, 'gate', 'publication', 'country', held.country,
                               'publication', held.publication));
    return 'publication';
  end;
  if outcome = 'done' and exists (select from public.shops s where s.id = shop and s.listing_status = 'published') then
    warnings := public.listing_warnings(actor, session_token, shop);
    if cardinality(warnings) > 0 then
      insert into public.audit_events (actor, action, details)
      values (actor::text, 'listing.published_with_warnings', jsonb_build_object('shop', shop, 'warnings', warnings));
    end if;
  end if;
  return outcome;
end
$$;

-- The import preview (0034's import_check) with the country rules: the postal code and point as a shop write takes them
-- (shop_place_check), the reason a code is refused, the warnings the editor sees and the country's name (countries).
-- The columns 0035's import_apply reads keep their meaning.
drop function public.import_check(uuid, text, jsonb);
create function public.import_check(actor uuid, session_token text, rows jsonb)
returns table (n integer, candidates jsonb, postal_ok boolean, point_problem text, refused jsonb, postal_problem text,
               warnings text[], country_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'rows' using errcode = '22023';
  end if;
  return query
    with input as (
      select (r ->> 'n')::integer as n, r ->> 'website' as website, p.id as place, p.country, k.name_en as country_name,
             r ->> 'postal_code' as code,
             public.business_name_key(r ->> 'name') as key, public.business_host(r ->> 'website') as host,
             case when r ->> 'lng' is not null and r ->> 'lat' is not null
                  then extensions.st_point((r ->> 'lng')::double precision, (r ->> 'lat')::double precision,
                                           4326)::extensions.geography end as point,
             jsonb_build_object('website', r ->> 'website', 'email', r ->> 'email', 'phone', r ->> 'phone',
                                'description', r ->> 'description', 'postal_code', r ->> 'postal_code') as fields
      from jsonb_array_elements(rows) r
      left join public.places p on p.slug = r ->> 'place'
      left join public.countries k on k.code = p.country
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
           case when i.place is not null then c.warnings else '{}' end,
           i.country_name
    from input i
    left join lateral public.shop_place_check(i.place, i.code, i.point) c on true
    left join listed l on l.n = i.n
    left join refusals r on r.n = i.n
    order by i.n;
end
$$;

-- What an editor reviews about a listing's place before deciding (ADR-0012 §4, §6): its stored postal code and point as
-- shop_place_check reads them, or a proposed postal code with its point (a correction under review). Staff only; the
-- listing page, the correction review and the publication record (change_listing_status) read it.
create function public.listing_warnings(actor uuid, session_token text, shop uuid, proposed text default null)
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return coalesce((
    select c.warnings
    from public.shops s
    cross join lateral public.shop_place_check(s.place_id, coalesce(proposed, s.postal_code), s.location) c
    where s.id = shop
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
grant execute on function public.publication_allows(public.publication, boolean, uuid),
  public.synthetic_source(uuid) to listing_publisher;
-- The publication check of a change reads a listing's place and whether it is a demo.
grant select (is_demo) on public.shops to listing_publisher;
grant select (country, source_id) on public.places to listing_publisher;

grant create on schema public to listing_publisher, catalogue_importer, report_reviewer;
alter function public.country_publication_check() owner to listing_publisher;
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  owner to listing_publisher;
alter function public.import_check(uuid, text, jsonb) owner to catalogue_importer;
alter function public.listing_warnings(uuid, text, uuid, text) owner to report_reviewer;
revoke create on schema public from listing_publisher, catalogue_importer, report_reviewer;
grant execute on function
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  to atlas_app, report_reviewer;
grant execute on function public.import_check(uuid, text, jsonb), public.listing_warnings(uuid, text, uuid, text)
  to atlas_app;
grant execute on function public.listing_warnings(uuid, text, uuid, text) to listing_publisher;
