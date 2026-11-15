-- Ticket 53 (FR-025, FR-051; COPY §8; docs/05 "private evidence leakage"; D-070 separate claim-evidence store): a
-- claimant may add up to three private documents to a pending claim (a PDF, JPEG or PNG, checked by its bytes, at most
-- 4 MB; images re-encoded without metadata by the app; a PDF is kept as sent: no PDF sanitiser or virus scanner is in
-- the stack, so it stays private, staff-only and short-lived instead). Only editors read them, through short-lived signed links the app
-- makes for a stepped-up session; the claimant sees their file names, nobody else anything. A document is evidence an
-- editor weighs: it never establishes ownership by itself, and neither does an email address (FR-024, FR-025).
-- - The record keeps what the file is (type, size, hash, a cleaned name) and where it is (`object_key`, a fresh id in the
--   evidence store, never the uploaded name), never its content.
-- - Retention (FR-051, RETENTION.md): deleted with its file 90 days after the claim's decision (claim_documents_purge,
--   run by the retention job in the transaction that deletes the files). A row deleted with its claim or the claimant's
--   account (cascade) leaves its file, which the same job deletes once no row names it (claim_document_orphans), as it
--   does a file whose add failed half way. The personal-data export lists the names of the documents an account sent.
-- - Before the app reads a file, claim_document_check says whether the caller may add one (owner, pending, fewer than
--   three), so no one makes the server decode files for a claim that is not theirs or is decided. Each account has at
--   most five pending claims (0013), so at most fifteen documents.
-- - Audit: ids and counts only, never a file name.
--
-- Rollback, in a new migration: drop this file's personal_data_export and rename personal_data_export_0037 back
-- (granting it to atlas_app again); drop the other functions, the table and the policies and grants below; delete the
-- evidence store's files.

create table public.claim_documents (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.claims (id) on delete cascade,
  object_key text not null unique check (object_key ~ '^[0-9a-f-]{36}\.(pdf|jpg|png)$'),
  content_type text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png')),
  bytes integer not null check (bytes between 1 and 4194304),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  file_name text not null check (char_length(file_name) between 1 and 120),
  uploaded_at timestamptz not null default now()
);
create index claim_documents_claim on public.claim_documents (claim_id);
alter table public.claim_documents enable row level security;

create policy "claim requester adds documents" on public.claim_documents for all to claim_requester
  using (true) with check (true);
grant select, insert on public.claim_documents to claim_requester;
create policy "claim reviewer reads documents" on public.claim_documents for select to claim_reviewer using (true);
grant select on public.claim_documents to claim_reviewer;
create policy "purger removes claim documents" on public.claim_documents for delete to retention_purger using (true);
create policy "purger reads claim documents" on public.claim_documents for select to retention_purger using (true);
grant select (id, claim_id, object_key), delete on public.claim_documents to retention_purger;
create policy "data exporter reads claim documents" on public.claim_documents for select to data_exporter using (true);
grant select (claim_id, file_name, content_type, uploaded_at) on public.claim_documents to data_exporter;

