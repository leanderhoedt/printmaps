-- Ticket 54 (FR-016; docs/03 "Expired media rights"; docs/05 copyright takedown; TEST-SEAMS D23): the images a public
-- profile may show. Every public render path asks these two functions, never media_assets: the profile
-- (public_shop_media) and the route that serves the files (public_media_file, app/media/[file]/route.ts), which asks
-- on each request, so a takedown (media_withdraw) stops delivery at once and caches hold an image no longer than
-- their lifetime. An image shows only when it is approved, its rights allow the profile (`allowed_uses` holds
-- 'profile'), its alt text, rights holder and licence are recorded, its listing is published, and none of its shown
-- text is a value the listing has erased since the approval (D-052, D-059).
-- - Security definer, owned by media_keeper (it reads media_assets and the listing's status, and calls is_erased):
--   atlas_public calls them, never the table or is_erased (no oracle for erased values; PostgreSQL checks the
--   functions a view calls against its caller, so a view cannot do this).
-- - The rights holder is returned only as the credit when no credit line was given; consent and file names never.
--
-- - An editor's takedown (media_take_down) deletes an approved record as media_withdraw does, audited apart as
--   `media.taken_down` (ids and kind only, as 0037's trail).
--
-- Rollback, in a new migration: drop the three functions and media_visible.

-- The visibility rule above, for one record.
create function public.media_visible(a public.media_assets) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.status = 'approved'
    and 'profile' = any (a.allowed_uses)
    -- An approval already requires these (media_decide); a row changed by hand must not slip through.
    and a.alt_text is not null and a.rights_holder is not null and a.licence is not null
    and exists (select from public.shops s where s.id = a.shop_id and s.listing_status = 'published')
    and not exists (select from unnest(array[a.alt_text, a.rights_holder, a.attribution]) v
                    where v is not null and public.is_erased(a.shop_id, v))
$$;

-- A published listing's profile images: logos first, then photos, oldest approval first.
create function public.public_shop_media(listing uuid)
returns table (id uuid, kind public.media_kind, object_key text, width integer, height integer, alt_text text,
               credit text, holder text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.kind, a.object_key, a.width, a.height, a.alt_text, a.attribution,
         case when a.attribution is null then a.rights_holder end
  from public.media_assets a
  where a.shop_id = listing and public.media_visible(a)
  order by a.kind, a.decided_at, a.id
  limit 12
$$;

-- The original's width of a shown image, by its stored name without the extension; no row when it may not show.
create function public.public_media_file(file_id text) returns integer
language sql stable security definer set search_path = '' as $$
  select a.width from public.media_assets a
  where a.object_key in (file_id || '.jpg', file_id || '.png', file_id || '.webp') and public.media_visible(a)
$$;

-- Staff only: takes an approved image down (its rights ended or are disputed). Returns what the app deletes; P0002 when
-- it is gone or not approved.
create function public.media_take_down(actor uuid, session_token text, media uuid)
returns table (object_key text, shop_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  a public.media_assets;
begin
  perform public.check_listing_staff(actor, session_token);
  select * into a from public.media_assets m where m.id = media and m.status = 'approved' for update;
  if not found then
    raise exception 'media' using errcode = 'P0002';
  end if;
  delete from public.media_assets m where m.id = media;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'media.taken_down', jsonb_build_object('media', media, 'shop', a.shop_id, 'kind', a.kind));
  return query select a.object_key, a.shop_id;
end
$$;

-- A new owner needs CREATE on the schema when the migrator is not a superuser (Neon), as 0037 does.
grant create on schema public to media_keeper;
alter function public.media_visible(public.media_assets) owner to media_keeper;
alter function public.public_shop_media(uuid) owner to media_keeper;
alter function public.public_media_file(text) owner to media_keeper;
alter function public.media_take_down(uuid, text, uuid) owner to media_keeper;
revoke create on schema public from media_keeper;
revoke execute on function public.media_visible(public.media_assets) from public;
revoke execute on function public.public_shop_media(uuid), public.public_media_file(text) from public;
grant execute on function public.public_shop_media(uuid), public.public_media_file(text) to atlas_public;
revoke execute on function public.media_take_down(uuid, text, uuid) from public;
grant execute on function public.media_take_down(uuid, text, uuid) to atlas_app;
