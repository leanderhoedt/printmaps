-- Ticket 09 (FR-014, FR-015, FR-019, FR-042; docs/03 shops; COMPONENT-STATES §4 masthead): what the public profile adds.
-- * catalogue_number: the masthead's "No. 001", a stable public number given when a listing is first published, so
--   drafts never take one and the numbers say nothing about listings that were never public (FR-019). It is identity
--   only, never a ranking input (the ranking source does not read it). A listing removed later keeps its number.
-- * Contact details need permission and provenance (docs/03): `contact_permission_on` (when the shop allowed public
--   display) and `contact_source`. The projection shows `public_email` and `public_phone` only when both are set.
-- * public_shops gains place_slug (the breadcrumb's Explore link), country (the address and the JSON-LD) and
--   catalogue_number, appended so existing readers are unaffected.
-- Rollback: recreate public_shops with the walking-skeleton definition (`create or replace` cannot drop columns: drop
-- and recreate it, owner projection_reader, select granted to anon and authenticated), `drop trigger
-- shops_catalogue_number on public.shops; drop function public.assign_catalogue_number(); revoke select
-- (catalogue_number, contact_permission_on, contact_source) on public.shops from projection_reader; alter table
-- public.shops drop column catalogue_number, drop column contact_permission_on, drop column contact_source; drop
-- sequence public.shops_catalogue_number_seq;`.

create sequence public.shops_catalogue_number_seq as integer;
alter table public.shops
  add column catalogue_number integer unique,
  add column contact_permission_on date,
  add column contact_source public.source_type;

create function public.assign_catalogue_number() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.listing_status = 'published' and new.catalogue_number is null then
    new.catalogue_number := nextval('public.shops_catalogue_number_seq');
  end if;
  return new;
end
$$;
revoke execute on function public.assign_catalogue_number() from public, anon, authenticated, service_role;
create trigger shops_catalogue_number before insert or update of listing_status on public.shops
  for each row execute function public.assign_catalogue_number();
-- Listings already published get their numbers in the order they were created.
update public.shops s set catalogue_number = n.number
from (select id, row_number() over (order by created_at, id) as number
      from public.shops where listing_status = 'published') n
where s.id = n.id;
select setval('public.shops_catalogue_number_seq', coalesce(max(catalogue_number), 0) + 1, false) from public.shops;

grant select (catalogue_number, contact_permission_on, contact_source) on public.shops to projection_reader;

create or replace view public.public_shops with (security_barrier = true) as
select s.id, s.slug, s.name, p.name_en as place_name, s.postal_code, s.location_precision, s.website,
       case when s.contact_permission_on is not null and s.contact_source is not null then s.public_email end
         as public_email,
       case when s.contact_permission_on is not null and s.contact_source is not null then s.public_phone end
         as public_phone,
       s.description, s.claim_status, s.claimed_at, s.last_checked_at, s.last_owner_update_at, s.is_demo,
       p.slug as place_slug, p.country, s.catalogue_number
from public.shops s
join public.places p on p.id = s.place_id
where s.listing_status = 'published';
