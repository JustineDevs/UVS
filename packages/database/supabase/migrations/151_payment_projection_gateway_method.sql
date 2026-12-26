-- Allow the order read projection to carry the same unified payment methods
-- as payment_attempts. The payment provider remains an adapter concern.

ALTER TABLE public.pancake_order_read_projection
  DROP CONSTRAINT IF EXISTS pancake_order_read_projection_payment_method_check;

ALTER TABLE public.pancake_order_read_projection
  ADD CONSTRAINT pancake_order_read_projection_payment_method_check
  CHECK (payment_method IN ('cod', 'gateway'));
