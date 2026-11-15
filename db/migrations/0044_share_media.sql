-- Ticket 63 (FR-018 "with licensed shop logos only", FR-016 `allowed_uses`, FR-041; docs/04; TEST-SEAMS D23): the
-- images a shop's share images and the editors' social templates may show. As 0039's profile rule, with the share use in
-- place of the profile's: approved, `allowed_uses` holds 'share_assets', alt text, rights holder and licence recorded,
-- the listing published, and none of its shown text a value the listing has erased since the approval (D-052, D-059).
-- The renderers ask on every render and keep no copy (ADR-0011 as accepted 2026-11-15): a takedown or withdrawal leaves
-- the next render without the image.
-- - Security definer, owned by media_keeper, called by atlas_public, as 0039's functions are.
-- - The rights holder is returned only as the credit when no credit line was given; consent and file names never.
--
-- Rollback, in a new migration: drop the two functions.

create function public.media_shareable(a public.media_assets) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.status = 'approved'
    and 'share_assets' = any (a.allowed_uses)
    and a.alt_text is not null and a.rights_holder is not null and a.licence is not null
    and exists (select from public.shops s where s.id = a.shop_id and s.listing_status = 'published')
    and not exists (select from unnest(array[a.alt_text, a.rights_holder, a.attribution]) v
                    where v is not null and public.is_erased(a.shop_id, v))
$$;

-- A published listing's images allowed in share images: logos first, then photos, oldest approval first.
create function public.public_share_media(listing uuid)
returns table (id uuid, kind public.media_kind, object_key text, width integer, height integer, alt_text text,
               credit text, holder text)
language sql stable security definer set search_path = '' as $$
  select a.id, a.kind, a.object_key, a.width, a.height, a.alt_text, a.attribution,
         case when a.attribution is null then a.rights_holder end
  from public.media_assets a
  where a.shop_id = listing and public.media_shareable(a)
  order by a.kind, a.decided_at, a.id
  limit 12
$$;

grant create on schema public to media_keeper;
alter function public.media_shareable(public.media_assets) owner to media_keeper;
alter function public.public_share_media(uuid) owner to media_keeper;
revoke create on schema public from media_keeper;
revoke execute on function public.media_shareable(public.media_assets), public.public_share_media(uuid) from public;
grant execute on function public.public_share_media(uuid) to atlas_public;
