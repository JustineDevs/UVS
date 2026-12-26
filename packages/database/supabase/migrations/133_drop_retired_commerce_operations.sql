-- Webcake owns commerce operations. These UVS-only operation tables have no
-- remaining application readers or writers and are removed forward-only.
drop table if exists public.inventory_cycle_count_lines cascade;
drop table if exists public.inventory_cycle_counts cascade;
drop table if exists public.inventory_purchase_order_lines cascade;
drop table if exists public.inventory_purchase_orders cascade;
drop table if exists public.inventory_transfer_lines cascade;
drop table if exists public.inventory_transfers cascade;
drop table if exists public.inventory_reservations cascade;
drop table if exists public.offline_pos_queue cascade;
drop table if exists public.pos_devices cascade;
