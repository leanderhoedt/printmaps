-- Ticket 50 (FR-016, FR-034, FR-051; docs/03 "Media"; docs/05 "File upload"; TEST-SEAMS S5, S9; D-052, D-059): logos
-- and photos an owner or an editor adds to a listing, private until an editor approves them.
-- - A file is checked and re-encoded by the app first (lib/media: its bytes name its type, JPEG, PNG, WebP or a still
--   GIF; size, pixel and animation limits; the derivative keeps no EXIF, GPS or other metadata). This table keeps what
--   the file is, who may use it where, and its moderation; the file itself is in the media store under `object_key`
--   (a fresh id, never the uploaded name), privately until approval copies it to the public area.
-- - Rights: who holds them, the licence declared, the credit line, consent evidence, and `allowed_uses` (profile,
--   share_assets, press); alt text. An approval refuses a record without alt text, holder, licence or a use
--   ('rights_incomplete'). A value erased from the listing (D-052, D-059) is refused in every text field and the file
--   name, as in owner edits.
-- - Owners add media to the listings they manage, editors (stepped up) to any listing but an import's draft (an import
--   rollback deletes those, D-063); an account adds 20 an hour at most, counted from the audit trail (a withdrawal
--   does not give one back), and the app asks before it decodes a file. Editors decide; an approval checks the
--   erased values again; a rejected record keeps the editor's reason, for staff only. Withdrawing deletes the record
--   (the app deletes the files).
-- - The personal-data export (FR-052.6) lists the images an account sent, with their rights details.
-- - Retention (FR-051, RETENTION.md): a record not approved 30 days after upload goes, with its file (media_purge, run
--   by the retention job in the transaction that deletes the files).
-- - The audit trail names ids, kinds and decisions, never a file name, a credit or a reason's words.
--
-- Rollback, in a new migration: drop the functions, the table, the two types, the index, the policies and grants
-- below and the media_keeper role; rename personal_data_export_0031 back (after dropping this file's wrapper) and
-- grant it to atlas_app again; delete the media store's files. Approved files already served stay wherever a cache kept them.

do $$
begin
  if not exists (select from pg_roles where rolname = 'media_keeper') then
    create role media_keeper nologin noinherit;
  end if;
end
$$;
grant media_keeper to current_user;

create type public.media_kind as enum ('logo', 'photo');
create type public.media_status as enum ('pending', 'approved', 'rejected');

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind public.media_kind not null,
  status public.media_status not null default 'pending',
  object_key text not null unique check (object_key ~ '^[0-9a-f-]{36}\.(jpg|png|webp)$'),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  bytes integer not null check (bytes between 1 and 4194304),
  width integer not null check (width between 1 and 8000),
  height integer not null check (height between 1 and 8000),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  file_name text not null check (char_length(file_name) between 1 and 120),
  alt_text text check (char_length(alt_text) between 3 and 300),
  rights_holder text check (char_length(rights_holder) between 2 and 200),
  licence text check (licence in ('own_work', 'licensed', 'permission')),
  attribution text check (char_length(attribution) between 2 and 200),
  consent text check (char_length(consent) between 3 and 500),
  allowed_uses text[] not null default '{}'
    check (allowed_uses <@ array['profile', 'share_assets', 'press'] and cardinality(allowed_uses) <= 3),
  uploaded_by uuid references auth."user" (id) on delete set null,
  uploaded_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  reason text check (char_length(reason) between 3 and 500)
);
create index media_assets_shop on public.media_assets (shop_id);
create index media_assets_pending on public.media_assets (uploaded_at) where status <> 'approved';
create index media_assets_uploader on public.media_assets (uploaded_by, uploaded_at);
alter table public.media_assets enable row level security;

create policy "media keeper keeps media" on public.media_assets for all to media_keeper using (true) with check (true);
grant select, insert, update, delete on public.media_assets to media_keeper;
create policy "media keeper reads listings" on public.shops for select to media_keeper using (true);
grant select (id, slug, name, import_batch_id, listing_status) on public.shops to media_keeper;
create policy "media keeper reads memberships" on public.shop_memberships for select to media_keeper using (true);
grant select (shop_id, user_id) on public.shop_memberships to media_keeper;
create policy "media keeper audits" on public.audit_events for insert to media_keeper with check (true);
grant insert (actor, action, details) on public.audit_events to media_keeper;
-- The hourly limit counts what an account added, from the trail.
create policy "media keeper counts additions" on public.audit_events for select to media_keeper
  using (action = 'media.added');
