-- Geo-expansion ticket 07 (ADR-0012 §5, §9; D-084 §9; FR-006, FR-011): shop names in Greek and Cyrillic are found and
-- order as letters, and every new slug is readable ASCII.
--
-- * `fold_text` (0022) also keeps Greek and Cyrillic letters, without their accents (tonos; the breve of "й", as
--   place_key folds it) and with the final sigma as σ. A name without them folds by 0022's own expression, so order,
--   cursors and duplicate keys do not move (db/tests/fold_text.test.sql). Computed at query time: no row changes and
--   nothing is rewritten.
-- * `slug_base(name)`: the ASCII words of a new slug. Latin accents go by unaccent (so "Łódź" is `lodz`; a nomination's
--   slug dropped the ł), Greek and Cyrillic are transliterated. decide_nomination (0012), rename_listing_0030 (0030's
--   rename_listing) and import_apply (0056) use it; only that line of each changes. Existing slugs are never rewritten.
--
-- `create or replace` keeps each function's owner and grants.
--
-- Rollback, in a new migration: recreate 0022's fold_text, 0012's decide_nomination, 0030's rename_listing (as
-- rename_listing_0030) and 0056's import_apply, then drop function slug_base. Cursors made meanwhile on a Greek or
-- Cyrillic name read as none.

create or replace function public.fold_text(name text) returns text
language sql stable parallel safe set search_path = '' as $$
  select trim(case
    -- No Greek or Cyrillic character (U+0370-052F, U+1F00-1FFF): 0022's expression, unchanged.
    when name !~ '[Ͱ-ԯἀ-῿]' then
      regexp_replace(lower(extensions.unaccent('extensions.unaccent', name)), '[^a-z0-9]+', ' ', 'g')
    else
      regexp_replace(
        translate(
          regexp_replace(
            normalize(lower(extensions.unaccent('extensions.unaccent', name) collate pg_catalog.pg_unicode_fast), nfd),
            '[̀-ͯ҃-҉]', '', 'g'),
          'ς', 'σ'),
        '[^a-z0-9α-ωа-ԯ]+', ' ', 'g')
  end)
$$;

-- The ASCII words of a new slug, hyphenated, at most 60 characters; 'shop' when none are left. Greek and Cyrillic are
-- transliterated letter by letter: Greek after ELOT 743 (ου, αυ and ευ kept as ou, au, eu), Cyrillic after Bulgaria's
-- streamlined system, with the Ukrainian, Serbian and Macedonian letters.
-- ponytail: one table for every Cyrillic language; a language per shop if editors ever need Ukrainian г as h.
create function public.slug_base(name text) returns text
language sql stable parallel safe set search_path = '' as $$
  select coalesce(nullif(trim(both '-' from left(trim(both '-' from regexp_replace(
    (select string_agg(coalesce(
        '{"α":"a","β":"v","γ":"g","δ":"d","ε":"e","ζ":"z","η":"i","θ":"th","ι":"i","κ":"k","λ":"l","μ":"m","ν":"n",
          "ξ":"x","ο":"o","π":"p","ρ":"r","σ":"s","ς":"s","τ":"t","υ":"y","φ":"f","χ":"ch","ψ":"ps","ω":"o",
          "а":"a","б":"b","в":"v","г":"g","ґ":"g","д":"d","ђ":"dj","ѓ":"gj","е":"e","є":"ye","ж":"zh","з":"z",
          "ѕ":"dz","и":"i","і":"i","ї":"yi","й":"y","ј":"j","к":"k","л":"l","љ":"lj","м":"m","н":"n","њ":"nj",
          "о":"o","п":"p","р":"r","с":"s","т":"t","ћ":"c","ќ":"kj","у":"u","ў":"u","ф":"f","х":"h","ц":"ts",
          "ч":"ch","џ":"dz","ш":"sh","щ":"sht","ъ":"a","ы":"y","ь":"y","э":"e","ю":"yu","я":"ya"}'::jsonb ->> l.ch,
        l.ch), '' order by l.n)
     from unnest(string_to_array(
       replace(replace(replace(
         lower(extensions.unaccent('extensions.unaccent', normalize(name, nfc)) collate pg_catalog.pg_unicode_fast),
         'ου', 'ou'), 'αυ', 'au'), 'ευ', 'eu'), null)) with ordinality as l(ch, n)),
    '[^a-z0-9]+', '-', 'g')), 60)), ''), 'shop')
