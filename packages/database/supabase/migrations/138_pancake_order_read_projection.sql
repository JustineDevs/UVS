-- Pancake/POS remains the source of truth for operational orders.
-- This table is a tenant-scoped read model for authenticated storefront views.
create table if not exists public.pancake_order_read_projection (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  shop_id text not null,
  external_order_id text not null,
  idempotency_key text,
  customer_email text not null,
  customer_name text not null default '',
  customer_phone text not null default '',
  payment_method text not null default 'cod' check (payment_method in ('cod')),
  payment_status text not null default 'pending',
  pancake_status integer,
  pancake_status_name text,
  storefront_status text not null default 'pending_payment',
  fulfillment_status text not null default 'pending',
  currency_code text not null default 'PHP',
  subtotal_minor bigint not null default 0,
  shipping_minor bigint not null default 0,
  discount_minor bigint not null default 0,
  tax_minor bigint not null default 0,
  total_minor bigint not null default 0,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  shipping_address jsonb not null default '{}'::jsonb check (jsonb_typeof(shipping_address) = 'object'),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  raw_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(raw_payload) = 'object'),
  source_created_at timestamptz,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, external_order_id),
  unique (organization_id, idempotency_key)
);

create index if not exists pancake_order_projection_customer_idx
  on public.pancake_order_read_projection (organization_id, customer_email, created_at desc);
create index if not exists pancake_order_projection_status_idx
  on public.pancake_order_read_projection (organization_id, shop_id, storefront_status, updated_at desc);

alter table public.pancake_order_read_projection enable row level security;
drop policy if exists pancake_order_read_projection_deny_anon on public.pancake_order_read_projection;
create policy pancake_order_read_projection_deny_anon on public.pancake_order_read_projection
  for all to anon using (false) with check (false);
drop policy if exists pancake_order_read_projection_deny_authenticated on public.pancake_order_read_projection;
create policy pancake_order_read_projection_deny_authenticated on public.pancake_order_read_projection
  for all to authenticated using (false) with check (false);
drop policy if exists pancake_order_read_projection_service_all on public.pancake_order_read_projection;
create policy pancake_order_read_projection_service_all on public.pancake_order_read_projection
  for all to service_role using (true) with check (true);
