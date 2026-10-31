-- Ticket 03: the taxonomy is canonical in content/taxonomy and synced by `pnpm content:sync` (ADR-0004, FR-037).
-- Terms gain their definition, NL and FR search aliases and an optional filter group (spec §3: "Offset" means sheetfed
-- or web). Definitions and aliases of active terms are public reference data, like the labels; a group is public once
-- one of its terms is active. No projection reads the groups, so projection_reader gets no grant (ADR-0007 amendment).
-- Rollback (no data loss beyond the synced copy of content/): `alter table public.taxonomy_terms drop column group_id,
-- drop column definition, drop column aliases_nl, drop column aliases_fr; drop table public.taxonomy_groups;`

create table public.taxonomy_groups (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  kind public.taxonomy_kind not null,
  label text not null,
  unique (id, kind) -- a term joins only a group of its own kind (foreign key below)
);

alter table public.taxonomy_terms
  add column definition text not null default '',
  add column aliases_nl text[] not null default '{}',
  add column aliases_fr text[] not null default '{}',
  add column group_id text,
  add foreign key (group_id, kind) references public.taxonomy_groups (id, kind);

alter table public.taxonomy_groups enable row level security;
create policy "groups with an active term are public" on public.taxonomy_groups for select to anon, authenticated
  using (exists (select 1 from public.taxonomy_terms t where t.group_id = taxonomy_groups.id and t.active));
grant select on public.taxonomy_groups to anon, authenticated;