$$;
-- The three functions that make a slug run as these roles (0012, 0030, 0034).
grant execute on function public.slug_base(text) to nomination_reviewer, listing_curator, catalogue_importer;

-- 0012's decide_nomination: the slug from slug_base(shop_name), not from the nomination's name_key.
create or replace function public.decide_nomination(actor uuid, session_token text, submission uuid,
                                         decision public.submission_status, reason text, note text)
returns table (outcome text, shop uuid, notify text)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  memo text := nullif(trim(note), '');
  nominated record;
  base text;
  candidate text;
  n integer := 1;
  created uuid;
begin
  perform public.check_listing_staff(actor, session_token);
  if decision is null or decision not in ('approved', 'rejected') or char_length(memo) > 2000 then
    raise exception 'decision' using errcode = '22023';
  end if;
  select s.shop_name, s.place_id, s.website into nominated
  from public.submissions s where s.id = submission and s.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::uuid, null::text;
    return;
  end if;
  if decision = 'approved' then
    base := public.slug_base(nominated.shop_name);
    candidate := base;
    loop
      -- Taken now, or by an approval committing at the same moment: try the next number.
      if not exists (select from public.shops l where l.slug = candidate) then
        begin
          insert into public.shops (slug, name, place_id, website, location_precision, listing_status)
          values (candidate, nominated.shop_name, nominated.place_id, nominated.website, 'city', 'draft')
          returning id into created;
          exit;
        exception when unique_violation then
          null;
        end;
      end if;
      n := n + 1;
      candidate := base || '-' || n;
    end loop;
  end if;
  update public.submissions s
  set status = decision, decided_at = now(), decided_by = actor, decision_reason = why, internal_note = memo,
      shop_id = created
  where s.id = submission;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'submission.' || decision::text,
          jsonb_build_object('submission', submission, 'shop', created, 'reason', why, 'noted', memo is not null));
  return query select 'done', created,
    case when decision = 'rejected' then (
      select c.email from public.consents c
      where c.submission_id = submission and c.purpose = 'nomination_updates' limit 1
    ) end;
end
$$;

-- 0030's rename_listing (0042 renamed it): the slug from slug_base.
create or replace function public.rename_listing_0030(actor uuid, session_token text, shop uuid, seen_slug text, new_name text,
                                      reason text)
returns table (outcome text, slug text)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  wanted text := trim(new_name);
  listing record;
  base text;
  candidate text;
  n integer := 1;
begin
  perform public.check_listing_staff(actor, session_token);
  if wanted is null or char_length(wanted) not between 2 and 120 then
    raise exception 'name' using errcode = '22023';
  end if;
  select s.slug, s.name, s.archived_at, s.catalogue_number into listing from public.shops s where s.id = shop for update;
  if not found or listing.slug <> seen_slug then
    return query select 'conflict', null::text;
    return;
  end if;
  if listing.archived_at is not null then
    raise exception 'archived' using errcode = '22023';
  end if;
  base := public.slug_base(wanted); -- as a nomination's slug
  candidate := base;
  loop
    exit when candidate = listing.slug; -- the same slug: only the name changes
    begin
      delete from public.shop_slugs h where h.slug = candidate and h.shop_id = shop;
      if listing.catalogue_number is not null then
        insert into public.shop_slugs (slug, shop_id) values (listing.slug, shop);
      end if;
      update public.shops s set slug = candidate where s.id = shop;
      exit;
    exception when unique_violation then
      null; -- another listing has or had it: try the next number
    end;
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  update public.shops s set name = wanted, updated_at = now() where s.id = shop;
  if wanted <> listing.name then
    insert into public.shop_revisions (shop_id, field, before, after, actor)
    values (shop, 'name', listing.name, wanted, actor);
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.renamed',
          jsonb_build_object('shop', shop, 'from', listing.slug, 'to', candidate, 'reason', why));
  return query select 'done', candidate;
