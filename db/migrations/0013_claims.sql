-- Ticket 33 (FR-025, FR-014, FR-024; COPY §8; TEST-SEAMS S3): a signed-in account asks to manage an unclaimed,
-- published listing. A claim records the claimant's role at the business and the signals they offer, and stays
-- pending: it grants no membership and changes nothing public. Editors decide claims in ticket 39.
--
-- Signals are checked here, not taken from the form: "email at the shop's website domain" holds only when the
-- account's verified address is at the host of the listing's website, and "a callback to the shop's public number"
-- only when a public number is on record (D-042). Neither approves anything (FR-025).
--
-- As for staff (migrations 0009 and 0012), atlas_app writes no claim. The functions run as their own NOLOGIN owner,
-- claim_requester, which may insert a pending claim and read the caller's own claims. Each first runs
-- check_account_session: the caller holds that account's live Better Auth session, by its token. That check runs as
-- listing_publisher, so session tokens stay readable by one role only.
--
-- Rollback: drop the three functions, the table, the two types, and the policies and grants below, then the role, in a
-- new migration. The audit log keeps each request.
do $$
begin
  if not exists (select from pg_roles where rolname = 'claim_requester') then
    create role claim_requester nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant claim_requester to current_user;

create type public.claim_role as enum ('owner', 'manager', 'employee', 'other');
create type public.claim_request_status as enum ('pending', 'approved', 'rejected');

-- Private: no projection reads claims. Ticket 39 adds the decision.
create table public.claims (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth."user" (id) on delete cascade,
  status public.claim_request_status not null default 'pending',
  role public.claim_role not null,
  domain_email boolean not null default false, -- the account's address is at the website's host (checked here)
  callback boolean not null default false, -- asked for a call to the public number on record (one exists)
  other_evidence boolean not null default false, -- "something else", explained in the notes
  notes text check (char_length(notes) <= 600),
  updates_consented_at timestamptz not null default now(), -- required: the decision is mailed (COPY §8)
  news_consented_at timestamptz, -- optional, unticked by default
  created_at timestamptz not null default now()
);
create unique index claims_one_pending on public.claims (shop_id, user_id) where status = 'pending';
alter table public.claims enable row level security;

-- One role reads session tokens (listing_publisher, migration 0009): the account check runs as it.
grant create on schema public to listing_publisher;
create function public.check_account_session(actor uuid, session_token text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if actor is null or session_token is null or not exists (
    select from auth.session s
    where s.token = session_token and s."userId" = actor and s."expiresAt" > now()
  ) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end
$$;
alter function public.check_account_session(uuid, text) owner to listing_publisher;
revoke create on schema public from listing_publisher;
grant execute on function public.check_account_session(uuid, text) to claim_requester;

create policy "requester files claims" on public.claims for insert to claim_requester
  with check (status = 'pending');
create policy "requester reads claims" on public.claims for select to claim_requester using (true);
grant select (id, shop_id, user_id, status, role, domain_email, callback, other_evidence, notes, created_at),
      insert (shop_id, user_id, role, domain_email, callback, other_evidence, notes, news_consented_at)
  on public.claims to claim_requester;
create policy "requester reads listings" on public.shops for select to claim_requester using (true);
grant select (id, slug, name, listing_status, claim_status, website, public_phone, contact_permission_on,
              contact_source)
  on public.shops to claim_requester;
grant usage on schema auth to claim_requester;
create policy "requester reads addresses" on auth."user" for select to claim_requester using (true);
grant select (id, email) on auth."user" to claim_requester;
create policy "requester audits claims" on public.audit_events for insert to claim_requester with check (true);
grant insert (actor, action, details) on public.audit_events to claim_requester;

-- Files a pending claim on a published, unclaimed listing. Returns 'done' with the claim; 'exists' with the caller's
-- pending claim on it; 'unavailable' when the listing is not published or is already claimed; 'limited' at 5 pending
-- claims per account. Raises 22023 without the required updates consent, without a role or for notes over 600
-- characters, and 42501 without a live session. One account's requests run one at a time, so the limit holds.
create function public.request_claim(actor uuid, session_token text, listing uuid, claimant_role public.claim_role,
                                     offer_domain_email boolean, offer_callback boolean, offer_other boolean,
                                     claimant_notes text, wants_updates boolean, wants_news boolean)
returns table (outcome text, claim uuid)
language plpgsql security definer set search_path = '' as $$
declare
  memo text := nullif(trim(claimant_notes), '');
  shop record;
  host text;
  address text;
  earlier uuid;
  created uuid;
begin
  perform public.check_account_session(actor, session_token);
  if wants_updates is not true or claimant_role is null or char_length(memo) > 600 then
    raise exception 'claim' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('claim:' || actor::text));
  select s.id, s.website, s.listing_status, s.claim_status,
         s.public_phone is not null and s.contact_permission_on is not null and s.contact_source is not null
           as has_phone
  into shop from public.shops s where s.id = listing;
  if not found or shop.listing_status <> 'published' or shop.claim_status <> 'unclaimed' then
    return query select 'unavailable', null::uuid;
    return;
  end if;
  select c.id into earlier from public.claims c
  where c.shop_id = listing and c.user_id = actor and c.status = 'pending';
  if found then
    return query select 'exists', earlier;
    return;
  end if;
  if (select count(*) from public.claims c where c.user_id = actor and c.status = 'pending') >= 5 then
    return query select 'limited', null::uuid;
    return;
  end if;
  host := substring(lower(shop.website) from '^https?://(?:www\.)?([^/:?#]+)'); -- as lib/claims websiteHost
  select lower(split_part(u.email, '@', 2)) into address from auth."user" u where u.id = actor;
  insert into public.claims (shop_id, user_id, role, domain_email, callback, other_evidence, notes, news_consented_at)
  values (listing, actor, claimant_role,
          coalesce(offer_domain_email, false) and host is not null and address = host,
          coalesce(offer_callback, false) and shop.has_phone,
          coalesce(offer_other, false), memo,
          case when wants_news then now() end)
  returning id into created;
  insert into public.audit_events (actor, action, details)
  select actor::text, 'claim.requested',
         jsonb_build_object('claim', c.id, 'shop', c.shop_id, 'role', c.role, 'domain_email', c.domain_email,
                            'callback', c.callback)
  from public.claims c where c.id = created;
  return query select 'done', created;
end
$$;

-- The caller's own claim, its listing's slug, and whether another account's request for the same listing is pending
-- (never who). Nothing for another account's claim.
create function public.own_claim(actor uuid, session_token text, claim uuid)
returns table (id uuid, status public.claim_request_status, shop_slug text, role public.claim_role,
               created_at timestamptz, competing boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  return query
    select c.id, c.status, s.slug, c.role, c.created_at,
           c.status = 'pending' and exists (
             select from public.claims o
             where o.shop_id = c.shop_id and o.user_id <> c.user_id and o.status = 'pending'
           )
    from public.claims c join public.shops s on s.id = c.shop_id
    where c.id = claim and c.user_id = actor;
end
$$;

grant create on schema public to claim_requester;
alter function public.request_claim(uuid, text, uuid, public.claim_role, boolean, boolean, boolean, text, boolean,
                                    boolean)
  owner to claim_requester;
alter function public.own_claim(uuid, text, uuid) owner to claim_requester;
revoke create on schema public from claim_requester;
grant execute on function
  public.request_claim(uuid, text, uuid, public.claim_role, boolean, boolean, boolean, text, boolean, boolean),
  public.own_claim(uuid, text, uuid)
  to atlas_app;
