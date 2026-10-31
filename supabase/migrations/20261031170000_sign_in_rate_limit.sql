-- Ticket 07 (FR-024, FR-051.1; docs/03 "rate-limit … auth requests"): sign-in link requests are rate-limited per email
-- address and per client IP, in Postgres so the limit holds across server instances. Limits, in any rolling hour: 5
-- links per email address and 20 per IP (docs/AUTH.md). Keys are HMAC-SHA-256 fingerprints made with a server secret
-- (ABUSE_HMAC_SECRET), never the address itself, and rows older than the hour are deleted on every call (ticket 61 adds
-- the scheduled purge). No API role can read the table or call the function: the sign-in Server Action calls it with
-- the service role (D-037).
-- ponytail: the per-IP count is not locked, so parallel requests from one IP for different addresses can pass the limit
-- by a few; lock on the IP key too if that matters.
-- Rollback (no data worth keeping): `drop function public.take_sign_in_slot(text, text); drop table
-- public.sign_in_requests;`

create table public.sign_in_requests (
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz not null default now()
);
create index sign_in_requests_key on public.sign_in_requests (key_hash, requested_at);
alter table public.sign_in_requests enable row level security; -- no policy, no grant to API roles

-- 0 when both keys are under their limit, and the request is then counted against both. Otherwise the seconds until
-- the oldest counted request leaves the hour, so the page can say when to try again (COMPONENT-STATES §6).
create function public.take_sign_in_slot(email_key text, ip_key text) returns integer
language plpgsql set search_path = '' as $$
declare
  wait_until timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext(email_key)); -- concurrent requests for one address count one by one
  delete from public.sign_in_requests where requested_at < now() - interval '1 hour';
  select max(oldest) into wait_until from (
    select min(requested_at) + interval '1 hour' as oldest from public.sign_in_requests
    where key_hash = email_key having count(*) >= 5
    union all
    select min(requested_at) + interval '1 hour' from public.sign_in_requests
    where key_hash = ip_key having count(*) >= 20
  ) full_keys;
  if wait_until is not null then
    return greatest(1, ceil(extract(epoch from wait_until - now()))::integer);
  end if;
  insert into public.sign_in_requests (key_hash) values (email_key), (ip_key);
  return 0;
end
$$;
revoke execute on function public.take_sign_in_slot(text, text) from public, anon, authenticated;
grant execute on function public.take_sign_in_slot(text, text) to service_role;
