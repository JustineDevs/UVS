-- Durable orchestration state for the storefront command -> Pancake -> read projection flow.
-- Pancake remains the external order authority; this ledger prevents retries from
-- repeating an external create after the local projection step fails.
create table if not exists public.pancake_order_sagas (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  idempotency_key text not null,
  request_hash text not null,
  state text not null default 'accepted' check (state in ('accepted','external_created','projected','failed')),
  command jsonb not null default '{}'::jsonb check (jsonb_typeof(command) = 'object'),
  external_order_id text,
  external_status integer,
  external_status_name text,
  attempts integer not null default 0,
  last_error text,
  next_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, idempotency_key),
  unique (organization_id, external_order_id)
);

create table if not exists public.pancake_order_saga_events (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  saga_id uuid not null references public.pancake_order_sagas(id) on delete cascade,
  event_type text not null,
  event_version integer not null default 1,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  occurred_at timestamptz not null default now(),
  published_at timestamptz,
  attempts integer not null default 0,
  next_attempt_at timestamptz,
  last_error text,
  unique (saga_id, event_type, event_version)
);

create index if not exists pancake_order_sagas_state_idx
  on public.pancake_order_sagas (organization_id, state, next_attempt_at, updated_at);
create index if not exists pancake_order_saga_events_pending_idx
  on public.pancake_order_saga_events (published_at, next_attempt_at, occurred_at)
  where published_at is null;

alter table public.pancake_order_sagas enable row level security;
alter table public.pancake_order_saga_events enable row level security;

drop policy if exists pancake_order_sagas_deny_anon on public.pancake_order_sagas;
create policy pancake_order_sagas_deny_anon on public.pancake_order_sagas
  for all to anon using (false) with check (false);
drop policy if exists pancake_order_sagas_deny_authenticated on public.pancake_order_sagas;
create policy pancake_order_sagas_deny_authenticated on public.pancake_order_sagas
  for all to authenticated using (false) with check (false);
drop policy if exists pancake_order_sagas_service_all on public.pancake_order_sagas;
create policy pancake_order_sagas_service_all on public.pancake_order_sagas
  for all to service_role using (true) with check (true);

drop policy if exists pancake_order_saga_events_deny_anon on public.pancake_order_saga_events;
create policy pancake_order_saga_events_deny_anon on public.pancake_order_saga_events
  for all to anon using (false) with check (false);
drop policy if exists pancake_order_saga_events_deny_authenticated on public.pancake_order_saga_events;
create policy pancake_order_saga_events_deny_authenticated on public.pancake_order_saga_events
  for all to authenticated using (false) with check (false);
drop policy if exists pancake_order_saga_events_service_all on public.pancake_order_saga_events;
create policy pancake_order_saga_events_service_all on public.pancake_order_saga_events
  for all to service_role using (true) with check (true);
