-- Ticket 104 (owner's N-5 of 2026-11-19): street tiles that fail in a visitor's browser are counted by day, like the
-- other activity, with the kind of failure as the only dimension ("http", "network", "other"; lib/activity-events.ts).
-- The table's check widens to that one event; everything else is as migration 0015 left it.
--
-- Rollback, in a new migration: delete the map_tiles_failed rows, then put 0015's check back.

alter table public.activity_counts drop constraint activity_counts_check;
alter table public.activity_counts add constraint activity_counts_check check (
  (event = 'search_performed' and dimension in ('results', 'none'))
  or (event = 'filter_applied' and dimension in ('process', 'product', 'finishing', 'region', 'in_house'))
  or (event = 'profile_opened' and dimension in ('search', 'direct'))
  or (event = 'external_shop_click' and dimension in ('card', 'map', 'list', 'profile'))
  or (event in ('nomination_submitted', 'listing_claim_approved', 'social_export_created',
                'prepta_resource_opened') and dimension = '')
  or (event = 'map_tiles_failed' and dimension in ('http', 'network', 'other'))
);
