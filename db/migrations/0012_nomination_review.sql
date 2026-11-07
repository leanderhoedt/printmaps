-- Ticket 32 (FR-034, FR-035, FR-023; TEST-SEAMS S2): editors review nominations. The queue lists them; an editor
-- approves one into a private draft listing (its name, place and website, city-level, no map point) or rejects it,
-- each with a reason, and with an optional internal note that is never sent anywhere. A submitter who asked to hear
-- back gets the reason of a rejection, and, once the approved draft is published, the "profile live" notice, once.
--
-- As in migration 0009, atlas_app writes no listing or nomination table. These functions run as their own NOLOGIN
-- owner, nomination_reviewer, which may only create draft listings without a point, record a decision on a pending
-- nomination and read the addresses of submitters who consented. Each function first runs check_listing_staff: the
-- actor holds the editor or admin role and the caller holds that account's live, stepped-up session token. A decision
-- applies only to a nomination still pending, so two editors cannot both decide it; its audit event is written in the
-- same transaction. A nomination's draft keeps its provenance: submissions.shop_id links the listing to the
-- self-reported suggestion it came from.
--
-- Rollback: drop the three functions, the columns, the constraint, and the policies and grants below, then the role, in
-- a new migration. Drafts created through them stay listings; the audit log records each decision.
do $$
begin
  if not exists (select from pg_roles where rolname = 'nomination_reviewer') then
    create role nomination_reviewer nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant nomination_reviewer to current_user;

-- The decision, never public: no projection reads submissions.
alter table public.submissions
  add column decided_at timestamptz,
  add column decided_by uuid,
  add column decision_reason text,
  add column internal_note text check (char_length(internal_note) <= 2000),
  add column shop_id uuid references public.shops (id) on delete set null,
  add column live_notice_at timestamptz,
  add constraint submissions_decision check (
    (status = 'pending') = (decided_at is null)
    and (status = 'pending' or (decided_by is not null and decision_reason is not null))
    and (status = 'approved' or shop_id is null)
  );

create policy "reviewer reads nominations" on public.submissions for select to nomination_reviewer using (true);
create policy "reviewer decides nominations" on public.submissions for update to nomination_reviewer
  using (true) with check (true);
grant select (id, status, shop_name, name_key, place_id, website, identification, context, possible_duplicate_of, hinted_shop_id,
              created_at, decided_at, decision_reason, internal_note, shop_id, live_notice_at),
      update (status, decided_at, decided_by, decision_reason, internal_note, shop_id, live_notice_at)
  on public.submissions to nomination_reviewer;
