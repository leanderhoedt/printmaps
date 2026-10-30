-- Walking skeleton (ticket 01): the tables a public shop profile needs. Later tickets extend them (gazetteer fields in
-- 05, fixtures in 06, workflows from 25 on). One location per shop for the MVP (docs/03); branch locations need an ADR
-- first (ticket 75).
-- Rollback: drop the views public_shop_capabilities and public_shops, then the tables shop_capabilities, shops,
-- taxonomy_terms, places and sources, then the enum types. Nothing else depends on them yet.

create extension if not exists postgis with schema extensions;

-- Enums, so generated TypeScript types are exact unions (docs/03: generated DB types).
create type public.source_type as enum ('osm', 'shop_website', 'self_report', 'manual', 'other');
create type public.taxonomy_kind as enum ('process', 'product', 'finishing', 'client_type');
create type public.location_precision as enum ('exact', 'city', 'hidden');
create type public.listing_status as enum ('draft', 'pending', 'published', 'suppressed', 'archived');
create type public.claim_status as enum ('unclaimed', 'approved');
create type public.provision as enum ('in_house', 'outsourced', 'unknown');
create type public.evidence_level as enum ('imported', 'owner_declared', 'editor_verified');

-- Origin and licence of data points (docs/03 `sources`). Public pages show only name and attribution.
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  source_type public.source_type not null,
  name text not null,
  origin_url text,
  license text not null,
  attribution text,
  captured_at timestamptz not null default now()
);

-- Gazetteer places (FR-054). Ticket 05 adds region, province, official names and aliases.
create table public.places (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  country text not null check (country ~ '^[A-Z]{2}$'),
  name_en text not null,
  postal_codes text[] not null default '{}',
  reference_point extensions.geography(Point, 4326) not null,
  land_area_km2 numeric not null check (land_area_km2 > 0),
  source_id uuid not null references public.sources (id)
);

-- Taxonomy with stable canonical ids (ADR-0004); ticket 03 syncs it from content/.
create table public.taxonomy_terms (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  kind public.taxonomy_kind not null,
  label text not null,
  sort integer not null default 0,
  active boolean not null default false
);

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  place_id uuid not null references public.places (id),
  postal_code text,
  location extensions.geography(Point, 4326),
  location_precision public.location_precision not null,
  website text,
  public_email text, -- set only when the shop allows public display (docs/03)
  public_phone text, -- idem
  description text,
  listing_status public.listing_status not null default 'draft',
  claim_status public.claim_status not null default 'unclaimed',
  claimed_at date,
  last_checked_at date,
  last_owner_update_at date,
  is_demo boolean not null default false,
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
  -- "Imported from {source} · {date}" (spec §6) needs a source.
  check (evidence_level <> 'imported' or source_id is not null)
);

-- Row-level security everywhere (CLAUDE.md: secure by default). The public writes nothing.
alter table public.sources enable row level security;
alter table public.places enable row level security;
alter table public.taxonomy_terms enable row level security;
alter table public.shops enable row level security;
alter table public.shop_capabilities enable row level security;

revoke insert, update, delete, truncate on public.sources, public.places, public.taxonomy_terms, public.shops, public.shop_capabilities
  from anon, authenticated;

-- Visitors never read the listing tables directly (TEST-SEAMS S4). They read two published projections with an
-- allowlist of columns; a stored point is not in them, so city-level privacy holds (D-028). The views run with their
-- owner's rights (security_barrier keeps the published filter ahead of caller predicates); the listing tables keep RLS
-- with no public policy. Places, the active taxonomy and source attribution are public reference data.
revoke select on public.shops, public.shop_capabilities, public.sources from anon, authenticated;
grant select (id, name, license, attribution) on public.sources to anon, authenticated;

create view public.public_shops with (security_barrier = true) as
select s.id, s.slug, s.name, p.name_en as place_name, s.postal_code, s.location_precision, s.website, s.public_email,
       s.public_phone, s.description, s.claim_status, s.claimed_at, s.last_checked_at, s.last_owner_update_at, s.is_demo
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

grant select on public.public_shops, public.public_shop_capabilities to anon, authenticated;

create policy "sources are public attribution" on public.sources for select to anon, authenticated using (true);
create policy "places are public" on public.places for select to anon, authenticated using (true);
create policy "active taxonomy is public" on public.taxonomy_terms for select to anon, authenticated using (active);
