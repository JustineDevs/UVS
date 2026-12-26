-- Wishlists were retired with the legacy commerce/admin surface.
-- Keep the historical migrations intact, but remove the live table so the
-- application cannot accidentally retain a second customer-commerce store.
DROP TABLE IF EXISTS public.wishlists;
