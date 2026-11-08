-- Ticket 44 (FR-033, FR-012; docs/04 analytics event dictionary; TEST-SEAMS S9, J7; D-033): meaningful activity as
-- aggregate counts, and nothing else. One row per day, event and dimension holds a number: no IP, no query text, no
-- session, no coordinates, no visitor, and nothing that could be joined back to one. The dimension is a small word
-- from a fixed list per event (whether a search had results, which facet a filter used, whether a profile was opened
-- from a search), checked here as well as in the app.
--
-- atlas_app never writes the table: record_activity, owned by the NOLOGIN activity_recorder, adds one to a counter,
-- and staff_activity reads the counts for staff with a live, stepped-up session (check_listing_staff).
--
-- Rollback: drop the two functions, the table, its policies and grants, then the role, in a new migration. The counts
-- go with the table; nothing else refers to them.
do $$
begin
  if not exists (select from pg_roles where rolname = 'activity_recorder') then
    create role activity_recorder nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant activity_recorder to current_user;

create table public.activity_counts (
  day date not null,
  event text not null,
  dimension text not null default '',
  count bigint not null default 0 check (count >= 0),
  primary key (day, event, dimension),
  -- The events of docs/04 and their only dimensions: a later ticket that adds one widens this check.
  check (
    (event = 'search_performed' and dimension in ('results', 'none'))
    or (event = 'filter_applied' and dimension in ('process', 'product', 'finishing', 'region', 'in_house'))
    or (event = 'profile_opened' and dimension in ('search', 'direct'))
    or (event = 'external_shop_click' and dimension in ('card', 'map', 'list', 'profile'))
    or (event in ('nomination_submitted', 'listing_claim_approved', 'social_export_created',
                  'prepta_resource_opened') and dimension = '')
  )
);
alter table public.activity_counts enable row level security;

create policy "recorder counts" on public.activity_counts for all to activity_recorder using (true) with check (true);
grant select, insert, update (count) on public.activity_counts to activity_recorder;
grant execute on function public.check_listing_staff(uuid, text) to activity_recorder;

-- One more of an event today (UTC). An event or dimension outside the list raises 22023, so nothing else is stored.
create function public.record_activity(name text, detail text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity_counts as a (day, event, dimension, count)
  values ((now() at time zone 'utc')::date, name, coalesce(detail, ''), 1)
  on conflict on constraint activity_counts_pkey do update set count = a.count + 1;
exception when check_violation then
  raise exception 'activity' using errcode = '22023';
end
$$;

-- The counts since a day, for staff with a live, stepped-up session.
create function public.staff_activity(actor uuid, session_token text, since date)
returns table (day date, event text, dimension text, count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select a.day, a.event, a.dimension, a.count from public.activity_counts a
    where a.day >= since order by a.day desc, a.event, a.dimension;
end
$$;

grant create on schema public to activity_recorder;
alter function public.record_activity(text, text) owner to activity_recorder;
alter function public.staff_activity(uuid, text, date) owner to activity_recorder;
revoke create on schema public from activity_recorder;
grant execute on function public.record_activity(text, text), public.staff_activity(uuid, text, date) to atlas_app;
