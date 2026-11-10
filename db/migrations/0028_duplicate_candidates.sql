-- Ticket 37 (FR-022, FR-020, FR-049; TEST-SEAMS S2): likely duplicates of a shop someone adds, by four signals, never
-- merged automatically (a human decides; merging is ticket 31):
-- - website_domain: the same website host (without "www."), unless the host is shared by many businesses (social
--   networks, link pages, map links);
-- - normalized_name: the same name once accents, case, punctuation and a closing legal form ("BV", "B.V.", "SRL",
--   "VZW" …) are set aside ("Demo Print House 01 B.V." is "demo print house 01");
-- - proximity: within 150 m when both have a point; the same postal code when the one added has only a place;
-- - and always the same country: a namesake abroad is not a duplicate.
-- duplicate_candidates is for staff (editors reviewing a nomination; the importer, ticket 52): every listing whatever
-- its status, with its reasons; it reads private points to measure distance and never returns them. duplicate_hint is
-- the public form's hint: published listings only, by name or website only (never proximity, which would reveal where
-- a listing's private point is), so a pending or suppressed record is never named (FR-049): a name in the same place,
-- a website anywhere in the country.
-- Nominations carry a city only (no point, no postal code: the form asks for neither), so for them the signals are the
-- website and the name; proximity applies to shops added with an address (the importer, ticket 52).
-- ponytail: each call scans every shop (unaccent and a regex per row; the 150 m test sits in a CASE, so no index
-- helps). Fine for one shop at a time at directory scale; store the name key and host in columns, indexed, when the
-- importer checks a batch (ticket 52).
-- Rollback, in a new migration: drop the three functions, the helpers, and the role's policies, grants and the role.

do $$
begin
  if not exists (select from pg_roles where rolname = 'duplicate_finder') then
    create role duplicate_finder nologin noinherit;
  end if;
end
$$;
grant duplicate_finder to current_user;
grant usage on schema extensions to duplicate_finder;
grant execute on function public.check_listing_staff(uuid, text) to duplicate_finder;
create policy "duplicate finder reads listings" on public.shops for select to duplicate_finder using (true);
grant select (id, name, slug, listing_status, website, postal_code, location, place_id) on public.shops
  to duplicate_finder;
create policy "duplicate finder reads places" on public.places for select to duplicate_finder using (true);
grant select (id, country, slug) on public.places to duplicate_finder;
create policy "duplicate finder reads nominations" on public.submissions for select to duplicate_finder using (true);
grant select (id, shop_name, website, place_id, shop_id) on public.submissions to duplicate_finder;

-- A name without accents, case, punctuation or the legal forms that close it ("B.V." as "BV"; "BV BVBA" both), for
-- comparing businesses. Stable, not immutable: fold_text uses unaccent's dictionary.
create function public.business_name_key(name text) returns text
language sql stable set search_path = '' as $$
  select trim(regexp_replace(' ' || public.fold_text(replace(name, '.', '')),
    '( (bv|bvba|nv|cv|cvba|vof|commv|comm v|gcv|srl|sprl|sa|sc|scrl|scs|snc|asbl|vzw|ivzw|ltd|gmbh|sarl|sas|eurl))+$',
    ''))
$$;

-- A website's host without "www." (and without any user part), or null for none or a host many businesses share:
-- social networks, link and site builders' pages, map and chat links, marketplaces, at any subdomain.
create function public.business_host(url text) returns text
language sql immutable set search_path = '' as $$
  select case when host ~ ('(^|\.)(facebook\.com|fb\.me|fb\.com|instagram\.com|linkedin\.com|google\.com|goo\.gl|'
                           || 'g\.page|business\.site|linktr\.ee|x\.com|twitter\.com|tiktok\.com|youtube\.com|'
                           || 'wa\.me|whatsapp\.com|etsy\.com|wixsite\.com|wordpress\.com|blogspot\.com)$')
              then null else nullif(host, '') end
  from (select regexp_replace(
                 lower(substring(url from '^[A-Za-z][A-Za-z0-9+.-]*://(?:[^/?#@]*@)?([^/?#:@]+)')), '^www\.', '')
               as host) h
$$;

