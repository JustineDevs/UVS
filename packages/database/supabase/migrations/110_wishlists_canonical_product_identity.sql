-- Keep one wishlist row per customer and canonical Webcake product.
-- Legacy rows may have a null product id; new API writes fail closed without one.
with duplicates as (
  select id,
         row_number() over (
           partition by webcake_customer_id, webcake_product_id
           order by added_at desc, id desc
         ) as row_number
  from public.wishlists
  where webcake_product_id is not null
)
delete from public.wishlists w
using duplicates d
where w.id = d.id
  and d.row_number > 1;

create unique index if not exists wishlists_customer_webcake_product_unique
  on public.wishlists (webcake_customer_id, webcake_product_id)
  where webcake_product_id is not null;
