-- APP/platform role only. This is a derived read model; Webcake/Pancake remains
-- the commerce source of truth for products, prices, carts, stock, and orders.
create table if not exists public.pancake_catalog_shop_bindings (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  shop_id text not null,
  enabled boolean not null default true,
  currency_code text not null default 'PHP',
  reconcile_cursor text,
  reconcile_updated_since timestamptz,
  reconcile_status text not null default 'idle' check (reconcile_status in ('idle','running','completed','failed')),
  reconcile_requested_from timestamptz,
  reconcile_requested_to timestamptz,
  reconcile_started_at timestamptz,
  reconcile_completed_at timestamptz,
  reconcile_fetched_count integer not null default 0,
  reconcile_applied_count integer not null default 0,
  reconcile_skipped_count integer not null default 0,
  reconcile_error_count integer not null default 0,
  reconcile_last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, shop_id, id)
);
create unique index if not exists pancake_catalog_enabled_shop_uq
  on public.pancake_catalog_shop_bindings (organization_id, shop_id) where enabled;
create index if not exists pancake_catalog_bindings_org_idx
  on public.pancake_catalog_shop_bindings (organization_id, enabled);

create table if not exists public.pancake_catalog_read_projection (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  shop_id text not null,
  binding_id uuid not null,
  pancake_product_id text not null,
  name text not null default '',
  sku text,
  barcode text,
  raw_price text,
  price_major text,
  price_minor_unit_scale integer not null default 2,
  currency_code text not null default 'PHP',
  remain_quantity numeric,
  availability text check (availability in ('unknown','available','unavailable','blocked')),
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images) = 'array'),
  warehouses jsonb not null default '[]'::jsonb check (jsonb_typeof(warehouses) = 'array'),
  source_updated_at timestamptz,
  source_fields jsonb not null default '{}'::jsonb check (jsonb_typeof(source_fields) = 'object'),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  purchase_mapping text not null default 'unmapped' check (purchase_mapping in ('mapped','unmapped','blocked')),
  available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, shop_id, pancake_product_id),
  foreign key (organization_id, shop_id, binding_id) references public.pancake_catalog_shop_bindings(organization_id, shop_id, id) on delete restrict
);
create index if not exists pancake_catalog_projection_listing_idx
  on public.pancake_catalog_read_projection (organization_id, shop_id, available, source_updated_at desc);

create table if not exists public.pancake_catalog_event_inbox (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  shop_id text not null,
  binding_id uuid not null,
  dedupe_key text not null,
  event_type text not null,
  source_event_id text,
  source_product_id text not null,
  source_updated_at timestamptz,
  payload_digest text not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  status text not null default 'pending' check (status in ('pending','queued','processing','done','failed')),
  attempts integer not null default 0 check (attempts between 0 and 8),
  lease_owner text,
  lease_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, shop_id, dedupe_key),
  foreign key (organization_id, shop_id, binding_id) references public.pancake_catalog_shop_bindings(organization_id, shop_id, id) on delete restrict
);
create index if not exists pancake_catalog_inbox_claim_idx
  on public.pancake_catalog_event_inbox (status, lease_until, created_at);

alter table public.pancake_catalog_shop_bindings enable row level security;
alter table public.pancake_catalog_read_projection enable row level security;
alter table public.pancake_catalog_event_inbox enable row level security;
do $$ declare table_name text; begin
  foreach table_name in array array['pancake_catalog_shop_bindings','pancake_catalog_read_projection','pancake_catalog_event_inbox'] loop
    execute format('drop policy if exists %I_deny_anon on public.%I', table_name, table_name);
    execute format('create policy %I_deny_anon on public.%I for all to anon using (false) with check (false)', table_name, table_name);
    execute format('drop policy if exists %I_deny_authenticated on public.%I', table_name, table_name);
    execute format('create policy %I_deny_authenticated on public.%I for all to authenticated using (false) with check (false)', table_name, table_name);
    execute format('drop policy if exists %I_service_all on public.%I', table_name, table_name);
    execute format('create policy %I_service_all on public.%I for all to service_role using (true) with check (true)', table_name, table_name);
  end loop;
end $$;