-- Staff only: every listing that may be the shop described, with why. A point is the caller's: staff could probe 150 m
-- around any point and learn that a listing is near, never where; acceptable for editors (ROLES.md), never public.
create function public.duplicate_candidates(actor uuid, session_token text, shop_name text, website text,
                                            place uuid, postal_code text default null,
                                            lng double precision default null, lat double precision default null)
returns table (id uuid, name text, slug text, status public.listing_status, reasons text[])
language plpgsql stable security definer set search_path = '' as $$
declare
  key text := public.business_name_key(shop_name);
  host text := public.business_host(website);
  place_country text; -- not `country`: places has a column of that name
  point extensions.geography;
begin
  perform public.check_listing_staff(actor, session_token);
  select p.country into place_country from public.places p where p.id = place;
  if lng is not null and lat is not null then
    point := extensions.st_point(lng, lat, 4326)::extensions.geography;
  end if;
  return query
    select s.id, s.name, s.slug, s.listing_status, r.reasons
    from public.shops s
    join public.places sp on sp.id = s.place_id
    cross join lateral (select array_remove(array[
      case when host is not null and public.business_host(s.website) = host then 'website_domain' end,
      case when key <> '' and public.business_name_key(s.name) = key then 'normalized_name' end,
      case when (point is not null and s.location is not null and extensions.st_dwithin(s.location, point, 150))
             or (point is null and duplicate_candidates.postal_code is not null
                 and s.postal_code = duplicate_candidates.postal_code)
           then 'proximity' end], null) as reasons) r
    where sp.country is not distinct from place_country and cardinality(r.reasons) > 0
    order by cardinality(r.reasons) desc, s.name, s.id
    limit 20;
end
$$;

-- Staff only: the candidates for a nomination, leaving out the listing made from it.
create function public.nomination_duplicates(actor uuid, session_token text, submission uuid)
returns table (id uuid, name text, slug text, status public.listing_status, reasons text[])
language plpgsql stable security definer set search_path = '' as $$
declare
  n record;
begin
  perform public.check_listing_staff(actor, session_token);
  select x.shop_name, x.website, x.place_id, x.shop_id into n from public.submissions x where x.id = submission;
  if not found then
    return;
  end if;
  return query
    select c.id, c.name, c.slug, c.status, c.reasons
    from public.duplicate_candidates(actor, session_token, n.shop_name, n.website, n.place_id) c
    where c.id is distinct from n.shop_id;
end
$$;

-- The public form's hint: published listings by name in the same place, or by website in the same country.
create function public.duplicate_hint(shop_name text, website text, place uuid)
returns table (id uuid, name text, slug text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.slug
  from public.public_shops s
  join public.places p on p.id = duplicate_hint.place and p.country = s.country
  -- Parameters by their function's name: a bare `website` would be the view's column.
  where (s.place_slug = p.slug and public.business_name_key(duplicate_hint.shop_name) <> ''
         and public.business_name_key(s.name) = public.business_name_key(duplicate_hint.shop_name))
     or (public.business_host(duplicate_hint.website) is not null
         and public.business_host(s.website) = public.business_host(duplicate_hint.website))
  order by s.name, s.id
  limit 1
$$;

grant create on schema public to duplicate_finder;
alter function public.duplicate_candidates(uuid, text, text, text, uuid, text, double precision, double precision)
  owner to duplicate_finder;
alter function public.duplicate_hint(text, text, uuid) owner to duplicate_finder;
alter function public.nomination_duplicates(uuid, text, uuid) owner to duplicate_finder;
revoke create on schema public from duplicate_finder;
-- The name helpers fold text as search does (0022's fold_text, a pure function).
grant execute on function public.fold_text(text) to duplicate_finder;
-- The hint reads the public projection only (published listings, public columns).
grant select (id, name, slug, website, country, place_slug) on public.public_shops to duplicate_finder;
grant execute on function public.business_name_key(text), public.business_host(text) to duplicate_finder;
grant execute on function public.duplicate_candidates(uuid, text, text, text, uuid, text, double precision,
                                                      double precision),
  public.nomination_duplicates(uuid, text, uuid) to atlas_app;
grant execute on function public.duplicate_hint(text, text, uuid) to atlas_public;
