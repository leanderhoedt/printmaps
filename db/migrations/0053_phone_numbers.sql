-- Geo-expansion ticket 06 (ADR-0012 §7, D-084 §7, D-052): phone numbers beyond Belgium, the Netherlands and Luxembourg,
-- with erasure matching designed before any stored value changes. The app now stores a phone number in E.164, read with
-- the listing's country as the default region (lib/shops/phone.ts); stored values are not rewritten here.
-- * Erasure compares a value in three forms against the stored hashes (erased_forms): its legacy words (0026's
--   erased_words, unchanged, which every earlier erasure hashed), its international form (phone_words: a number with its
--   calling code and without a trunk prefix, from `countries`, so 020 7946 0000 in the UK and +44 (0)20 7946 0000 are
--   one number, and Italy keeps its 0) and its national form (the listing's own numbers without their calling code: a
--   Luxembourg number erased as 621 123 456 was hashed so, and a short one has no phone form). A new erasure records
--   all three. A + (or 00) marks an international number; digits without one are read in the listing's country.
-- * Every number erased before this change is still found in its other forms, and erased_words is unchanged
--   (tests/integration/phone-numbers.test.ts holds a corpus).
-- * erased_patterns finds a value in free text as erased_pattern did, or in its international form written with or
--   without its calling code, (0) or trunk prefix; erase_detail scrubs and checks with it.
-- * owner_shops gains the listing's country and its name, so the owner's form reads and refuses a number there; the
--   owner role reads the place and the country's name for it.
-- Rollback, in a new migration: recreate 0027's erase_detail (owner report_reviewer), 0026's is_erased, 0024's
-- owner_shops (owner, grant); drop erased_patterns, erased_forms and phone_words; drop the two owner policies and
-- revoke owner_editor's select on places (id, country), countries (code, name_en) and shops (place_id). Hashes recorded
-- in the new forms stay: they only ever refuse the erased value.

-- A value's words as erased_words reads them, with each number of 8 digits or more in its international form: digits
-- after + or 00 with their calling code (a trunk prefix after it dropped, as in +32 (0)9…), other digits read in
-- `country` (its trunk prefix dropped, its calling code added). `domestic`: the listing's own numbers without their
-- calling code. A country without a row (a foreign calling code) leaves its digits as written.
create function public.phone_words(value text, country text, domestic boolean default false) returns text
language sql stable set search_path = '' as $$
  select case when value is not null then coalesce(string_agg(
           case when u.t !~ '^[0-9]{8,}$' then u.t
                when domestic and own.calling_code is not null and n.e164 like own.calling_code || '%'
                  then substr(n.e164, length(own.calling_code) + 1)
                else n.e164 end, ' ' order by u.n), '') end
  -- erased_words' words, a + before digits kept apart as 00 (# marks it so a number before it is not joined to it).
  from unnest(string_to_array(trim(replace(regexp_replace(regexp_replace(
         regexp_replace(replace(lower(value), '#', ' '), '\+(?=[^[:alnum:]]*[0-9])', ' #00', 'g'),
         '[^[:alnum:]#]+', ' ', 'g'), '([0-9]) (?=[0-9])', '\1', 'g'), '#', '')), ' ')) with ordinality u(t, n)
  left join public.countries own on own.code = upper(country)
  left join lateral (
    select c.calling_code, c.trunk_prefix from public.countries c
    where u.t ~ '^00' and substr(u.t, 3) like c.calling_code || '%'
    order by length(c.calling_code) desc limit 1) k on true
  cross join lateral (select case
      when u.t ~ '^00' then
        case when k.trunk_prefix is not null and substr(u.t, 3 + length(k.calling_code)) like k.trunk_prefix || '%'
             then k.calling_code || substr(u.t, 3 + length(k.calling_code) + length(k.trunk_prefix))
             else substr(u.t, 3) end
      else coalesce(own.calling_code, '')
           || case when own.trunk_prefix is not null and u.t like own.trunk_prefix || '%'
                   then substr(u.t, 1 + length(own.trunk_prefix)) else u.t end
    end as e164) n
$$;

-- The forms a value is compared in: legacy, international and national words (empty ones left out).
create function public.erased_forms(value text, country text) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct f), '{}')
  from unnest(array[public.erased_words(value, country), public.phone_words(value, country),
                    public.phone_words(value, country, true)]) f
  where f <> ''
$$;

-- 0026's is_erased, in each form: whether any run of the value's words is a value erased from this listing.
create or replace function public.is_erased(listing uuid, value text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.erased_details e,
         unnest(public.erased_forms(value, public.erasure_country(listing))) f,
         lateral (select string_to_array(f, ' ') as w) x,
         lateral generate_series(1, cardinality(x.w) - e.words + 1) i
    where e.shop_id = listing
      and e.value_hash = public.erased_hash(array_to_string(x.w[i:i + e.words - 1], ' ')))
