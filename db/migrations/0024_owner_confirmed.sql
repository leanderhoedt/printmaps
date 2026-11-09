-- Ticket 94 (D-058, owner ruling of 2026-11-09): "Confirm details are current" records its own date, the owner-confirmed
-- date, and no longer moves the profile's "last owner update", which an approved owner edit alone sets (D-054, ticket
-- 93). Neither moves the last editorial review (`last_checked_at`), capability evidence (`shop_capabilities.confirmed_at`)
-- or source verification (`sources`). The confirmation stays the owner's own act: check_shop_owner first, an audit event
-- after (unchanged). The owner role may now write the new date only, not the owner-update date.
-- Rollback, in a new migration: recreate 0018's confirm_owner_details and 0019's owner_shops (their owners and grants),
-- 0001's public_shops, give owner_editor back update (last_owner_update_at), drop the column.

alter table public.shops add column owner_confirmed_at date;
grant select (owner_confirmed_at) on public.shops to projection_reader;
grant select (owner_confirmed_at), update (owner_confirmed_at) on public.shops to owner_editor;
revoke update (last_owner_update_at) on public.shops from owner_editor;

create or replace view public.public_shops with (security_barrier = true) as
select s.id, s.slug, s.name, p.name_en as place_name, s.postal_code, s.location_precision, s.website,
       case when s.contact_permission_on is not null and s.contact_source is not null then s.public_email end
         as public_email,
       case when s.contact_permission_on is not null and s.contact_source is not null then s.public_phone end
         as public_phone,
       s.description, s.claim_status, s.claimed_at, s.last_checked_at, s.last_owner_update_at, s.is_demo,
       p.slug as place_slug, p.country, s.catalogue_number, s.owner_confirmed_at
from public.shops s
join public.places p on p.id = s.place_id
where s.listing_status = 'published';

-- The owner confirms the listing's details are current: the owner-confirmed date becomes today.
create or replace function public.confirm_owner_details(actor uuid, session_token text, listing uuid) returns date
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_shop_owner(actor, session_token, listing);
  update public.shops s set owner_confirmed_at = current_date where s.id = listing;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.owner_confirmed', jsonb_build_object('shop', listing));
  return current_date;
end
$$;

-- 0019's owner_shops, with the owner-confirmed date.
drop function public.owner_shops(uuid, text);
create function public.owner_shops(actor uuid, session_token text)
returns table (id uuid, slug text, name text, listing_status public.listing_status, last_owner_update_at date,
               owner_confirmed_at date,
               description text, website text, public_email text, public_phone text, contact_held text[],
               pending jsonb)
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
                       and r.field is not null), '{}'::jsonb)
    from public.shops s
    join public.shop_memberships m on m.shop_id = s.id and m.user_id = actor
    order by s.name, s.id;
end
$$;

grant create on schema public to owner_editor;
alter function public.owner_shops(uuid, text) owner to owner_editor;
revoke create on schema public from owner_editor;
grant execute on function public.owner_shops(uuid, text) to atlas_app;
