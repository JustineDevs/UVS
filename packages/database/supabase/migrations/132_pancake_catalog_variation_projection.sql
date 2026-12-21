-- A product can expose multiple variations; order creation requires both IDs.
create table if not exists public.pancake_catalog_variation_projection (
  id uuid primary key default gen_random_uuid(),
  organization_id text not null references public.organizations(id) on delete restrict,
  shop_id text not null,
  binding_id uuid not null,
  pancake_product_id text not null,
  pancake_variation_id text not null,
  name text not null default '', sku text, barcode text, raw_price text,
  price_major text, price_minor_unit_scale integer not null default 2,
  currency_code text not null default 'PHP', remain_quantity numeric,
  availability text check (availability in ('unknown','available','unavailable','blocked')),
  source_updated_at timestamptz,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  purchase_mapping text not null default 'mapped' check (purchase_mapping in ('mapped','unmapped','blocked')),
  available boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (organization_id, shop_id, pancake_variation_id),
  foreign key (organization_id, shop_id, binding_id) references public.pancake_catalog_shop_bindings(organization_id, shop_id, id) on delete restrict
);
create index if not exists pancake_catalog_variation_listing_idx on public.pancake_catalog_variation_projection (organization_id, shop_id, available, updated_at desc);
alter table public.pancake_catalog_variation_projection enable row level security;
do $$ begin
  create policy pancake_catalog_variation_projection_deny_anon on public.pancake_catalog_variation_projection for all to anon using (false) with check (false);
  create policy pancake_catalog_variation_projection_deny_authenticated on public.pancake_catalog_variation_projection for all to authenticated using (false) with check (false);
  create policy pancake_catalog_variation_projection_service_all on public.pancake_catalog_variation_projection for all to service_role using (true) with check (true);
  create policy pancake_catalog_variation_projection_tenant_authenticated on public.pancake_catalog_variation_projection for all to authenticated using (organization_id = nullif(current_setting('app.organization_id', true), '')) with check (organization_id = nullif(current_setting('app.organization_id', true), ''));
end $$;
