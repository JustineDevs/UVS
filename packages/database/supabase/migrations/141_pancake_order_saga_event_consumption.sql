-- Record durable queue consumption separately from outbox publication.
-- This is delivery metadata only; the event identity and payload remain immutable.
alter table public.pancake_order_saga_events
  add column if not exists consumed_at timestamptz;

create index if not exists pancake_order_saga_events_unconsumed_idx
  on public.pancake_order_saga_events (consumed_at, published_at, occurred_at)
  where published_at is not null and consumed_at is null;
