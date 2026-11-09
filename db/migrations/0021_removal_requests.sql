-- Ticket 47 (FR-052, FR-019, FR-049; spec §8 scenario 15; docs/05 data subject rights; D-010): anyone asks for a
-- listing's removal or for their data to be handled, without an account, from the listing's report form. A request
-- names an address for its acknowledgement and decision (kept with the request; its deletion after the last notice is
-- ticket 61's retention job), says why, and gets a due date one month after receipt, set here, never by the caller.
-- The queue puts these requests first, by due date (the internal target is 7 days). An editor can hide the listing
-- at once while deciding (the publishing service's suppression, ticket 25; the request records when), then decides
-- with a reason: the requester gets the decision and that reason, never an internal note.
--
-- Rollback, in a new migration: drop removal_notice and mark_report_suppressed, recreate staff_reports as in 0018,
-- drop the trigger, its function, the check and the three columns (after deleting the removal_privacy reports), and
-- revoke the grants; then 0020's rollback.

alter table public.reports
  add column requester_email text check (char_length(requester_email) between 3 and 254),
  add column due_on date,
  add column suppressed_at timestamptz;
alter table public.reports add constraint reports_removal
  check (kind <> 'removal_privacy'
         or (field is null and requester_email is not null and due_on is not null and char_length(details) >= 10));

-- The due date is the database's: one month after receipt, for a removal or privacy request only.
create function public.set_report_due() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.due_on := case when new.kind = 'removal_privacy' then (now() + interval '1 month')::date end;
  return new;
end
$$;
create trigger reports_due before insert on public.reports
  for each row execute function public.set_report_due();

grant insert (requester_email) on public.reports to atlas_app;
grant select (due_on, suppressed_at, requester_email), update (suppressed_at) on public.reports to report_reviewer;

-- The queue: removal and privacy requests first, by due date, then the other waiting reports, oldest first, then the
-- 50 latest decisions; with each request's due date, whether its listing is hidden while deciding, and whether the
-- requester waits for the decision notice (never the address).
drop function public.staff_reports(uuid, text);
create function public.staff_reports(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_name text, shop_slug text, kind public.report_kind,
               field public.report_field, suggested_value text, evidence_url text, details text, owner boolean,
               due_on date, suppressed_at timestamptz, wants_notice boolean, status public.report_status, created_at timestamptz, decided_at timestamptz,
               decision_reason text, internal_note text, before text, after text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.id, r.shop_id, s.name, s.slug, r.kind, r.field, r.suggested_value, r.evidence_url::text, r.details,
           r.owner_id is not null, r.due_on, r.suppressed_at, r.requester_email is not null, r.status, r.created_at, r.decided_at, r.decision_reason, r.internal_note,
           v.before, v.after
    from public.reports r
    join public.shops s on s.id = r.shop_id
    left join public.shop_revisions v on v.report_id = r.id and v.field = r.field
    where r.status = 'pending'
       or r.id in (select d.id from public.reports d where d.status <> 'pending'
                   order by d.decided_at desc, d.id limit 50)
    order by r.status <> 'pending', r.kind <> 'removal_privacy', r.due_on,
             case when r.status = 'pending' then r.created_at end, r.decided_at desc, r.id;
end
$$;

-- Records that the request's listing is hidden while deciding (the suppression itself goes through
-- change_listing_status). Raises 22023 unless the report is a waiting removal or privacy request.
create function public.mark_report_suppressed(actor uuid, session_token text, report uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  update public.reports r set suppressed_at = coalesce(r.suppressed_at, now())
  where r.id = report and r.kind = 'removal_privacy' and r.status = 'pending';
  if not found then
    raise exception 'not a waiting removal request' using errcode = '22023';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.listing_hidden', jsonb_build_object('report', report));
end
$$;

-- For a decided removal or privacy request: where its decision notice goes, the listing's name, whether it was hidden
-- while deciding, and the decision. Only staff; never for another kind of report.
create function public.removal_notice(actor uuid, session_token text, report uuid)
returns table (email text, shop_name text, suppressed boolean, status public.report_status, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.requester_email, s.name, r.suppressed_at is not null, r.status, r.decision_reason
    from public.reports r join public.shops s on s.id = r.shop_id
    where r.id = report and r.kind = 'removal_privacy' and r.status <> 'pending';
end
$$;

grant create on schema public to report_reviewer;
alter function public.staff_reports(uuid, text) owner to report_reviewer;
alter function public.mark_report_suppressed(uuid, text, uuid) owner to report_reviewer;
alter function public.removal_notice(uuid, text, uuid) owner to report_reviewer;
revoke create on schema public from report_reviewer;
grant execute on function
  public.staff_reports(uuid, text),
  public.mark_report_suppressed(uuid, text, uuid),
  public.removal_notice(uuid, text, uuid)
  to atlas_app;
