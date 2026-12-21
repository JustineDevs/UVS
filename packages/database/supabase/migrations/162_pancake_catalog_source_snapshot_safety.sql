-- Record the most recent complete POS source snapshot separately from the
-- cumulative reconciliation counters. A zero snapshot must never leave an
-- older Storefront projection looking healthy.
alter table public.pancake_catalog_shop_bindings
  add column if not exists reconcile_last_fetched_count integer,
  add column if not exists reconcile_last_applied_count integer;

alter table public.pancake_catalog_shop_bindings
  drop constraint if exists pancake_catalog_last_snapshot_counts_chk;

alter table public.pancake_catalog_shop_bindings
  add constraint pancake_catalog_last_snapshot_counts_chk
  check (
    (reconcile_last_fetched_count is null or reconcile_last_fetched_count >= 0)
    and (reconcile_last_applied_count is null or reconcile_last_applied_count >= 0)
  );
