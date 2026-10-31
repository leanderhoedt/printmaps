-- Baseline (ticket 81, D-044, ADR-0008): the schema of supabase/migrations 20261030120000–20261031230000, ported to
-- plain Postgres + PostGIS for Neon. Nothing was deployed on Supabase, so the history is squashed into this file; every
-- table, view, function, trigger and constraint keeps its meaning (the per-ticket comments are in those files and in
-- docs/). What changed is the security model, now explicit instead of Supabase's anon, authenticated and service roles:
--
-- * atlas_public (login): the public pages. Reads the two published projections, places, the active taxonomy and source
--   attribution, and runs search_shops. Nothing else (pgTAP allowlists).
-- * atlas_app (login, no BYPASSRLS): the request-handling server. Exactly the writes the app makes (nominations, rate
--   limits, audit events, sign-in sessions, staff factors), each by table or column grant plus an RLS policy. It cannot
--   write role assignments or memberships (FR-053.1) and reads no stored shop point.
-- * atlas_operator (login, operator shell only): `pnpm roles` (roles, memberships, set-up codes, resets).
-- * projection_reader, ranking_reader (NOLOGIN, no BYPASSRLS): own the public projections and the ranking, as before.
-- * Better Auth (ticket 83) keeps its tables in schema `auth`; ids are uuids so the app's foreign keys stay uuid.
--
-- Default privileges: functions created by the migration role are not executable by PUBLIC; tables grant nothing to
-- anyone. Every grant below is deliberate. Login roles get their passwords outside migrations (`pnpm db:env` locally,
-- the Neon console or API on Neon).
--
-- Rollback: this is the first migration of the Neon database; roll back by dropping the database (or the Neon branch).

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

alter default privileges revoke execute on functions from public;

-- Roles are cluster-wide (on Neon, per branch), so they are created only when missing.
do $$
declare
  r text;
begin
  foreach r in array array['projection_reader', 'ranking_reader'] loop
    if not exists (select from pg_roles where rolname = r) then
      execute format('create role %I nologin noinherit', r);
    end if;
  end loop;
  foreach r in array array['atlas_public', 'atlas_app', 'atlas_operator'] loop
    if not exists (select from pg_roles where rolname = r) then
      execute format('create role %I login noinherit', r);
    end if;
  end loop;
  -- The migration role must be able to own, replace and drop objects these roles own.
  execute format('grant projection_reader, ranking_reader to %I', current_user);
end
$$;
grant usage on schema extensions to ranking_reader, atlas_app, atlas_operator;

-- Enums ----------------------------------------------------------------------------------------------------------------
create type public.source_type as enum ('osm', 'shop_website', 'self_report', 'manual', 'other');
create type public.taxonomy_kind as enum ('process', 'product', 'finishing', 'client_type');
create type public.location_precision as enum ('exact', 'city', 'hidden');
create type public.listing_status as enum ('draft', 'pending', 'published', 'suppressed', 'archived');
create type public.claim_status as enum ('unclaimed', 'approved');
create type public.provision as enum ('in_house', 'outsourced', 'unknown');
create type public.evidence_level as enum ('imported', 'owner_declared', 'editor_verified');
create type public.app_role as enum ('editor', 'admin');
create type public.submission_status as enum ('pending', 'approved', 'rejected');

