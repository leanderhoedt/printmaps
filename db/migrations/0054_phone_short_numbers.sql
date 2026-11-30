-- Geo-expansion ticket 06, review (D-086, ADR-0012 §7): a short national number is compared as a whole value only.
-- 0053 read a listing's own number without its calling code (the national form) at any length, so erasing Luxembourg's
-- +352 20 00 00 recorded the word 200000 and then refused and scrubbed "runs up to 200 000" and "20:00:00".
-- * phone_words: the national form drops the calling code only from a number whose national digits are 8 or more; a
--   shorter one keeps its international form. `exact`: the value is one number written as a phone number (digits,
--   spaces, + ( ) . / -), read as one at any length, so a field holding 20 00 00 is still the erased +352 20 00 00.
-- * erased_forms(value, country, exact): a new erasure records the three forms as before (legacy, international,
--   national); is_erased adds the exact forms of a value written as one number.
-- * erased_patterns: a number without its calling code or trunk prefix is found in text only when its national digits
--   are 8 or more (621 123 456); a shorter one needs either (+352 20 00 00, 0032 …).
-- * owner_shops returns the country's code only (the app names it), so owner_editor no longer reads `countries`.
-- Rollback, in a new migration: recreate 0053's phone_words, erased_forms, is_erased, erased_patterns (owner
-- report_reviewer) and owner_shops (owner owner_editor, grant to atlas_app), and the policy "owner editor reads country
-- names" with select (code, name_en) on countries for owner_editor. Recorded hashes stay.

drop function public.erased_forms(text, text);
drop function public.phone_words(text, text, boolean);

-- 0053's phone_words, with the two rules above.
create function public.phone_words(value text, country text, domestic boolean default false,
                                   exact boolean default false) returns text
language sql stable set search_path = '' as $$
  select case when value is not null then coalesce(string_agg(
           case when not p.phone then u.t
                when domestic and own.calling_code is not null and n.e164 like own.calling_code || '%'
                     and (length(n.e164) - length(own.calling_code) >= 8 or p.whole)
                  then substr(n.e164, length(own.calling_code) + 1)
                else n.e164 end, ' ' order by u.n), '') end
  -- erased_words' words, a + before digits kept apart as 00 (# marks it so a number before it is not joined to it).
  from unnest(string_to_array(trim(replace(regexp_replace(regexp_replace(
         regexp_replace(replace(lower(value), '#', ' '), '\+(?=[^[:alnum:]]*[0-9])', ' #00', 'g'),
         '[^[:alnum:]#]+', ' ', 'g'), '([0-9]) (?=[0-9])', '\1', 'g'), '#', '')), ' ')) with ordinality u(t, n)
  cross join lateral (
    select w.whole, u.t ~ '^[0-9]{8,}$' or (w.whole and u.t ~ '^[0-9]+$') as phone
    from (select exact and value ~ '^[[:space:]]*[+(]?[0-9][0-9 ()./-]*$' as whole) w) p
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

-- The forms a value is compared in: legacy, international and national words (empty ones left out); `exact`: also as
-- one number at any length, if it is written as one.
create function public.erased_forms(value text, country text, exact boolean default false) returns text[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct f), '{}')
  from unnest(array[public.erased_words(value, country), public.phone_words(value, country),
                    public.phone_words(value, country, true)]
              || case when exact then array[public.phone_words(value, country, false, true),
                                            public.phone_words(value, country, true, true)] else '{}' end) f
  where f <> ''
$$;

-- 0053's is_erased, with the exact forms.
create or replace function public.is_erased(listing uuid, value text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.erased_details e,
         unnest(public.erased_forms(value, public.erasure_country(listing), true)) f,
         lateral (select string_to_array(f, ' ') as w) x,
         lateral generate_series(1, cardinality(x.w) - e.words + 1) i
    where e.shop_id = listing
      and e.value_hash = public.erased_hash(array_to_string(x.w[i:i + e.words - 1], ' ')))
$$;

-- 0053's erased_patterns: the calling code or trunk prefix is optional only for 8 national digits or more.
create or replace function public.erased_patterns(value text, country text) returns text
language sql stable set search_path = '' as $$
  select '(?:' || public.erased_pattern(value, country) || ')|(?:(?<![[:alnum:]])' || string_agg(
           case when k.calling_code is null then regexp_replace(u.t, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g')
                else '(?:(?:\+|00)?'
                     || regexp_replace(k.calling_code, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g')
                     || coalesce('(?:[^[:alnum:]]*\('
                                 || regexp_replace(k.trunk_prefix, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g')
                                 || '\))?|'
                                 || regexp_replace(k.trunk_prefix, '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g'), '')
                     || ')' || case when length(u.t) - length(k.calling_code) >= 8 then '?' else '' end
                     || '[^[:alnum:]]*'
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

grant create on schema public to report_reviewer;
alter function public.phone_words(text, text, boolean, boolean) owner to report_reviewer;
alter function public.erased_forms(text, text, boolean) owner to report_reviewer;
revoke create on schema public from report_reviewer;

-- 0053's owner_shops, with the country's code only.
drop policy "owner editor reads country names" on public.countries;
revoke select (code, name_en) on public.countries from owner_editor;
drop function public.owner_shops(uuid, text);
create function public.owner_shops(actor uuid, session_token text)
returns table (id uuid, slug text, name text, listing_status public.listing_status, last_owner_update_at date,
               owner_confirmed_at date,
               description text, website text, public_email text, public_phone text, contact_held text[],
               pending jsonb, country text)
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
           p.country
    from public.shops s
    join public.shop_memberships m on m.shop_id = s.id and m.user_id = actor
    join public.places p on p.id = s.place_id
    order by s.name, s.id;
end
$$;

grant create on schema public to owner_editor;
alter function public.owner_shops(uuid, text) owner to owner_editor;
revoke create on schema public from owner_editor;
grant execute on function public.owner_shops(uuid, text) to atlas_app;