-- Whether the caller may add a document to `claim` now (asked before the app reads the file; the add asks again):
-- 42501 for anyone but its claimant, 22023 'not_pending' once decided, 'full' at three.
create function public.claim_document_check(actor uuid, session_token text, claim uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  owner uuid;
  state public.claim_request_status;
begin
  perform public.check_account_session(actor, session_token);
  select c.user_id, c.status into owner, state from public.claims c where c.id = claim;
  if not found or owner is distinct from actor then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if state <> 'pending' then
    raise exception 'not_pending' using errcode = '22023';
  end if;
  if (select count(*) from public.claim_documents d where d.claim_id = claim) >= 3 then
    raise exception 'full' using errcode = '22023';
  end if;
end
$$;

-- The claimant adds a document to their own pending claim: 42501 for anyone else, 22023 'not_pending' once decided,
-- 'full' past three, 'document' for a field the table refuses. Returns the document's id.
create function public.claim_document_add(actor uuid, session_token text, claim uuid, object_key text,
                                          content_type text, bytes integer, sha256 text, file_name text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  state public.claim_request_status;
  made uuid;
begin
  perform public.check_account_session(actor, session_token);
  -- One add per claim at a time, so the count below holds (the requester may read claims, not lock their rows).
  perform pg_advisory_xact_lock(hashtext('public.claim_document_add:' || claim::text));
  select c.user_id, c.status into owner, state from public.claims c where c.id = claim;
  if not found or owner is distinct from actor then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if state <> 'pending' then
    raise exception 'not_pending' using errcode = '22023';
  end if;
  if (select count(*) from public.claim_documents d where d.claim_id = claim) >= 3 then
    raise exception 'full' using errcode = '22023';
  end if;
  begin
    insert into public.claim_documents (claim_id, object_key, content_type, bytes, sha256, file_name)
    values (claim, object_key, content_type, bytes, sha256, file_name)
    returning id into made;
  exception when check_violation or not_null_violation or unique_violation then
    raise exception 'document' using errcode = '22023';
  end;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'claim.document_added', jsonb_build_object('claim', claim, 'document', made));
  return made;
end
$$;

-- The claimant's own documents for a claim (names only); 42501 for anyone else.
create function public.own_claim_documents(actor uuid, session_token text, claim uuid)
returns table (id uuid, file_name text, content_type text, uploaded_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  if not exists (select from public.claims c where c.id = claim and c.user_id = actor) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query select d.id, d.file_name, d.content_type, d.uploaded_at
    from public.claim_documents d where d.claim_id = claim order by d.uploaded_at, d.id;
end
$$;

-- Staff only: a claim's documents, for its review page.
create function public.staff_claim_documents(actor uuid, session_token text, claim uuid)
returns table (id uuid, file_name text, content_type text, bytes integer, uploaded_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query select d.id, d.file_name, d.content_type, d.bytes, d.uploaded_at
    from public.claim_documents d where d.claim_id = claim order by d.uploaded_at, d.id;
end
$$;

-- Staff only: where a document's file is (the app serves it to a signed, short-lived link). P0002 when it is gone.
create function public.staff_claim_document_file(actor uuid, session_token text, document uuid)
returns table (object_key text, content_type text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query select d.object_key, d.content_type from public.claim_documents d where d.id = document;
  if not found then
    raise exception 'document' using errcode = 'P0002';
  end if;
end
$$;

-- The retention job: deletes the documents of claims decided 90 days or more before `at` (never later than now), and
-- returns their files for the job to delete in the same transaction.
create function public.claim_documents_purge(at timestamptz default now())
returns table (object_key text)
language plpgsql security definer set search_path = '' as $$
begin
  if at > now() then
    raise exception 'clock ahead' using errcode = '22023';
  end if;
  return query
    delete from public.claim_documents d
    using public.claims c
    where c.id = d.claim_id and c.decided_at is not null and c.decided_at <= at - interval '90 days'
    returning d.object_key;
end
$$;

grant select (id, user_id, status) on public.claims to claim_requester;
-- The retention job: of the evidence store's file names, those no row names (a cascade deleted it, or an add failed).
create function public.claim_document_orphans(stored text[]) returns setof text
language sql stable security definer set search_path = '' as $$
  select k from unnest(stored) k
  where not exists (select from public.claim_documents d where d.object_key = k)
$$;

grant select (id, decided_at) on public.claims to retention_purger;
create policy "purger reads decided claims" on public.claims for select to retention_purger using (true);
grant execute on function public.check_account_session(uuid, text) to claim_requester;
grant execute on function public.check_listing_staff(uuid, text) to claim_reviewer;
grant create on schema public to claim_requester, claim_reviewer, retention_purger;
alter function public.claim_document_check(uuid, text, uuid) owner to claim_requester;
alter function public.claim_document_add(uuid, text, uuid, text, text, integer, text, text) owner to claim_requester;
alter function public.own_claim_documents(uuid, text, uuid) owner to claim_requester;
alter function public.staff_claim_documents(uuid, text, uuid) owner to claim_reviewer;
alter function public.staff_claim_document_file(uuid, text, uuid) owner to claim_reviewer;
alter function public.claim_documents_purge(timestamptz) owner to retention_purger;
alter function public.claim_document_orphans(text[]) owner to retention_purger;
revoke create on schema public from claim_requester, claim_reviewer, retention_purger;
revoke execute on function public.claim_document_check(uuid, text, uuid),
  public.claim_document_add(uuid, text, uuid, text, text, integer, text, text),
  public.own_claim_documents(uuid, text, uuid), public.staff_claim_documents(uuid, text, uuid),
  public.staff_claim_document_file(uuid, text, uuid), public.claim_documents_purge(timestamptz),
  public.claim_document_orphans(text[]) from public;
grant execute on function public.claim_document_check(uuid, text, uuid),
  public.claim_document_add(uuid, text, uuid, text, text, integer, text, text),
  public.own_claim_documents(uuid, text, uuid), public.staff_claim_documents(uuid, text, uuid),
  public.staff_claim_document_file(uuid, text, uuid), public.claim_documents_purge(timestamptz),
  public.claim_document_orphans(text[]) to atlas_app;

-- The personal-data export (FR-052.6): 0037's function, renamed, with the documents the account sent added (names and
-- types only; the files stay in the evidence store until their retention ends).
alter function public.personal_data_export(uuid, text, text) rename to personal_data_export_0037;
revoke execute on function public.personal_data_export_0037(uuid, text, text) from atlas_app;
create function public.personal_data_export(actor uuid, session_token text, address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  export jsonb := public.personal_data_export_0037(actor, session_token, address); -- checks the admin first
begin
  return export || jsonb_build_object('claim_documents_sent', coalesce((
    select jsonb_agg(jsonb_build_object('listing', s.name, 'file_name', d.file_name, 'type', d.content_type,
                                        'sent_at', d.uploaded_at)
                     order by d.uploaded_at)
    from public.claim_documents d join public.claims c on c.id = d.claim_id
    join public.shops s on s.id = c.shop_id
    join auth."user" u on u.id = c.user_id
    where lower(u.email) = lower(trim(address))), '[]'));
end
$$;
grant select (id, shop_id, user_id) on public.claims to data_exporter;
grant create on schema public to data_exporter;
alter function public.personal_data_export(uuid, text, text) owner to data_exporter;
revoke create on schema public from data_exporter;
revoke execute on function public.personal_data_export(uuid, text, text) from public;
grant execute on function public.personal_data_export(uuid, text, text) to atlas_app;
