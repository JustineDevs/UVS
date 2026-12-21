-- Move the storefront-owned checkout intent tables out of commerce-provider
-- names. Migration 158 created the namespaced tables on fresh databases, but
-- some Preview databases recorded 158 before that namespace repair landed.
-- Keep this forward-only and idempotent so both database shapes converge.

DO $$
BEGIN
  IF to_regclass('public.cart') IS NOT NULL
     AND to_regclass('public.storefront_cart') IS NULL THEN
    ALTER TABLE public.cart RENAME TO storefront_cart;
  END IF;

  IF to_regclass('public.cart_address') IS NOT NULL
     AND to_regclass('public.storefront_cart_address') IS NULL THEN
    ALTER TABLE public.cart_address RENAME TO storefront_cart_address;
  END IF;

  IF to_regclass('public.cart_line_item') IS NOT NULL
     AND to_regclass('public.storefront_cart_line_item') IS NULL THEN
    ALTER TABLE public.cart_line_item RENAME TO storefront_cart_line_item;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.cart_active_updated_idx') IS NOT NULL
     AND to_regclass('public.storefront_cart_active_updated_idx') IS NULL THEN
    ALTER INDEX public.cart_active_updated_idx RENAME TO storefront_cart_active_updated_idx;
  END IF;

  IF to_regclass('public.cart_line_item_active_cart_idx') IS NOT NULL
     AND to_regclass('public.storefront_cart_line_item_active_cart_idx') IS NULL THEN
    ALTER INDEX public.cart_line_item_active_cart_idx RENAME TO storefront_cart_line_item_active_cart_idx;
  END IF;
END $$;
