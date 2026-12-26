-- Checkout validates a bounded set of mapped variations by tenant and variation ID.
-- Keep this index partial so blocked and retired projection rows do not add cost to
-- the payment-critical stock validation path.
CREATE INDEX IF NOT EXISTS pancake_catalog_variation_checkout_idx
  ON public.pancake_catalog_variation_projection (organization_id, pancake_variation_id)
  WHERE available = true AND purchase_mapping = 'mapped';
