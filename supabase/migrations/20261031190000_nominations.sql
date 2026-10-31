-- Ticket 26 (FR-020/AM-17, FR-022, FR-023, FR-049, FR-051.1, D-024, D-040): public shop nominations.
-- * submissions: a nomination waits for an editor (ticket 32). Private: no API role can read or write it; only the
--   `/add-shop` Server Action writes it, with the service role, after validation and the rate limit (D-040).
-- * consents: the optional "email me about this suggestion" consent, stored apart from the nomination, unchecked
--   unless the visitor ticks it (FR-023). Retention: ticket 61.
-- * nomination_requests: the per-IP limit, and the per-address limit on acknowledgement mail, keyed by an HMAC
--   fingerprint (ABUSE_HMAC_SECRET). Rows older than an hour
--   are deleted on the next request; the scheduled purge within FR-051.1's 24 hours is ticket 61.
-- Rollback (drops pending nominations; export them first): `drop function public.take_nomination_slot(text); drop table
-- public.nomination_requests, public.consents, public.submissions; drop type public.submission_status;`

create type public.submission_status as enum ('pending', 'approved', 'rejected');

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  status public.submission_status not null default 'pending',
  shop_name text not null check (char_length(shop_name) between 2 and 120),
  name_key text not null check (name_key <> ''), -- the normalised name, for duplicate checks (lib/places.ts normalize)
  place_id uuid not null references public.places (id),
  -- A named public host (lib/nominations.ts isPublicWebsite): no IP literal, no local or internal name, no credentials.
  website text check (
    char_length(website) <= 2048
    and website ~* '^https?://[^/@\s?#:]+\.(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})(?::[0-9]{1,5})?(?:[/?#]|$)'
    and website !~* '^https?://[^/?#]*\.(?:localhost|local|internal|lan|home|corp|arpa)(?::[0-9]{1,5})?(?:[/?#]|$)'
  ),
  identification text check (char_length(identification) <= 1000),
  context text check (char_length(context) <= 2000),
  -- An earlier pending suggestion with the same name in the same place: linked for the editor, never merged (FR-022).
  possible_duplicate_of uuid references public.submissions (id) on delete set null,
  -- The published listing the duplicate hint named, which the visitor then said is a different shop (FR-022).
  hinted_shop_id uuid references public.shops (id) on delete set null,
  created_at timestamptz not null default now(),
  -- AM-17: a website, or details an editor can identify the shop by.
  check (website is not null or char_length(identification) >= 10)
);
create index submissions_pending_name on public.submissions (place_id, name_key) where status = 'pending';
alter table public.submissions enable row level security; -- no policy, no grant for anon or authenticated

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  purpose text not null check (purpose = 'nomination_updates'),
  email text not null check (char_length(email) between 3 and 254),
  given_at timestamptz not null default now()
);
alter table public.consents enable row level security; -- no policy, no grant for anon or authenticated

create table public.nomination_requests (
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz not null default now()
);
create index nomination_requests_key on public.nomination_requests (key_hash, requested_at);
alter table public.nomination_requests enable row level security;

-- 0 when the key (an IP, or a recipient address for the acknowledgement mail) is under its limit (5 in any rolling
-- hour), and the request is counted; otherwise the seconds until the oldest counted request leaves the hour.
create function public.take_nomination_slot(key text) returns integer
language plpgsql set search_path = '' as $$
declare
  wait_until timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext(key));
  delete from public.nomination_requests where requested_at < now() - interval '1 hour';
  select min(requested_at) + interval '1 hour' into wait_until from public.nomination_requests
  where key_hash = key having count(*) >= 5;
  if wait_until is not null then
    return greatest(1, ceil(extract(epoch from wait_until - now()))::integer);
  end if;
  insert into public.nomination_requests (key_hash) values (key);
  return 0;
end
$$;
revoke execute on function public.take_nomination_slot(text) from public, anon, authenticated;
grant execute on function public.take_nomination_slot(text) to service_role;