-- Better Auth (ticket 83): accounts, sessions and one-time verification tokens --------------------------------------
create schema auth;
create table auth."user" (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create table auth.session (
  id uuid primary key default gen_random_uuid(),
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" uuid not null references auth."user" (id) on delete cascade
);
create index session_user_id on auth.session ("userId");
create table auth.account (
  id uuid primary key default gen_random_uuid(),
  "accountId" text not null,
  "providerId" text not null,
  "userId" uuid not null references auth."user" (id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index account_user_id on auth.account ("userId");
create table auth.verification (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index verification_identifier on auth.verification (identifier);

-- Sources, places, coverage ---------------------------------------------------------------------------------------------
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  source_type public.source_type not null,
  name text not null,
  origin_url text,
  license text not null,
  attribution text,
  version text,
  captured_at timestamptz not null default now()
);

create table public.places (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  country text not null check (country ~ '^[A-Z]{2}$'),
  name_en text not null,
  postal_codes text[] not null default '{}',
  reference_point extensions.geography(Point, 4326) not null,
  land_area_km2 numeric not null check (land_area_km2 > 0),
  source_id uuid not null references public.sources (id),
  region text,
  province text,
  municipality text not null,
  name_nl text,
  name_fr text,
  name_de text,
  aliases text[] not null default '{}',
  constraint places_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  constraint places_official_name check (num_nonnulls(name_nl, name_fr, name_de) > 0),
  constraint places_postal_codes_format check (
    cardinality(postal_codes) = 0 or array_to_string(postal_codes, ',', 'null') ~ '^[0-9]{4}(,[0-9]{4})*$')
);

create table public.coverage_areas (
  country text primary key check (country ~ '^[A-Z]{2}$'),
  boundary extensions.geography(Geometry, 4326) not null,
  source_id uuid not null references public.sources (id)
);

-- Taxonomy (ADR-0004; content/taxonomy through `pnpm content:sync`) ------------------------------------------------------
create table public.taxonomy_groups (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  kind public.taxonomy_kind not null,
  label text not null,
  unique (id, kind)
);
create table public.taxonomy_terms (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  kind public.taxonomy_kind not null,
  label text not null,
  sort integer not null default 0,
  active boolean not null default false,
  definition text not null default '',
  aliases_nl text[] not null default '{}',
  aliases_fr text[] not null default '{}',
  group_id text,
  foreign key (group_id, kind) references public.taxonomy_groups (id, kind)
);

-- Shops ----------------------------------------------------------------------------------------------------------------
create sequence public.shops_catalogue_number_seq as integer;
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  place_id uuid not null references public.places (id),
  postal_code text,
  location extensions.geography(Point, 4326),
  location_precision public.location_precision not null,
  website text,
  public_email text, -- shown only with a recorded permission and its source (D-042)
  public_phone text,
  contact_permission_on date,
  contact_source public.source_type,
  description text,
  listing_status public.listing_status not null default 'draft',
  claim_status public.claim_status not null default 'unclaimed',
  claimed_at date,
  last_checked_at date,
  last_owner_update_at date,
  is_demo boolean not null default false,
  catalogue_number integer unique, -- "No. 001", given on first publish (D-042)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shop_capabilities (
  shop_id uuid not null references public.shops (id) on delete cascade,
  term_id text not null references public.taxonomy_terms (id),
  provision public.provision not null,
  evidence_level public.evidence_level not null,
  source_id uuid references public.sources (id),
  confirmed_at date not null,
  primary key (shop_id, term_id),
  check (evidence_level <> 'imported' or source_id is not null)
);

-- Writers' rights, no security definer (D-034): validates the place, postal code and map point of every shop write.
create function public.check_shop_place() returns trigger
language plpgsql set search_path = '' as $$
declare
  place public.places;
  code text;
  area extensions.geography;
  lng float;
  lat float;
  tolerance constant float := 2000; -- metres, for the generalised boundary (coverage_areas)
begin
  select * into place from public.places where id = new.place_id;
  if not found then
    return new; -- the foreign key reports the unknown place
  end if;
  if new.postal_code is not null then
    code := upper(regexp_replace(new.postal_code, '\s', '', 'g'));
    if not (case place.country when 'NL' then code ~ '^[0-9]{4}[A-Z]{2}$' else code ~ '^[0-9]{4}$' end)
       or not left(code, 4) = any (place.postal_codes) then
      raise exception 'Postal code % is not in %.', new.postal_code, place.name_en
        using errcode = 'check_violation', hint = 'Use a postal code of this place, or choose the right place.';
    end if;
    new.postal_code := case place.country when 'NL' then left(code, 4) || ' ' || right(code, 2) else code end;
  end if;
  if new.location is null then
    return new;
  end if;
  select boundary into area from public.coverage_areas where country = place.country;
  lng := extensions.st_x(new.location::extensions.geometry);
  lat := extensions.st_y(new.location::extensions.geometry);
  if area is null then
    raise exception '% (%) is outside the coverage countries, so a shop there cannot have a map point yet.',
      place.name_en, place.country
      using errcode = 'check_violation', hint = 'Leave the map point empty, or add the country to coverage_areas.';
  end if;
  if extensions.st_dwithin(area, new.location, tolerance) then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.location is not distinct from old.location then
      raise exception 'The stored map point is outside %.', place.country
        using errcode = 'check_violation', hint = 'Correct the map point together with the place.';
    end if;
  end if;
  if abs(lng) <= 90
     and extensions.st_dwithin(area, extensions.st_point(lat, lng, 4326)::extensions.geography, tolerance) then
    raise exception 'Latitude and longitude look swapped: latitude %, longitude % is outside %, but the other way round it is inside.',
      lat, lng, place.country
      using errcode = 'check_violation', hint = 'Swap latitude and longitude.';
  end if;
  raise exception 'The map point (latitude %, longitude %) is outside %.', lat, lng, place.country
    using errcode = 'check_violation', hint = 'Check the coordinates against the address.';
end
$$;
create trigger shops_place_check before insert or update of place_id, postal_code, location on public.shops
  for each row execute function public.check_shop_place();

create function public.assign_catalogue_number() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.listing_status = 'published' and new.catalogue_number is null then
    new.catalogue_number := nextval('public.shops_catalogue_number_seq');
  end if;
  return new;
end
$$;
create trigger shops_catalogue_number before insert or update of listing_status on public.shops
  for each row execute function public.assign_catalogue_number();

-- Public projections, owned by projection_reader (ADR-0007 amendment) ----------------------------------------------------
grant select on public.places, public.taxonomy_terms to projection_reader;
grant select (id, name) on public.sources to projection_reader;
grant select (id, slug, name, place_id, postal_code, location_precision, website, public_email, public_phone,
              contact_permission_on, contact_source, description, listing_status, claim_status, claimed_at,
              last_checked_at, last_owner_update_at, is_demo, catalogue_number)
  on public.shops to projection_reader;
grant select (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
  on public.shop_capabilities to projection_reader;

create view public.public_shops with (security_barrier = true) as
select s.id, s.slug, s.name, p.name_en as place_name, s.postal_code, s.location_precision, s.website,
       case when s.contact_permission_on is not null and s.contact_source is not null then s.public_email end
         as public_email,
       case when s.contact_permission_on is not null and s.contact_source is not null then s.public_phone end
         as public_phone,
       s.description, s.claim_status, s.claimed_at, s.last_checked_at, s.last_owner_update_at, s.is_demo,
       p.slug as place_slug, p.country, s.catalogue_number
from public.shops s
join public.places p on p.id = s.place_id
where s.listing_status = 'published';

create view public.public_shop_capabilities with (security_barrier = true) as
select c.shop_id, c.term_id, t.label, t.kind, t.sort, c.provision, c.evidence_level, c.confirmed_at,
       src.name as source_name
from public.shop_capabilities c
join public.shops s on s.id = c.shop_id and s.listing_status = 'published'
join public.taxonomy_terms t on t.id = c.term_id and t.active
left join public.sources src on src.id = c.source_id;

grant create on schema public to projection_reader;
alter view public.public_shops owner to projection_reader;
alter view public.public_shop_capabilities owner to projection_reader;
revoke create on schema public from projection_reader;

-- Ranking (ADR-0005), owned by ranking_reader ----------------------------------------------------------------------------
grant select on public.places to ranking_reader;
grant select (id, name, place_id, location_precision, location, listing_status) on public.shops to ranking_reader;

create view public.shop_ranking_source with (security_barrier = true) as
select s.id, s.name, s.place_id, s.location_precision,
       case when s.location_precision = 'exact' then s.location end as published_point
from public.shops s
where s.listing_status = 'published';

create function public.expected_distance_factor(u double precision) returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select case
    when u >= 3 then u + 1 / (8 * u)
    else (
      select t[i] + (t[i + 1] - t[i]) * (u * 10 - (i - 1))
      from (select array[0.66667, 0.67166, 0.68662, 0.71141, 0.74586, 0.78967, 0.84248, 0.90381, 0.97305, 1.04939,
                         1.13177, 1.21841, 1.30770, 1.39885, 1.49140, 1.58503, 1.67950, 1.77467, 1.87039, 1.96659,
                         2.06318, 2.16011, 2.25733, 2.35479, 2.45247, 2.55034, 2.64838, 2.74657, 2.84489, 2.94332,
                         3.04186]::double precision[] as t,
                   floor(greatest(u, 0) * 10)::int + 1 as i) tabulated
    )
  end
$$;

create function public.ranking_distance_m(
  anchor extensions.geography,
  listing_precision public.location_precision,
  published_point extensions.geography,
  reference_point extensions.geography,
  land_area_km2 double precision
) returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select case
    when listing_precision = 'exact' then extensions.st_distance(published_point, anchor)
    else sqrt(land_area_km2 * 1e6 / pi())
         * public.expected_distance_factor(extensions.st_distance(reference_point, anchor) / sqrt(land_area_km2 * 1e6 / pi()))
  end
$$;

create function public.search_shops(place_slug text, result_limit integer default 50)
returns table (id uuid, distance_m double precision, total bigint)
language sql stable security definer set search_path = '' as $$
  select ranked.id, ranked.distance_m, ranked.total
  from (
    select r.id,
           case when a.reference_point is not null then
             public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
           trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', r.name)), '[^a-z0-9]+', ' ', 'g'))
             collate "C" as name_key,
           count(*) over () as total
    from public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    left join (select reference_point from public.places where slug = place_slug) a on true
  ) ranked
  order by ranked.distance_m nulls last, ranked.name_key, ranked.id
  limit least(greatest(coalesce(result_limit, 50), 1), 50)
$$;

grant create on schema public to ranking_reader;
alter view public.shop_ranking_source owner to ranking_reader;
alter function public.search_shops(text, integer) owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.expected_distance_factor(double precision),
  public.ranking_distance_m(extensions.geography, public.location_precision, extensions.geography,
                            extensions.geography, double precision)
  to ranking_reader;
grant execute on function public.search_shops(text, integer) to atlas_public;

-- Sign-in and nomination rate limits (D-037, D-040), counted in Postgres across server instances -----------------------
create table public.sign_in_requests (
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz not null default now()
);
create index sign_in_requests_key on public.sign_in_requests (key_hash, requested_at);

create function public.take_sign_in_slot(email_key text, ip_key text) returns integer
language plpgsql set search_path = '' as $$
declare
  wait_until timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext(email_key));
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

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  status public.submission_status not null default 'pending',
  shop_name text not null check (char_length(shop_name) between 2 and 120),
  name_key text not null check (name_key <> ''),
  place_id uuid not null references public.places (id),
  website text check (
    char_length(website) <= 2048
    and website ~* '^https?://[^/@\s?#:]+\.(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})(?::[0-9]{1,5})?(?:[/?#]|$)'
    and website !~* '^https?://[^/?#]*\.(?:localhost|local|internal|lan|home|corp|arpa)(?::[0-9]{1,5})?(?:[/?#]|$)'
  ),
  identification text check (char_length(identification) <= 1000),
  context text check (char_length(context) <= 2000),
  possible_duplicate_of uuid references public.submissions (id) on delete set null,
  hinted_shop_id uuid references public.shops (id) on delete set null,
  created_at timestamptz not null default now(),
  check (website is not null or char_length(identification) >= 10)
);
create index submissions_pending_name on public.submissions (place_id, name_key) where status = 'pending';

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions (id) on delete cascade,
  purpose text not null check (purpose = 'nomination_updates'),
  email text not null check (char_length(email) between 3 and 254),
  given_at timestamptz not null default now()
);

create table public.nomination_requests (
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz not null default now()
);
create index nomination_requests_key on public.nomination_requests (key_hash, requested_at);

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

-- Roles, memberships, audit (ticket 10) ----------------------------------------------------------------------------------
create table public.role_assignments (
  user_id uuid not null references auth."user" (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now(),
  granted_by text not null check (granted_by <> ''),
  primary key (user_id, role)
);
create table public.shop_memberships (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth."user" (id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by text not null check (granted_by <> ''),
  primary key (shop_id, user_id)
);
create index shop_memberships_user on public.shop_memberships (user_id);

create table public.audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  subject_user uuid,
  details jsonb not null default '{}',
  db_role text not null default current_user -- who wrote the row; no login role may set it
);

-- Who made the change: the operator name `pnpm roles` sets (`app.actor`), else the database user.
create function public.audit_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  subject text := case tg_table_name when 'role_assignments' then 'role' else 'membership' end;
  actor text := coalesce(nullif(current_setting('app.actor', true), ''), session_user);
  changed jsonb;
begin
  if tg_op = 'TRUNCATE' then
    insert into public.audit_events (actor, action) values (actor, subject || '.truncated');
    return null;
  end if;
  changed := case tg_op when 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_events (actor, action, subject_user, details)
  values (actor,
          subject || case tg_op when 'INSERT' then '.granted' when 'DELETE' then '.revoked' else '.changed' end,
          (changed ->> 'user_id')::uuid,
          (changed - 'user_id' - 'granted_at' - 'granted_by')
          || case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old)) else '{}' end);
  return null;
