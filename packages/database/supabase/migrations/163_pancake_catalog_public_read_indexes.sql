-- Keep storefront catalog reads on the published, purchasable projection path.
-- These partial indexes avoid scanning blocked or unmapped variations on every
-- public listing and product-detail request.
CREATE INDEX IF NOT EXISTS pancake_catalog_variation_public_listing_idx
  ON public.pancake_catalog_variation_projection (organization_id, shop_id, updated_at DESC)
  WHERE available = true AND purchase_mapping = 'mapped';

CREATE INDEX IF NOT EXISTS pancake_catalog_variation_public_product_idx
  ON public.pancake_catalog_variation_projection (organization_id, shop_id, lower(pancake_product_id), updated_at DESC)
  WHERE available = true AND purchase_mapping = 'mapped';
