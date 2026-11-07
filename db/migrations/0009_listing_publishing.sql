-- Ticket 25 (FR-019, FR-034, FR-035, FR-048, FR-049; TEST-SEAMS S2): editors decide what is public. Publish (draft or
-- pending → published), suppress (published → suppressed) and restore (suppressed → published), and the location
-- precision (exact, city, hidden), each with a reason, the actor and the time.
--
-- The app's login role still writes no listing table (docs/ROLES.md, ADR-0008: the least privilege per path). These
-- functions run as their own NOLOGIN owner, listing_publisher, which may change only the status, the precision and
-- their reason and time. Each one checks, in the database, what the Server Action has checked first: the actor holds
-- the editor or admin role (only the operator grants roles), and the caller holds that account's live Better Auth
-- session, by its token (only the browser's cookie and the session store have it), signed in less than 12 hours ago
-- (FR-053.5), which entered a code from a registered factor (staff_step_ups). So the app role alone can never act as an
-- editor: it reads step-ups, never session tokens (ADR-0008, blast radius). The caller passes the state it saw, and the
-- change applies only if the listing is still in it, so two editors acting at once cannot both win (the loser gets
-- 'conflict'). The audit event is written in the same transaction as the change.
--
-- Rollback: drop the five functions, the two columns and the policies and grants below, then the role, in a new
-- migration. The status and precision changes made through them stay; the audit log records each one.
do $$
begin
  if not exists (select from pg_roles where rolname = 'listing_publisher') then
    create role listing_publisher nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant listing_publisher to current_user;

-- Why a listing has its status: the queue of suppressed listings shows it (FR-034). Never public: no projection grant.
alter table public.shops add column status_reason text, add column status_changed_at timestamptz;

create policy "publisher reads listings" on public.shops for select to listing_publisher using (true);
create policy "publisher changes status and precision" on public.shops for update to listing_publisher
  using (true) with check (true);
grant select (id, slug, name, place_id, location_precision, location, listing_status, status_reason,
              status_changed_at),
      update (listing_status, location_precision, status_reason, status_changed_at, updated_at)
  on public.shops to listing_publisher;
-- Status reason and time are the status's: a precision change keeps them, and records its own in the audit log.
grant usage on sequence public.shops_catalogue_number_seq to listing_publisher; -- the first publish numbers it
create policy "publisher reads places" on public.places for select to listing_publisher using (true);
grant select (id, name_en) on public.places to listing_publisher;
create policy "publisher checks roles" on public.role_assignments for select to listing_publisher using (true);
grant select (user_id, role) on public.role_assignments to listing_publisher;
create policy "publisher checks step-ups" on public.staff_step_ups for select to listing_publisher using (true);
grant select (session_id, user_id, factor_id) on public.staff_step_ups to listing_publisher;
create policy "publisher checks factors" on public.staff_factors for select to listing_publisher using (true);
grant select (id, registered_at) on public.staff_factors to listing_publisher;
grant usage on schema auth to listing_publisher;
create policy "publisher checks sessions" on auth.session for select to listing_publisher using (true);
grant select (id, token, "userId", "expiresAt", "createdAt") on auth.session to listing_publisher;
create policy "publisher audits changes" on public.audit_events for insert to listing_publisher with check (true);
grant insert (actor, action, details) on public.audit_events to listing_publisher;

-- The actor must be staff, and the token that of their live session from the last 12 hours, stepped up with a code from
-- a registered factor; raises 42501 otherwise.
create function public.check_listing_staff(actor uuid, session_token text) returns void
language plpgsql stable set search_path = '' as $$
begin
  if actor is null or session_token is null
     or not exists (select from public.role_assignments where user_id = actor and role in ('editor', 'admin'))
     or not exists (
       select from auth.session s
       join public.staff_step_ups u on u.session_id = s.id and u.user_id = actor
       join public.staff_factors f on f.id = u.factor_id and f.registered_at is not null
       where s.token = session_token and s."userId" = actor and s."expiresAt" > now()
         and s."createdAt" > now() - interval '12 hours'
     ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end
$$;

-- A reason of 3 to 500 characters, trimmed; raises 22023 otherwise.
create function public.listing_reason(reason text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if reason is null or length(trim(reason)) not between 3 and 500 then
    raise exception 'reason' using errcode = '22023';
  end if;
  return trim(reason);
end
$$;

-- 'done', or 'conflict' when the listing is no longer in the state the caller saw. Raises 22023 for a transition that
-- does not exist, or for an exact listing without a point (it would have no distance and no marker).
create function public.change_listing_status(actor uuid, session_token text, shop uuid, seen public.listing_status,
                                             target public.listing_status, reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  changed record;
begin
  perform public.check_listing_staff(actor, session_token);
  if (seen, target) not in (('draft', 'published'), ('pending', 'published'), ('published', 'suppressed'),
                            ('suppressed', 'published')) then
    raise exception 'transition' using errcode = '22023';
  end if;
  if target = 'published' and exists (
    select from public.shops where id = shop and location_precision = 'exact' and location is null
  ) then
    raise exception 'point' using errcode = '22023';
  end if;
  update public.shops
  set listing_status = target, status_reason = why, status_changed_at = now(), updated_at = now()
  where id = shop and listing_status = seen
  returning id, slug into changed;
  if not found then
    return 'conflict';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text,
          case when seen = 'suppressed' then 'listing.restored'
               when target = 'suppressed' then 'listing.suppressed'
               else 'listing.published' end,
          jsonb_build_object('shop', shop, 'slug', changed.slug, 'from', seen, 'to', target, 'reason', why));
  return 'done';
end
$$;

-- The same for the location precision; exact needs a stored point.
create function public.change_listing_precision(actor uuid, session_token text, shop uuid,
                                                seen public.location_precision, target public.location_precision,
                                                reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  changed record;
begin
  perform public.check_listing_staff(actor, session_token);
  if seen = target then
    raise exception 'transition' using errcode = '22023';
  end if;
  if target = 'exact' and exists (select from public.shops where id = shop and location is null) then
    raise exception 'point' using errcode = '22023';
  end if;
  update public.shops
  set location_precision = target, updated_at = now()
  where id = shop and location_precision = seen
  returning id, slug into changed;
  if not found then
    return 'conflict';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.precision_changed',
          jsonb_build_object('shop', shop, 'slug', changed.slug, 'from', seen, 'to', target, 'reason', why));
  return 'done';
end
$$;

-- What the admin pages list: every listing but archived ones, with its status, precision, whether it has a point and
-- why and when its status last changed. Never the point itself.
create function public.staff_listings(actor uuid, session_token text)
returns table (id uuid, slug text, name text, place text, listing_status public.listing_status,
               location_precision public.location_precision, has_point boolean, status_reason text,
               status_changed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select s.id, s.slug, s.name, p.name_en, s.listing_status, s.location_precision, s.location is not null,
           s.status_reason, s.status_changed_at
    from public.shops s join public.places p on p.id = s.place_id
    where s.listing_status <> 'archived'
    order by s.name, s.id;
end
$$;

grant create on schema public to listing_publisher;
alter function public.check_listing_staff(uuid, text) owner to listing_publisher;
alter function public.listing_reason(text) owner to listing_publisher;
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  owner to listing_publisher;
alter function public.change_listing_precision(uuid, text, uuid, public.location_precision,
                                               public.location_precision, text)
  owner to listing_publisher;
alter function public.staff_listings(uuid, text) owner to listing_publisher;
revoke create on schema public from listing_publisher;
grant execute on function
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text),
  public.change_listing_precision(uuid, text, uuid, public.location_precision, public.location_precision, text),
  public.staff_listings(uuid, text)
  to atlas_app;