create policy "reviewer reads consents" on public.consents for select to nomination_reviewer using (true);
grant select (submission_id, purpose, email) on public.consents to nomination_reviewer;
-- check_shop_place (a writer's-rights trigger) reads the whole place row of every new listing, and declares PostGIS
-- types.
create policy "reviewer reads places" on public.places for select to nomination_reviewer using (true);
grant select on public.places to nomination_reviewer;
grant usage on schema extensions to nomination_reviewer;
create policy "reviewer reads listings" on public.shops for select to nomination_reviewer using (true);
create policy "reviewer drafts listings" on public.shops for insert to nomination_reviewer
  with check (listing_status = 'draft' and location is null);
grant select (id, slug, name, listing_status) on public.shops to nomination_reviewer;
grant insert (slug, name, place_id, website, location_precision, listing_status) on public.shops to nomination_reviewer;
-- What check_listing_staff (invoker's rights) reads, as listing_publisher may.
create policy "reviewer checks roles" on public.role_assignments for select to nomination_reviewer using (true);
grant select (user_id, role) on public.role_assignments to nomination_reviewer;
create policy "reviewer checks step-ups" on public.staff_step_ups for select to nomination_reviewer using (true);
grant select (session_id, user_id, factor_id) on public.staff_step_ups to nomination_reviewer;
create policy "reviewer checks factors" on public.staff_factors for select to nomination_reviewer using (true);
grant select (id, registered_at) on public.staff_factors to nomination_reviewer;
grant usage on schema auth to nomination_reviewer;
create policy "reviewer checks sessions" on auth.session for select to nomination_reviewer using (true);
grant select (id, token, "userId", "expiresAt", "createdAt") on auth.session to nomination_reviewer;
create policy "reviewer audits decisions" on public.audit_events for insert to nomination_reviewer with check (true);
grant insert (actor, action, details) on public.audit_events to nomination_reviewer;
grant execute on function public.check_listing_staff(uuid, text), public.listing_reason(text) to nomination_reviewer;

-- The queue: every pending nomination, oldest first, then the 50 latest decisions. Whether the submitter asked to hear
-- back, never their address.
create function public.staff_nominations(actor uuid, session_token text)
returns table (id uuid, status public.submission_status, shop_name text, place text, website text,
               identification text, context text, possible_duplicate_of uuid, hinted_shop_id uuid, hinted_shop text,
               wants_updates boolean, created_at timestamptz, decided_at timestamptz, decision_reason text,
               internal_note text, shop_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select q.* from (
      (select s.id, s.status, s.shop_name, p.name_en, s.website, s.identification, s.context, s.possible_duplicate_of,
              s.hinted_shop_id, h.name, exists (select from public.consents c where c.submission_id = s.id),
              s.created_at, s.decided_at, s.decision_reason, s.internal_note, s.shop_id
       from public.submissions s join public.places p on p.id = s.place_id
       left join public.shops h on h.id = s.hinted_shop_id
       where s.status = 'pending' order by s.created_at, s.id)
      union all
      (select s.id, s.status, s.shop_name, p.name_en, s.website, s.identification, s.context, s.possible_duplicate_of,
              s.hinted_shop_id, h.name, exists (select from public.consents c where c.submission_id = s.id),
              s.created_at, s.decided_at, s.decision_reason, s.internal_note, s.shop_id
       from public.submissions s join public.places p on p.id = s.place_id
       left join public.shops h on h.id = s.hinted_shop_id
       where s.status <> 'pending' order by s.decided_at desc, s.id limit 50)
    ) q;
end
$$;

-- Approves (a private draft listing, city-level, its slug made from the normalised name, numbered on when taken) or
-- rejects a pending nomination. Returns 'done' with the new listing and, for a rejection, the address of a submitter
-- who asked to hear back; 'conflict' when it is no longer pending. Raises 22023 for another decision, a reason out of
-- bounds or a note over 2000 characters.
create function public.decide_nomination(actor uuid, session_token text, submission uuid,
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
  select s.shop_name, s.name_key, s.place_id, s.website into nominated
  from public.submissions s where s.id = submission and s.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::uuid, null::text;
    return;
  end if;
  if decision = 'approved' then
    -- name_key is lower case without accents (lib/places normalize); anything but a-z and 0-9 becomes a hyphen.
    base := trim(both '-' from left(trim(both '-' from
              regexp_replace(nominated.name_key, '[^a-z0-9]+', '-', 'g')), 60));
    base := coalesce(nullif(base, ''), 'shop');
    candidate := base;
    while exists (select from public.shops l where l.slug = candidate) loop
      n := n + 1;
      candidate := base || '-' || n;
    end loop;
    insert into public.shops (slug, name, place_id, website, location_precision, listing_status)
    values (candidate, nominated.shop_name, nominated.place_id, nominated.website, 'city', 'draft')
    returning id into created;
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

-- After a listing is published: the addresses of the nominations approved into it whose submitters asked to hear back
-- and were not told yet, with the listing's name and slug for the notice. Each is marked told in the same statement, so
-- the notice goes once, whoever publishes.
create function public.nomination_live_notices(actor uuid, session_token text, listing uuid)
returns table (email text, name text, slug text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    with told as (
      update public.submissions s set live_notice_at = now()
      where s.shop_id = listing and s.status = 'approved' and s.live_notice_at is null
        and exists (select from public.shops l where l.id = listing and l.listing_status = 'published')
      returning s.id
    )
    select c.email, l.name, l.slug from told
    join public.consents c on c.submission_id = told.id and c.purpose = 'nomination_updates'
    join public.shops l on l.id = listing;
end
$$;

grant create on schema public to nomination_reviewer;
alter function public.staff_nominations(uuid, text) owner to nomination_reviewer;
alter function public.decide_nomination(uuid, text, uuid, public.submission_status, text, text)
  owner to nomination_reviewer;
alter function public.nomination_live_notices(uuid, text, uuid) owner to nomination_reviewer;
revoke create on schema public from nomination_reviewer;
grant execute on function
  public.staff_nominations(uuid, text),
  public.decide_nomination(uuid, text, uuid, public.submission_status, text, text),
  public.nomination_live_notices(uuid, text, uuid)
  to atlas_app;