end
$$;
create trigger role_assignments_audit after insert or update or delete on public.role_assignments
  for each row execute function public.audit_change();
create trigger role_assignments_audit_truncate after truncate on public.role_assignments
  for each statement execute function public.audit_change();
create trigger shop_memberships_audit after insert or update or delete on public.shop_memberships
  for each row execute function public.audit_change();
create trigger shop_memberships_audit_truncate after truncate on public.shop_memberships
  for each statement execute function public.audit_change();

-- Staff second factors (ticket 16, D-043; ported in ticket 84) -------------------------------------------------------------
-- One TOTP factor per account. The secret is encrypted by the app (AES-256-GCM, MFA_ENCRYPTION_KEY); the database never
-- sees it in clear. A factor counts once registered with an operator's set-up code (registered_at). last_used_step stops
-- a code from being used twice. A step-up marks one Better Auth session as verified with the factor.
create table public.staff_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth."user" (id) on delete cascade,
  secret_ciphertext text not null,
  created_at timestamptz not null default now(),
  registered_at timestamptz,
  last_used_step bigint
);
create table public.staff_enrolment_codes (
  user_id uuid primary key references auth."user" (id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_by text not null check (created_by <> ''),
  created_at timestamptz not null default now()
);
create table public.staff_step_ups (
  session_id uuid primary key references auth.session (id) on delete cascade,
  user_id uuid not null references auth."user" (id) on delete cascade,
  factor_id uuid not null references public.staff_factors (id) on delete cascade,
  verified_at timestamptz not null default now()
);

create function public.setup_code_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')), 'sha256'), 'hex')
$$;

create function public.setup_code_valid(account uuid, setup_code text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.staff_enrolment_codes c
                 where c.user_id = account and c.expires_at > now()
                   and c.code_hash = public.setup_code_hash(setup_code))
$$;

-- Registers the account's pending factor with its set-up code, consuming the code, in one transaction.
create function public.register_staff_factor(account uuid, setup_code text, factor uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  delete from public.staff_enrolment_codes c
  where c.user_id = account and c.expires_at > now() and c.code_hash = public.setup_code_hash(setup_code);
  if not found then
    return false;
  end if;
  perform set_config('app.actor', account::text, true);
  update public.staff_factors set registered_at = now()
  where id = factor and user_id = account and registered_at is null;
  if not found then
    raise exception 'No pending factor % for this account.', factor using errcode = 'check_violation';
  end if;
  return true;
end
$$;

-- Registration and removal are audited whoever makes them.
create function public.audit_staff_factor() returns trigger
language plpgsql set search_path = '' as $$
declare
  changed public.staff_factors := case tg_op when 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and (old.registered_at is not null or new.registered_at is null) then
    return null; -- only the registration itself is an event
  end if;
  if tg_op = 'DELETE' and old.registered_at is null then
    return null; -- an abandoned set-up was never a factor
  end if;
  insert into public.audit_events (actor, action, subject_user, details)
  values (coalesce(nullif(current_setting('app.actor', true), ''), session_user),
          case tg_op when 'UPDATE' then 'mfa.registered' else 'mfa.removed' end,
          changed.user_id, jsonb_build_object('factor_id', changed.id));
  return null;
end
$$;
create trigger staff_factors_audit after update of registered_at or delete on public.staff_factors
  for each row execute function public.audit_staff_factor();

-- Row-level security on every table: a role sees only what a policy allows, on top of its grants ------------------------
alter table auth."user" enable row level security;
alter table auth.session enable row level security;
alter table auth.account enable row level security;
alter table auth.verification enable row level security;
alter table public.sources enable row level security;
alter table public.places enable row level security;
alter table public.coverage_areas enable row level security;
alter table public.taxonomy_groups enable row level security;
alter table public.taxonomy_terms enable row level security;
alter table public.shops enable row level security;
alter table public.shop_capabilities enable row level security;
alter table public.sign_in_requests enable row level security;
alter table public.submissions enable row level security;
alter table public.consents enable row level security;
alter table public.nomination_requests enable row level security;
alter table public.role_assignments enable row level security;
alter table public.shop_memberships enable row level security;
alter table public.audit_events enable row level security;
alter table public.staff_factors enable row level security;
alter table public.staff_enrolment_codes enable row level security;
alter table public.staff_step_ups enable row level security;

-- Public reference data and projections.
create policy "sources are public attribution" on public.sources for select to atlas_public, projection_reader
  using (true);
create policy "places are public" on public.places for select
  to atlas_public, projection_reader, ranking_reader using (true);
create policy "active taxonomy is public" on public.taxonomy_terms for select to atlas_public, projection_reader
  using (active);
create policy "groups with an active term are public" on public.taxonomy_groups for select to atlas_public
  using (exists (select 1 from public.taxonomy_terms t where t.group_id = taxonomy_groups.id and t.active));
create policy "projections see published shops" on public.shops for select to projection_reader
  using (listing_status = 'published');
create policy "projections see capabilities of published shops" on public.shop_capabilities for select
  to projection_reader
  using (exists (select 1 from public.shops s where s.id = shop_id and s.listing_status = 'published')
         and exists (select 1 from public.taxonomy_terms t where t.id = term_id and t.active));
create policy "ranking sees published shops" on public.shops for select to ranking_reader
  using (listing_status = 'published');

grant select on public.places, public.taxonomy_terms, public.taxonomy_groups to atlas_public;
grant select (id, name, license, attribution) on public.sources to atlas_public;
grant select on public.public_shops, public.public_shop_capabilities to atlas_public;

-- The request-handling server (atlas_app): its writes, and the reads they need.
create policy "app rate limits" on public.sign_in_requests for all to atlas_app using (true) with check (true);
create policy "app rate limits" on public.nomination_requests for all to atlas_app using (true) with check (true);
grant select, insert, delete on public.sign_in_requests, public.nomination_requests to atlas_app;
grant execute on function public.take_sign_in_slot(text, text), public.take_nomination_slot(text) to atlas_app;

create policy "app reads nominations" on public.submissions for select to atlas_app using (true);
create policy "app files nominations" on public.submissions for insert to atlas_app with check (status = 'pending');
grant select (id, place_id, name_key, status, created_at) on public.submissions to atlas_app;
grant insert (shop_name, name_key, place_id, website, identification, context, possible_duplicate_of, hinted_shop_id)
  on public.submissions to atlas_app;
create policy "app records consent" on public.consents for insert to atlas_app with check (true);
grant insert (submission_id, purpose, email) on public.consents to atlas_app;

create policy "app writes audit events" on public.audit_events for insert to atlas_app with check (true);
grant insert (actor, action, subject_user, details) on public.audit_events to atlas_app;

create policy "app reads roles" on public.role_assignments for select to atlas_app using (true);
create policy "app reads memberships" on public.shop_memberships for select to atlas_app using (true);
grant select on public.role_assignments, public.shop_memberships to atlas_app;

create policy "app manages auth records" on auth."user" for all to atlas_app using (true) with check (true);
create policy "app manages auth records" on auth.session for all to atlas_app using (true) with check (true);
create policy "app manages auth records" on auth.account for all to atlas_app using (true) with check (true);
create policy "app manages auth records" on auth.verification for all to atlas_app using (true) with check (true);
grant usage on schema auth to atlas_app, atlas_operator;
-- Better Auth names its tables without a schema; the app role finds them in `auth` (a role setting, so it also holds
-- behind Neon's connection pooler, which does not pass startup options).
alter role atlas_app set search_path = public, auth;
-- Only what Better Auth's sign-in needs. No DELETE on accounts (the cascade would drop roles and memberships) and no
-- change of an address: the app never deletes or renames an account.
grant select, insert on auth."user", auth.account to atlas_app;
grant update (name, "emailVerified", image, "updatedAt") on auth."user" to atlas_app;
grant select, insert, update, delete on auth.session, auth.verification to atlas_app;

create policy "app reads factors" on public.staff_factors for select to atlas_app using (true);
create policy "app starts a set-up" on public.staff_factors for insert to atlas_app with check (registered_at is null);
create policy "app records use and registration" on public.staff_factors for update to atlas_app
  using (true) with check (true);
create policy "app drops an abandoned set-up" on public.staff_factors for delete to atlas_app
  using (registered_at is null);
grant select, delete on public.staff_factors to atlas_app;
grant insert (user_id, secret_ciphertext) on public.staff_factors to atlas_app;
grant update (registered_at, last_used_step) on public.staff_factors to atlas_app;
create policy "app checks codes" on public.staff_enrolment_codes for select to atlas_app using (true);
create policy "app uses codes" on public.staff_enrolment_codes for delete to atlas_app using (true);
grant select (user_id, code_hash, expires_at), delete on public.staff_enrolment_codes to atlas_app;
create policy "app records step-ups" on public.staff_step_ups for all to atlas_app using (true) with check (true);
grant select, insert, delete on public.staff_step_ups to atlas_app;
grant update (verified_at, factor_id) on public.staff_step_ups to atlas_app; -- a new code refreshes the step-up
grant execute on function public.setup_code_hash(text), public.setup_code_valid(uuid, text),
  public.register_staff_factor(uuid, text, uuid) to atlas_app;

-- The operator (atlas_operator, `pnpm roles`): roles, memberships, set-up codes, resets; never in the app.
create policy "operator manages roles" on public.role_assignments for all to atlas_operator
  using (true) with check (true);
create policy "operator manages memberships" on public.shop_memberships for all to atlas_operator
  using (true) with check (true);
grant select, insert, delete on public.role_assignments, public.shop_memberships to atlas_operator;
create policy "operator reads and writes audit events" on public.audit_events for all to atlas_operator
  using (true) with check (true);
grant select on public.audit_events to atlas_operator;
grant insert (actor, action, subject_user, details) on public.audit_events to atlas_operator;
create policy "operator finds accounts" on auth."user" for select to atlas_operator using (true);
grant select (id, email) on auth."user" to atlas_operator;
create policy "operator ends sessions" on auth.session for all to atlas_operator using (true);
grant select ("userId"), delete on auth.session to atlas_operator;
create policy "operator resets factors" on public.staff_factors for all to atlas_operator using (true);
grant select (id, user_id, registered_at), delete on public.staff_factors to atlas_operator;
create policy "operator issues codes" on public.staff_enrolment_codes for all to atlas_operator
  using (true) with check (true);
grant select, insert, update, delete on public.staff_enrolment_codes to atlas_operator;
grant execute on function public.setup_code_hash(text) to atlas_operator;