$$;

-- erased_pattern (0026), or the value's international form: a number with + or 00 and its calling code, (0) or its
-- trunk prefix, or neither (NANP and Luxembourg write national numbers without one). Null for a value without words.
create function public.erased_patterns(value text, country text) returns text
language sql stable set search_path = '' as $$
  select '(?:' || public.erased_pattern(value, country) || ')|(?:(?<![[:alnum:]])' || string_agg(
           case when k.calling_code is null then regexp_replace(u.t, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g')
                else '(?:(?:\+|00)?'
                     || regexp_replace(k.calling_code, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g')
                     || coalesce('(?:[^[:alnum:]]*\('
                                 || regexp_replace(k.trunk_prefix, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g')
                                 || '\))?|'
                                 || regexp_replace(k.trunk_prefix, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g'), '')
                     || ')?[^[:alnum:]]*'
                     || regexp_replace(substr(u.t, length(k.calling_code) + 1), '([0-9])(?=[0-9])',
                                       '\1[^[:alnum:]]*', 'g') end,
           '[^[:alnum:]]+' order by u.n) || '(?![[:alnum:]]))'
  from unnest(string_to_array(public.phone_words(value, country), ' ')) with ordinality u(t, n)
  left join lateral (
    select c.calling_code, c.trunk_prefix from public.countries c
    where u.t ~ '^[0-9]{8,}$' and u.t like c.calling_code || '%'
    order by length(c.calling_code) desc limit 1) k on true
  where u.t <> ''
$$;

-- 0027's erase_detail: each erased value's forms are recorded, and its text is found with erased_patterns.
create or replace function public.erase_detail(listing uuid, detail public.report_field, report uuid, actor uuid,
                                    replacement text, erase text, why text, memo text, coarsen boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  old text;
  new_value text := nullif(trim(replacement), '');
  erased text[];
  value text;
  pattern text;
  place_country text := public.erasure_country(listing); -- not `country`: places has a column of that name
  business text;
  changed boolean := false;
begin
  if detail not in ('public_email', 'public_phone', 'description', 'other')
     or (coalesce(coarsen, false) and detail <> 'other') then
    raise exception 'value' using errcode = '22023';
  end if;
  if detail = 'other' then
    new_value := null; -- no replacement text for other personal data
  end if;
  select case detail when 'public_email' then s.public_email when 'public_phone' then s.public_phone
                     when 'description' then s.description else '' end,
         concat_ws(' ', s.name, s.website)
  into old, business from public.shops s where s.id = listing for update;
  if old is null then -- removed meanwhile: the value the listing showed last
    select v.before into old from public.shop_revisions v
    where v.shop_id = listing and v.field = detail and v.before is not null and v.before !~ '^\[removed'
    order by v.created_at desc limit 1;
  end if;
  if old is null then
    raise exception 'empty' using errcode = '22023';
  end if;
  if detail in ('description', 'other') then
    -- The personal data the editor names, one per line (up to 10). The description's must be in the old text and none
    -- in the new one; other personal data may be anywhere, or not on the listing yet (it is then only blocked).
    select coalesce(array_agg(distinct trim(l)), '{}') into erased
    from regexp_split_to_table(coalesce(erase, ''), '\n') l where public.erased_words(l, place_country) <> '';
    if cardinality(erased) > 10 or (detail = 'description' and cardinality(erased) = 0)
       or (detail = 'other' and cardinality(erased) = 0 and not coalesce(coarsen, false))
       or char_length(new_value) > 1000 or exists (
      select from unnest(erased) e
      where char_length(e) > 200
         or (detail = 'description'
             and (strpos(' ' || public.erased_words(old, place_country) || ' ', ' ' || public.erased_words(e, place_country) || ' ') = 0
                  or strpos(' ' || public.erased_words(coalesce(new_value, ''), place_country) || ' ',
                            ' ' || public.erased_words(e, place_country) || ' ') > 0))
    ) then
      raise exception 'value' using errcode = '22023';
    end if;
    -- Specific enough not to block ordinary words: two words, a word of six letters or more, or a number of six
    -- digits or more.
    if exists (select from unnest(erased) e
               where public.erased_words(e, place_country) !~ ' '
                 and public.erased_words(e, place_country) !~ '^([^0-9]{6,}|[0-9]{6,})$') then
      raise exception 'vague' using errcode = '22023';
    end if;
    -- The business's name and website, its place's names and the specialties' names are not a person's detail (D-052):
    -- changed separately, never blocked by a privacy request.
    if exists (
      select from unnest(erased) e
      where business ~* public.erased_patterns(e, place_country)
         or exists (select from public.taxonomy_terms t, unnest(array[t.label] || t.aliases_nl || t.aliases_fr) name
                    where public.erased_words(name, place_country) = public.erased_words(e, place_country))
         or exists (select from public.places p,
                           unnest(array[p.name_en, p.name_nl, p.name_fr, p.name_de] || p.aliases) name
                    where name is not null
                      and public.erased_words(name, place_country) = public.erased_words(e, place_country))
    ) then
      raise exception 'business_field' using errcode = '22023';
    end if;
  elsif public.erased_words(old, place_country) = '' then
    raise exception 'value' using errcode = '22023'; -- nothing to recognise it by
  else
    erased := array[old];
    new_value := null;
  end if;
  if exists (select from unnest(erased) e
             where concat_ws(' ', why, memo) ~* public.erased_patterns(e, place_country)) then
    raise exception 'names_detail' using errcode = '22023';
  end if;
  -- Each of the value's forms (erased_forms), so it is found however it is written later.
  insert into public.erased_details (shop_id, field, value_hash, words, report_id)
  select listing, detail, public.erased_hash(f), cardinality(string_to_array(f, ' ')), report
  from unnest(erased) e, unnest(public.erased_forms(e, place_country)) f
  on conflict do nothing;
  update public.shops s set
    public_email = case when detail = 'public_email' then null else s.public_email end,
    public_phone = case when detail = 'public_phone' then null else s.public_phone end,
    description = case when detail = 'description' then new_value else s.description end,
    updated_at = now()
  where s.id = listing and detail <> 'other';
  changed := detail <> 'other';
  -- Named values the listing shows as its public email or phone go too, each with its revision.
  update public.shops s set public_email = null, updated_at = now()
  where s.id = listing and public.is_erased(listing, s.public_email);
  if found then
    changed := true;
    insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
    values (listing, 'public_email', '[removed on request]', null, report, actor);
  end if;
  update public.shops s set public_phone = null, updated_at = now()
  where s.id = listing and public.is_erased(listing, s.public_phone);
  if found then
    changed := true;
    insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
    values (listing, 'public_phone', '[removed on request]', null, report, actor);
  end if;
  -- A home address: the stored point is deleted and an exact listing shows its town (a hidden one stays hidden); the
  -- listing is marked so no point comes back without an editor.
  if coalesce(coarsen, false) then
    update public.shops s
    set location = null,
        location_precision = case when s.location_precision = 'exact' then 'city' else s.location_precision end,
        location_withheld_at = now(), updated_at = now()
    where s.id = listing;
    changed := true;
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'privacy.erased',
          jsonb_build_object('report', report, 'shop', listing, 'field', detail, 'named', cardinality(erased),
                             'town_only', coalesce(coarsen, false)));
  -- Waiting proposals and corrections that carry the value are rejected with the editor's reason.
  with dropped as (
    update public.reports x
    set status = 'rejected', decided_at = now(), decided_by = actor, decision_reason = why
    where x.shop_id = listing and x.kind = 'correction' and x.status = 'pending'
      and public.is_erased(listing, x.suggested_value)
    returning x.id, x.owner_id
  )
  insert into public.audit_events (actor, action, details)
  select actor::text, 'report.rejected',
         jsonb_build_object('report', d.id, 'shop', listing, 'kind', 'correction', 'field', detail,
                            'owner', d.owner_id is not null, 'applied', false, 'erased', true, 'with', report)
  from dropped d;
  -- The value leaves the listing's other text and every copy the app keeps of its history.
  foreach value in array erased loop
    pattern := public.erased_patterns(value, place_country);
    continue when pattern is null;
    update public.shops s
    set description = regexp_replace(s.description, pattern, '[removed on request]', 'gi'),
        status_reason = regexp_replace(s.status_reason, pattern, '[removed on request]', 'gi'),
        aliases = array(select a from unnest(s.aliases) a where a !~* pattern)
    where s.id = listing
      and (s.description ~* pattern or s.status_reason ~* pattern
           or exists (select from unnest(s.aliases) a where a ~* pattern));
    changed := changed or found;
    update public.shop_revisions v
    set before = regexp_replace(v.before, pattern, '[removed on request]', 'gi'),
        after = regexp_replace(v.after, pattern, '[removed on request]', 'gi')
    where v.shop_id = listing and (v.before ~* pattern or v.after ~* pattern);
    update public.reports x
    set evidence_url = case when x.evidence_url::text ~* pattern then null else x.evidence_url end,
        details = left(regexp_replace(x.details, pattern, '[removed on request]', 'gi'), 1000),
        suggested_value = left(regexp_replace(x.suggested_value, pattern, '[removed on request]', 'gi'), 500),
        decision_reason = regexp_replace(x.decision_reason, pattern, '[removed on request]', 'gi'),
        internal_note = left(regexp_replace(x.internal_note, pattern, '[removed on request]', 'gi'), 2000)
    where x.shop_id = listing
      and (x.details ~* pattern or x.suggested_value ~* pattern or x.decision_reason ~* pattern
           or x.internal_note ~* pattern or x.evidence_url::text ~* pattern);
    update public.claims c
    set notes = left(regexp_replace(c.notes, pattern, '[removed on request]', 'gi'), 600),
        decision_reason = regexp_replace(c.decision_reason, pattern, '[removed on request]', 'gi'),
        internal_note = left(regexp_replace(c.internal_note, pattern, '[removed on request]', 'gi'), 2000),
        override_reason = regexp_replace(c.override_reason, pattern, '[removed on request]', 'gi')
    where c.shop_id = listing
      and (c.notes ~* pattern or c.decision_reason ~* pattern or c.internal_note ~* pattern
           or c.override_reason ~* pattern);
    update public.submissions n
    set identification = left(regexp_replace(n.identification, pattern, '[removed on request]', 'gi'), 1000),
        context = left(regexp_replace(n.context, pattern, '[removed on request]', 'gi'), 2000),
        decision_reason = regexp_replace(n.decision_reason, pattern, '[removed on request]', 'gi'),
        internal_note = left(regexp_replace(n.internal_note, pattern, '[removed on request]', 'gi'), 2000)
    where listing in (n.shop_id, n.hinted_shop_id, n.possible_duplicate_of)
      and (n.identification ~* pattern or n.context ~* pattern or n.decision_reason ~* pattern
           or n.internal_note ~* pattern);
    update public.audit_events a
    set details = jsonb_set(a.details, '{reason}',
                            to_jsonb(regexp_replace(a.details ->> 'reason', pattern, '[removed on request]', 'gi')))
    where a.details ->> 'shop' = listing::text and a.details ->> 'reason' ~* pattern;
  end loop;
  insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
  values (listing, detail, '[removed on request]', new_value, report, actor);
  return changed;
end
$$;


grant create on schema public to report_reviewer;
alter function public.phone_words(text, text, boolean) owner to report_reviewer;
alter function public.erased_forms(text, text) owner to report_reviewer;
alter function public.erased_patterns(text, text) owner to report_reviewer;
revoke create on schema public from report_reviewer;

-- 0024's owner_shops, with the listing's country (its code and name), so the owner's form reads a phone number there.
create policy "owner editor reads places" on public.places for select to owner_editor using (true);
grant select (id, country) on public.places to owner_editor;
create policy "owner editor reads country names" on public.countries for select to owner_editor using (true);
grant select (code, name_en) on public.countries to owner_editor;
grant select (place_id) on public.shops to owner_editor;
drop function public.owner_shops(uuid, text);
create function public.owner_shops(actor uuid, session_token text)
returns table (id uuid, slug text, name text, listing_status public.listing_status, last_owner_update_at date,
               owner_confirmed_at date,
               description text, website text, public_email text, public_phone text, contact_held text[],
               pending jsonb, country text, country_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  return query
    select s.id, s.slug, s.name, s.listing_status, s.last_owner_update_at, s.owner_confirmed_at, s.description, s.website,
           case when s.contact_permission_on is not null and s.contact_source is not null then s.public_email end,
           case when s.contact_permission_on is not null and s.contact_source is not null then s.public_phone end,
           array_remove(array[
             case when s.public_email is not null and (s.contact_permission_on is null
                       or s.contact_source is distinct from 'self_report') then 'public_email' end,
             case when s.public_phone is not null and (s.contact_permission_on is null
                       or s.contact_source is distinct from 'self_report') then 'public_phone' end
           ], null),
           coalesce((select jsonb_object_agg(r.field, r.suggested_value) from public.reports r
                     where r.shop_id = s.id and r.owner_id = actor and r.status = 'pending'
                       and r.field is not null), '{}'::jsonb),
           p.country, k.name_en
    from public.shops s
    join public.shop_memberships m on m.shop_id = s.id and m.user_id = actor
    join public.places p on p.id = s.place_id
    join public.countries k on k.code = p.country
    order by s.name, s.id;
end
$$;

grant create on schema public to owner_editor;
alter function public.owner_shops(uuid, text) owner to owner_editor;
revoke create on schema public from owner_editor;
grant execute on function public.owner_shops(uuid, text) to atlas_app;
