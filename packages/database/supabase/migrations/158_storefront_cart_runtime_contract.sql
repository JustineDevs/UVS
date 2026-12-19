-- Restore the Worker-native storefront persistence contract after the retired
-- commerce tables were removed. These tables are application-owned and do not
-- mirror Pancake orders, inventory, or customer records.

ALTER TABLE public.storefront_home_content
  ADD COLUMN IF NOT EXISTS organization_id text;

UPDATE public.storefront_home_content
SET organization_id = COALESCE(
  NULLIF(organization_id, ''),
  (SELECT id FROM public.organizations ORDER BY created_at LIMIT 1),
  'uvs-preview'
)
WHERE organization_id IS NULL OR organization_id = '';

ALTER TABLE public.storefront_home_content
  ALTER COLUMN organization_id SET NOT NULL;

ALTER TABLE public.storefront_home_content
  DROP CONSTRAINT IF EXISTS storefront_home_content_pkey;

ALTER TABLE public.storefront_home_content
  ADD CONSTRAINT storefront_home_content_pkey PRIMARY KEY (organization_id, id);

CREATE INDEX IF NOT EXISTS storefront_home_content_org_updated_idx
  ON public.storefront_home_content (organization_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.storefront_cart_address (
  id text PRIMARY KEY,
  company text,
  first_name text,
  last_name text,
  address_1 text,
  address_2 text,
  city text,
  country_code text,
  province text,
  postal_code text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.storefront_cart (
  id text PRIMARY KEY,
  region_id text,
  sales_channel_id text,
  currency_code text NOT NULL,
  email text,
  shipping_address_id text REFERENCES public.storefront_cart_address(id) ON DELETE SET NULL,
  billing_address_id text REFERENCES public.storefront_cart_address(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.storefront_cart_line_item (
  id text PRIMARY KEY,
  cart_id text NOT NULL REFERENCES public.storefront_cart(id) ON DELETE CASCADE,
  title text NOT NULL,
  subtitle text,
  thumbnail text,
  quantity integer NOT NULL CHECK (quantity > 0),
  variant_id text,
  product_id text,
  product_title text,
  product_description text,
  product_handle text,
  variant_sku text,
  variant_title text,
  unit_price numeric(20, 4) NOT NULL CHECK (unit_price >= 0),
  raw_unit_price jsonb NOT NULL DEFAULT '{}'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cart_active_updated_idx
  ON public.storefront_cart (updated_at DESC)
  WHERE deleted_at IS NULL AND completed_at IS NULL;

CREATE INDEX IF NOT EXISTS cart_line_item_active_cart_idx
  ON public.storefront_cart_line_item (cart_id, created_at, id)
  WHERE deleted_at IS NULL;

ALTER TABLE public.storefront_cart ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_cart_address ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storefront_cart_line_item ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS storefront_cart_deny_clients ON public.storefront_cart;
CREATE POLICY cart_deny_clients
  ON public.storefront_cart FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS storefront_cart_address_deny_clients ON public.storefront_cart_address;
CREATE POLICY cart_address_deny_clients
  ON public.storefront_cart_address FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS storefront_cart_line_item_deny_clients ON public.storefront_cart_line_item;
CREATE POLICY cart_line_item_deny_clients
  ON public.storefront_cart_line_item FOR ALL TO anon, authenticated
  USING (false) WITH CHECK (false);