end
$$;

-- 0056's import_apply: the slug from slug_base.
create or replace function public.import_apply(actor uuid, session_token text, source jsonb, file_sha256 text, rows jsonb,
                                    decisions jsonb, request_key text)
returns table (batch uuid, created integer, skipped jsonb, repeated boolean, rolled_back boolean)
language plpgsql security definer set search_path = '' as $$
declare
  src uuid;
  made uuid;
  r record;
  why text;
  decision jsonb;
  seen text;
  base text;
  candidate text;
  k integer;
  shop uuid;
  done integer := 0;
  -- The rows skipped and why, gathered as arrays (appending to one jsonb value copies it each time).
  skipped_n integer[] := '{}';
  skipped_why text[] := '{}';
  passed jsonb;
  captured date;
  kept jsonb := '{}';
  earlier record;
begin
  perform public.check_listing_staff(actor, session_token);
  if coalesce(file_sha256, '') !~ '^[0-9a-f]{64}$' or coalesce(request_key, '') !~ '^[0-9a-f]{64}$'
     or jsonb_typeof(rows) <> 'array' or jsonb_typeof(decisions) <> 'object'
     or jsonb_array_length(rows) not between 1 and 5000
     or coalesce(source ->> 'type', '') not in ('manual', 'shop_website', 'self_report', 'other')
     or char_length(trim(coalesce(source ->> 'name', ''))) not between 2 and 200
     or char_length(trim(coalesce(source ->> 'licence', ''))) not between 2 and 200
     or char_length(trim(coalesce(source ->> 'acquisition', ''))) not between 3 and 500
     or char_length(trim(coalesce(source ->> 'attribution', ''))) not between 2 and 500
     or char_length(trim(coalesce(source ->> 'allowedUse', ''))) not between 10 and 2000
     or coalesce(source ->> 'captured', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'import' using errcode = '22023';
  end if;
  captured := (source ->> 'captured')::date;
  -- Today at UTC+3, the latest time in the rollout (ADR-0012 §1): not only in Belgium, and never a day ahead of it for
  -- more than the hours between them (0056; lib/imports/rows.ts latestToday).
  if captured > ((now() at time zone 'UTC') + interval '3 hours')::date then
    raise exception 'import' using errcode = '22023';
  end if;
  -- One approval at a time: a second batch sees the first one's drafts as possible duplicates.
  perform pg_advisory_xact_lock(hashtext('public.import_apply'));
  select b.id, b.created, b.skipped, b.rolled_back_at is not null as gone into earlier
  from public.import_batches b where b.request_key = import_apply.request_key;
  if found then
    return query select earlier.id, earlier.created, earlier.skipped, true, earlier.gone;
    return;
  end if;
  insert into public.sources (source_type, name, origin_url, license, attribution, captured_at, acquisition_method,
                              allowed_use)
  values ((source ->> 'type')::public.source_type, trim(source ->> 'name'), nullif(trim(source ->> 'url'), ''),
          trim(source ->> 'licence'), trim(source ->> 'attribution'), captured, trim(source ->> 'acquisition'),
          trim(source ->> 'allowedUse'))
  returning id into src;
  insert into public.import_batches (source_id, file_sha256, created_by, request_key)
  values (src, file_sha256, actor, request_key) returning id into made;
  for r in
    select x.value as input, c.n, c.candidates, c.postal_ok, c.point_problem, c.refused, p.id as place,
           coalesce(f.matches, '[]') as matches
    from jsonb_array_elements(rows) x
    join public.import_check(actor, session_token, rows) c on c.n = (x.value ->> 'n')::integer
    left join public.import_file_matches(actor, session_token, rows) f on f.n = c.n
    left join public.places p on p.slug = x.value ->> 'place'
    order by c.n
  loop
    decision := decisions -> (r.n::text);
    seen := (select left(encode(sha256(convert_to(string_agg(v, ',' order by v collate "C"), 'UTF8')), 'hex'), 16)
             from (select e ->> 'id' as v from jsonb_array_elements(r.candidates) e
                   union all select 'row:' || (e ->> 'n') from jsonb_array_elements(r.matches) e) s);
    why := case when r.place is null or coalesce(trim(r.input ->> 'name'), '') = '' then 'place'
                when r.postal_ok is false then 'postal'
                when r.point_problem is not null then 'point'
                when jsonb_array_length(r.refused) > 0 then 'refused'
                -- D-068: it may be a listing removed at someone's request: an admin's review of that listing comes first,
                -- unless the editor says it is a different business.
                when decision ->> 'choice' is distinct from 'business'
                     and exists (select from jsonb_array_elements(r.candidates) x
                                 where public.privacy_lock((x ->> 'id')::uuid) = 'removed') then 'privacy_removed'
                when decision ->> 'choice' = 'skip' then 'duplicate'
                when seen is not null and coalesce(decision ->> 'choice', '') not in ('location', 'business')
                  then 'duplicate'
                when seen is not null and decision ->> 'seen' is distinct from seen then 'stale'
           end;
    if why is not null then
      skipped_n := skipped_n || r.n;
      skipped_why := skipped_why || why;
      continue;
    end if;
    if seen is not null then
      kept := kept || jsonb_build_object(r.n::text, decision);
    end if;
    -- The slug as a nomination's, a number on when taken, now or before (0030's triggers).
    base := public.slug_base(r.input ->> 'name');
    candidate := base;
    k := 1;
    loop
      -- Taken now or before (0030's past slugs): try the next number without opening a subtransaction.
      -- ponytail: rows that share a name probe -2, -3 … each time (1,000 alike: about 2 s); keep a per-name counter if
      -- such files are real.
      if not exists (select from public.shops l where l.slug = candidate)
         and not exists (select from public.shop_slugs h where h.slug = candidate) then
      begin
        -- No email or phone until D-064's conditions are met (a recorded purpose and review date per batch).
        insert into public.shops (slug, name, place_id, postal_code, location, location_precision, website,
                                  description, listing_status, import_batch_id, import_row)
        values (candidate, trim(r.input ->> 'name'), r.place, nullif(r.input ->> 'postal_code', ''),
                case when r.input ->> 'lng' is not null and r.input ->> 'lat' is not null
                     then extensions.st_point((r.input ->> 'lng')::double precision,
                                              (r.input ->> 'lat')::double precision, 4326)::extensions.geography end,
                case when r.input ->> 'lng' is not null then 'exact' else 'city' end::public.location_precision,
                nullif(r.input ->> 'website', ''), nullif(r.input ->> 'description', ''), 'draft', made, r.n)
        returning id into shop;
        exit;
      exception when unique_violation then
        null; -- taken by an approval committing at the same moment
      end;
      end if;
      k := k + 1;
      candidate := base || '-' || k;
    end loop;
    insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
    select shop, t.id, (c ->> 'provision')::public.provision, 'imported', src, captured
    from jsonb_array_elements(coalesce(r.input -> 'capabilities', '[]')) c
    join public.taxonomy_terms t on t.id = c ->> 'term' and t.active;
    done := done + 1;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('n', x.n, 'reason', x.why) order by x.n), '[]') into passed
  from unnest(skipped_n, skipped_why) as x(n, why);
  update public.import_batches set created = done, skipped = passed, decisions = kept where id = made;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'import.applied',
          jsonb_build_object('batch', made, 'source', src, 'created', done, 'skipped', jsonb_array_length(passed),
                             'decided', (select count(*) from jsonb_object_keys(kept))));
  return query select made, done, passed, false, false;
end
$$;