grant select (actor, action, at) on public.audit_events to media_keeper;
create index audit_events_media_added on public.audit_events (actor, at) where action = 'media.added';
grant execute on function public.is_erased(uuid, text), public.check_listing_staff(uuid, text),
  public.check_account_session(uuid, text), public.listing_reason(text) to media_keeper;
-- The purge: only what has expired, as each retention class (0023).
create policy "purger removes expired media" on public.media_assets for delete to retention_purger
  using (status <> 'approved' and uploaded_at <= now() - interval '30 days');
create policy "purger reads media" on public.media_assets for select to retention_purger using (true);
grant select (object_key, status, uploaded_at), delete on public.media_assets to retention_purger;

-- The caller may add media to `listing`: an account managing it with its live session, or a stepped-up editor.
create function public.check_media_writer(actor uuid, session_token text, listing uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select from public.shop_memberships m where m.user_id = actor and m.shop_id = listing) then
    perform public.check_account_session(actor, session_token);
  else
    perform public.check_listing_staff(actor, session_token);
  end if;
end
$$;

-- Whether the caller may add an image to `listing` now: 42501 for a caller who may not, 22023 'draft' for an import's
-- draft, 54000 'rate' past 20 an hour. The app asks first, before it decodes a file; media_add asks again.
create function public.media_upload_check(actor uuid, session_token text, listing uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_media_writer(actor, session_token, listing);
  if exists (select from public.shops s
             where s.id = listing and s.import_batch_id is not null and s.listing_status = 'draft') then
    raise exception 'draft' using errcode = '22023';
  end if;
  if (select count(*) from public.audit_events e
      where e.actor = media_upload_check.actor::text and e.action = 'media.added' and e.at > now() - interval '1 hour') >= 20 then
    raise exception 'rate' using errcode = '54000';
  end if;
end
$$;

-- Adds a checked file's record (see the header). Raises as media_upload_check, and 22023 'erased' for an erased
-- value, 'media' for a field the table refuses.
create function public.media_add(actor uuid, session_token text, listing uuid, kind public.media_kind, object_key text,
                                 content_type text, bytes integer, width integer, height integer, sha256 text,
                                 file_name text, alt_text text, rights_holder text, licence text, attribution text,
                                 consent text, allowed_uses text[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
  v text;
begin
  -- One addition at a time per account, so two at once cannot both pass the limit.
  perform pg_advisory_xact_lock(hashtext('public.media_add'), hashtext(actor::text));
  perform public.media_upload_check(actor, session_token, listing);
  foreach v in array array[file_name, alt_text, rights_holder, attribution, consent] loop
    if v is not null and public.is_erased(listing, v) then
      raise exception 'erased' using errcode = '22023';
    end if;
  end loop;
  begin
    insert into public.media_assets (shop_id, kind, object_key, content_type, bytes, width, height, sha256, file_name,
                                     alt_text, rights_holder, licence, attribution, consent, allowed_uses,
                                     uploaded_by)
    values (listing, kind, object_key, content_type, bytes, width, height, sha256, file_name, nullif(alt_text, ''),
            nullif(rights_holder, ''), nullif(licence, ''), nullif(attribution, ''), nullif(consent, ''),
            coalesce(allowed_uses, '{}'), actor)
    returning id into made;
  exception when check_violation or not_null_violation or unique_violation or invalid_text_representation then
    raise exception 'media' using errcode = '22023';
  end;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'media.added', jsonb_build_object('media', made, 'shop', listing, 'kind', kind));
  return made;
end
$$;

-- A listing's media for one who may add to it: what the owner's page shows (never the editor's reason).
create function public.listing_media(actor uuid, session_token text, listing uuid)
returns table (id uuid, kind public.media_kind, status public.media_status, file_name text, alt_text text,
               allowed_uses text[], uploaded_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_media_writer(actor, session_token, listing);
  return query
    select a.id, a.kind, a.status, a.file_name, a.alt_text, a.allowed_uses, a.uploaded_at, a.decided_at
    from public.media_assets a where a.shop_id = listing order by a.uploaded_at desc;
end
$$;

-- Staff only: the media waiting for a decision, oldest first, with their listing.
create function public.staff_media_queue(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_slug text, shop_name text, kind public.media_kind, content_type text,
               bytes integer, width integer, height integer, file_name text, alt_text text, rights_holder text,
               licence text, attribution text, consent text, allowed_uses text[], uploaded_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select a.id, s.id, s.slug, s.name, a.kind, a.content_type, a.bytes, a.width, a.height, a.file_name, a.alt_text,
           a.rights_holder, a.licence, a.attribution, a.consent, a.allowed_uses, a.uploaded_at
    from public.media_assets a join public.shops s on s.id = a.shop_id
    where a.status = 'pending'
    order by a.uploaded_at
    limit 200;
end
$$;

-- The stored file of a record, for staff, or for one who may add to its listing. P0002 when there is none.
create function public.media_file(actor uuid, session_token text, media uuid)
returns table (object_key text, content_type text, status public.media_status)
language plpgsql stable security definer set search_path = '' as $$
declare
  listing uuid;
begin
  select a.shop_id into listing from public.media_assets a where a.id = media;
  if not found then
    perform public.check_account_session(actor, session_token);
    raise exception 'media' using errcode = 'P0002';
  end if;
  perform public.check_media_writer(actor, session_token, listing);
  return query select a.object_key, a.content_type, a.status from public.media_assets a where a.id = media;
end
$$;

-- Staff only: approves or rejects a pending record. Raises 22023 'rights_incomplete' for an approval without alt text,
-- holder, licence or a use; 'erased' for an approval whose text now holds a value erased from the listing (an erasure
-- after the upload); 'reason' for a rejection without a reason of 3 to 500 characters; P0002 when the record is gone
-- or decided already. An approval keeps no reason. Returns what the app moves: the file, its listing.
create function public.media_decide(actor uuid, session_token text, media uuid, decision public.media_status,
                                    reason text)
returns table (object_key text, shop_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  a public.media_assets;
  why text;
begin
  perform public.check_listing_staff(actor, session_token);
  if decision not in ('approved', 'rejected') then
    raise exception 'decision' using errcode = '22023';
  end if;
  select * into a from public.media_assets m where m.id = media and m.status = 'pending' for update;
  if not found then
    raise exception 'media' using errcode = 'P0002';
  end if;
  if decision = 'approved' and (a.alt_text is null or a.rights_holder is null or a.licence is null
                                or cardinality(a.allowed_uses) = 0) then
    raise exception 'rights_incomplete' using errcode = '22023';
  end if;
  if decision = 'approved' and exists (
       select from unnest(array[a.file_name, a.alt_text, a.rights_holder, a.attribution, a.consent]) v
       where v is not null and public.is_erased(a.shop_id, v)) then
    raise exception 'erased' using errcode = '22023';
  end if;
  if decision = 'rejected' then
    why := public.listing_reason(reason); -- 3 to 500 characters
  end if;
  update public.media_assets m
  set status = decision, decided_by = actor, decided_at = now(), reason = why
  where m.id = media;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'media.' || decision::text,
          jsonb_build_object('media', media, 'shop', a.shop_id, 'kind', a.kind));
  return query select a.object_key, a.shop_id;
end
$$;

-- Withdraws a record, approved or not: staff, or one who manages its listing. Returns what the app deletes; P0002 when
-- it is gone.
create function public.media_withdraw(actor uuid, session_token text, media uuid)
returns table (object_key text, shop_id uuid, was_public boolean)
language plpgsql security definer set search_path = '' as $$
declare
  a public.media_assets;
begin
  select * into a from public.media_assets m where m.id = media for update;
  if not found then
    perform public.check_account_session(actor, session_token);
    raise exception 'media' using errcode = 'P0002';
  end if;
  perform public.check_media_writer(actor, session_token, a.shop_id);
  delete from public.media_assets m where m.id = media;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'media.withdrawn',
          jsonb_build_object('media', media, 'shop', a.shop_id, 'kind', a.kind, 'was', a.status));
  return query select a.object_key, a.shop_id, a.status = 'approved';
end
$$;

-- The retention job (FR-051): deletes the records not approved 30 days after upload, as of `at` (never later than
-- now), and returns their files for the job to delete in the same transaction.
create function public.media_purge(at timestamptz default now())
returns table (object_key text)
language plpgsql security definer set search_path = '' as $$
begin
  if at > now() then
    raise exception 'clock ahead' using errcode = '22023';
  end if;
  return query
    delete from public.media_assets a
    where a.status <> 'approved' and a.uploaded_at <= at - interval '30 days'
    returning a.object_key;
end
$$;

-- The personal-data export (FR-052.6): 0031's function, renamed, with the images the account sent added.
alter function public.personal_data_export(uuid, text, text) rename to personal_data_export_0031;
revoke execute on function public.personal_data_export_0031(uuid, text, text) from atlas_app;
create policy "data exporter reads media" on public.media_assets for select to data_exporter using (true);
grant select (shop_id, kind, status, file_name, alt_text, rights_holder, licence, attribution, consent, allowed_uses,
              uploaded_by, uploaded_at, decided_at) on public.media_assets to data_exporter;
create function public.personal_data_export(actor uuid, session_token text, address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  export jsonb := public.personal_data_export_0031(actor, session_token, address); -- checks the admin first
begin
  return export || jsonb_build_object('images_sent', coalesce((
    select jsonb_agg(jsonb_build_object('listing', s.name, 'kind', a.kind, 'status', a.status,
                                        'file_name', a.file_name, 'description', a.alt_text,
                                        'rights_holder', a.rights_holder, 'licence', a.licence,
                                        'credit', a.attribution, 'consent', a.consent, 'uses', a.allowed_uses,
                                        'sent_at', a.uploaded_at, 'decided_at', a.decided_at)
                     order by a.uploaded_at)
    from public.media_assets a join public.shops s on s.id = a.shop_id
    join auth."user" u on u.id = a.uploaded_by
    where lower(u.email) = lower(trim(address))), '[]'));
end
$$;

-- A new owner needs CREATE on the schema when the migrator is not a superuser (Neon), as 0025 does.
grant create on schema public to media_keeper, retention_purger, data_exporter;
alter function public.personal_data_export(uuid, text, text) owner to data_exporter;
alter function public.check_media_writer(uuid, text, uuid) owner to media_keeper;
alter function public.media_upload_check(uuid, text, uuid) owner to media_keeper;
alter function public.media_add(uuid, text, uuid, public.media_kind, text, text, integer, integer, integer, text, text,
                                text, text, text, text, text, text[]) owner to media_keeper;
alter function public.listing_media(uuid, text, uuid) owner to media_keeper;
alter function public.staff_media_queue(uuid, text) owner to media_keeper;
alter function public.media_file(uuid, text, uuid) owner to media_keeper;
alter function public.media_decide(uuid, text, uuid, public.media_status, text) owner to media_keeper;
alter function public.media_withdraw(uuid, text, uuid) owner to media_keeper;
alter function public.media_purge(timestamptz) owner to retention_purger;
revoke create on schema public from media_keeper, retention_purger, data_exporter;
grant execute on function public.personal_data_export(uuid, text, text) to atlas_app;
revoke execute on function public.check_media_writer(uuid, text, uuid) from public;
grant execute on function
  public.media_add(uuid, text, uuid, public.media_kind, text, text, integer, integer, integer, text, text, text, text,
                   text, text, text, text[]),
  public.media_upload_check(uuid, text, uuid), public.listing_media(uuid, text, uuid),
  public.staff_media_queue(uuid, text), public.media_file(uuid, text, uuid),
  public.media_decide(uuid, text, uuid, public.media_status, text), public.media_withdraw(uuid, text, uuid),
  public.media_purge(timestamptz)
  to atlas_app;
